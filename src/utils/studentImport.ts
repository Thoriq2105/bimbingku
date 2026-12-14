import * as XLSX from 'xlsx';
import type { SchoolClass } from '../types/database';

export interface ParsedStudentRow {
  rowIndex: number;
  nis: string;
  nisn: string;
  full_name: string;
  gender: 'L' | 'P';
  class_name: string;
  class_id: string;
  isNewClass: boolean;
  phone: string;
  address: string;
  guardian_name: string;
  guardian_phone: string;
  email: string;
  password: string;
  error?: string;
}

function normalizeClassKey(name: string): string {
  return name.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
}

export function downloadStudentTemplateXlsx(classes: SchoolClass[]) {
  const sampleClass = classes[0]?.name || 'X IPA 1';
  const rows = [
    {
      nis: '2026001',
      nisn: '0098765432',
      full_name: 'Contoh Nama Siswa',
      gender: 'L',
      class_name: sampleClass,
      phone: '081234567890',
      address: 'Jl. Merdeka No. 10',
      guardian_name: 'Budi Santoso',
      guardian_phone: '081298765432',
      email: 'siswa1@sekolah.sch.id',
      password: 'password123',
    },
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Siswa');

  const classSheet = XLSX.utils.json_to_sheet(
    classes.map((c) => ({ nama_kelas: c.name, tingkat: c.grade_level }))
  );
  XLSX.utils.book_append_sheet(wb, classSheet, 'Daftar_Kelas');

  XLSX.writeFile(wb, 'Template_Impor_Siswa_BIMBINGKU.xlsx');
}

export async function parseStudentImportFile(
  file: File,
  classes: SchoolClass[]
): Promise<ParsedStudentRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

  const classByKey = new Map(classes.map((c) => [normalizeClassKey(c.name), c]));

  return rawRows.map((raw, idx) => {
    const getVal = (keys: string[]) => {
      for (const k of keys) {
        const match = Object.keys(raw).find((rk) => rk.trim().toLowerCase() === k.toLowerCase());
        if (match && raw[match] !== undefined) return String(raw[match]).trim();
      }
      return '';
    };

    const nis = getVal(['nis']);
    const nisn = getVal(['nisn']);
    const fullName = getVal(['full_name', 'nama_lengkap', 'nama']);
    const genderRaw = getVal(['gender', 'jenis_kelamin', 'jk']).toUpperCase();
    const gender: 'L' | 'P' = genderRaw === 'P' || genderRaw === 'PEREMPUAN' ? 'P' : 'L';
    const className = getVal(['class_name', 'kelas']).replace(/\s+/g, ' ').trim();
    const matchedClass = className ? classByKey.get(normalizeClassKey(className)) : undefined;

    const errors: string[] = [];
    if (!nis) errors.push('NIS kosong');
    if (!fullName) errors.push('Nama lengkap kosong');
    if (!className) errors.push('Kelas kosong');

    return {
      rowIndex: idx + 2,
      nis,
      nisn,
      full_name: fullName,
      gender,
      class_name: matchedClass ? matchedClass.name : className,
      class_id: matchedClass?.id || '',
      isNewClass: Boolean(className && !matchedClass),
      phone: getVal(['phone', 'no_hp', 'telepon']),
      address: getVal(['address', 'alamat']),
      guardian_name: getVal(['guardian_name', 'nama_wali']),
      guardian_phone: getVal(['guardian_phone', 'hp_wali']),
      email: getVal(['email']),
      password: getVal(['password']) || nis,
      error: errors.length > 0 ? errors.join('; ') : undefined,
    };
  });
}
