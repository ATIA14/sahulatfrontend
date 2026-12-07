import { Router } from 'express';
import { getAnalytics } from '../controllers/adminController.ts';
import { authorizeRoles, protect } from '../middleware/authMiddleware.ts';

const router = Router();

router.get('/analytics', protect, authorizeRoles('Admin'), getAnalytics);

export default router;
