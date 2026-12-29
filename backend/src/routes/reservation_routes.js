import express from 'express';
import {
  cancelReservation,
  createReservation,
  getRenewalRequests,
  getReservations,
  requestRenewal,
  reviewRenewal,
} from '../controllers/reservation_controller.js';
import { protect, requireRole } from '../middleware/auth_middleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getReservations);
router.post('/', createReservation);
router.delete('/:id', cancelReservation);

router.get('/renewals', getRenewalRequests);
router.post('/renewals', requestRenewal);
router.patch('/renewals/:id', requireRole('admin', 'librarian'), reviewRenewal);

export default router;
