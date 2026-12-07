import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../config/db.ts';
import { env } from '../config/env.ts';

export type UserRole = 'Customer' | 'Provider' | 'Admin';

export interface AuthUser {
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

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

interface JwtPayload {
  userId: string;
  role: UserRole;
}

export function mapUserRow(row: Record<string, unknown>): AuthUser {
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

export function protect(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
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

export function authorizeRoles(...roles: UserRole[]) {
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
