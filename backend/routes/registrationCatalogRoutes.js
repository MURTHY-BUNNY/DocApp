import { Router } from 'express';
import {
  listRegistrationDepartments,
  listRegistrationSpecializations,
} from '../controllers/registrationCatalogController.js';

const router = Router();

router.get('/specializations', listRegistrationSpecializations);
router.get('/departments', listRegistrationDepartments);

export default router;
