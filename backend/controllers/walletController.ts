import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db } from '../config/db.ts';
import { AuthenticatedRequest } from '../middleware/authMiddleware.ts';

export function payForBooking(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const { bookingId, idempotencyKey } = req.body ?? {};

  if (typeof bookingId !== 'string' || !bookingId.trim()) {
    res.status(400).json({ message: 'bookingId is required.' });
    return;
  }
  if (typeof idempotencyKey !== 'string' || idempotencyKey.trim().length < 8) {
    res.status(400).json({ message: 'A valid idempotencyKey (UUID) is required to prevent duplicate charges.' });
    return;
  }

  const cleanKey = idempotencyKey.trim();

  try {
    const result = db.transaction(() => {
      const existingTx = db
        .prepare('SELECT * FROM transactions WHERE idempotencyKey = ?')
        .get(cleanKey) as Record<string, unknown> | undefined;

      if (existingTx) {
        if (existingTx.userId !== req.user!.id || existingTx.bookingId !== bookingId.trim()) {
          throw new Error('IDEMPOTENCY_CONFLICT');
        }
        const currentUser = db
          .prepare('SELECT walletBalance FROM users WHERE id = ?')
          .get(req.user!.id) as { walletBalance: number };
        const booking = db
          .prepare('SELECT * FROM bookings WHERE id = ?')
          .get(bookingId.trim());
        return {
          idempotentReplay: true,
          transaction: existingTx,
          walletBalance: currentUser.walletBalance,
          booking,
        };
      }

      const booking = db
        .prepare('SELECT * FROM bookings WHERE id = ?')
        .get(bookingId.trim()) as Record<string, unknown> | undefined;

      if (!booking) {
        throw new Error('BOOKING_NOT_FOUND');
      }
      if (booking.customerId !== req.user!.id) {
        throw new Error('FORBIDDEN_BOOKING');
      }
      if (booking.status === 'Cancelled') {
        throw new Error('BOOKING_CANCELLED');
      }
      if (booking.paymentStatus === 'paid') {
        throw new Error('ALREADY_PAID');
      }

      const userRow = db
        .prepare('SELECT walletBalance FROM users WHERE id = ?')
        .get(req.user!.id) as { walletBalance: number };

      const amount = Number(booking.amount);
      if (userRow.walletBalance < amount) {
        throw new Error('INSUFFICIENT_FUNDS');
      }

      const newBalance = userRow.walletBalance - amount;
      const now = new Date().toISOString();
      const txId = uuidv4();
      const receiptNumber = `RCP-${String(booking.trackingNumber).replace('SH-', '')}`;

      db.prepare('UPDATE users SET walletBalance = ? WHERE id = ?').run(newBalance, req.user!.id);
      db.prepare(`UPDATE bookings SET paymentStatus = 'paid', updatedAt = ? WHERE id = ?`).run(now, booking.id);
      db.prepare(
        `INSERT INTO transactions (id, idempotencyKey, bookingId, userId, amount, type, status, receiptNumber, createdAt)
         VALUES (?, ?, ?, ?, ?, 'payment', 'completed', ?, ?)`
      ).run(txId, cleanKey, booking.id, req.user!.id, amount, receiptNumber, now);

      db.prepare(
        `INSERT INTO notifications (id, userId, bookingId, message, isRead, createdAt)
         VALUES (?, ?, ?, ?, 0, ?)`
      ).run(
        uuidv4(),
        req.user!.id,
        String(booking.id),
        `Payment of PKR ${amount.toLocaleString()} confirmed for ${booking.trackingNumber}. Receipt ${receiptNumber} is ready.`,
        now
      );

      const createdTx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId);
      const updatedBooking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(booking.id);

      return {
        idempotentReplay: false,
        transaction: createdTx,
        walletBalance: newBalance,
        booking: updatedBooking,
      };
    })();

    res.status(200).json(result);
  } catch (err) {
    const code = err instanceof Error ? err.message : '';
    if (code === 'IDEMPOTENCY_CONFLICT') {
      res.status(409).json({ message: 'Idempotency key has already been used for a different booking.' });
      return;
    }
    if (code === 'BOOKING_NOT_FOUND') {
      res.status(404).json({ message: 'Booking not found.' });
      return;
    }
    if (code === 'FORBIDDEN_BOOKING') {
      res.status(403).json({ message: 'You can only pay for your own bookings.' });
      return;
    }
    if (code === 'BOOKING_CANCELLED') {
      res.status(400).json({ message: 'Cannot pay for a cancelled booking.' });
      return;
    }
    if (code === 'ALREADY_PAID') {
      res.status(400).json({ message: 'This booking has already been paid.' });
      return;
    }
    if (code === 'INSUFFICIENT_FUNDS') {
      res.status(400).json({ message: 'Insufficient wallet balance. Please add funds to your simulated wallet.' });
      return;
    }
    res.status(500).json({ message: 'Payment processing failed.' });
  }
}

