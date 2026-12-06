import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { drivers, profiles } from '../db/schema.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : EPHEMERAL_SECRET;
}

const ADMIN_OWNER_EMAIL = 'amittechapp@gmail.com';

export interface AuthenticatedUser {
  profileId: number;
  uid: string;
  email: string;
  fullName: string;
  role: 'patient' | 'driver' | 'admin';
  driverId?: number;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface TokenPayload {
  profileId: number;
  uid: string;
  role: string;
  exp: number;
}

export function signSessionToken(payload: Omit<TokenPayload, 'exp'>): string {
  const fullPayload: TokenPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  };
  const body = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return `lah_v1.${body}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'lah_v1') return null;
  const [, body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function resolveUserFromToken(token: string): Promise<AuthenticatedUser | null> {
  // 1. Check custom server-signed driver/admin session token
  if (token.startsWith('lah_v1.')) {
    const payload = verifySessionToken(token);
    if (!payload) return null;
    const [profile] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, payload.profileId));
    if (!profile) return null;
    const [driver] = await db
      .select({ id: drivers.id })
      .from(drivers)
      .where(eq(drivers.profileId, profile.id));
    return {
      profileId: profile.id,
      uid: profile.uid,
      email: profile.email,
      fullName: profile.fullName,
      role: profile.role as 'patient' | 'driver' | 'admin',
      driverId: driver?.id,
    };
  }

  // 2. Otherwise verify Firebase Auth ID token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email || `${decoded.uid}@firebase.local`).toLowerCase();
    const isOwnerAdmin = email === ADMIN_OWNER_EMAIL;
    const fullName = decoded.name || email.split('@')[0];

    const [existing] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.uid, decoded.uid));

    let profile = existing;
    if (!profile) {
      const [inserted] = await db
        .insert(profiles)
        .values({
          uid: decoded.uid,
          email,
          fullName,
          role: isOwnerAdmin ? 'admin' : 'patient',
          avatarUrl: decoded.picture || null,
        })
        .onConflictDoUpdate({
          target: profiles.uid,
          set: {
            email,
            fullName,
            updatedAt: new Date(),
          },
        })
        .returning();
      profile = inserted;
    } else if (isOwnerAdmin && profile.role !== 'admin') {
      const [updated] = await db
        .update(profiles)
        .set({ role: 'admin', updatedAt: new Date() })
        .where(eq(profiles.id, profile.id))
        .returning();
      profile = updated;
    }

    const [driver] = await db
      .select({ id: drivers.id })
      .from(drivers)
      .where(eq(drivers.profileId, profile.id));

    return {
      profileId: profile.id,
      uid: profile.uid,
      email: profile.email,
      fullName: profile.fullName,
      role: profile.role as 'patient' | 'driver' | 'admin',
      driverId: driver?.id,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const user = await resolveUserFromToken(token);
  if (!user) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
  req.authUser = user;
  next();
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    const user = await resolveUserFromToken(token);
    if (user) {
      req.authUser = user;
    }
  }
  next();
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required' });
  }
  next();
}

export function requireDriver(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.authUser || !req.authUser.driverId) {
    return res.status(403).json({ error: 'Driver account access required' });
  }
  next();
}
