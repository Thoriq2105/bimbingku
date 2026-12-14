import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { SignJWT, jwtVerify } from 'jose';
import { queryOne } from './db.js';

export type UserRole = 'admin' | 'guru_bk' | 'wali_kelas' | 'kepala_sekolah' | 'siswa';

export interface AuthProfile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  nip_nis: string | null;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

const COOKIE_NAME = 'bimbingku_session';

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || process.env.DATABASE_URL || 'bimbingku-dev-secret-change-in-production';
  return new TextEncoder().encode(secret);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, expectedHex] = (storedHash || '').split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export async function signSessionToken(user: { id: string; role: UserRole }): Promise<string> {
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(getJwtSecret());
}

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = decodeURIComponent(part.slice(idx + 1).trim());
      out[key] = val;
    }
  });
  return out;
}

export function setAuthCookie(res: VercelResponse, token: string): void {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${7 * 24 * 60 * 60}`,
  ];
  if (isProd) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearAuthCookie(res: VercelResponse): void {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isProd) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export async function getSessionProfile(req: VercelRequest): Promise<AuthProfile | null> {
  const cookies = parseCookieHeader(req.headers.cookie);
  const authHeader = req.headers.authorization;
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = cookies[COOKIE_NAME] || bearer;

  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    const userId = payload.sub;
    if (!userId) return null;

    const profile = await queryOne<AuthProfile>(
      `SELECT id, full_name, email, role, nip_nis, phone, avatar_url, is_active, created_at, updated_at
       FROM public.profiles
       WHERE id = $1
       LIMIT 1`,
      [userId]
    );

    if (!profile || !profile.is_active) return null;
    return profile;
  } catch {
    return null;
  }
}

export async function requireAuth(
  req: VercelRequest,
  res: VercelResponse,
  allowedRoles?: UserRole[]
): Promise<AuthProfile | null> {
  const profile = await getSessionProfile(req);
  if (!profile) {
    res.status(401).json({ error: 'Sesi login tidak ditemukan atau telah kedaluwarsa.' });
    return null;
  }

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    res.status(403).json({ error: 'Anda tidak memiliki hak akses untuk fitur atau data ini.' });
    return null;
  }

  return profile;
}

export async function getStudentIdForUser(userId: string): Promise<string | null> {
  const row = await queryOne<{ id: string }>(
    `SELECT id FROM public.students WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  return row?.id ?? null;
}

export async function isHomeroomOfStudent(teacherId: string, studentId: string): Promise<boolean> {
  const row = await queryOne<{ ok: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM public.students s
       JOIN public.classes c ON c.id = s.class_id
       WHERE s.id = $1 AND c.homeroom_teacher_id = $2
     ) AS ok`,
    [studentId, teacherId]
  );
  return Boolean(row?.ok);
}
