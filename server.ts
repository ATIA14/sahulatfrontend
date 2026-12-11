import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import Database from 'better-sqlite3';
import dotenv from 'dotenv';
import express, { NextFunction, Request, Response, Router } from 'express';
import fs from 'fs';
import http from 'http';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const fallbackJwtSecret = crypto.randomBytes(32).toString('hex');

const env = {
  PORT: Number(process.env.PORT || 3001),
  JWT_SECRET: process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0
    ? process.env.JWT_SECRET.trim()
    : fallbackJwtSecret,
  ADMIN_INVITE_CODE: (process.env.ADMIN_INVITE_CODE || '').trim(),
  APP_URL: (process.env.APP_URL || '').trim(),
  NODE_ENV: process.env.NODE_ENV || 'development',
};

const DATA_DIR = path.resolve(process.cwd(), 'backend', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'sahulat.db');

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      passwordHash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('Customer', 'Provider', 'Admin')),
      area TEXT NOT NULL DEFAULT 'Gulberg III',
      phone TEXT NOT NULL DEFAULT '',
      walletBalance REAL NOT NULL DEFAULT 15000,
      isVerified INTEGER NOT NULL DEFAULT 0,
      verificationStatus TEXT NOT NULL DEFAULT 'none' CHECK(verificationStatus IN ('none', 'pending', 'approved', 'rejected')),
      specialty TEXT NOT NULL DEFAULT '',
      experienceYears INTEGER NOT NULL DEFAULT 0,
      documentPath TEXT NOT NULL DEFAULT '',
      documentOriginalName TEXT NOT NULL DEFAULT '',
      rejectionReason TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      basePrice REAL NOT NULL,
      durationMinutes INTEGER NOT NULL,
      imageUrl TEXT NOT NULL DEFAULT '',
      isActive INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY,
      trackingNumber TEXT NOT NULL UNIQUE,
      trackingSeq INTEGER NOT NULL UNIQUE,
      customerId TEXT NOT NULL REFERENCES users(id),
      providerId TEXT REFERENCES users(id),
      serviceId TEXT NOT NULL REFERENCES services(id),
      category TEXT NOT NULL,
      serviceTitle TEXT NOT NULL,
      area TEXT NOT NULL,
      address TEXT NOT NULL,
      scheduledAt TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      amount REAL NOT NULL,
      paymentStatus TEXT NOT NULL DEFAULT 'unpaid' CHECK(paymentStatus IN ('unpaid', 'paid')),
      status TEXT NOT NULL DEFAULT 'Requested' CHECK(status IN ('Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled')),
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS booking_status_history (
      id TEXT PRIMARY KEY,
      bookingId TEXT NOT NULL REFERENCES bookings(id),
      status TEXT NOT NULL,
      updatedBy TEXT NOT NULL REFERENCES users(id),
      updatedByName TEXT NOT NULL,
      updatedByRole TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      idempotencyKey TEXT NOT NULL UNIQUE,
      bookingId TEXT REFERENCES bookings(id),
      userId TEXT NOT NULL REFERENCES users(id),
      amount REAL NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('payment', 'topup')),
      status TEXT NOT NULL DEFAULT 'completed',
      receiptNumber TEXT NOT NULL UNIQUE,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL REFERENCES users(id),
      bookingId TEXT,
      message TEXT NOT NULL,
      isRead INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_bookings_customer ON bookings(customerId);
    CREATE INDEX IF NOT EXISTS idx_bookings_provider ON bookings(providerId);
    CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
    CREATE INDEX IF NOT EXISTS idx_history_booking ON booking_status_history(bookingId);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(userId, isRead);
    CREATE INDEX IF NOT EXISTS idx_transactions_user ON transactions(userId);
  `);

  const countRow = db.prepare('SELECT COUNT(*) as count FROM services').get() as { count: number };
  if (countRow.count === 0) {
    const insertService = db.prepare(`
      INSERT INTO services (id, title, category, description, basePrice, durationMinutes, imageUrl, isActive)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const seedServices = [
      {
        title: 'Circuit Panel & Breaker Diagnostics',
        category: 'Electrical',
        description: 'Full load inspection, breaker replacement, earthing safety check, and voltage stabilization.',
        basePrice: 2200,
        durationMinutes: 90,
        imageUrl: '/src/assets/images/service_electrical_panel_1796621841962.jpg',
      },
      {
        title: 'Inverter AC Tune-Up & Gas Refill',
        category: 'HVAC & Cooling',
        description: 'Indoor/outdoor coil deep wash, pressure testing, drain flush, and R410A refrigerant top-up.',
        basePrice: 3500,
        durationMinutes: 120,
        imageUrl: '/src/assets/images/service_hvac_unit_1796621841927.jpg',
      },
      {
        title: 'Precision Fixture & Leak Repair',
        category: 'Plumbing',
        description: 'Mixer tap installation, concealed pipe leak isolation, pressure valve calibration, and trap sealing.',
        basePrice: 1800,
        durationMinutes: 60,
        imageUrl: '/src/assets/images/service_plumbing_fixtures_1796621842292.jpg',
      },
      {
        title: 'Custom Joinery & Door Alignment',
        category: 'Carpentry',
        description: 'Cabinet hinge realignment, solid-wood lock mortising, sliding track servicing, and surface restoration.',
        basePrice: 2400,
        durationMinutes: 90,
        imageUrl: '/src/assets/images/service_carpentry.jpg',
      },
      {
        title: 'Sanitized Kitchen & Bath Deep Clean',
        category: 'Deep Cleaning',
        description: 'Steam-sanitized tile descaling, grease extraction, grout detailing, and eco-safe surface polish.',
        basePrice: 4200,
        durationMinutes: 180,
        imageUrl: '/src/assets/images/service_deep_cleaning.jpg',
      },
      {
        title: 'Moisture-Guard Interior Touch-Up',
        category: 'Painting',
        description: 'Damp-patch scraping, primer sealing, smooth putty skim coat, and low-VOC matte emulsion finish.',
        basePrice: 3800,
        durationMinutes: 150,
        imageUrl: '/src/assets/images/service_painting.jpg',
      },
    ];

    const insertMany = db.transaction(() => {
      for (const svc of seedServices) {
        insertService.run(
          uuidv4(),
          svc.title,
          svc.category,
          svc.description,
          svc.basePrice,
          svc.durationMinutes,
          svc.imageUrl
        );
      }
    });
    insertMany();
  }

  // Backfill images for existing databases created before image assets were added.
  const backfillImages = db.prepare(
    `UPDATE services SET imageUrl = ? WHERE category = ? AND (imageUrl IS NULL OR TRIM(imageUrl) = '')`
  );
  const imageBackfills: Array<[string, string]> = [
    ['/src/assets/images/service_carpentry.jpg', 'Carpentry'],
    ['/src/assets/images/service_deep_cleaning.jpg', 'Deep Cleaning'],
    ['/src/assets/images/service_painting.jpg', 'Painting'],
  ];
  const runBackfill = db.transaction(() => {
    for (const [imageUrl, category] of imageBackfills) {
      backfillImages.run(imageUrl, category);
    }
  });
  runBackfill();
}

