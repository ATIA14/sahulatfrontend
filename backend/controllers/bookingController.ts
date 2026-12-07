import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { db, SERVICE_AREAS } from '../config/db.ts';
import { AuthenticatedRequest } from '../middleware/authMiddleware.ts';

export type BookingStatus =
  | 'Requested'
  | 'Accepted'
  | 'On the way'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

const VALID_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  Requested: ['Accepted', 'Cancelled'],
  Accepted: ['On the way', 'Cancelled'],
  'On the way': ['In Progress', 'Cancelled'],
  'In Progress': ['Completed', 'Cancelled'],
  Completed: [],
  Cancelled: [],
};

function attachHistoryAndNames(bookings: Array<Record<string, unknown>>) {
  if (bookings.length === 0) return [];
  const getHistory = db.prepare(
    `SELECT id, bookingId, status, updatedBy, updatedByName, updatedByRole, timestamp, note
     FROM booking_status_history
     WHERE bookingId = ?
     ORDER BY timestamp ASC, rowid ASC`
  );

  return bookings.map((b) => ({
    ...b,
    statusHistory: getHistory.all(String(b.id)),
  }));
}

export function listServices(_req: Request, res: Response): void {
  const services = db
    .prepare('SELECT id, title, category, description, basePrice, durationMinutes, imageUrl FROM services WHERE isActive = 1')
    .all();

  res.json({ services, areas: SERVICE_AREAS });
}

export function createBooking(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const { serviceId, area, address, scheduledAt, notes, providerId } = req.body ?? {};

  if (typeof serviceId !== 'string' || !serviceId.trim()) {
    res.status(400).json({ message: 'Service selection is required.' });
    return;
  }
  if (typeof area !== 'string' || !SERVICE_AREAS.includes(area as (typeof SERVICE_AREAS)[number])) {
    res.status(400).json({ message: 'Please select a valid service area.' });
    return;
  }
  if (typeof address !== 'string' || address.trim().length < 5) {
    res.status(400).json({ message: 'Please enter a complete street address (at least 5 characters).' });
    return;
  }
  if (typeof scheduledAt !== 'string' || !scheduledAt.trim()) {
    res.status(400).json({ message: 'Please select a preferred date and time.' });
    return;
  }

  const service = db
    .prepare('SELECT id, title, category, basePrice FROM services WHERE id = ? AND isActive = 1')
    .get(serviceId.trim()) as { id: string; title: string; category: string; basePrice: number } | undefined;

  if (!service) {
    res.status(404).json({ message: 'Selected service was not found.' });
    return;
  }

  let verifiedProviderId: string | null = null;
  if (typeof providerId === 'string' && providerId.trim().length > 0) {
    const prov = db
      .prepare(`SELECT id FROM users WHERE id = ? AND role = 'Provider' AND isVerified = 1`)
      .get(providerId.trim()) as { id: string } | undefined;
    if (!prov) {
      res.status(400).json({ message: 'Selected provider is not verified or unavailable.' });
      return;
    }
    verifiedProviderId = prov.id;
  }

  const bookingId = uuidv4();
  const now = new Date().toISOString();
  const safeNotes = typeof notes === 'string' ? notes.trim().slice(0, 400) : '';

  let trackingNumber = '';

  db.transaction(() => {
    const seqRow = db
      .prepare('SELECT COALESCE(MAX(trackingSeq), 0) + 1 AS nextSeq FROM bookings')
      .get() as { nextSeq: number };
    const nextSeq = seqRow.nextSeq;
    trackingNumber = `SH-2026-${String(nextSeq).padStart(4, '0')}`;

    db.prepare(
      `INSERT INTO bookings (
        id, trackingNumber, trackingSeq, customerId, providerId, serviceId,
        category, serviceTitle, area, address, scheduledAt, notes, amount,
        paymentStatus, status, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', 'Requested', ?, ?)`
    ).run(
      bookingId,
      trackingNumber,
      nextSeq,
      req.user!.id,
      verifiedProviderId,
      service.id,
      service.category,
      service.title,
      area,
      address.trim().slice(0, 200),
      scheduledAt.trim().slice(0, 40),
      safeNotes,
      service.basePrice,
      now,
      now
    );

    db.prepare(
      `INSERT INTO booking_status_history (id, bookingId, status, updatedBy, updatedByName, updatedByRole, timestamp, note)
       VALUES (?, ?, 'Requested', ?, ?, ?, ?, ?)`
    ).run(
      uuidv4(),
      bookingId,
      req.user!.id,
      req.user!.name,
      req.user!.role,
      now,
      'Booking request created'
    );

    const insertNotif = db.prepare(
      `INSERT INTO notifications (id, userId, bookingId, message, isRead, createdAt)
       VALUES (?, ?, ?, ?, 0, ?)`
    );

    insertNotif.run(
      uuidv4(),
      req.user!.id,
      bookingId,
      `Booking ${trackingNumber} (${service.title}) created. Complete wallet payment or wait for provider dispatch.`,
      now
    );

    if (verifiedProviderId) {
      insertNotif.run(
        uuidv4(),
        verifiedProviderId,
        bookingId,
        `New booking request ${trackingNumber} in ${area} for ${service.title}.`,
        now
      );
    } else {
      const providers = db
        .prepare(`SELECT id FROM users WHERE role = 'Provider' AND isVerified = 1`)
        .all() as Array<{ id: string }>;
      for (const p of providers) {
        insertNotif.run(
          uuidv4(),
          p.id,
          bookingId,
          `Open job ${trackingNumber} (${service.category}) available in ${area}.`,
          now
        );
      }
    }
  })();

  const created = db
    .prepare(
      `SELECT b.*, c.name AS customerName, c.phone AS customerPhone, p.name AS providerName, p.isVerified AS providerVerified
       FROM bookings b
       JOIN users c ON c.id = b.customerId
       LEFT JOIN users p ON p.id = b.providerId
       WHERE b.id = ?`
    )
    .get(bookingId) as Record<string, unknown>;

  res.status(201).json({
    booking: attachHistoryAndNames([created])[0],
  });
}

