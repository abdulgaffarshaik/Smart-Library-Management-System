import express from 'express';
import {
  deleteUser,
  getAdminUsers,
  getLibrarySettings,
  updateLibrarySettings,
  updateUserRole,
  updateUserStatus,
} from '../controllers/admin_controller.js';
import { protect, requireRole } from '../middleware/auth_middleware.js';

const router = express.Router();

router.use(protect, requireRole('admin'));

router.get('/users', getAdminUsers);
router.patch('/users/:id/role', updateUserRole);
router.patch('/users/:id/status', updateUserStatus);
router.delete('/users/:id', deleteUser);
router.get('/settings', getLibrarySettings);
router.put('/settings', updateLibrarySettings);

export default router;
