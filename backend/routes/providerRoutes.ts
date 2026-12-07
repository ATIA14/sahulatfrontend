import { Router } from 'express';
import {
  applyProvider,
  getProviderDocument,
  listProvidersForAdmin,
  listVerifiedProviders,
  reviewProvider,
} from '../controllers/providerController.ts';
import { authorizeRoles, protect } from '../middleware/authMiddleware.ts';
import { uploadProviderDoc } from '../middleware/uploadMiddleware.ts';

const router = Router();

router.get('/verified', listVerifiedProviders);
router.post(
  '/apply',
  protect,
  authorizeRoles('Provider'),
  uploadProviderDoc.single('document'),
  applyProvider
);
router.get('/admin/list', protect, authorizeRoles('Admin'), listProvidersForAdmin);
router.patch('/admin/:id/review', protect, authorizeRoles('Admin'), reviewProvider);
router.get('/document/:providerId', protect, authorizeRoles('Admin', 'Provider'), getProviderDocument);

export default router;
