import type { VercelRequest, VercelResponse } from '@vercel/node';
import { hashPassword, requireAuth } from '../_lib/auth.js';
import { query, queryOne } from '../_lib/db.js';

interface ImportRowInput {
  nis: string;
  nisn?: string;
  full_name: string;
  gender: 'L' | 'P';
  class_id: string;
  phone?: string;
  address?: string;
  guardian_name?: string;
  guardian_phone?: string;
  email?: string;
  password?: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
  }

  try {
    const caller = await requireAuth(req, res, ['admin', 'guru_bk']);
    if (!caller) return;

    const { rows, create_accounts } = (req.body || {}) as {
      rows?: ImportRowInput[];
      create_accounts?: boolean;
    };

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Data siswa yang diimpor kosong.' });
    }

    if (create_accounts && caller.role !== 'admin') {
      return res.status(403).json({ error: 'Hanya Admin yang dapat membuat akun login siswa secara massal.' });
    }

    let insertedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const lineNo = i + 1;
      const nis = String(row.nis || '').trim();
      const fullName = String(row.full_name || '').trim();
      const gender = row.gender === 'P' ? 'P' : 'L';

      if (!nis || !fullName || !row.class_id) {
        errors.push(`Baris ${lineNo}: NIS, Nama Lengkap, dan Kelas wajib diisi.`);
        continue;
      }

      try {
        let userId: string | null = null;
        if (create_accounts && row.email) {
          const normalizedEmail = String(row.email).trim().toLowerCase();
          const password = String(row.password || nis).trim();
          if (password.length >= 6) {
            const existing = await queryOne<{ id: string }>(
              `SELECT id FROM public.profiles WHERE LOWER(email) = $1`,
              [normalizedEmail]
            );
            if (existing) {
              userId = existing.id;
            } else {
              const createdUser = await queryOne<{ id: string }>(
                `INSERT INTO public.profiles (email, password_hash, full_name, role, nip_nis, phone, is_active)
                 VALUES ($1, $2, $3, 'siswa', $4, $5, true)
                 RETURNING id`,
                [
                  normalizedEmail,
                  hashPassword(password),
                  fullName,
                  nis,
                  row.phone ? String(row.phone).trim() : null,
                ]
              );
              userId = createdUser?.id ?? null;
            }
          }
        }

        await query(
          `INSERT INTO public.students (nis, nisn, full_name, gender, class_id, phone, address, guardian_name, guardian_phone, status, user_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'aktif',$10)
           ON CONFLICT (nis) DO UPDATE SET
             nisn = EXCLUDED.nisn,
             full_name = EXCLUDED.full_name,
             gender = EXCLUDED.gender,
             class_id = EXCLUDED.class_id,
             phone = EXCLUDED.phone,
             address = EXCLUDED.address,
             guardian_name = EXCLUDED.guardian_name,
             guardian_phone = EXCLUDED.guardian_phone,
             user_id = COALESCE(EXCLUDED.user_id, public.students.user_id)`,
          [
            nis,
            row.nisn ? String(row.nisn).trim() : '',
            fullName,
            gender,
            row.class_id,
            row.phone ? String(row.phone).trim() : '',
            row.address ? String(row.address).trim() : '',
            row.guardian_name ? String(row.guardian_name).trim() : '',
            row.guardian_phone ? String(row.guardian_phone).trim() : '',
            userId,
          ]
        );
        insertedCount++;
      } catch (rowErr) {
        errors.push(`Baris ${lineNo} (${nis}): ${rowErr instanceof Error ? rowErr.message : 'Gagal disimpan'}`);
      }
    }

    return res.status(200).json({
      insertedCount,
      failedCount: errors.length,
      errors,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Gagal mengimpor data siswa.',
    });
  }
}
