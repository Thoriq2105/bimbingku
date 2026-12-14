import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiGet, apiPatch } from '../lib/api';
import { invalidateCache, subscribeCacheInvalidation } from '../lib/cache';
import { formatDateId } from '../lib/format';
import type { ViolationNotification } from '../types/database';

export function NotificationsPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const isGuruBk = profile?.role === 'guru_bk';

  const [rows, setRows] = useState<ViolationNotification[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [actionTarget, setActionTarget] = useState<ViolationNotification | null>(null);
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [createCoaching, setCreateCoaching] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await apiGet<{ rows: ViolationNotification[] }>(`/api/notifications${qs}`);
      setRows(res.rows || []);
    } catch (err) {
      showToast('Gagal memuat notifikasi', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    loadData();
    return subscribeCacheInvalidation(() => loadData());
  }, [loadData]);

  const handleVerify = async (item: ViolationNotification) => {
    if (!isGuruBk || !profile) return;
    setSaving(true);
    try {
      await apiPatch('/api/notifications', { id: item.id, action: 'verify' });
      invalidateCache(['dashboard:']);
      showToast('Notifikasi diverifikasi Guru BK', 'success', 'Kini notifikasi dapat ditindaklanjuti dan ditandai selesai.');
      loadData();
    } catch (err) {
      showToast('Gagal memverifikasi notifikasi', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget || !profile || !isGuruBk) return;
    if (actionTarget.status === 'baru' || !actionTarget.verified_by) {
      showToast(
        'Verifikasi wajib dilakukan',
        'warning',
        'Guru BK wajib memverifikasi notifikasi terlebih dahulu sebelum menandainya selesai.'
      );
      return;
    }
    if (!followUpNotes.trim()) {
      showToast('Validasi gagal', 'warning', 'Isi catatan tindak lanjut terlebih dahulu.');
      return;
    }

    setSaving(true);
    try {
      await apiPatch('/api/notifications', {
        id: actionTarget.id,
        action: 'complete',
        follow_up_notes: followUpNotes.trim(),
        create_coaching: createCoaching,
      });

      invalidateCache(['dashboard:']);
      showToast('Notifikasi ditandai selesai', 'success');
      setActionTarget(null);
      loadData();
    } catch (err) {
      showToast('Gagal menyelesaikan notifikasi', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-headline text-headline-md text-primary">Notifikasi Otomatis Pelanggaran (3+ Kali)</h2>
            <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
              Sistem otomatis mendeteksi siswa yang mencapai ambang batas dalam periode aktif (tanpa duplikasi dan tanpa pengiriman ke orang tua). Guru BK wajib memverifikasi sebelum selesai.
            </p>
          </div>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-sm border border-outline bg-surface text-body-md shrink-0"
        >
          <option value="">Semua Status</option>
          <option value="baru">Baru (Perlu Verifikasi)</option>
          <option value="diverifikasi">Terverifikasi BK</option>
          <option value="selesai">Selesai</option>
        </select>
      </section>

      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-8 text-center font-body text-body-md text-on-surface-variant">Memuat notifikasi...</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<BellRing className="w-6 h-6" />}
            title="Belum ada notifikasi ambang pelanggaran"
            description="Notifikasi akan dibuat otomatis oleh sistem jika ada siswa mencapai 3 kali pelanggaran atau lebih pada periode berjalan."
          />
        ) : (
          <div className="divide-y divide-outline-variant">
            {rows.map((item) => (
              <div key={item.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-title text-title-lg text-on-surface">
                      {item.student?.full_name} ({item.student?.class_info?.name || '-'})
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="font-body text-body-md text-on-surface">
                    Mencapai <strong className="text-error tabular-nums">{item.violation_count} kali</strong> pelanggaran
                    (ambang batas ≥ {item.threshold_reached}) pada periode{' '}
                    <span className="font-mono text-mono-sm text-primary">{item.period_key}</span> (
                    {formatDateId(item.period_start)} – {formatDateId(item.period_end)}).
                  </p>
                  {item.verifier && (
                    <p className="font-body text-body-sm text-success">
                      Diverifikasi oleh {item.verifier.full_name} pada {formatDateId(item.verified_at, true)}
                    </p>
                  )}
                  {item.follow_up_notes && (
                    <p className="font-body text-body-sm text-on-surface-variant bg-surface-container-low p-2.5 rounded-sm border border-outline-variant mt-1">
                      <strong>Tindak Lanjut:</strong> {item.follow_up_notes}
                    </p>
                  )}
                </div>

                {isGuruBk && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.status === 'baru' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleVerify(item)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-primary text-on-primary font-label text-label-md hover:bg-primary-hover disabled:opacity-60"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Verifikasi BK</span>
                      </button>
                    )}

                    {item.status === 'diverifikasi' && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionTarget(item);
                          setFollowUpNotes(item.follow_up_notes || '');
                          setCreateCoaching(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-success text-on-success font-label text-label-md hover:bg-green-800"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Tindak Lanjuti & Selesaikan</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Complete Notification Modal */}
      <Modal
        open={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        title="Selesaikan Tindak Lanjut Notifikasi"
        subtitle={actionTarget ? `${actionTarget.student?.full_name} • ${actionTarget.violation_count}x pelanggaran` : undefined}
      >
        <form onSubmit={handleCompleteSubmit} className="flex flex-col gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Catatan Tindak Lanjut Guru BK *</label>
            <textarea
              required
              rows={3}
              value={followUpNotes}
              onChange={(e) => setFollowUpNotes(e.target.value)}
              placeholder="Jelaskan langkah pembinaan atau konseling yang telah dilakukan..."
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          {!actionTarget?.coaching_record_id && (
            <label className="flex items-center gap-2 font-body text-body-md">
              <input
                type="checkbox"
                checked={createCoaching}
                onChange={(e) => setCreateCoaching(e.target.checked)}
                className="rounded border-outline text-sidebar-active"
              />
              <span>Sekaligus catat ke riwayat Pembinaan Siswa</span>
            </label>
          )}
          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setActionTarget(null)}
              className="px-4 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-success text-on-success font-label text-label-md hover:bg-green-800 disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Tandai Selesai</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
