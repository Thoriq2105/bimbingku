import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatDateId } from '../lib/format';
import type {
  CoachingRecord,
  ConsultationRequest,
  SchoolSettings,
  Violation,
} from '../types/database';

async function loadLogoDataUrl(url?: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/')) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function createSchoolPdfDoc(
  school: SchoolSettings | null,
  reportTitle: string,
  filterSummary: string
): Promise<{ doc: jsPDF; startY: number }> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  const logoData = await loadLogoDataUrl(school?.logo_url);
  if (logoData) {
    try {
      doc.addImage(logoData, 'PNG', 15, 11, 18, 18);
    } catch {
      // Ignore invalid image format
    }
  }

  const textX = logoData ? 38 : 15;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(36, 59, 100);
  doc.text(school?.school_name || 'BIMBINGKU — Layanan Bimbingan & Konseling', textX, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  const infoLines = [
    school?.address || 'Alamat Sekolah',
    [
      school?.npsn ? `NPSN: ${school.npsn}` : '',
      school?.phone ? `Telp: ${school.phone}` : '',
      school?.email ? `Email: ${school.email}` : '',
    ]
      .filter(Boolean)
      .join('  |  '),
  ];
  doc.text(infoLines[0], textX, 21.5);
  if (infoLines[1]) doc.text(infoLines[1], textX, 26);

  doc.setDrawColor(36, 59, 100);
  doc.setLineWidth(0.7);
  doc.line(15, 31, pageWidth - 15, 31);
  doc.setLineWidth(0.2);
  doc.line(15, 32.3, pageWidth - 15, 32.3);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  doc.text(reportTitle.toUpperCase(), pageWidth / 2, 40, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(filterSummary, pageWidth / 2, 45.5, { align: 'center' });

  return { doc, startY: 51 };
}

function appendSignatureBlock(doc: jsPDF, school: SchoolSettings | null, counselorName: string) {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  const finalY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 120) + 12;

  let y = finalY;
  if (y + 38 > pageHeight - 15) {
    doc.addPage();
    y = 24;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);

  doc.text('Mengetahui,', 24, y);
  doc.text('Kepala Sekolah', 24, y + 5);
  doc.text(school?.principal_name || '__________________________', 24, y + 25);
  if (school?.principal_nip) {
    doc.setFontSize(8.5);
    doc.text(`NIP. ${school.principal_nip}`, 24, y + 29.5);
  }

  const rightX = pageWidth - 76;
  doc.setFontSize(9.5);
  doc.text(`Dicetak: ${formatDateId(new Date().toISOString())}`, rightX, y);
  doc.text('Koordinator / Guru BK', rightX, y + 5);
  doc.text(counselorName || '__________________________', rightX, y + 25);
}

