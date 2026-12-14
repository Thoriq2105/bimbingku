interface StatusBadgeProps {
  status: string;
  labelMap?: Record<string, string>;
}

const DEFAULT_LABELS: Record<string, string> = {
  diajukan: 'Menunggu',
  disetujui: 'Disetujui',
  dijadwalkan_ulang: 'Dijadwalkan Ulang',
  ditolak: 'Ditolak',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
  direncanakan: 'Direncanakan',
  berjalan: 'Berjalan',
  evaluasi: 'Evaluasi',
  menunggu: 'Menunggu Verifikasi',
  terverifikasi: 'Terverifikasi',
  baru: 'Baru (Perlu Verifikasi)',
  diverifikasi: 'Terverifikasi BK',
  ringan: 'Ringan',
  sedang: 'Sedang',
  berat: 'Berat',
  aktif: 'Aktif',
  nonaktif: 'Nonaktif',
  lulus: 'Lulus',
  pindah: 'Pindah',
};

const VARIANT_CLASSES: Record<string, string> = {
  diajukan: 'bg-warning-container text-on-warning-container',
  menunggu: 'bg-warning-container text-on-warning-container',
  baru: 'bg-error-container text-on-error-container',
  dijadwalkan_ulang: 'bg-primary-container text-on-primary-container',
  evaluasi: 'bg-primary-container text-on-primary-container',
  berjalan: 'bg-primary-container text-on-primary-container',
  direncanakan: 'bg-secondary text-on-secondary',
  disetujui: 'bg-success-container text-on-success-container',
  terverifikasi: 'bg-success-container text-on-success-container',
  diverifikasi: 'bg-success-container text-on-success-container',
  aktif: 'bg-success-container text-on-success-container',
  selesai: 'bg-secondary text-primary',
  ditolak: 'bg-error-container text-on-error-container',
  dibatalkan: 'bg-surface-container text-on-surface-variant',
  nonaktif: 'bg-surface-container text-on-surface-variant',
  ringan: 'bg-secondary text-primary',
  sedang: 'bg-warning-container text-on-warning-container',
  berat: 'bg-error-container text-on-error-container',
};

export function StatusBadge({ status, labelMap }: StatusBadgeProps) {
  const label = (labelMap && labelMap[status]) || DEFAULT_LABELS[status] || status;
  const color = VARIANT_CLASSES[status] || 'bg-secondary text-on-secondary';

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${color}`}>
      {label}
    </span>
  );
}
