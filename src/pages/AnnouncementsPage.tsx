import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Megaphone, Plus, Trash2 } from 'lucide-react';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { apiDelete, apiGet, apiPost } from '../lib/api';
import { invalidateCache } from '../lib/cache';
import { formatDateId } from '../lib/format';
import type { SchoolAnnouncement } from '../types/database';

export function AnnouncementsPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const canManage = profile?.role === 'admin' || profile?.role === 'guru_bk';

  const [rows, setRows] = useState<SchoolAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    content: '',
    target_role: 'all' as SchoolAnnouncement['target_role'],
    is_published: true,
  });

  const [deleteTarget, setDeleteTarget] = useState<SchoolAnnouncement | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet<{ rows: SchoolAnnouncement[] }>('/api/announcements');
      setRows(res.rows || []);
    } catch (err) {
      showToast('Gagal memuat pengumuman', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !form.title.trim() || !form.content.trim()) {
      showToast('Validasi gagal', 'warning', 'Judul dan isi pengumuman wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      await apiPost('/api/announcements', form);
      invalidateCache(['dashboard:']);
      showToast('Pengumuman diterbitkan', 'success');
      setModalOpen(false);
      setForm({ title: '', content: '', target_role: 'all', is_published: true });
      loadData();
    } catch (err) {
      showToast('Gagal menerbitkan pengumuman', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiDelete(`/api/announcements?id=${deleteTarget.id}`);
      invalidateCache(['dashboard:']);
      showToast('Pengumuman dihapus', 'success');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showToast('Gagal menghapus pengumuman', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-md">
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-headline-md text-primary">Pemberitahuan & Pengumuman Sekolah</h2>
          <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
            Informasi resmi sekolah dan layanan Bimbingan Konseling.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Pengumuman</span>
          </button>
        )}
      </section>

      <section className="flex flex-col gap-3">
        {loading ? (
          <div className="bg-surface-elevated/90 border border-outline-variant rounded-md p-8 text-center font-body text-body-md text-on-surface-variant">
            Memuat pengumuman...
          </div>
        ) : rows.length === 0 ? (
          <div className="bg-surface-elevated/90 border border-outline-variant rounded-md">
            <EmptyState
              icon={<Megaphone className="w-6 h-6" />}
              title="Belum ada pengumuman"
              description="Pengumuman sekolah yang diterbitkan oleh Admin atau Guru BK akan muncul di sini."
            />
          </div>
        ) : (
          rows.map((item) => (
            <article
              key={item.id}
              className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex items-start justify-between gap-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-title text-title-lg text-on-surface">{item.title}</h3>
                  <span className="px-2 py-0.5 rounded-full bg-secondary text-primary font-label text-label-sm">
                    {item.target_role === 'all'
                      ? 'Semua Pengguna'
                      : item.target_role === 'siswa'
                        ? 'Khusus Siswa'
                        : 'Khusus Guru'}
                  </span>
                </div>
                <p className="font-body text-body-md text-on-surface-variant mt-2 whitespace-pre-line">
                  {item.content}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant mt-3">
                  Diterbitkan {formatDateId(item.published_at, true)} oleh {item.author?.full_name || 'Sekolah'}
                </p>
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  className="p-2 rounded-sm bg-error-container text-on-error-container hover:bg-red-200 shrink-0"
                  title="Hapus Pengumuman"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </article>
          ))
        )}
      </section>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Buat Pengumuman Sekolah">
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <div>
            <label className="block font-label text-label-md mb-1">Judul Pengumuman *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Sasaran Penerima</label>
            <select
              value={form.target_role}
              onChange={(e) =>
                setForm({ ...form, target_role: e.target.value as SchoolAnnouncement['target_role'] })
              }
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            >
              <option value="all">Semua (Siswa & Guru)</option>
              <option value="siswa">Siswa Saja</option>
              <option value="guru">Guru & Pimpinan Saja</option>
            </select>
          </div>
          <div>
            <label className="block font-label text-label-md mb-1">Isi Pengumuman *</label>
            <textarea
              required
              rows={4}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className="w-full px-3 py-2 rounded-sm border border-outline bg-surface text-body-md"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-sm bg-secondary text-on-secondary font-label text-label-md"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-sidebar-active text-on-primary font-label text-label-md hover:bg-primary disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Terbitkan</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Hapus Pengumuman"
        message={`Hapus pengumuman "${deleteTarget?.title}"?`}
      />
    </div>
  );
}
