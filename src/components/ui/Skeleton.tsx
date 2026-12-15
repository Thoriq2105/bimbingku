export function ProfileCardSkeleton({ showContentLines = true }: { showContentLines?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex flex-col gap-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          {/* Avatar bulat */}
          <div className="w-12 h-12 rounded-full skeleton-shimmer shrink-0" />
          {/* Baris judul & subjudul */}
          <div className="flex flex-col gap-2">
            <div className="h-4 w-44 sm:w-56 rounded-full skeleton-shimmer" />
            <div className="h-3 w-32 sm:w-44 rounded-full skeleton-shimmer" />
          </div>
        </div>
        <div className="h-9 w-36 rounded-sm skeleton-shimmer shrink-0" />
      </div>

      {showContentLines && (
        <div className="pt-3 border-t border-outline-variant/60 flex flex-col gap-2.5">
          <div className="h-3 w-full rounded-full skeleton-shimmer" />
          <div className="h-3 w-5/6 rounded-full skeleton-shimmer" />
          <div className="h-3 w-2/3 rounded-full skeleton-shimmer" />
        </div>
      )}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat dashboard" className="flex flex-col gap-gutter-md">
      <ProfileCardSkeleton showContentLines={false} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="bg-surface-elevated/90 border border-outline-variant rounded-md p-5 shadow-sm flex items-center justify-between gap-4"
          >
            <div className="flex flex-col gap-2.5 flex-1">
              <div className="h-3 w-28 rounded-full skeleton-shimmer" />
              <div className="h-8 w-20 rounded-sm skeleton-shimmer" />
              <div className="h-3 w-36 rounded-full skeleton-shimmer" />
            </div>
            <div className="w-11 h-11 rounded-full skeleton-shimmer shrink-0" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
        <div className="lg:col-span-8 bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full skeleton-shimmer shrink-0" />
            <div className="flex flex-col gap-2">
              <div className="h-4 w-48 rounded-full skeleton-shimmer" />
              <div className="h-3 w-64 rounded-full skeleton-shimmer" />
            </div>
          </div>
          <div className="h-40 w-full rounded-sm skeleton-shimmer" />
        </div>

        <div className="lg:col-span-4 bg-surface-elevated/90 border border-outline-variant rounded-md p-6 shadow-sm flex flex-col gap-4">
          <div className="h-4 w-36 rounded-full skeleton-shimmer" />
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full skeleton-shimmer shrink-0" />
              <div className="flex-1 flex flex-col gap-1.5">
                <div className="h-3.5 w-3/4 rounded-full skeleton-shimmer" />
                <div className="h-2.5 w-1/2 rounded-full skeleton-shimmer" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Memuat daftar data" className="divide-y divide-outline-variant">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 flex-1 min-w-0">
            <div className="w-10 h-10 rounded-full skeleton-shimmer shrink-0" />
            <div className="flex-1 flex flex-col gap-2 min-w-0">
              <div className="h-3.5 w-48 max-w-full rounded-full skeleton-shimmer" />
              <div className="h-3 w-72 max-w-full rounded-full skeleton-shimmer" />
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <div className="h-6 w-20 rounded-full skeleton-shimmer" />
            <div className="h-8 w-8 rounded-sm skeleton-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AppBootSkeleton() {
  return (
    <div className="min-h-screen flex bg-gradient-to-br from-canvas-start via-background to-canvas-end">
      <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-gradient-to-b from-sidebar-start to-sidebar-end p-4 gap-4">
        <div className="flex items-center gap-3 py-2">
          <div className="w-9 h-9 rounded-full bg-on-sidebar/20 animate-pulse shrink-0" />
          <div className="flex flex-col gap-1.5 flex-1">
            <div className="h-3.5 w-28 rounded-full bg-on-sidebar/20 animate-pulse" />
            <div className="h-2.5 w-36 rounded-full bg-on-sidebar/15 animate-pulse" />
          </div>
        </div>
        <div className="flex-1 flex flex-col gap-2.5 mt-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-9 rounded bg-on-sidebar/10 animate-pulse" />
          ))}
        </div>
        <div className="p-3 rounded-md bg-on-sidebar/10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-on-sidebar/20 animate-pulse shrink-0" />
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="h-3 w-24 rounded-full bg-on-sidebar/20 animate-pulse" />
            <div className="h-2.5 w-16 rounded-full bg-on-sidebar/15 animate-pulse" />
          </div>
        </div>
      </aside>
      <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <div className="h-6 w-56 rounded-full skeleton-shimmer" />
            <div className="h-3.5 w-44 rounded-full skeleton-shimmer" />
          </div>
          <div className="h-9 w-28 rounded-sm skeleton-shimmer" />
        </div>
        <DashboardSkeleton />
      </main>
    </div>
  );
}
