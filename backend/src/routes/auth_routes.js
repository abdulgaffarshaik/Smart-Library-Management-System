import express from 'express';
import {
  firebaseAuthSync,
  getActiveSessions,
  getMe,
  getNotifications,
  logoutCurrentSession,
  markNotificationsRead,
  revokeOtherSessions,
  revokeSession,
  updateProfile,
} from '../controllers/auth_controller.js';
import { protect } from '../middleware/auth_middleware.js';

const router = express.Router();

router.post('/firebase', firebaseAuthSync);
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);
router.get('/notifications', protect, getNotifications);
router.patch('/notifications/read', protect, markNotificationsRead);
router.get('/sessions', protect, getActiveSessions);
router.delete('/sessions/:id', protect, revokeSession);
router.post('/sessions/revoke-others', protect, revokeOtherSessions);
router.post('/logout', protect, logoutCurrentSession);

export default router;
