
import dns from 'node:dns';
import { isIP } from 'node:net';
import mongoose from 'mongoose';
import DoctorProfile from '../models/DoctorProfile.js';
import PendingPatientSignup from '../models/PendingPatientSignup.js';
import PatientOtpChallenge from '../models/PatientOtpChallenge.js';
import User from '../models/User.js';
import Appointment from '../models/Appointment.js';
import MedicalRecord from '../models/MedicalRecord.js';
import Prescription from '../models/Prescription.js';
import Notification from '../models/Notification.js';
import ContactEnquiry from '../models/ContactEnquiry.js';
import AdminAuditLog from '../models/AdminAuditLog.js';
import Department from '../models/Department.js';
import Specialization from '../models/Specialization.js';

const CONNECTION_OPTIONS = {
  tls: true,
  serverSelectionTimeoutMS: 10_000,
  connectTimeoutMS: 10_000,
};

let connectionAttempt;
let hasConnectedBefore = false;

mongoose.connection.on('connected', () => {
  if (hasConnectedBefore) {
    console.info('MongoDB connection restored.');
  }
  hasConnectedBefore = true;
});

mongoose.connection.on('disconnected', () => {
  if (hasConnectedBefore) {
    console.error(
      'MongoDB disconnected. API requests will be rejected until the database reconnects.'
    );
  }
});

mongoose.connection.on('error', error => {
  console.error(formatMongoConnectionError(error));
});

function collectNetworkErrors(error) {
  const found = [];
  const visited = new Set();
  const queue = [error];

  while (queue.length) {
    const current = queue.shift();

    if (
      !current ||
      typeof current !== 'object' ||
      visited.has(current)
    ) {
      continue;
    }

    visited.add(current);

    if (current.code || current.syscall) {
      found.push({
        code:
          typeof current.code === 'string' ||
          typeof current.code === 'number'
            ? String(current.code)
            : '',
        syscall:
          typeof current.syscall === 'string'
            ? current.syscall
            : '',
        name:
          typeof current.name === 'string'
            ? current.name
            : '',
        codeName:
          typeof current.codeName === 'string'
            ? current.codeName
            : '',
      });
    }

    for (const key of ['cause', 'reason', 'error', 'errors']) {
      const nested = current[key];

      if (Array.isArray(nested)) {
        queue.push(...nested);
      } else if (nested && typeof nested === 'object') {
        queue.push(nested);
      }
    }

    if (current.servers instanceof Map) {
      queue.push(...current.servers.values());
    }
  }

  return found;
}

export function formatMongoConnectionError(error) {
  const networkErrors = collectNetworkErrors(error);

  const codes = [
    ...new Set(
      networkErrors
        .map(item => item.code)
        .filter(Boolean)
    ),
  ];

  const hasSrvLookupFailure = networkErrors.some(
    item => item.syscall.toLowerCase() === 'querysrv'
  );

  const hasDnsFailure = networkErrors.some(
    item =>
      ['querya', 'queryaaaa', 'querytxt'].includes(
        item.syscall.toLowerCase()
      )
  );

  const hasDnsLookupFailure =
    hasSrvLookupFailure || hasDnsFailure;

  if (
    codes.some(code => ['18', '8000'].includes(code)) ||
    networkErrors.some(
      item => item.codeName === 'AuthenticationFailed'
    )
  ) {
    return 'MongoDB authentication failed. Verify the Atlas database username and password. Credentials were not logged.';
  }

  if (
    hasDnsLookupFailure &&
    codes.includes('ECONNREFUSED')
  ) {
    return 'MongoDB DNS lookup was refused. Check UDP/TCP port 53, DNS resolver, VPN, proxy, firewall, and network connectivity.';
  }

  if (
    hasSrvLookupFailure &&
    ['ENOTFOUND', 'ENODATA', 'ESERVFAIL'].some(
      code => codes.includes(code)
    )
  ) {
    return 'MongoDB Atlas SRV record was not found. Verify the cluster hostname and availability.';
  }

  if (hasDnsLookupFailure) {
    return 'MongoDB DNS lookup failed. Verify the Atlas hostname and DNS connectivity.';
  }

  if (
    codes.includes('ECONNREFUSED') ||
    codes.includes('ETIMEDOUT') ||
    codes.includes('ECONNRESET')
  ) {
    return 'MongoDB hosts could not be reached. Check outbound network access and the Atlas Network Access IP allowlist.';
  }

  if (
    error?.name === 'MongoParseError' ||
    error?.name === 'TypeError'
  ) {
    return 'MongoDB connection string could not be parsed. Verify the Atlas driver URI format.';
  }

  const codeSummary = codes.length
    ? ` (${codes.join(', ')})`
    : '';

  return `MongoDB connection failed${codeSummary}. Verify Atlas availability, credentials, and network access.`;
}

