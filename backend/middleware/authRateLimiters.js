import rateLimit from 'express-rate-limit';

const testModeDisabled = () => (
  process.env.NODE_ENV === 'test'
  || process.env.npm_lifecycle_event === 'test'
  || process.env.DOCCARE_TEST_RATE_LIMIT_DISABLED === 'true'
);

function testOnlyRateLimit(options) {
  const limiter = rateLimit(options);
  return (req, res, next) => {
    if (testModeDisabled()) return next();
    return limiter(req, res, next);
  };
}

function rateLimitResponse(_req, res) {
  res.status(429).json({
    success: false,
    code: 'RATE_LIMITED',
    message: 'Too many authentication attempts. Please wait and try again.',
  });
}

export const loginRateLimiter = testOnlyRateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: rateLimitResponse,
});

export const signupRateLimiter = testOnlyRateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: rateLimitResponse,
});

export const otpVerificationRateLimiter = testOnlyRateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: rateLimitResponse,
});

export const otpResendRateLimiter = testOnlyRateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 6,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: rateLimitResponse,
});
