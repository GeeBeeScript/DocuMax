import { CardGridSkeleton, LoadingPage, PageHeaderSkeleton, Skeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** Properties / jobs: view toggle, then the cards. Shown instantly while the page loads. */
export default function EntitiesLoading() {
  return (
    <LoadingPage label={shellCopy.loading.entities}>
      <PageHeaderSkeleton actions={1} />
      <Skeleton className="h-10 w-48 rounded-full" />
      <CardGridSkeleton count={6} />
    </LoadingPage>
  );
}
