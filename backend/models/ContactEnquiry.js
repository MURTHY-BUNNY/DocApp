import mongoose from 'mongoose';

const ENQUIRY_STATUS_ENUM = ['new', 'in_progress', 'resolved', 'closed'];
const ENQUIRY_CATEGORY_ENUM = ['general', 'appointment', 'billing', 'technical', 'account'];

const contactEnquirySchema = new mongoose.Schema({
  name: {
    type: String,
    trim: true,
    required: true,
    maxlength: 200,
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    required: true,
    maxlength: 254,
  },
  mobile: {
    type: String,
    trim: true,
    maxlength: 20,
  },
  category: {
    type: String,
    enum: ENQUIRY_CATEGORY_ENUM,
    required: true,
  },
  subject: {
    type: String,
    trim: true,
    required: true,
    maxlength: 200,
  },
  message: {
    type: String,
    trim: true,
    required: true,
    maxlength: 3000,
  },
  status: {
    type: String,
    enum: ENQUIRY_STATUS_ENUM,
    required: true,
    default: 'new',
    index: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true,
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  response: {
    type: String,
    trim: true,
    maxlength: 3000,
  },
  respondedAt: {
    type: Date,
  },
}, {
  timestamps: true,
  strict: 'throw',
});

contactEnquirySchema.index({ email: 1, createdAt: -1 });
contactEnquirySchema.index({ status: 1, createdAt: -1 });

const ContactEnquiry = mongoose.models.ContactEnquiry
  || mongoose.model('ContactEnquiry', contactEnquirySchema);

export default ContactEnquiry;