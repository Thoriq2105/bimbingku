import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isDatabaseConfigured, queryOne } from './_lib/db.js';

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  if (!isDatabaseConfigured()) {
    return res.status(503).json({
      ok: false,
      configured: false,
      error: 'DATABASE_URL belum dikonfigurasi.',
    });
  }

  try {
    await queryOne('SELECT 1 AS ok');
    return res.status(200).json({
      ok: true,
      configured: true,
      database: 'Neon PostgreSQL',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Koneksi database gagal.',
    });
  }
}
