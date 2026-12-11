import mongoose from 'mongoose';

const patientOtpChallengeSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required() {
      return this.purpose === 'login';
    },
    index: true,
  },
  pendingSignupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PendingPatientSignup',
    required() {
      return this.purpose === 'signup';
    },
    index: true,
  },
  purpose: {
    type: String,
    enum: ['login', 'signup'],
    default: 'login',
    required: true,
    immutable: true,
  },
  challengeHash: {
    type: String,
    required: true,
    unique: true,
  },
  otpMode: {
    type: String,
    enum: ['msg91', 'development-test'],
    default: 'msg91',
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  status: {
    type: String,
    enum: ['pending', 'used'],
    default: 'pending',
    required: true,
  },
  verificationAttempts: {
    type: Number,
    default: 0,
    min: 0,
  },
  resendCount: {
    type: Number,
    default: 0,
    min: 0,
  },
  lastResentAt: {
    type: Date,
    default: null,
  },
  consumedAt: {
    type: Date,
    default: null,
  },
}, {
  timestamps: true,
  strict: 'throw',
});

patientOtpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const PatientOtpChallenge = mongoose.models.PatientOtpChallenge
  || mongoose.model('PatientOtpChallenge', patientOtpChallengeSchema);

export default PatientOtpChallenge;
