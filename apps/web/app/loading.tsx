/**
 * هيكل تحميل عام (Skeleton) تعرضه Next أثناء تحميل أي صفحة.
 */
export default function Loading() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy>
      {Array.from({ length: 8 }).map((_, i) => <div key={i} className="card skeleton h-64" />)}
    </div>
  );
}
