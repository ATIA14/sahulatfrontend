import { Response } from 'express';
import { db } from '../config/db.ts';
import { AuthenticatedRequest } from '../middleware/authMiddleware.ts';

export function listNotifications(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const notifications = db
    .prepare(
      `SELECT id, userId, bookingId, message, isRead, createdAt
       FROM notifications
       WHERE userId = ?
       ORDER BY createdAt DESC
       LIMIT 40`
    )
    .all(req.user.id) as Array<Record<string, unknown>>;

  const unreadRow = db
    .prepare(`SELECT COUNT(*) AS count FROM notifications WHERE userId = ? AND isRead = 0`)
    .get(req.user.id) as { count: number };

  res.json({
    notifications: notifications.map((n) => ({
      ...n,
      isRead: Boolean(n.isRead),
    })),
    unreadCount: unreadRow.count,
  });
}

export function getUnreadCount(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const unreadRow = db
    .prepare(`SELECT COUNT(*) AS count FROM notifications WHERE userId = ? AND isRead = 0`)
    .get(req.user.id) as { count: number };

  res.json({ unreadCount: unreadRow.count });
}

export function markAsRead(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const { id } = req.params;
  const info = db
    .prepare(`UPDATE notifications SET isRead = 1 WHERE id = ? AND userId = ?`)
    .run(id, req.user.id);

  if (info.changes === 0) {
    res.status(404).json({ message: 'Notification not found.' });
    return;
  }

  const unreadRow = db
    .prepare(`SELECT COUNT(*) AS count FROM notifications WHERE userId = ? AND isRead = 0`)
    .get(req.user.id) as { count: number };

  res.json({ success: true, unreadCount: unreadRow.count });
}

export function markAllAsRead(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  db.prepare(`UPDATE notifications SET isRead = 1 WHERE userId = ? AND isRead = 0`).run(req.user.id);
  res.json({ success: true, unreadCount: 0 });
}