function configureDnsResolvers() {
  const configuredServers =
    process.env.MONGO_DNS_SERVERS?.trim();

  if (!configuredServers) return;

  const servers = configuredServers
    .split(',')
    .map(server => server.trim());

  if (servers.some(server => !isIP(server))) {
    throw new Error(
      'MONGO_DNS_SERVERS must be a comma-separated list of DNS server IP addresses.'
    );
  }

  try {
    dns.setServers(servers);

    console.info(
      `Using process-local DNS resolver override (${servers.length} server${servers.length === 1 ? '' : 's'}).`
    );
  } catch {
    throw new Error(
      'MONGO_DNS_SERVERS could not be applied. Check the DNS server IP addresses.'
    );
  }
}

export function validateMongoUri() {
  let mongoUri = process.env.MONGO_URI?.trim();

  if (
    !mongoUri ||
    mongoUri === 'your_mongodb_connection_string'
  ) {
    throw new Error(
      'MONGO_URI is missing. Configure the MongoDB Atlas connection string in your environment.'
    );
  }

  if (!/^mongodb(?:\+srv)?:\/\//i.test(mongoUri)) {
    throw new Error(
      'MONGO_URI must use mongodb:// or mongodb+srv://.'
    );
  }

  let parsedUri;

  try {
    parsedUri = new URL(mongoUri);
  } catch {
    throw new Error(
      'MONGO_URI is malformed. The URI and credentials were not logged.'
    );
  }

  if (parsedUri.hash) {
    throw new Error(
      'MONGO_URI contains a fragment. Check URL-encoded credentials.'
    );
  }

  if (
    parsedUri.protocol === 'mongodb+srv:' &&
    parsedUri.port
  ) {
    throw new Error(
      'MONGO_URI using mongodb+srv:// must not specify a port.'
    );
  }

  const DEVELOPMENT_DATABASE = 'test';
  const TEST_DATABASE = 'doccare_test';
  const configuredDevelopmentDatabase = process.env.MONGO_DATABASE?.trim();
  const configuredTestDatabase = process.env.MONGO_TEST_DATABASE?.trim();

  if (!/^[a-z\d_-]+$/i.test(DEVELOPMENT_DATABASE)) {
    throw new Error('Development database name is invalid.');
  }
  if (!/^[a-z\d_-]+$/i.test(TEST_DATABASE)) {
    throw new Error('Test database name is invalid.');
  }
  if (DEVELOPMENT_DATABASE === TEST_DATABASE) {
    throw new Error('Development and test database names must be different.');
  }
  if (
    configuredDevelopmentDatabase
    && !/^[a-z\d_-]+$/i.test(configuredDevelopmentDatabase)
  ) {
    throw new Error('MONGO_DATABASE must be a simple database name.');
  }
  if (
    configuredTestDatabase
    && !/^[a-z\d_-]+$/i.test(configuredTestDatabase)
  ) {
    throw new Error('MONGO_TEST_DATABASE must be a simple database name.');
  }
  if (
    configuredDevelopmentDatabase
    && configuredDevelopmentDatabase !== DEVELOPMENT_DATABASE
  ) {
    throw new Error('MONGO_DATABASE must be test in development.');
  }
  if (
    configuredTestDatabase
    && configuredTestDatabase !== TEST_DATABASE
  ) {
    throw new Error('MONGO_TEST_DATABASE must be doccare_test in automated tests.');
  }

  if (process.env.NODE_ENV === 'test') {
    const configuredDatabase = decodeURIComponent(
      parsedUri.pathname.slice(1)
    );

    parsedUri.searchParams.set(
      'authSource',
      configuredDatabase || 'admin'
    );

    parsedUri.pathname = `/${TEST_DATABASE}`;
    mongoUri = parsedUri.toString();
  } else {
    parsedUri.pathname = `/${DEVELOPMENT_DATABASE}`;
    mongoUri = parsedUri.toString();
  }

  return mongoUri;
}

export function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

export function disconnectDatabase() {
  return mongoose.disconnect();
}

export default function connectDatabase() {
  if (isDatabaseConnected()) {
    return Promise.resolve();
  }

  if (connectionAttempt) {
    return connectionAttempt;
  }

  const mongoUri = validateMongoUri();

  configureDnsResolvers();

  connectionAttempt = mongoose
    .connect(mongoUri, CONNECTION_OPTIONS)
    .then(async () => {
      await Promise.all([
        User.init(),
        PatientOtpChallenge.init(),
        PendingPatientSignup.init(),
        DoctorProfile.init(),
        Appointment.init(),
        MedicalRecord.init(),
        Prescription.init(),
        Notification.init(),
        ContactEnquiry.init(),
        AdminAuditLog.init(),
        Department.init(),
        Specialization.init(),
      ]);

      console.info(
        `MongoDB Atlas connection established (database: ${mongoose.connection.name}).`
      );
    })
    .catch(async error => {
      const diagnostic =
        formatMongoConnectionError(error);

      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect().catch(() => {});
      }

      throw new Error(diagnostic, { cause: error });
    })
    .finally(() => {
      connectionAttempt = undefined;
    });

  return connectionAttempt;
}
