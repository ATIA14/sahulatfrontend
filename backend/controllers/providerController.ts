import { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { db, SERVICE_AREAS } from '../config/db.ts';
import { AuthenticatedRequest, mapUserRow } from '../middleware/authMiddleware.ts';
import { UPLOADS_DIR } from '../middleware/uploadMiddleware.ts';

export function applyProvider(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const { specialty, experienceYears, area, phone } = req.body ?? {};
  const file = req.file;

  if (!file) {
    res.status(400).json({ message: 'Please upload a verification document (CNIC, trade license, or certificate).' });
    return;
  }

  if (typeof specialty !== 'string' || specialty.trim().length < 2) {
    res.status(400).json({ message: 'Please specify your primary service specialty.' });
    return;
  }

  const expNum = Math.max(0, Math.min(60, Number(experienceYears) || 0));
  const safeArea = typeof area === 'string' && SERVICE_AREAS.includes(area as (typeof SERVICE_AREAS)[number])
    ? area
    : req.user.area;
  const safePhone = typeof phone === 'string' && phone.trim().length > 0
    ? phone.trim().slice(0, 24)
    : req.user.phone;

  const now = new Date().toISOString();

  const applyTx = db.transaction(() => {
    db.prepare(
      `UPDATE users
       SET specialty = ?, experienceYears = ?, area = ?, phone = ?,
           documentPath = ?, documentOriginalName = ?,
           verificationStatus = 'pending', isVerified = 0, rejectionReason = ''
       WHERE id = ?`
    ).run(
      specialty.trim(),
      expNum,
      safeArea,
      safePhone,
      file.filename,
      file.originalname.slice(0, 120),
      req.user!.id
    );

    const admins = db.prepare(`SELECT id FROM users WHERE role = 'Admin'`).all() as Array<{ id: string }>;
    const insertNotif = db.prepare(
      `INSERT INTO notifications (id, userId, bookingId, message, isRead, createdAt)
       VALUES (?, ?, NULL, ?, 0, ?)`
    );
    for (const admin of admins) {
      insertNotif.run(
        uuidv4(),
        admin.id,
        `New provider verification submitted by ${req.user!.name} (${specialty.trim()}).`,
        now
      );
    }
  });

  applyTx();

  const updated = db
    .prepare(
      `SELECT id, name, email, role, area, phone, walletBalance, isVerified,
              verificationStatus, specialty, experienceYears, documentOriginalName,
              rejectionReason, createdAt
       FROM users WHERE id = ?`
    )
    .get(req.user.id) as Record<string, unknown>;

  res.json({
    message: 'Verification documents submitted for Admin review.',
    user: mapUserRow(updated),
  });
}

export function listVerifiedProviders(_req: Request, res: Response): void {
  const rows = db
    .prepare(
      `SELECT id, name, area, specialty, experienceYears, isVerified, verificationStatus, createdAt
       FROM users
       WHERE role = 'Provider' AND isVerified = 1 AND verificationStatus = 'approved'
       ORDER BY experienceYears DESC, name ASC`
    )
    .all();

  res.json({ providers: rows });
}

export function listProvidersForAdmin(_req: AuthenticatedRequest, res: Response): void {
  const rows = db
    .prepare(
      `SELECT id, name, email, area, phone, isVerified, verificationStatus,
              specialty, experienceYears, documentOriginalName, rejectionReason, createdAt
       FROM users
       WHERE role = 'Provider'
       ORDER BY CASE verificationStatus
         WHEN 'pending' THEN 1
         WHEN 'approved' THEN 2
         WHEN 'rejected' THEN 3
         ELSE 4 END, createdAt DESC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    providers: rows.map((r) => ({
      ...mapUserRow({ ...r, role: 'Provider', walletBalance: 0 }),
      hasDocument: Boolean(r.documentOriginalName),
    })),
  });
}

export function reviewProvider(req: AuthenticatedRequest, res: Response): void {
  const { id } = req.params;
  const { decision, reason } = req.body ?? {};

  if (decision !== 'approved' && decision !== 'rejected') {
    res.status(400).json({ message: 'Decision must be either "approved" or "rejected".' });
    return;
  }

  const provider = db
    .prepare(`SELECT id, name, role FROM users WHERE id = ? AND role = 'Provider'`)
    .get(id) as { id: string; name: string; role: string } | undefined;

  if (!provider) {
    res.status(404).json({ message: 'Provider account not found.' });
    return;
  }

  const isVerified = decision === 'approved' ? 1 : 0;
  const rejectionReason = decision === 'rejected' && typeof reason === 'string'
    ? reason.trim().slice(0, 240)
    : '';
  const now = new Date().toISOString();

  db.transaction(() => {
    db.prepare(
      `UPDATE users SET isVerified = ?, verificationStatus = ?, rejectionReason = ? WHERE id = ?`
    ).run(isVerified, decision, rejectionReason, id);

    db.prepare(
      `INSERT INTO notifications (id, userId, bookingId, message, isRead, createdAt)
       VALUES (?, ?, NULL, ?, 0, ?)`
    ).run(
      uuidv4(),
      id,
      decision === 'approved'
        ? 'Congratulations! Your Sahulat Provider verification was approved. You now carry a Verified badge and can accept jobs.'
        : `Your provider verification was not approved.${rejectionReason ? ` Reason: ${rejectionReason}` : ''}`,
      now
    );
  })();

  res.json({
    message: decision === 'approved' ? 'Provider verified and approved.' : 'Provider application rejected.',
  });
}

export function getProviderDocument(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const { providerId } = req.params;
  if (req.user.role !== 'Admin' && req.user.id !== providerId) {
    res.status(403).json({ message: 'You are not authorized to view this verification document.' });
    return;
  }

  const row = db
    .prepare(`SELECT documentPath, documentOriginalName FROM users WHERE id = ? AND role = 'Provider'`)
    .get(providerId) as { documentPath: string; documentOriginalName: string } | undefined;

  if (!row || !row.documentPath) {
    res.status(404).json({ message: 'No verification document found for this provider.' });
    return;
  }

  const resolvedPath = path.resolve(UPLOADS_DIR, path.basename(row.documentPath));
  if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ message: 'Document file is unavailable.' });
    return;
  }

  res.sendFile(resolvedPath);
}
