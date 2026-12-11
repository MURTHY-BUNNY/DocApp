import mongoose from 'mongoose';

const pendingPatientSignupSchema = new mongoose.Schema({
  fullName: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
  },
  mobile: {
    type: String,
    required: true,
    trim: true,
  },
  passwordHash: {
    type: String,
    required: true,
    select: false,
  },
  dateOfBirth: {
    type: Date,
    required: true,
  },
  gender: {
    type: String,
    required: true,
  },
  termsAcceptedAt: {
    type: Date,
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
}, {
  timestamps: true,
  strict: 'throw',
});

pendingPatientSignupSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const PendingPatientSignup = mongoose.models.PendingPatientSignup
  || mongoose.model('PendingPatientSignup', pendingPatientSignupSchema);

export default PendingPatientSignup;