export function listBookings(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const { status, category, area, search } = req.query;
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (req.user.role === 'Customer') {
    conditions.push('b.customerId = ?');
    params.push(req.user.id);
  } else if (req.user.role === 'Provider') {
    if (req.user.isVerified) {
      conditions.push(`(b.providerId = ? OR (b.providerId IS NULL AND b.status = 'Requested'))`);
      params.push(req.user.id);
    } else {
      conditions.push('b.providerId = ?');
      params.push(req.user.id);
    }
  }

  if (typeof status === 'string' && status !== 'All' && status.trim()) {
    conditions.push('b.status = ?');
    params.push(status.trim());
  }
  if (typeof category === 'string' && category !== 'All' && category.trim()) {
    conditions.push('b.category = ?');
    params.push(category.trim());
  }
  if (typeof area === 'string' && area !== 'All' && area.trim()) {
    conditions.push('b.area = ?');
    params.push(area.trim());
  }
  if (typeof search === 'string' && search.trim()) {
    const q = `%${search.trim()}%`;
    conditions.push('(b.trackingNumber LIKE ? OR b.serviceTitle LIKE ? OR c.name LIKE ? OR b.area LIKE ?)');
    params.push(q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT b.*, c.name AS customerName, c.phone AS customerPhone, p.name AS providerName, p.isVerified AS providerVerified
       FROM bookings b
       JOIN users c ON c.id = b.customerId
       LEFT JOIN users p ON p.id = b.providerId
       ${whereClause}
       ORDER BY b.createdAt DESC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  res.json({ bookings: attachHistoryAndNames(rows) });
}

export function getBookingById(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const { id } = req.params;
  const row = db
    .prepare(
      `SELECT b.*, c.name AS customerName, c.phone AS customerPhone, p.name AS providerName, p.isVerified AS providerVerified
       FROM bookings b
       JOIN users c ON c.id = b.customerId
       LEFT JOIN users p ON p.id = b.providerId
       WHERE b.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ message: 'Booking not found.' });
    return;
  }

  const isOwner = row.customerId === req.user.id;
  const isAssignedProvider = row.providerId === req.user.id;
  const isVerifiedOpenJob = req.user.role === 'Provider' && req.user.isVerified && row.status === 'Requested' && !row.providerId;

  if (req.user.role !== 'Admin' && !isOwner && !isAssignedProvider && !isVerifiedOpenJob) {
    res.status(403).json({ message: 'You are not authorized to view this booking.' });
    return;
  }

  res.json({ booking: attachHistoryAndNames([row])[0] });
}

export function updateBookingStatus(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  if (req.body && 'statusHistory' in req.body) {
    res.status(400).json({ message: 'statusHistory is immutable and cannot be modified directly.' });
    return;
  }

  const { id } = req.params;
  const { status, note } = req.body ?? {};
  const nextStatus = status as BookingStatus;

  const booking = db
    .prepare('SELECT * FROM bookings WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;

  if (!booking) {
    res.status(404).json({ message: 'Booking not found.' });
    return;
  }

  const currentStatus = booking.status as BookingStatus;
  if (!VALID_TRANSITIONS[currentStatus]?.includes(nextStatus)) {
    res.status(400).json({
      message: `Cannot transition booking from "${currentStatus}" to "${nextStatus}".`,
    });
    return;
  }

  if (req.user.role === 'Customer') {
    if (booking.customerId !== req.user.id) {
      res.status(403).json({ message: 'You can only manage your own bookings.' });
      return;
    }
    if (nextStatus !== 'Cancelled' || !['Requested', 'Accepted'].includes(currentStatus)) {
      res.status(403).json({ message: 'Customers can only cancel Requested or Accepted bookings.' });
      return;
    }
  } else if (req.user.role === 'Provider') {
    if (!req.user.isVerified) {
      res.status(403).json({ message: 'Only Admin-verified providers can accept or update bookings.' });
      return;
    }
    if (nextStatus === 'Accepted' && currentStatus === 'Requested') {
      if (booking.providerId && booking.providerId !== req.user.id) {
        res.status(403).json({ message: 'This booking is assigned to another provider.' });
        return;
      }
    } else if (booking.providerId !== req.user.id) {
      res.status(403).json({ message: 'You can only update bookings assigned to you.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const safeNote = typeof note === 'string' ? note.trim().slice(0, 200) : '';
  const assignedProviderId =
    nextStatus === 'Accepted' && req.user.role === 'Provider'
      ? req.user.id
      : (booking.providerId as string | null);

  db.transaction(() => {
    db.prepare(
      `UPDATE bookings SET status = ?, providerId = ?, updatedAt = ? WHERE id = ?`
    ).run(nextStatus, assignedProviderId, now, id);

    db.prepare(
      `INSERT INTO booking_status_history (id, bookingId, status, updatedBy, updatedByName, updatedByRole, timestamp, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      uuidv4(),
      id,
      nextStatus,
      req.user!.id,
      req.user!.name,
      req.user!.role,
      now,
      safeNote || `Status updated to ${nextStatus}`
    );

    const insertNotif = db.prepare(
      `INSERT INTO notifications (id, userId, bookingId, message, isRead, createdAt)
       VALUES (?, ?, ?, ?, 0, ?)`
    );

    if (booking.customerId !== req.user!.id) {
      insertNotif.run(
        uuidv4(),
        String(booking.customerId),
        id,
        `Booking ${booking.trackingNumber} is now "${nextStatus}" (updated by ${req.user!.name}).`,
        now
      );
    }

    if (assignedProviderId && assignedProviderId !== req.user!.id) {
      insertNotif.run(
        uuidv4(),
        assignedProviderId,
        id,
        `Booking ${booking.trackingNumber} status changed to "${nextStatus}".`,
        now
      );
    }
  })();

  const updated = db
    .prepare(
      `SELECT b.*, c.name AS customerName, c.phone AS customerPhone, p.name AS providerName, p.isVerified AS providerVerified
       FROM bookings b
       JOIN users c ON c.id = b.customerId
       LEFT JOIN users p ON p.id = b.providerId
       WHERE b.id = ?`
    )
    .get(id) as Record<string, unknown>;

  res.json({ booking: attachHistoryAndNames([updated])[0] });
}
