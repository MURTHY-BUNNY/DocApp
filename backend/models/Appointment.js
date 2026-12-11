import mongoose from 'mongoose';

const STATUS_ENUM = ['pending', 'confirmed', 'completed', 'cancelled', 'rejected'];
const APPOINTMENT_TYPE_ENUM = ['consultation', 'follow-up', 'emergency'];

const appointmentSchema = new mongoose.Schema({
  patientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  doctorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  appointmentDate: {
    type: Date,
    required: true,
    index: true,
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
  type: {
    type: String,
    enum: APPOINTMENT_TYPE_ENUM,
    required: true,
    default: 'consultation',
  },
  status: {
    type: String,
    enum: STATUS_ENUM,
    required: true,
    default: 'pending',
    index: true,
  },
  reason: {
    type: String,
    trim: true,
    maxlength: 500,
    required: true,
  },
  consultationFee: {
    type: Number,
    min: 0,
  },
  notes: {
    type: String,
    trim: true,
    maxlength: 2000,
  },
  cancelledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  cancelledAt: {
    type: Date,
  },
  cancellationReason: {
    type: String,
    trim: true,
    maxlength: 500,
  },
}, {
  timestamps: true,
  strict: 'throw',
});

appointmentSchema.index({ patientId: 1, appointmentDate: 1 });
appointmentSchema.index({ doctorId: 1, appointmentDate: 1 });
appointmentSchema.index({ patientId: 1, status: 1 });
appointmentSchema.index({ doctorId: 1, status: 1 });

const Appointment = mongoose.models.Appointment
  || mongoose.model('Appointment', appointmentSchema);

export default Appointment;