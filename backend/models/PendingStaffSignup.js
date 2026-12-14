import mongoose from 'mongoose';

const pendingStaffSignupSchema = new mongoose.Schema({
  fullName: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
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
  role: {
    type: String,
    required: true,
    enum: ['doctor', 'receptionist'],
  },
  registrationNumber: {
    type: String,
    trim: true,
    required() { return this.role === 'doctor'; },
  },
  specialization: {
    type: String,
    trim: true,
    required() { return this.role === 'doctor'; },
  },
  specializationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Specialization',
  },
  qualifications: {
    type: String,
    trim: true,
  },
  experience: {
    type: Number,
  },
  employeeId: {
    type: String,
    trim: true,
    required() { return this.role === 'receptionist'; },
  },
  department: {
    type: String,
    trim: true,
    required() { return this.role === 'receptionist'; },
  },
  departmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
  },
  hospitalName: {
    type: String,
    required: true,
    trim: true,
  },
  shiftTiming: {
    type: String,
    trim: true,
  },
  termsAcceptedAt: {
    type: Date,
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
}, { timestamps: true, strict: 'throw' });

pendingStaffSignupSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const PendingStaffSignup = mongoose.models.PendingStaffSignup
  || mongoose.model('PendingStaffSignup', pendingStaffSignupSchema);
export default PendingStaffSignup;