const SERVICE_AREAS = [
  'Gulberg III',
  'DHA Phase 5',
  'Model Town',
  'Johar Town',
  'Bahria Town',
  'Clifton Block 4',
] as const;

type UserRole = 'Customer' | 'Provider' | 'Admin';

interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  area: string;
  phone: string;
  walletBalance: number;
  isVerified: boolean;
  verificationStatus: 'none' | 'pending' | 'approved' | 'rejected';
  specialty: string;
  experienceYears: number;
  documentOriginalName: string;
  rejectionReason: string;
  createdAt: string;
}

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

interface JwtPayload {
  userId: string;
  role: UserRole;
}

function mapUserRow(row: Record<string, unknown>): AuthUser {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: row.role as UserRole,
    area: String(row.area || 'Gulberg III'),
    phone: String(row.phone || ''),
    walletBalance: Number(row.walletBalance ?? 0),
    isVerified: Boolean(row.isVerified),
    verificationStatus: (row.verificationStatus as AuthUser['verificationStatus']) || 'none',
    specialty: String(row.specialty || ''),
    experienceYears: Number(row.experienceYears ?? 0),
    documentOriginalName: String(row.documentOriginalName || ''),
    rejectionReason: String(row.rejectionReason || ''),
    createdAt: String(row.createdAt),
  };
}

function protect(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Authentication required. Missing Bearer token.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ message: 'Authentication required. Empty token.' });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    const row = db
      .prepare(
        `SELECT id, name, email, role, area, phone, walletBalance, isVerified,
                verificationStatus, specialty, experienceYears, documentOriginalName,
                rejectionReason, createdAt
         FROM users WHERE id = ?`
      )
      .get(decoded.userId) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(401).json({ message: 'User account no longer exists.' });
      return;
    }

    req.user = mapUserRow(row);
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired authentication token.' });
  }
}

