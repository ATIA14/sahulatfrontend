import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const DATA_DIR = path.resolve(process.cwd(), 'backend', 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'sahulat.db');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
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

export const SERVICE_AREAS = [
  'Gulberg III',
  'DHA Phase 5',
  'Model Town',
  'Johar Town',
  'Bahria Town',
  'Clifton Block 4',
] as const;
