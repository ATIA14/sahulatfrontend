import { Response } from 'express';
import { db } from '../config/db.ts';
import { AuthenticatedRequest } from '../middleware/authMiddleware.ts';

export function getAnalytics(_req: AuthenticatedRequest, res: Response): void {
  const totals = db
    .prepare(
      `SELECT
        COUNT(*) AS totalBookings,
        SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completedBookings,
        SUM(CASE WHEN status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelledBookings,
        SUM(CASE WHEN status NOT IN ('Completed', 'Cancelled') THEN 1 ELSE 0 END) AS activeBookings,
        COALESCE(SUM(CASE WHEN paymentStatus = 'paid' THEN amount ELSE 0 END), 0) AS paidRevenue,
        COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN amount ELSE 0 END), 0) AS projectedRevenue
       FROM bookings`
    )
    .get() as Record<string, number>;

  const byStatus = db
    .prepare(
      `SELECT status, COUNT(*) AS count
       FROM bookings
       GROUP BY status
       ORDER BY count DESC`
    )
    .all();

  const byCategory = db
    .prepare(
      `SELECT category, COUNT(*) AS count, COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN amount ELSE 0 END), 0) AS revenue
       FROM bookings
       GROUP BY category
       ORDER BY count DESC`
    )
    .all();

  const byArea = db
    .prepare(
      `SELECT area, COUNT(*) AS count, COALESCE(SUM(CASE WHEN status != 'Cancelled' THEN amount ELSE 0 END), 0) AS revenue
       FROM bookings
       GROUP BY area
       ORDER BY count DESC`
    )
    .all();

  const providerStats = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN verificationStatus = 'approved' THEN 1 ELSE 0 END) AS verified,
        SUM(CASE WHEN verificationStatus = 'pending' THEN 1 ELSE 0 END) AS pending,
        SUM(CASE WHEN verificationStatus = 'rejected' THEN 1 ELSE 0 END) AS rejected
       FROM users WHERE role = 'Provider'`
    )
    .get();

  const customerCount = (db.prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'Customer'`).get() as { count: number }).count;

  res.json({
    analytics: {
      totals: {
        totalBookings: Number(totals.totalBookings ?? 0),
        completedBookings: Number(totals.completedBookings ?? 0),
        cancelledBookings: Number(totals.cancelledBookings ?? 0),
        activeBookings: Number(totals.activeBookings ?? 0),
        paidRevenue: Number(totals.paidRevenue ?? 0),
        projectedRevenue: Number(totals.projectedRevenue ?? 0),
        customerCount,
      },
      byStatus,
      byCategory,
      byArea,
      providerStats,
    },
  });
}
