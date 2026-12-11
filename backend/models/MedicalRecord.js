import mongoose from 'mongoose';

const RECORD_TYPE_ENUM = ['consultation', 'diagnosis', 'prescription', 'lab_report', 'discharge_summary'];

const medicalRecordSchema = new mongoose.Schema({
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
  recordType: {
    type: String,
    enum: RECORD_TYPE_ENUM,
    required: true,
  },
  title: {
    type: String,
    trim: true,
    required: true,
    maxlength: 200,
  },
  description: {
    type: String,
    trim: true,
    maxlength: 2000,
  },
  diagnosis: {
    type: String,
    trim: true,
    maxlength: 1000,
  },
  treatmentNotes: {
    type: String,
    trim: true,
    maxlength: 3000,
  },
  attachments: [{
    fileName: String,
    fileUrl: String,
    uploadedAt: { type: Date, default: Date.now },
  }],
  isConfidential: {
    type: Boolean,
    default: false,
  },
}, {
  timestamps: true,
  strict: 'throw',
});

medicalRecordSchema.index({ patientId: 1, createdAt: -1 });
medicalRecordSchema.index({ doctorId: 1, createdAt: -1 });
medicalRecordSchema.index({ patientId: 1, recordType: 1 });

const MedicalRecord = mongoose.models.MedicalRecord
  || mongoose.model('MedicalRecord', medicalRecordSchema);

export default MedicalRecord;