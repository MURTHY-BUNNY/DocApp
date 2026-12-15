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

function availabilityHasNoOverlaps(slots) {
  if (!slots.every(slot => slot.startTime < slot.endTime)) return false;
  const groupedSlots = new Map();
  for (const slot of slots) {
    const daySlots = groupedSlots.get(slot.dayOfWeek) || [];
    daySlots.push(slot);
    groupedSlots.set(slot.dayOfWeek, daySlots);
  }
  return [...groupedSlots.values()].every(daySlots => {
    const sorted = [...daySlots].sort((left, right) => left.startTime.localeCompare(right.startTime));
    return sorted.every((slot, index) => index === 0 || sorted[index - 1].endTime <= slot.startTime);
  });
}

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
  profilePhotoFileId: {
    type: mongoose.Schema.Types.ObjectId,
  },
  profilePhotoMimeType: {
    type: String,
    trim: true,
  },
  profilePhotoSize: {
    type: Number,
    min: 0,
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
      validator: availabilityHasNoOverlaps,
      message: 'Availability slots on the same day cannot overlap.',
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
