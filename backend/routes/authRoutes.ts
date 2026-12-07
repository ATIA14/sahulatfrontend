import { Router } from 'express';
import { getAdminBootstrapStatus, getMe, login, register } from '../controllers/authController.ts';
import { protect } from '../middleware/authMiddleware.ts';

const router = Router();

router.get('/admin-bootstrap-status', getAdminBootstrapStatus);
router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);

export default router;
