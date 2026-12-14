import type { VercelRequest, VercelResponse } from '@vercel/node';
import { hashPassword, requireAuth, type UserRole } from '../_lib/auth.js';
import { query, queryOne } from '../_lib/db.js';

const VALID_ROLES: UserRole[] = ['admin', 'guru_bk', 'wali_kelas', 'kepala_sekolah', 'siswa'];

interface ImportRowInput {
  nis: string;
  nisn?: string;
  full_name: string;
  gender: 'L' | 'P';
  class_id?: string;
  class_name?: string;
  phone?: string;
  address?: string;
  guardian_name?: string;
  guardian_phone?: string;
  email?: string;
  password?: string;
}

function normalizeClassKey(name: string): string {
  return name.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
}

function inferGradeLevel(className: string): string {
  const token = className.trim().split(/[\s-]+/)[0]?.toUpperCase() || '';
  if (/^(XII|XI|X|IX|VIII|VII|12|11|10|9|8|7|6|5|4|3|2|1)$/.test(token)) {
    return token;
  }
  const numMatch = className.match(/^(1[0-2]|[1-9])/);
  return numMatch ? numMatch[1] : 'Umum';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const action = String(req.query.action || '');

  if (action === 'import-students') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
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
      let createdClassesCount = 0;
      const errors: string[] = [];

      // Load active (or latest) academic year & existing classes for flexible matching / auto-creation
      let activeAy = await queryOne<{ id: string }>(
        `SELECT id FROM public.academic_years ORDER BY is_active DESC, start_date DESC LIMIT 1`
      );
      if (!activeAy) {
        activeAy = await queryOne<{ id: string }>(
          `INSERT INTO public.academic_years (name, semester, start_date, end_date, is_active)
           VALUES ('2026/2027', 'Ganjil', CURRENT_DATE, CURRENT_DATE + interval '6 months', true)
           RETURNING id`
        );
      }

      const existingClasses = await query<{ id: string; name: string }>(`SELECT id, name FROM public.classes`);
      const classCache = new Map<string, string>(
        existingClasses.map((c) => [normalizeClassKey(c.name), c.id])
      );

      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const lineNo = i + 1;
        const nis = String(row.nis || '').trim();
        const fullName = String(row.full_name || '').trim();
        const gender = row.gender === 'P' ? 'P' : 'L';
        const rawClassName = String(row.class_name || '').replace(/\s+/g, ' ').trim();
        let resolvedClassId = String(row.class_id || '').trim();

        if (!resolvedClassId && rawClassName) {
          const key = normalizeClassKey(rawClassName);
          resolvedClassId = classCache.get(key) || '';

          if (!resolvedClassId && activeAy) {
            const gradeLevel = inferGradeLevel(rawClassName);
            const insertedClass = await queryOne<{ id: string }>(
              `INSERT INTO public.classes (academic_year_id, name, grade_level)
               VALUES ($1, $2, $3)
               ON CONFLICT (academic_year_id, name) DO UPDATE SET name = EXCLUDED.name
               RETURNING id`,
              [activeAy.id, rawClassName, gradeLevel]
            );
            if (insertedClass) {
              resolvedClassId = insertedClass.id;
              classCache.set(key, resolvedClassId);
              createdClassesCount++;
            }
          }
        }

        if (!nis || !fullName || !resolvedClassId) {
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
                   VALUES ($1, $2, $3, 'siswa', $4, $5, true) RETURNING id`,
                  [normalizedEmail, hashPassword(password), fullName, nis, row.phone ? String(row.phone).trim() : null]
                );
                userId = createdUser?.id ?? null;
              }
            }
          }

          await query(
            `INSERT INTO public.students (nis, nisn, full_name, gender, class_id, phone, address, guardian_name, guardian_phone, status, user_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'aktif',$10)
             ON CONFLICT (nis) DO UPDATE SET
               nisn = EXCLUDED.nisn, full_name = EXCLUDED.full_name, gender = EXCLUDED.gender,
               class_id = EXCLUDED.class_id, phone = EXCLUDED.phone, address = EXCLUDED.address,
               guardian_name = EXCLUDED.guardian_name, guardian_phone = EXCLUDED.guardian_phone,
               user_id = COALESCE(EXCLUDED.user_id, public.students.user_id)`,
            [
              nis,
              row.nisn ? String(row.nisn).trim() : '',
              fullName,
              gender,
              resolvedClassId,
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

      return res.status(200).json({ insertedCount, createdClassesCount, failedCount: errors.length, errors });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mengimpor data siswa.' });
    }
  }

  if (action === 'users') {
    try {
      const caller = await requireAuth(req, res, ['admin']);
      if (!caller) return;

      if (req.method === 'GET') {
        const users = await query(
          `SELECT id, full_name, email, role, nip_nis, phone, avatar_url, is_active, created_at, updated_at
           FROM public.profiles ORDER BY full_name ASC`
        );
        return res.status(200).json({ users });
      }

      if (req.method === 'POST') {
        const { email, password, full_name, role, nip_nis, phone, student_id } = req.body || {};
        if (!email || !password || !full_name || !role) {
          return res.status(400).json({ error: 'Email, password, nama lengkap, dan peran wajib diisi.' });
        }
        if (!VALID_ROLES.includes(role)) return res.status(400).json({ error: 'Peran pengguna tidak valid.' });
        if (String(password).length < 6) return res.status(400).json({ error: 'Password minimal 6 karakter.' });

        const normalizedEmail = String(email).trim().toLowerCase();
        const existing = await queryOne(`SELECT id FROM public.profiles WHERE LOWER(email) = $1`, [normalizedEmail]);
        if (existing) return res.status(400).json({ error: 'Email tersebut sudah terdaftar.' });

        const created = await queryOne<{ id: string }>(
          `INSERT INTO public.profiles (email, password_hash, full_name, role, nip_nis, phone, is_active)
           VALUES ($1, $2, $3, $4, $5, $6, true)
           RETURNING id, full_name, email, role, nip_nis, phone, is_active, created_at`,
          [
            normalizedEmail,
            hashPassword(String(password)),
            String(full_name).trim(),
            role,
            nip_nis ? String(nip_nis).trim() : null,
            phone ? String(phone).trim() : null,
          ]
        );
        if (created && role === 'siswa' && student_id) {
          await query(`UPDATE public.students SET user_id = $1 WHERE id = $2`, [created.id, student_id]);
        }
        return res.status(201).json({ user: created });
      }

      if (req.method === 'PATCH') {
        const { id, full_name, role, nip_nis, phone, is_active, new_password, student_id } = req.body || {};
        if (!id) return res.status(400).json({ error: 'ID pengguna wajib disertakan.' });
        if (id === caller.id && is_active === false) {
          return res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
        }
        if (role && !VALID_ROLES.includes(role)) return res.status(400).json({ error: 'Peran pengguna tidak valid.' });

        const sets: string[] = [];
        const params: unknown[] = [];
        let idx = 1;
        if (full_name !== undefined) {
          sets.push(`full_name = $${idx++}`);
          params.push(String(full_name).trim());
        }
        if (role !== undefined) {
          sets.push(`role = $${idx++}`);
          params.push(role);
        }
        if (nip_nis !== undefined) {
          sets.push(`nip_nis = $${idx++}`);
          params.push(nip_nis ? String(nip_nis).trim() : null);
        }
        if (phone !== undefined) {
          sets.push(`phone = $${idx++}`);
          params.push(phone ? String(phone).trim() : null);
        }
        if (is_active !== undefined) {
          sets.push(`is_active = $${idx++}`);
          params.push(Boolean(is_active));
        }
        if (new_password) {
          if (String(new_password).length < 6) return res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
          sets.push(`password_hash = $${idx++}`);
          params.push(hashPassword(String(new_password)));
        }

        if (sets.length > 0) {
          params.push(id);
          await query(`UPDATE public.profiles SET ${sets.join(', ')} WHERE id = $${idx}`, params);
        }
        if (role === 'siswa' && student_id !== undefined) {
          await query(`UPDATE public.students SET user_id = NULL WHERE user_id = $1`, [id]);
          if (student_id) await query(`UPDATE public.students SET user_id = $1 WHERE id = $2`, [id, student_id]);
        }
        return res.status(200).json({ success: true });
      }

      if (req.method === 'DELETE') {
        const id = (req.query.id as string) || req.body?.id;
        if (!id) return res.status(400).json({ error: 'ID pengguna wajib disertakan.' });
        if (id === caller.id) return res.status(400).json({ error: 'Anda tidak dapat menghapus akun Anda sendiri.' });
        await query(`DELETE FROM public.profiles WHERE id = $1`, [id]);
        return res.status(200).json({ success: true });
      }

      return res.status(405).json({ error: 'Metode HTTP tidak didukung.' });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Terjadi kesalahan pada server.' });
    }
  }

  return res.status(404).json({ error: 'Endpoint admin tidak ditemukan.' });
}
