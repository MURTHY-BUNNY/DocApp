import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMongoUri } from '../config/db.js';

test('development database selection uses MONGO_DATABASE and test database stays separate', () => {
  const previous = {
    mongoUri: process.env.MONGO_URI,
    mongoDatabase: process.env.MONGO_DATABASE,
    mongoTestDatabase: process.env.MONGO_TEST_DATABASE,
    nodeEnv: process.env.NODE_ENV,
  };

  try {
    process.env.MONGO_URI = 'mongodb://localhost:27017/test';
    process.env.MONGO_DATABASE = 'doccare';
    process.env.MONGO_TEST_DATABASE = 'doccare_test';

    process.env.NODE_ENV = 'development';
    assert.equal(new URL(validateMongoUri()).pathname, '/doccare');

    process.env.NODE_ENV = 'test';
    assert.equal(new URL(validateMongoUri()).pathname, '/doccare_test');
  } finally {
    for (const [key, value] of [
      ['MONGO_URI', previous.mongoUri],
      ['MONGO_DATABASE', previous.mongoDatabase],
      ['MONGO_TEST_DATABASE', previous.mongoTestDatabase],
      ['NODE_ENV', previous.nodeEnv],
    ]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('test mode rejects a test database equal to development database', () => {
  const previous = {
    mongoUri: process.env.MONGO_URI,
    mongoDatabase: process.env.MONGO_DATABASE,
    mongoTestDatabase: process.env.MONGO_TEST_DATABASE,
    nodeEnv: process.env.NODE_ENV,
  };

  try {
    process.env.MONGO_URI = 'mongodb://localhost:27017/doccare';
    process.env.MONGO_DATABASE = 'doccare';
    process.env.MONGO_TEST_DATABASE = 'doccare';
    process.env.NODE_ENV = 'test';
    assert.throws(validateMongoUri, /different/);
  } finally {
    for (const [key, value] of [
      ['MONGO_URI', previous.mongoUri],
      ['MONGO_DATABASE', previous.mongoDatabase],
      ['MONGO_TEST_DATABASE', previous.mongoTestDatabase],
      ['NODE_ENV', previous.nodeEnv],
    ]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
