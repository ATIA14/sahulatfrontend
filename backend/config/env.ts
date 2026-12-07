import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

const fallbackJwtSecret = crypto.randomBytes(32).toString('hex');

export const env = {
  PORT: Number(process.env.PORT || 3001),
  JWT_SECRET: process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length > 0
    ? process.env.JWT_SECRET.trim()
    : fallbackJwtSecret,
  ADMIN_INVITE_CODE: (process.env.ADMIN_INVITE_CODE || '').trim(),
  APP_URL: (process.env.APP_URL || '').trim(),
  NODE_ENV: process.env.NODE_ENV || 'development',
};