export async function exportConsultationReportPdf(
  rows: ConsultationRequest[],
  school: SchoolSettings | null,
  filterSummary: string,
  printedBy: string
) {
  const { doc, startY } = await createSchoolPdfDoc(
    school,
    'Laporan Jadwal & Pengajuan Konsultasi Siswa',
    filterSummary
  );

  autoTable(doc, {
    startY,
    head: [['Kode', 'Tanggal Usulan', 'Siswa / Kelas', 'Kategori', 'Alasan / Topik', 'Status']],
    body: rows.map((r) => [
      r.code,
      formatDateId(r.preferred_date),
      `${r.student?.full_name || '-'}\n(${r.student?.class_info?.name || '-'})`,
      r.category,
      r.reason,
      r.status.replace('_', ' ').toUpperCase(),
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [36, 59, 100], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 253] },
    margin: { left: 15, right: 15 },
  });

  appendSignatureBlock(doc, school, printedBy);
  doc.save(`BIMBINGKU_Laporan_Konsultasi_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportCoachingReportPdf(
  rows: CoachingRecord[],
  school: SchoolSettings | null,
  filterSummary: string,
  printedBy: string
) {
  const { doc, startY } = await createSchoolPdfDoc(
    school,
    'Laporan Pembinaan dan Tindak Lanjut Siswa',
    filterSummary
  );

  autoTable(doc, {
    startY,
    head: [['Kode', 'Tanggal', 'Siswa / Kelas', 'Judul & Tindakan', 'Rencana Tindak Lanjut', 'Evaluasi / Status']],
    body: rows.map((r) => [
      r.code,
      formatDateId(r.coaching_date),
      `${r.student?.full_name || '-'}\n(${r.student?.class_info?.name || '-'})`,
      `${r.title}\n${r.action_taken}`,
      r.follow_up_plan,
      `${r.evaluation_date ? formatDateId(r.evaluation_date) : '-'}\n[${r.status.toUpperCase()}]`,
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [36, 59, 100], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 253] },
    margin: { left: 15, right: 15 },
  });

  appendSignatureBlock(doc, school, printedBy);
  doc.save(`BIMBINGKU_Laporan_Pembinaan_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportViolationRecapPdf(
  rows: Violation[],
  school: SchoolSettings | null,
  filterSummary: string,
  printedBy: string
) {
  const { doc, startY } = await createSchoolPdfDoc(
    school,
    'Rekapitulasi Catatan Pelanggaran Siswa',
    filterSummary
  );

  autoTable(doc, {
    startY,
    head: [['Kode', 'Tanggal', 'Siswa / Kelas', 'Kategori (Tingkat)', 'Deskripsi', 'Verifikasi']],
    body: rows.map((r) => [
      r.code,
      formatDateId(r.incident_date),
      `${r.student?.full_name || '-'}\n(${r.student?.class_info?.name || '-'})`,
      `${r.category?.name || '-'}\n(${r.category?.severity || '-'})`,
      r.description,
      r.verification_status.toUpperCase(),
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [36, 59, 100], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 253] },
    margin: { left: 15, right: 15 },
  });

  appendSignatureBlock(doc, school, printedBy);
  doc.save(`BIMBINGKU_Rekap_Pelanggaran_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportBkActivityReportPdf(
  summary: {
    totalStudents: number;
    totalConsultations: number;
    approvedConsultations: number;
    totalCoaching: number;
    completedCoaching: number;
    totalViolations: number;
    verifiedViolations: number;
    serviceCounts: Array<{ label: string; count: number }>;
  },
  school: SchoolSettings | null,
  filterSummary: string,
  printedBy: string
) {
  const { doc, startY } = await createSchoolPdfDoc(
    school,
    'Laporan Aktivitas Layanan Bimbingan dan Konseling',
    filterSummary
  );

  autoTable(doc, {
    startY,
    head: [['Indikator Aktivitas Layanan BK', 'Jumlah / Keterangan']],
    body: [
      ['Total Siswa Terdaftar', `${summary.totalStudents} siswa`],
      ['Total Pengajuan & Jadwal Konsultasi', `${summary.totalConsultations} pengajuan (${summary.approvedConsultations} disetujui/selesai)`],
      ['Total Catatan Pembinaan & Tindak Lanjut', `${summary.totalCoaching} pembinaan (${summary.completedCoaching} selesai)`],
      ['Total Catatan Pelanggaran Siswa', `${summary.totalViolations} kejadian (${summary.verifiedViolations} terverifikasi BK)`],
      ...summary.serviceCounts.map((s) => [`Sesi Konseling — ${s.label}`, `${s.count} sesi`]),
    ],
    styles: { fontSize: 9, cellPadding: 3, textColor: [30, 41, 59] },
    headStyles: { fillColor: [36, 59, 100], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 253] },
    margin: { left: 15, right: 15 },
  });

  appendSignatureBlock(doc, school, printedBy);
  doc.save(`BIMBINGKU_Aktivitas_Layanan_BK_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportCoachingSummonsPdf(
  record: CoachingRecord,
  school: SchoolSettings | null,
  counselorName: string
) {
  const { doc, startY } = await createSchoolPdfDoc(
    school,
    'Berita Acara Pembinaan & Undangan Konsultasi Siswa',
    `Nomor Dokumen: ${record.code}`
  );

  const y = startY + 2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);

  const lines = [
    `Tanggal Pembinaan  : ${formatDateId(record.coaching_date)}`,
    `Nama Siswa         : ${record.student?.full_name || '-'} (NIS: ${record.student?.nis || '-'})`,
    `Kelas              : ${record.student?.class_info?.name || '-'}`,
    `Topik Pembinaan    : ${record.title}`,
    `Jadwal Evaluasi    : ${record.evaluation_date ? formatDateId(record.evaluation_date) : 'Belum ditentukan'}`,
    `Status Pembinaan   : ${record.status.toUpperCase()}`,
  ];

  let cursorY = y;
  lines.forEach((line) => {
    doc.text(line, 15, cursorY);
    cursorY += 6.5;
  });

  autoTable(doc, {
    startY: cursorY + 4,
    head: [['Komponen Pembinaan', 'Uraian Resmi']],
    body: [
      ['Tindakan Pembinaan yang Dilakukan', record.action_taken],
      ['Rencana Tindak Lanjut', record.follow_up_plan],
      ['Catatan Hasil Evaluasi', record.evaluation_notes || 'Menunggu evaluasi terjadwal.'],
    ],
    styles: { fontSize: 9.5, cellPadding: 3.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [36, 59, 100], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 62, fontStyle: 'bold' } },
    margin: { left: 15, right: 15 },
  });

  appendSignatureBlock(doc, school, record.counselor?.full_name || counselorName);
  doc.save(`BIMBINGKU_Berita_Acara_${record.code}.pdf`);
}
