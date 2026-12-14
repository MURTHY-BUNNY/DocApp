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
  if (hasConnectedBefore) console.info('MongoDB connection restored.');
  hasConnectedBefore = true;
});

mongoose.connection.on('disconnected', () => {
  if (hasConnectedBefore) console.error('MongoDB disconnected. API requests will be rejected until the database reconnects.');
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
    if (!current || typeof current !== 'object' || visited.has(current)) continue;
    visited.add(current);

    if (current.code || current.syscall) {
      found.push({
        code: typeof current.code === 'string' || typeof current.code === 'number' ? String(current.code) : '',
        syscall: typeof current.syscall === 'string' ? current.syscall : '',
        name: typeof current.name === 'string' ? current.name : '',
        codeName: typeof current.codeName === 'string' ? current.codeName : '',
      });
    }

    for (const key of ['cause', 'reason', 'error', 'errors']) {
      const nested = current[key];
      if (Array.isArray(nested)) queue.push(...nested);
      else if (nested && typeof nested === 'object') queue.push(nested);
    }
    if (current.servers instanceof Map) queue.push(...current.servers.values());
  }

  return found;
}

export function formatMongoConnectionError(error) {
  const networkErrors = collectNetworkErrors(error);
  const codes = [...new Set(networkErrors.map(item => item.code).filter(Boolean))];
  const hasSrvLookupFailure = networkErrors.some(item => item.syscall.toLowerCase() === 'querysrv');
  const hasDnsFailure = networkErrors.some(item => ['querya', 'queryaaaa', 'querytxt'].includes(item.syscall.toLowerCase()));
  const hasDnsLookupFailure = hasSrvLookupFailure || hasDnsFailure;

  if (codes.some(code => ['18', '8000'].includes(code)) || networkErrors.some(item => item.codeName === 'AuthenticationFailed')) {
    return 'MongoDB authentication failed. Verify the Atlas database username and password, and URL-encode special characters in the password. Credentials were not logged.';
  }

  if (hasDnsLookupFailure && codes.includes('ECONNREFUSED')) {
    return 'MongoDB DNS lookup was refused before any Atlas database host could be reached (ECONNREFUSED). Check the configured Node DNS resolver, VPN/proxy, firewall, and whether DNS queries over UDP/TCP port 53 are permitted. A process-local MONGO_DNS_SERVERS override can be used if the OS resolver is unavailable.';
  }

  if (hasSrvLookupFailure && ['ENOTFOUND', 'ENODATA', 'ESERVFAIL'].some(code => codes.includes(code))) {
    return 'MongoDB Atlas SRV record was not found. Verify the cluster hostname from Atlas → Database → Connect → Drivers → Node.js, and confirm the cluster is available.';
  }

  if (hasDnsLookupFailure) {
    return 'MongoDB DNS lookup failed before any Atlas database host could be reached. Verify the Atlas cluster hostname and DNS resolver/network connectivity. The connection URI and credentials were not logged.';
  }

  if (codes.includes('ECONNREFUSED') || codes.includes('ETIMEDOUT') || codes.includes('ECONNRESET')) {
    return 'MongoDB hosts could not be reached. Check outbound network access, VPN/firewall rules, and the Atlas Network Access IP allowlist.';
  }

  if (error?.name === 'MongoParseError' || error?.name === 'TypeError') {
    return 'MongoDB connection string could not be parsed. Obtain a fresh URI from Atlas → Database → Connect → Drivers → Node.js, and URL-encode special characters in credentials. The URI and credentials were not logged.';
  }

  const codeSummary = codes.length ? ` (${codes.join(', ')})` : '';
  return `MongoDB connection failed${codeSummary}. Verify the Atlas cluster is available, credentials are valid, the URI came from Atlas → Database → Connect → Drivers → Node.js, and the current IP is allowed in Atlas Network Access. The URI and credentials were not logged.`;
}

function configureDnsResolvers() {
  const configuredServers = process.env.MONGO_DNS_SERVERS?.trim();
  if (!configuredServers) return;

  const servers = configuredServers.split(',').map(server => server.trim());
  if (servers.some(server => !isIP(server))) {
    throw new Error('MONGO_DNS_SERVERS must be a comma-separated list of DNS server IP addresses.');
  }

  try {
    dns.setServers(servers);
    console.info(`Using process-local DNS resolver override (${servers.length} server${servers.length === 1 ? '' : 's'}).`);
  } catch {
    throw new Error('MONGO_DNS_SERVERS could not be applied. Check that it contains valid DNS server IP addresses.');
  }
}

export function validateMongoUri() {
  let mongoUri = process.env.MONGO_URI?.trim();
  if (!mongoUri || mongoUri === 'your_mongodb_connection_string') {
    throw new Error('MONGO_URI is missing. Obtain a connection string from MongoDB Atlas → Database → Connect → Drivers → Node.js and set it in backend/.env.');
  }
  if (!/^mongodb(?:\+srv)?:\/\//i.test(mongoUri)) {
    throw new Error('MONGO_URI must use mongodb:// or mongodb+srv://. Obtain a fresh URI from MongoDB Atlas → Database → Connect → Drivers → Node.js.');
  }

  let parsedUri;
  try {
    parsedUri = new URL(mongoUri);
  } catch {
    throw new Error('MONGO_URI is malformed. Obtain a fresh URI from MongoDB Atlas → Database → Connect → Drivers → Node.js. The URI was not logged.');
  }

  if (parsedUri.hash) {
    throw new Error('MONGO_URI contains a fragment. URL-encode special characters in the database password and check the Atlas driver URI format.');
  }

  if (parsedUri.protocol === 'mongodb+srv:' && parsedUri.port) {
    throw new Error('MONGO_URI uses mongodb+srv:// and must not specify a port. Copy the Atlas driver URI without adding a port.');
  }

  if (process.env.NODE_ENV === 'test') {
    const testDatabase = process.env.MONGO_TEST_DATABASE?.trim() || 'doccare_test';
    if (!/^[a-z\d_-]+$/i.test(testDatabase)) {
      throw new Error('MONGO_TEST_DATABASE must be a simple database name.');
    }
    const developmentDatabase = process.env.MONGO_DATABASE?.trim();
    if (developmentDatabase && testDatabase === developmentDatabase) {
      throw new Error('MONGO_TEST_DATABASE must be different from MONGO_DATABASE.');
    }
    const configuredDatabase = decodeURIComponent(parsedUri.pathname.slice(1));
    if (developmentDatabase && testDatabase === configuredDatabase) {
      throw new Error('Test database selection must not use the development database.');
    }
    parsedUri.searchParams.set('authSource', configuredDatabase || 'admin');
    parsedUri.pathname = `/${testDatabase}`;
    mongoUri = parsedUri.toString();
  } else {
    const developmentDatabase = process.env.MONGO_DATABASE?.trim();
    if (developmentDatabase) {
      if (!/^[a-z\d_-]+$/i.test(developmentDatabase)) {
        throw new Error('MONGO_DATABASE must be a simple database name.');
      }
      parsedUri.pathname = `/${developmentDatabase}`;
      mongoUri = parsedUri.toString();
    }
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
  if (isDatabaseConnected()) return Promise.resolve();
  if (connectionAttempt) return connectionAttempt;

  const mongoUri = validateMongoUri();
  configureDnsResolvers();
  connectionAttempt = mongoose.connect(mongoUri, CONNECTION_OPTIONS)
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
      console.info(`MongoDB Atlas connection established (database: ${mongoose.connection.name}).`);
    })
    .catch(async error => {
      const diagnostic = formatMongoConnectionError(error);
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
