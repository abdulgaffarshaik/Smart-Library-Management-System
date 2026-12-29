import express from 'express';
import {
  createRazorpayOrder,
  getFines,
  verifyRazorpayPayment,
  waiveFine,
} from '../controllers/fines_controller.js';
import { protect, requireRole } from '../middleware/auth_middleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getFines);
router.post('/:id/razorpay-order', createRazorpayOrder);
router.post('/:id/razorpay-verify', verifyRazorpayPayment);
router.patch('/:id/waive', requireRole('admin', 'librarian'), waiveFine);

export default router;
