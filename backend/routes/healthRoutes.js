import { Router } from 'express';
import { isDatabaseConnected } from '../config/db.js';

const router = Router();

router.get('/', (req, res) => {
  const connected = isDatabaseConnected();
  res.status(connected ? 200 : 503).json({
    success: connected,
    message: connected ? 'DocCare backend is running' : 'DocCare backend is unhealthy',
    database: connected ? 'connected' : 'disconnected',
  });
});

export default router;
