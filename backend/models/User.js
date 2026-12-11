import mongoose from 'mongoose';

const STAFF_ROLES = ['doctor', 'receptionist'];
const USER_ROLES = ['doctor', 'receptionist', 'patient'];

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
}, {
  timestamps: true,
  strict: 'throw',
  toJSON: {
    transform(_document, returned) {
      delete returned.passwordHash;
      delete returned.__v;
      return returned;
    },
  },
});

userSchema.index({ email: 1 }, { unique: true, name: 'unique_user_email' });
userSchema.index({ mobile: 1 }, { unique: true, name: 'unique_user_mobile' });

const User = mongoose.models.User || mongoose.model('User', userSchema);

export default User;
