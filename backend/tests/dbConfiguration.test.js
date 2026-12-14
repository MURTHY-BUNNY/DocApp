
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  validateMongoUri,
} from '../config/db.js';

test(
  'development selects test and test mode selects doccare_test',
  () => {
    const previous = {
      mongoUri: process.env.MONGO_URI,
      mongoDatabase: process.env.MONGO_DATABASE,
      mongoTestDatabase: process.env.MONGO_TEST_DATABASE,
      nodeEnv: process.env.NODE_ENV,
    };

    try {
      process.env.MONGO_URI = 'mongodb://localhost:27017/anything';
      process.env.MONGO_DATABASE = 'test';
      process.env.MONGO_TEST_DATABASE = 'doccare_test';
      process.env.NODE_ENV = 'development';
      assert.equal(new URL(validateMongoUri()).pathname, '/test');
      process.env.NODE_ENV = 'test';
      assert.equal(new URL(validateMongoUri()).pathname, '/doccare_test');
    } finally {
      for (const [key, value] of [
        ['MONGO_URI', previous.mongoUri],
        ['MONGO_DATABASE', previous.mongoDatabase],
        ['MONGO_TEST_DATABASE', previous.mongoTestDatabase],
        ['NODE_ENV', previous.nodeEnv],
      ]) {
        if (value === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = value;
        }
      }
    }
  }
);

test(
  'test mode rejects incorrect test database configuration',
  () => {
    const previous = {
      mongoUri: process.env.MONGO_URI,
      mongoDatabase: process.env.MONGO_DATABASE,
      mongoTestDatabase: process.env.MONGO_TEST_DATABASE,
      nodeEnv: process.env.NODE_ENV,
    };

    try {
      process.env.MONGO_URI = 'mongodb://localhost:27017/test';
      process.env.MONGO_DATABASE = 'test';
      process.env.MONGO_TEST_DATABASE = 'test';
      process.env.NODE_ENV = 'test';
      assert.throws(validateMongoUri, /doccare_test/);
    } finally {
      for (const [key, value] of [
        ['MONGO_URI', previous.mongoUri],
        ['MONGO_DATABASE', previous.mongoDatabase],
        ['MONGO_TEST_DATABASE', previous.mongoTestDatabase],
        ['NODE_ENV', previous.nodeEnv],
      ]) {
        if (value === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = value;
        }
      }
    }
  }
);

test(
  'development selects test when database variables are not configured',
  () => {
    const previous = {
      mongoUri: process.env.MONGO_URI,
      mongoDatabase: process.env.MONGO_DATABASE,
      mongoTestDatabase: process.env.MONGO_TEST_DATABASE,
      nodeEnv: process.env.NODE_ENV,
    };

    try {
      process.env.MONGO_URI = 'mongodb://localhost:27017/anything';
      delete process.env.MONGO_DATABASE;
      delete process.env.MONGO_TEST_DATABASE;
      process.env.NODE_ENV = 'development';
      assert.equal(new URL(validateMongoUri()).pathname, '/test');
    } finally {
      for (const [key, value] of [
        ['MONGO_URI', previous.mongoUri],
        ['MONGO_DATABASE', previous.mongoDatabase],
        ['MONGO_TEST_DATABASE', previous.mongoTestDatabase],
        ['NODE_ENV', previous.nodeEnv],
      ]) {
        if (value === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = value;
        }
      }
    }
  }
);

test(
  'invalid database names are rejected',
  () => {
    const previous = {
      mongoUri: process.env.MONGO_URI,
      mongoDatabase: process.env.MONGO_DATABASE,
      mongoTestDatabase: process.env.MONGO_TEST_DATABASE,
      nodeEnv: process.env.NODE_ENV,
    };

    try {
      process.env.MONGO_URI = 'mongodb://localhost:27017/test';
      process.env.MONGO_DATABASE = 'invalid database';
      delete process.env.MONGO_TEST_DATABASE;
      process.env.NODE_ENV = 'development';

      assert.throws(validateMongoUri, /simple database name/);
    } finally {
      for (const [key, value] of [
        ['MONGO_URI', previous.mongoUri],
        ['MONGO_DATABASE', previous.mongoDatabase],
        ['MONGO_TEST_DATABASE', previous.mongoTestDatabase],
        ['NODE_ENV', previous.nodeEnv],
      ]) {
        if (value === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = value;
        }
      }
    }
  }
);

test(
  'development and test database configuration cannot be identical',
  () => {
    const previous = {
      mongoUri: process.env.MONGO_URI,
      mongoDatabase: process.env.MONGO_DATABASE,
      mongoTestDatabase: process.env.MONGO_TEST_DATABASE,
      nodeEnv: process.env.NODE_ENV,
    };

    try {
      process.env.MONGO_URI = 'mongodb://localhost:27017/test';
      delete process.env.MONGO_DATABASE;
      process.env.MONGO_TEST_DATABASE = 'test';
      process.env.NODE_ENV = 'test';

      assert.throws(validateMongoUri, /doccare_test/);
    } finally {
      for (const [key, value] of [
        ['MONGO_URI', previous.mongoUri],
        ['MONGO_DATABASE', previous.mongoDatabase],
        ['MONGO_TEST_DATABASE', previous.mongoTestDatabase],
        ['NODE_ENV', previous.nodeEnv],
      ]) {
        if (value === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = value;
        }
      }
    }
  }
);
