export default function MultiSiteLoading() {
  return (
    <div className="max-w-[1440px] pb-12 space-y-5">
      <div className="space-y-2 pt-1">
        <div className="skeleton h-3 w-32 rounded" />
        <div className="skeleton h-8 w-64 rounded-lg" />
        <div className="skeleton h-4 w-96 max-w-full rounded" />
      </div>
      <div className="card p-5 space-y-4">
        <div className="flex justify-between items-center">
          <div className="skeleton h-4 w-48 rounded" />
          <div className="skeleton h-9 w-28 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="skeleton h-10 rounded-lg sm:col-span-2" />
          <div className="skeleton h-10 rounded-lg" />
          <div className="skeleton h-10 rounded-lg" />
        </div>
        <div className="flex flex-wrap gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="skeleton h-8 w-28 rounded-lg" />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="card p-4 space-y-3">
            <div className="skeleton h-8 w-28 rounded-lg" />
            <div className="skeleton h-8 w-14 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}
