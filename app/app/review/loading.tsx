import { LoadingPage, PageHeaderSkeleton, Skeleton, TableSkeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** Review queue: issue filters, then the queue. Shown instantly while the page loads. */
export default function ReviewLoading() {
  return (
    <LoadingPage label={shellCopy.loading.review}>
      <PageHeaderSkeleton />
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-28 rounded-full" />
        ))}
      </div>
      <TableSkeleton rows={8} columns={6} />
    </LoadingPage>
  );
}
