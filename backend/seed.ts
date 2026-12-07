import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { db, initDatabase } from './config/db.ts';

function runSeed() {
  initDatabase();

  const seedPassword = process.env.SEED_PASSWORD;
  if (!seedPassword || seedPassword.length < 6) {
    console.error('Set SEED_PASSWORD (min 6 characters) in your environment before running backend/seed.ts.');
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

runSeed();
