import mongoose from 'mongoose';

const patientOtpChallengeSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required() { return this.purpose === 'login' || this.purpose === 'staff-login'; },
    index: true,
  },
  pendingSignupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PendingPatientSignup',
    required() { return this.purpose === 'signup'; },
    index: true,
  },
  pendingStaffSignupId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PendingStaffSignup',
    required() { return this.purpose === 'staff-signup'; },
    index: true,
  },
  purpose: {
    type: String,
    enum: ['login', 'signup', 'staff-login', 'staff-signup'],
    default: 'login',
    required: true,
    immutable: true,
  },
  staffRole: {
    type: String,
    enum: ['doctor', 'receptionist'],
    required() { return this.purpose === 'staff-login' || this.purpose === 'staff-signup'; },
    default: undefined,
  },
  challengeHash: { type: String, required: true, unique: true },
  challengeId: { type: String, default: undefined },
  loginAttemptKeyHash: { type: String, default: undefined },
  otpMode: { type: String, enum: ['msg91', 'development-test'], default: 'msg91', required: true },
  expiresAt: { type: Date, required: true },
  status: { type: String, enum: ['pending', 'used'], default: 'pending', required: true },
  verificationAttempts: { type: Number, default: 0, min: 0 },
  resendCount: { type: Number, default: 0, min: 0 },
  initialSendCount: { type: Number, default: 0, min: 0 },
  initialSendAt: { type: Date, default: null },
  lastResentAt: { type: Date, default: null },
  consumedAt: { type: Date, default: null },
}, { timestamps: true, strict: 'throw' });

patientOtpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
patientOtpChallengeSchema.index(
  { loginAttemptKeyHash: 1, purpose: 1, userId: 1 },
  {
    unique: true,
    name: 'login_attempt_pending_unique_v2',
    partialFilterExpression: { status: 'pending', loginAttemptKeyHash: { $exists: true } },
  },
);

const PatientOtpChallenge = mongoose.models.PatientOtpChallenge
  || mongoose.model('PatientOtpChallenge', patientOtpChallengeSchema);
export default PatientOtpChallenge;
