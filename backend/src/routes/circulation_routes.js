import express from 'express';
import {
  getBorrowingHistory,
  getDueAlerts,
  issueBook,
  returnBook,
} from '../controllers/circulation_controller.js';
import { protect, requireRole } from '../middleware/auth_middleware.js';

const router = express.Router();

router.use(protect);

router.get('/history', getBorrowingHistory);
router.get('/due-alerts', getDueAlerts);
router.post('/issue', requireRole('admin', 'librarian'), issueBook);
router.post('/return', requireRole('admin', 'librarian'), returnBook);

export default router;
