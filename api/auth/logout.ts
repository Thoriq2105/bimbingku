import type { VercelRequest, VercelResponse } from '@vercel/node';
import { clearAuthCookie } from '../_lib/auth.js';

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  }
  clearAuthCookie(res);
  return res.status(200).json({ ok: true });
}
