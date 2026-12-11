import mongoose from 'mongoose';

const NOTIFICATION_TYPE_ENUM = ['appointment', 'reminder', 'prescription', 'medical_record', 'system', 'approval'];
const NOTIFICATION_PRIORITY_ENUM = ['low', 'medium', 'high', 'urgent'];

const notificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  type: {
    type: String,
    enum: NOTIFICATION_TYPE_ENUM,
    required: true,
  },
  priority: {
    type: String,
    enum: NOTIFICATION_PRIORITY_ENUM,
    default: 'medium',
  },
  title: {
    type: String,
    trim: true,
    required: true,
    maxlength: 200,
  },
  message: {
    type: String,
    trim: true,
    required: true,
    maxlength: 1000,
  },
  isRead: {
    type: Boolean,
    default: false,
    index: true,
  },
  relatedId: {
    type: mongoose.Schema.Types.ObjectId,
    index: true,
  },
  relatedModel: {
    type: String,
    enum: ['Appointment', 'MedicalRecord', 'Prescription', 'User'],
  },
  actionUrl: {
    type: String,
    trim: true,
    maxlength: 500,
  },
}, {
  timestamps: true,
  strict: 'throw',
});

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, createdAt: -1 });

const Notification = mongoose.models.Notification
  || mongoose.model('Notification', notificationSchema);

export default Notification;