export function topUpWallet(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const { amount, idempotencyKey } = req.body ?? {};
  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount) || numericAmount < 100 || numericAmount > 50000) {
    res.status(400).json({ message: 'Top-up amount must be between PKR 100 and PKR 50,000.' });
    return;
  }
  if (typeof idempotencyKey !== 'string' || idempotencyKey.trim().length < 8) {
    res.status(400).json({ message: 'A valid idempotencyKey is required.' });
    return;
  }

  const cleanKey = idempotencyKey.trim();

  const result = db.transaction(() => {
    const existing = db
      .prepare('SELECT * FROM transactions WHERE idempotencyKey = ?')
      .get(cleanKey) as Record<string, unknown> | undefined;

    if (existing) {
      const userRow = db.prepare('SELECT walletBalance FROM users WHERE id = ?').get(req.user!.id) as { walletBalance: number };
      return {
        idempotentReplay: true,
        transaction: existing,
        walletBalance: userRow.walletBalance,
      };
    }

    const userRow = db.prepare('SELECT walletBalance FROM users WHERE id = ?').get(req.user!.id) as { walletBalance: number };
    const newBalance = userRow.walletBalance + numericAmount;
    const now = new Date().toISOString();
    const txId = uuidv4();
    const receiptNumber = `TOP-${Date.now().toString().slice(-6)}-${txId.slice(0, 4).toUpperCase()}`;

    db.prepare('UPDATE users SET walletBalance = ? WHERE id = ?').run(newBalance, req.user!.id);
    db.prepare(
      `INSERT INTO transactions (id, idempotencyKey, bookingId, userId, amount, type, status, receiptNumber, createdAt)
       VALUES (?, ?, NULL, ?, ?, 'topup', 'completed', ?, ?)`
    ).run(txId, cleanKey, req.user!.id, numericAmount, receiptNumber, now);

    const createdTx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId);
    return {
      idempotentReplay: false,
      transaction: createdTx,
      walletBalance: newBalance,
    };
  })();

  res.json(result);
}

export function getReceipt(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const { bookingId } = req.params;
  const booking = db
    .prepare(
      `SELECT b.*, c.name AS customerName, c.email AS customerEmail, c.phone AS customerPhone,
              p.name AS providerName, p.specialty AS providerSpecialty, p.isVerified AS providerVerified
       FROM bookings b
       JOIN users c ON c.id = b.customerId
       LEFT JOIN users p ON p.id = b.providerId
       WHERE b.id = ?`
    )
    .get(bookingId) as Record<string, unknown> | undefined;

  if (!booking) {
    res.status(404).json({ message: 'Booking not found.' });
    return;
  }

  if (
    req.user.role !== 'Admin' &&
    booking.customerId !== req.user.id &&
    booking.providerId !== req.user.id
  ) {
    res.status(403).json({ message: 'You are not authorized to view this receipt.' });
    return;
  }

  const transaction = db
    .prepare(`SELECT * FROM transactions WHERE bookingId = ? AND type = 'payment' LIMIT 1`)
    .get(bookingId);

  const history = db
    .prepare(
      `SELECT id, status, updatedByName, updatedByRole, timestamp, note
       FROM booking_status_history
       WHERE bookingId = ?
       ORDER BY timestamp ASC, rowid ASC`
    )
    .all(bookingId);

  res.json({
    receipt: {
      booking: { ...booking, statusHistory: history },
      transaction: transaction || null,
    },
  });
}

export function listTransactions(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const rows = req.user.role === 'Admin'
    ? db
        .prepare(
          `SELECT t.*, u.name AS userName, b.trackingNumber
           FROM transactions t
           JOIN users u ON u.id = t.userId
           LEFT JOIN bookings b ON b.id = t.bookingId
           ORDER BY t.createdAt DESC LIMIT 100`
        )
        .all()
    : db
        .prepare(
          `SELECT t.*, b.trackingNumber
           FROM transactions t
           LEFT JOIN bookings b ON b.id = t.bookingId
           WHERE t.userId = ?
           ORDER BY t.createdAt DESC LIMIT 50`
        )
        .all(req.user.id);

  res.json({ transactions: rows });
}
