export default function Loading() {
  return (
    <div
      role="status"
      className="mx-auto max-w-6xl space-y-6 px-6 py-10 motion-safe:animate-pulse"
    >
      <span className="sr-only">Loading page</span>
      <div className="h-32 rounded-3xl bg-slate-200" />
      <div className="grid gap-5 sm:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-28 rounded-2xl bg-slate-200" />
        ))}
      </div>
    </div>
  );
}