function authorizeRoles(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ message: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        message: `Access denied. Required role: ${roles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

const UPLOADS_DIR = path.resolve(process.cwd(), 'backend', 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
    cb(null, `doc_${uuidv4()}${safeExt}`);
  },
});

const uploadProviderDoc = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(file.mimetype)) {
      cb(new Error('Only PDF, PNG, JPG, or WEBP verification documents up to 5 MB are allowed.'));
      return;
    }
    cb(null, true);
  },
});

function signToken(userId: string, role: UserRole): string {
  return jwt.sign({ userId, role }, env.JWT_SECRET, { expiresIn: '12h' });
}

function safeCompareSecret(input: string, expected: string): boolean {
  const inputDigest = crypto.createHash('sha256').update(input).digest();
  const expectedDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(inputDigest, expectedDigest);
}

function getAdminBootstrapStatus(_req: Request, res: Response): void {
  const adminRow = db
    .prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'Admin'`)
    .get() as { count: number };

  res.json({
    inviteCodeConfigured: env.ADMIN_INVITE_CODE.length > 0,
    adminClaimed: adminRow.count > 0,
  });
}

function register(req: Request, res: Response): void {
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

function login(req: Request, res: Response): void {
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

function getMe(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }
  res.json({ user: req.user });
}

function getAnalytics(_req: AuthenticatedRequest, res: Response): void {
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

function applyProvider(req: AuthenticatedRequest, res: Response): void {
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

function listVerifiedProviders(_req: Request, res: Response): void {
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

function listProvidersForAdmin(_req: AuthenticatedRequest, res: Response): void {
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

function reviewProvider(req: AuthenticatedRequest, res: Response): void {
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

function getProviderDocument(req: AuthenticatedRequest, res: Response): void {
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

type BookingStatus =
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

function listServices(_req: Request, res: Response): void {
  const services = db
    .prepare('SELECT id, title, category, description, basePrice, durationMinutes, imageUrl FROM services WHERE isActive = 1')
    .all();

  res.json({ services, areas: SERVICE_AREAS });
}

function createBooking(req: AuthenticatedRequest, res: Response): void {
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

function listBookings(req: AuthenticatedRequest, res: Response): void {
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

function getBookingById(req: AuthenticatedRequest, res: Response): void {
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

function updateBookingStatus(req: AuthenticatedRequest, res: Response): void {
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

function payForBooking(req: AuthenticatedRequest, res: Response): void {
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

function topUpWallet(req: AuthenticatedRequest, res: Response): void {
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

function getReceipt(req: AuthenticatedRequest, res: Response): void {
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

function listTransactions(req: AuthenticatedRequest, res: Response): void {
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

function listNotifications(req: AuthenticatedRequest, res: Response): void {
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

function getUnreadCount(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  const unreadRow = db
    .prepare(`SELECT COUNT(*) AS count FROM notifications WHERE userId = ? AND isRead = 0`)
    .get(req.user.id) as { count: number };

  res.json({ unreadCount: unreadRow.count });
}

function markAsRead(req: AuthenticatedRequest, res: Response): void {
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

function markAllAsRead(req: AuthenticatedRequest, res: Response): void {
  if (!req.user) {
    res.status(401).json({ message: 'Authentication required.' });
    return;
  }

  db.prepare(`UPDATE notifications SET isRead = 1 WHERE userId = ? AND isRead = 0`).run(req.user.id);
  res.json({ success: true, unreadCount: 0 });
}

const authRouter = Router();

authRouter.get('/admin-bootstrap-status', getAdminBootstrapStatus);
authRouter.post('/register', register);
authRouter.post('/login', login);
authRouter.get('/me', protect, getMe);



const adminRouter = Router();

adminRouter.get('/analytics', protect, authorizeRoles('Admin'), getAnalytics);



const providerRouter = Router();

providerRouter.get('/verified', listVerifiedProviders);
providerRouter.post(
  '/apply',
  protect,
  authorizeRoles('Provider'),
  uploadProviderDoc.single('document'),
  applyProvider
);
providerRouter.get('/admin/list', protect, authorizeRoles('Admin'), listProvidersForAdmin);
providerRouter.patch('/admin/:id/review', protect, authorizeRoles('Admin'), reviewProvider);
providerRouter.get('/document/:providerId', protect, authorizeRoles('Admin', 'Provider'), getProviderDocument);



const bookingRouter = Router();

bookingRouter.get('/services', listServices);
bookingRouter.post('/', protect, authorizeRoles('Customer', 'Admin'), createBooking);
bookingRouter.get('/', protect, authorizeRoles('Customer', 'Provider', 'Admin'), listBookings);
bookingRouter.get('/:id', protect, authorizeRoles('Customer', 'Provider', 'Admin'), getBookingById);
bookingRouter.patch('/:id/status', protect, authorizeRoles('Customer', 'Provider', 'Admin'), updateBookingStatus);



const walletRouter = Router();

walletRouter.post('/pay', protect, authorizeRoles('Customer'), payForBooking);
walletRouter.post('/topup', protect, authorizeRoles('Customer'), topUpWallet);
walletRouter.get('/transactions', protect, authorizeRoles('Customer', 'Admin'), listTransactions);
walletRouter.get('/receipt/:bookingId', protect, authorizeRoles('Customer', 'Provider', 'Admin'), getReceipt);



const notificationRouter = Router();

notificationRouter.get('/', protect, listNotifications);
notificationRouter.get('/unread-count', protect, getUnreadCount);
notificationRouter.patch('/read-all', protect, markAllAsRead);
notificationRouter.patch('/:id/read', protect, markAsRead);



function runSeed() {
  initDatabase();

  const seedPassword = process.env.SEED_PASSWORD;
  if (!seedPassword || seedPassword.length < 6) {
    console.error('Set SEED_PASSWORD (min 6 characters) in your environment before running "npm run seed".');
    process.exit(1);
  }

  const now = new Date().toISOString();
  const passwordHash = bcrypt.hashSync(seedPassword, 10);

  const upsertUser = db.prepare(`
    INSERT INTO users (
      id, name, email, passwordHash, role, area, phone, walletBalance,
      isVerified, verificationStatus, specialty, experienceYears, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(email) DO NOTHING
  `);

  upsertUser.run(
    uuidv4(),
    'Sahulat Admin',
    'admin@sahulat.local',
    passwordHash,
    'Admin',
    'Gulberg III',
    '+92 300 1000001',
    0,
    1,
    'approved',
    '',
    0,
    now
  );

  upsertUser.run(
    uuidv4(),
    'Zainab Tariq',
    'customer@sahulat.local',
    passwordHash,
    'Customer',
    'DHA Phase 5',
    '+92 300 2000001',
    20000,
    0,
    'none',
    '',
    0,
    now
  );

  upsertUser.run(
    uuidv4(),
    'Bilal Ahmed',
    'provider@sahulat.local',
    passwordHash,
    'Provider',
    'Gulberg III',
    '+92 300 3000001',
    0,
    1,
    'approved',
    'Electrical',
    7,
    now
  );

  console.log('Seed completed for admin@sahulat.local, customer@sahulat.local, and provider@sahulat.local.');
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = new Set<string>([
    `http://localhost:${env.PORT}`,
    `http://127.0.0.1:${env.PORT}`,
  ]);
  if (env.APP_URL) {
    try {
      allowedOrigins.add(new URL(env.APP_URL).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'Sahulat Services Platform' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/providers', providerRouter);
  app.use('/api/bookings', bookingRouter);
  app.use('/api/wallet', walletRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/notifications', notificationRouter);

  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ message: err.message });
      return;
    }
    if (err && err.message && err.message.includes('verification documents')) {
      res.status(400).json({ message: err.message });
      return;
    }
    next(err);
  });

  const server = http.createServer(app);

  if (env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: process.env.DISABLE_HMR === 'true' ? false : { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  let listenPort = env.PORT;
  const maxPort = Math.min(env.PORT + 10, 65535);

  server.once('listening', () => {
    console.log(`Sahulat Services server listening on http://localhost:${listenPort}`);
  });

  const startListening = () => {
    server.listen(listenPort, '0.0.0.0');
  };

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE' && listenPort < maxPort) {
      listenPort += 1;
      console.warn(`Port ${listenPort - 1} is busy, trying ${listenPort}...`);
      setTimeout(startListening, 100);
      return;
    }
    if (err.code === 'EADDRINUSE') {
      console.error(
        `Ports ${env.PORT}-${maxPort} are all in use. Stop an old "npm run dev" process and try again.`
      );
      process.exit(1);
    }
    console.error('Server failed to start:', err);
    process.exit(1);
  });

  startListening();
}


if (process.argv.includes('--seed')) {
  runSeed();
} else {
  initDatabase();
  startServer();
}
