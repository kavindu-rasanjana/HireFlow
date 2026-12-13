export function WorkspaceSkeleton() {
  return (
    <div className="min-h-screen bg-[#080D1B] lg:pl-64">
      <div className="fixed inset-y-0 left-0 hidden w-64 border-r border-white/[0.07] bg-[#0B1122] lg:block" />
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-48 animate-pulse rounded-2xl border border-white/[0.07] bg-[#10182B]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-2xl border border-white/[0.07] bg-[#10182B]"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-2xl border border-white/[0.07] bg-[#10182B]" />
          <div className="h-72 animate-pulse rounded-2xl border border-white/[0.07] bg-[#10182B]" />
        </div>
      </div>
    </div>
  );
}
