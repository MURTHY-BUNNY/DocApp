import mongoose from 'mongoose';

const prescriptionSchema = new mongoose.Schema({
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
  appointmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Appointment',
    index: true,
  },
  medicalRecordId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'MedicalRecord',
    index: true,
  },
  medications: [{
    name: { type: String, required: true, trim: true, maxlength: 200 },
    dosage: { type: String, required: true, trim: true, maxlength: 200 },
    frequency: { type: String, required: true, trim: true, maxlength: 200 },
    duration: { type: String, required: true, trim: true, maxlength: 100 },
    instructions: { type: String, trim: true, maxlength: 1000 },
  }],
  diagnosis: {
    type: String,
    trim: true,
    maxlength: 1000,
  },
  notes: {
    type: String,
    trim: true,
    maxlength: 2000,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
}, {
  timestamps: true,
  strict: 'throw',
});

prescriptionSchema.index({ patientId: 1, createdAt: -1 });
prescriptionSchema.index({ doctorId: 1, createdAt: -1 });

const Prescription = mongoose.models.Prescription
  || mongoose.model('Prescription', prescriptionSchema);

export default Prescription;