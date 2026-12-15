import { useEffect, useState } from 'react';
import { Sparkles, TrendingUp } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { ProfileCardSkeleton } from '../components/ui/Skeleton';
import { StatusBadge } from '../components/ui/StatusBadge';
import { apiGet } from '../lib/api';
import { formatDateId } from '../lib/format';
import type { CoachingRecord, StudentSharedRecord } from '../types/database';

export function SharedRecordsPage() {
  const [sharedRecords, setSharedRecords] = useState<StudentSharedRecord[]>([]);
  const [coachingRecords, setCoachingRecords] = useState<CoachingRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [sharedRes, coachRes] = await Promise.all([
          apiGet<{ rows: StudentSharedRecord[] }>('/api/counseling?type=shared'),
          apiGet<{ rows: CoachingRecord[] }>('/api/coaching?pageSize=50'),
        ]);

        setSharedRecords(sharedRes.rows || []);
        setCoachingRecords(coachRes.rows || []);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div className="flex flex-col gap-gutter-md">
      <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm">
        <h2 className="font-headline text-headline-md text-primary">Perkembangan Pribadi & Riwayat Layanan</h2>
        <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
          Menampilkan ringkasan layanan dan perkembangan pribadi yang telah disetujui oleh Guru BK untuk Anda lihat.
        </p>
      </section>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
          <ProfileCardSkeleton />
          <ProfileCardSkeleton />
        </div>
      ) : sharedRecords.length === 0 && coachingRecords.length === 0 ? (
        <section className="bg-surface-elevated/90 border border-outline-variant rounded-md shadow-sm">
          <EmptyState
            icon={<Sparkles className="w-6 h-6" />}
            title="Belum ada catatan perkembangan"
            description="Catatan perkembangan pribadi atau layanan yang disetujui Guru BK akan tampil di halaman ini."
          />
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
          <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Sparkles className="w-5 h-5 text-sidebar-active" />
              <h3 className="font-title text-title-lg text-on-surface">Catatan Perkembangan & Layanan BK</h3>
            </div>
            {sharedRecords.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">Belum ada ringkasan layanan dibagikan.</p>
            ) : (
              <div className="space-y-3">
                {sharedRecords.map((rec) => (
                  <div key={rec.id} className="p-4 rounded-sm bg-surface-container-low border border-outline-variant">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-title-md text-on-surface">{rec.title}</span>
                      <span className="font-body text-body-sm text-on-surface-variant">
                        {formatDateId(rec.record_date)}
                      </span>
                    </div>
                    <p className="font-body text-body-md text-on-surface-variant mt-1.5">{rec.shared_summary}</p>
                    <p className="font-body text-body-sm text-primary mt-2">
                      Guru BK: {rec.counselor?.full_name || '-'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="w-5 h-5 text-primary" />
              <h3 className="font-title text-title-lg text-on-surface">Pembinaan yang Dibagikan</h3>
            </div>
            {coachingRecords.length === 0 ? (
              <p className="font-body text-body-sm text-on-surface-variant">Belum ada catatan pembinaan yang dibagikan.</p>
            ) : (
              <div className="space-y-3">
                {coachingRecords.map((c) => (
                  <div key={c.id} className="p-4 rounded-sm bg-surface-container-low border border-outline-variant">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-title-md text-on-surface">{c.title}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant mt-1">
                      {formatDateId(c.coaching_date)} • {c.follow_up_plan}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
