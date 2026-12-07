import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { db, SERVICE_AREAS } from '../config/db.ts';
import { env } from '../config/env.ts';
import { AuthenticatedRequest, mapUserRow, UserRole } from '../middleware/authMiddleware.ts';

function signToken(userId: string, role: UserRole): string {
  return jwt.sign({ userId, role }, env.JWT_SECRET, { expiresIn: '12h' });
}

function safeCompareSecret(input: string, expected: string): boolean {
  const inputDigest = crypto.createHash('sha256').update(input).digest();
  const expectedDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(inputDigest, expectedDigest);
}

export function getAdminBootstrapStatus(_req: Request, res: Response): void {
  const adminRow = db
    .prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'Admin'`)
    .get() as { count: number };

  res.json({
    inviteCodeConfigured: env.ADMIN_INVITE_CODE.length > 0,
    adminClaimed: adminRow.count > 0,
  });
}

export function register(req: Request, res: Response): void {
  const { name, email, password, role, area, phone, adminInviteCode } = req.body ?? {};

  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ message: 'Full name must be at least 2 characters.' });
    return;
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ message: 'Please provide a valid email address.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ message: 'Password must be at least 6 characters.' });
    return;
  }

  const allowedRoles: UserRole[] = ['Customer', 'Provider', 'Admin'];
  const selectedRole: UserRole = allowedRoles.includes(role) ? role : 'Customer';
  const normalizedEmail = email.trim().toLowerCase();
  const safeArea = typeof area === 'string' && SERVICE_AREAS.includes(area as (typeof SERVICE_AREAS)[number])
    ? area
    : 'Gulberg III';
  const safePhone = typeof phone === 'string' ? phone.trim().slice(0, 24) : '';

  const existing = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: string } | undefined;

  if (existing) {
    res.status(409).json({ message: 'An account with this email already exists.' });
    return;
  }

  if (selectedRole === 'Admin') {
    if (env.ADMIN_INVITE_CODE.length > 0) {
      if (typeof adminInviteCode !== 'string' || !safeCompareSecret(adminInviteCode.trim(), env.ADMIN_INVITE_CODE)) {
        res.status(403).json({ message: 'Invalid Admin invite code.' });
        return;
      }
    } else {
      const existingAdmin = db
        .prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'Admin'`)
        .get() as { count: number };
      if (existingAdmin.count > 0) {
        res.status(403).json({
          message: 'An Admin account is already claimed. Configure ADMIN_INVITE_CODE in server environment to register additional Admins.',
        });
        return;
      }
    }
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const userId = uuidv4();
  const now = new Date().toISOString();
  const startingBalance = selectedRole === 'Customer' ? 15000 : 0;

  try {
    const createAccount = db.transaction(() => {
      if (selectedRole === 'Admin' && env.ADMIN_INVITE_CODE.length === 0) {
        const countCheck = db
          .prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'Admin'`)
          .get() as { count: number };
        if (countCheck.count > 0) {
          throw new Error('ADMIN_ALREADY_CLAIMED');
        }
      }

      db.prepare(
        `INSERT INTO users (id, name, email, passwordHash, role, area, phone, walletBalance, isVerified, verificationStatus, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        userId,
        name.trim(),
        normalizedEmail,
        passwordHash,
        selectedRole,
        safeArea,
        safePhone,
        startingBalance,
        selectedRole === 'Admin' ? 1 : 0,
        selectedRole === 'Admin' ? 'approved' : 'none',
        now
      );

      db.prepare(
        `INSERT INTO notifications (id, userId, bookingId, message, isRead, createdAt)
         VALUES (?, ?, NULL, ?, 0, ?)`
      ).run(
        uuidv4(),
        userId,
        selectedRole === 'Provider'
          ? 'Welcome to Sahulat. Upload your verification documents to unlock Verified Provider dispatch.'
          : selectedRole === 'Admin'
          ? 'Admin console initialized. Review incoming provider applications and platform analytics.'
          : 'Welcome to Sahulat. Your wallet has been credited with PKR 15,000 for instant bookings.',
        now
      );
    });

    createAccount();
  } catch (err) {
    if (err instanceof Error && err.message === 'ADMIN_ALREADY_CLAIMED') {
      res.status(403).json({ message: 'An Admin account has already been claimed.' });
      return;
    }
    res.status(500).json({ message: 'Failed to create account.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, name, email, role, area, phone, walletBalance, isVerified,
              verificationStatus, specialty, experienceYears, documentOriginalName,
              rejectionReason, createdAt
       FROM users WHERE id = ?`
    )
    .get(userId) as Record<string, unknown>;

  const user = mapUserRow(row);
  const token = signToken(user.id, user.role);

  res.status(201).json({ token, user });
}

export function login(req: Request, res: Response): void {
  const { email, password } = req.body ?? {};

  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ message: 'Email and password are required.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const row = db
    .prepare('SELECT * FROM users WHERE email = ?')
    .get(normalizedEmail) as Record<string, unknown> | undefined;

  if (!row || !bcrypt.compareSync(password, String(row.passwordHash))) {
    res.status(401).json({ message: 'Invalid email or password.' });
    return;
  }

  const user = mapUserRow(row);
  const token = signToken(user.id, user.role);

  res.json({ token, user });
}

export function getMe(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  res.json({ user: req.user });
}
