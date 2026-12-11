import 'dotenv/config';
import readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import connectDatabase, { disconnectDatabase } from '../config/db.js';
import User from '../models/User.js';
import { provisionAdmin, seedLegacyMasterData } from '../services/adminProvisioningService.js';

function readSecret(prompt) {
  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    return Promise.reject(new Error('Admin provisioning requires an interactive terminal.'));
  }
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (error, result) => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
      if (error) reject(error);
      else resolve(result);
    };
    const onData = chunk => {
      for (const character of chunk) {
        if (character === '\u0003') {
          finish(new Error('Provisioning cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish(null, value);
          return;
        }
        if (character === '\u0008' || character === '\u007f') {
          value = value.slice(0, -1);
        } else {
          value += character;
        }
      }
    };
    stdout.write(prompt);
    stdin.setEncoding('utf8');
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

async function main() {
  const allowedArgs = new Set(['--allow-additional-admin']);
  const unexpectedArgs = process.argv.slice(2).filter(argument => !allowedArgs.has(argument));
  if (unexpectedArgs.length) throw new Error('Unsupported provisioning option.');
  const allowAdditionalAdmins = process.argv.includes('--allow-additional-admin');

  await connectDatabase();
  if (!allowAdditionalAdmins && await User.exists({ role: 'admin' })) {
    throw new Error('An Admin account already exists. Use --allow-additional-admin to explicitly add another account.');
  }

  const prompts = readline.createInterface({ input: stdin, output: stdout });
  let fullName;
  let email;
  let mobile;
  try {
    fullName = (await prompts.question('Admin display name: ')).trim();
    email = (await prompts.question('Admin email address: ')).trim();
    mobile = (await prompts.question('Admin mobile number: ')).trim();
  } finally {
    prompts.close();
  }
  if (fullName.length < 2 || fullName.length > 120) throw new Error('Admin display name must be between 2 and 120 characters.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error('Enter a valid Admin email address.');
  if (!/^\+?\d{7,15}$/.test(mobile)) throw new Error('Enter a valid Admin mobile number.');

  const password = await readSecret('Admin password (not displayed): ');
  const confirmation = await readSecret('Confirm Admin password (not displayed): ');
  if (password !== confirmation) throw new Error('The passwords did not match.');
  if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z\d]).{8,128}$/.test(password)) {
    throw new Error('Use 8–128 characters with uppercase, lowercase, a number, and a symbol.');
  }

  const admin = await provisionAdmin(
    { fullName, email, mobile, password },
    { allowAdditionalAdmins },
  );
  await seedLegacyMasterData(admin._id);
  stdout.write('Admin account provisioned. Existing registration options are available in the Admin master-data lists.\n');
}

try {
  await main();
} catch (error) {
  const message = error.message === 'Provisioning cancelled.'
    ? 'Admin provisioning cancelled.'
    : `Admin provisioning failed: ${error.message || 'Check local configuration and database connectivity.'}`;
  console.error(`${message} No credentials were printed.`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase().catch(() => {});
}
