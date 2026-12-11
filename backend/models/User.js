import mongoose from 'mongoose';

const STAFF_ROLES = ['doctor', 'receptionist'];
const USER_ROLES = ['admin', 'doctor', 'receptionist', 'patient'];

const userSchema = new mongoose.Schema({
  fullName: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 120,
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 254,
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
    enum: USER_ROLES,
    immutable: true,
  },
  termsAcceptedAt: {
    type: Date,
    required: true,
  },
  approvalStatus: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    required() {
      return STAFF_ROLES.includes(this.role);
    },
    default() {
      return STAFF_ROLES.includes(this.role) ? 'pending' : undefined;
    },
  },
  approvalReviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  approvalReviewedAt: {
    type: Date,
  },
  approvalRejectionReason: {
    type: String,
    trim: true,
    maxlength: 1000,
  },
  accountStatusChangedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  accountStatusChangedAt: {
    type: Date,
  },
  accountStatusReason: {
    type: String,
    trim: true,
    maxlength: 1000,
  },
  accountStatus: {
    type: String,
    enum: ['active', 'suspended'],
    required() {
      return USER_ROLES.includes(this.role);
    },
    default: 'active',
  },
  registrationNumber: {
    type: String,
    trim: true,
    required() {
      return this.role === 'doctor';
    },
  },
  specialization: {
    type: String,
    trim: true,
    required() {
      return this.role === 'doctor';
    },
  },
  specializationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Specialization',
  },
  qualifications: {
    type: String,
    trim: true,
    maxlength: 200,
    required() {
      return this.role === 'doctor';
    },
  },
  experience: {
    type: Number,
    min: 0,
    max: 70,
    required() {
      return this.role === 'doctor';
    },
  },
  employeeId: {
    type: String,
    trim: true,
    required() {
      return this.role === 'receptionist';
    },
  },
  department: {
    type: String,
    trim: true,
    required() {
      return this.role === 'receptionist';
    },
  },
  departmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
  },
  hospitalName: {
    type: String,
    trim: true,
    required() {
      return STAFF_ROLES.includes(this.role);
    },
  },
  shiftTiming: {
    type: String,
    trim: true,
    required() {
      return this.role === 'receptionist';
    },
  },
  dateOfBirth: {
    type: Date,
    required() {
      return this.role === 'patient';
    },
    validate: {
      validator(value) {
        return !value || value < new Date();
      },
      message: 'Date of birth must be in the past.',
    },
  },
  gender: {
    type: String,
    enum: ['Female', 'Male', 'Non-binary', 'Prefer not to say', 'Other'],
    required() {
      return this.role === 'patient';
    },
  },
  authVersion: {
    type: Number,
    default: 0,
    min: 0,
  },
  isInitialAdmin: {
    type: Boolean,
    default: false,
    select: false,
  },
}, {
  timestamps: true,
  strict: 'throw',
  toJSON: {
    transform(_document, returned) {
      delete returned.passwordHash;
      delete returned.isInitialAdmin;
      delete returned.__v;
      return returned;
    },
  },
});

userSchema.index({ email: 1 }, { unique: true, name: 'unique_user_email' });
userSchema.index({ mobile: 1 }, { unique: true, name: 'unique_user_mobile' });
userSchema.index(
  { isInitialAdmin: 1 },
  {
    unique: true,
    partialFilterExpression: { isInitialAdmin: true },
    name: 'unique_initial_admin',
  },
);

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;
