import { Router } from 'express';
import ContactEnquiry from '../models/ContactEnquiry.js';
import HttpError from '../utils/HttpError.js';

const router = Router();

router.post('/contact', async (req, res, next) => {
  try {
    const { name, email, mobile, category = 'general', subject, message } = req.body || {};
    if (!name || !email || !subject || !message) {
      throw new HttpError(400, 'Name, email, subject, and message are required.', undefined, 'CONTACT_REQUEST_INVALID');
    }
    const enquiry = await ContactEnquiry.create({ name, email, mobile, category, subject, message });
    res.status(201).json({
      success: true,
      message: 'Your enquiry has been submitted.',
      enquiryId: enquiry.id,
    });
  } catch (error) { next(error); }
});

export default router;
