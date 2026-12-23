import { FormSkeleton, LoadingPage, PanelSkeleton, Skeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** Reviewing a record: queue navigation, the document, and the fields to check. Shown instantly while the page loads. */
export default function ReviewDetailLoading() {
  return (
    <LoadingPage label={shellCopy.loading.reviewItem}>
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 w-24 rounded-full" />
        <Skeleton className="h-4 w-24" />
        <Skeleton className="ml-auto h-9 w-28 rounded-full" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PanelSkeleton className="h-[32rem]" />
        <FormSkeleton fields={6} />
      </div>
    </LoadingPage>
  );
}
