import { Router } from 'express';
import {
  getReceipt,
  listTransactions,
  payForBooking,
  topUpWallet,
} from '../controllers/walletController.ts';
import { authorizeRoles, protect } from '../middleware/authMiddleware.ts';

const router = Router();

router.post('/pay', protect, authorizeRoles('Customer'), payForBooking);
router.post('/topup', protect, authorizeRoles('Customer'), topUpWallet);
router.get('/transactions', protect, authorizeRoles('Customer', 'Admin'), listTransactions);
router.get('/receipt/:bookingId', protect, authorizeRoles('Customer', 'Provider', 'Admin'), getReceipt);

export default router;
