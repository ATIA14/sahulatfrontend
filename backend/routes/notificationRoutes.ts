import { Router } from 'express';
import {
  getUnreadCount,
  listNotifications,
  markAllAsRead,
  markAsRead,
} from '../controllers/notificationController.ts';
import { protect } from '../middleware/authMiddleware.ts';

const router = Router();

router.get('/', protect, listNotifications);
router.get('/unread-count', protect, getUnreadCount);
router.patch('/read-all', protect, markAllAsRead);
router.patch('/:id/read', protect, markAsRead);

export default router;
