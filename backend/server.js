import 'dotenv/config';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import connectDatabase, { disconnectDatabase } from './config/db.js';
import { getJwtConfiguration } from './utils/jwt.js';

let server;
try {
  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port between 1 and 65535.');
  }

  const app = createApp();
  getJwtConfiguration();
  await connectDatabase();
  server = createServer(app);
  await new Promise((resolve, reject) => {
    const onError = error => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port);
  });
  console.info(`DocCare backend listening on port ${port}`);

  const shutdown = signal => {
    console.info(`${signal} received. Closing DocCare backend.`);
    server.close(async error => {
      if (error) console.error(`HTTP server shutdown failed: ${error.message}`);
      try {
        await disconnectDatabase();
      } catch {
        console.error('MongoDB connection could not be closed cleanly.');
      }
      process.exitCode = error ? 1 : 0;
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
} catch (error) {
  if (server?.listening) {
    await new Promise(resolve => server.close(resolve));
  }
  await disconnectDatabase().catch(() => {});
  const message = error?.code === 'EADDRINUSE'
    ? 'The configured backend port is already in use. Stop the other server or choose another PORT.'
    : error?.message || 'An unexpected startup error occurred.';
  console.error(`Backend startup aborted: ${message}`);
  process.exitCode = 1;
}
