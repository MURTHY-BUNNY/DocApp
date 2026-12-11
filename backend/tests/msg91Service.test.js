import 'dotenv/config';
import assert from 'node:assert/strict';
import axios from 'axios';
import { test } from 'node:test';
import { verifyMsg91AccessToken } from '../services/msg91Service.js';

const VERIFY_ACCESS_TOKEN_URL = 'https://api.msg91.com/api/v5/widget/verifyAccessToken';

async function withMockedPost(mockPost, run) {
  const originalPost = axios.post;
  axios.post = mockPost;
  try {
    await run();
  } finally {
    axios.post = originalPost;
  }
}

test('MSG91 access-token verification follows the documented endpoint and response contract', async () => {
  const previousAuthKey = process.env.MSG91_AUTH_KEY;
  process.env.MSG91_AUTH_KEY = 'test-only-msg91-auth-key';
  try {
    await withMockedPost(async (url, body, options) => {
      assert.equal(url, VERIFY_ACCESS_TOKEN_URL);
      assert.deepEqual(body, { 'access-token': 'test-only-provider-token' });
      assert.equal(options.headers['content-type'], 'application/json');
      assert.equal(typeof options.headers.authkey, 'string');
      assert.equal(options.timeout, 8000);
      return {
        status: 200,
        data: { type: 'success', message: '919999999999' },
      };
    }, async () => {
      assert.equal(
        await verifyMsg91AccessToken('test-only-provider-token'),
        '919999999999',
      );
    });
  } finally {
    if (previousAuthKey === undefined) delete process.env.MSG91_AUTH_KEY;
    else process.env.MSG91_AUTH_KEY = previousAuthKey;
  }
});

test('invalid and already-verified MSG91 access tokens map to safe client errors', async () => {
  const previousAuthKey = process.env.MSG91_AUTH_KEY;
  process.env.MSG91_AUTH_KEY = 'test-only-msg91-auth-key';
  try {
    for (const [data, expectedStatus, expectedCode] of [
      [{ code: 701, type: 'error', message: 'invalid access-token' }, 401, 'OTP_TOKEN_INVALID'],
      [{ code: 702, type: 'error', message: 'access-token already verified' }, 409, 'OTP_TOKEN_REPLAYED'],
    ]) {
      await withMockedPost(async () => ({ status: 200, data }), async () => {
        await assert.rejects(
          verifyMsg91AccessToken('test-only-provider-token'),
          error => error.status === expectedStatus && error.code === expectedCode,
        );
      });
    }
  } finally {
    if (previousAuthKey === undefined) delete process.env.MSG91_AUTH_KEY;
    else process.env.MSG91_AUTH_KEY = previousAuthKey;
  }
});
