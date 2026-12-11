import mongoose from 'mongoose';

const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

const availabilitySchema = new mongoose.Schema({
  dayOfWeek: {
    type: String,
    enum: DAYS_OF_WEEK,
    required: true,
  },
  startTime: {
    type: String,
    required: true,
    match: /^([01]\d|2[0-3]):[0-5]\d$/,
  },
  endTime: {
    type: String,
    required: true,
    match: /^([01]\d|2[0-3]):[0-5]\d$/,
  },
}, { _id: false });

const doctorProfileSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    immutable: true,
  },
  consultationFee: {
    type: Number,
    required: true,
    min: 0,
  },
  about: {
    type: String,
    trim: true,
    maxlength: 2000,
  },
  profileImage: {
    type: String,
    trim: true,
    maxlength: 2048,
  },
  languages: {
    type: [String],
    default: [],
    validate: {
      validator: values => values.length <= 20 && values.every(value => value.length <= 50),
      message: 'Languages must contain no more than 20 entries of at most 50 characters each.',
    },
  },
  clinicAddress: {
    type: String,
    trim: true,
    maxlength: 500,
  },
  consultationType: {
    type: String,
    enum: ['in-person', 'online', 'both'],
  },
  availability: {
    type: [availabilitySchema],
    default: [],
    validate: {
      validator: slots => slots.every(slot => slot.startTime < slot.endTime),
      message: 'Availability end times must be later than start times.',
    },
  },
}, {
  timestamps: true,
  strict: 'throw',
});

doctorProfileSchema.index({ userId: 1 }, { unique: true, name: 'unique_doctor_profile_user' });
doctorProfileSchema.index({ consultationFee: 1 });

const DoctorProfile = mongoose.models.DoctorProfile
  || mongoose.model('DoctorProfile', doctorProfileSchema);

export default DoctorProfile;
