import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  page: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (page: number) => void;
}

export function PaginationBar({ page, pageSize, totalCount, onPageChange }: PaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const from = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(totalCount, page * pageSize);

  return (
    <div className="px-4 py-3 border-t border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-surface">
      <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
        Menampilkan <span className="font-semibold text-on-surface">{from}</span>–
        <span className="font-semibold text-on-surface">{to}</span> dari{' '}
        <span className="font-semibold text-on-surface">{totalCount}</span> data
      </p>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-outline-variant bg-surface-elevated text-on-surface font-label text-label-md hover:bg-secondary disabled:opacity-40 transition-colors duration-state-change"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Sebelumnya</span>
        </button>
        <span className="font-label text-label-md text-on-surface-variant tabular-nums px-2">
          Hal {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm border border-outline-variant bg-surface-elevated text-on-surface font-label text-label-md hover:bg-secondary disabled:opacity-40 transition-colors duration-state-change"
        >
          <span>Berikutnya</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
