import { Router } from 'express';
import {
  createBooking,
  getBookingById,
  listBookings,
  listServices,
  updateBookingStatus,
} from '../controllers/bookingController.ts';
import { authorizeRoles, protect } from '../middleware/authMiddleware.ts';

const router = Router();

router.get('/services', listServices);
router.post('/', protect, authorizeRoles('Customer', 'Admin'), createBooking);
router.get('/', protect, authorizeRoles('Customer', 'Provider', 'Admin'), listBookings);
router.get('/:id', protect, authorizeRoles('Customer', 'Provider', 'Admin'), getBookingById);
router.patch('/:id/status', protect, authorizeRoles('Customer', 'Provider', 'Admin'), updateBookingStatus);

export default router;
