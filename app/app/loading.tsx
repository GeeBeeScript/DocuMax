import { CardGridSkeleton, LoadingPage, PageHeaderSkeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** Dashboard: greeting, then the getting-started cards. Shown instantly while the page loads. */
export default function DashboardLoading() {
  return (
    <LoadingPage label={shellCopy.loading.dashboard}>
      <PageHeaderSkeleton />
      <CardGridSkeleton count={3} />
    </LoadingPage>
  );
}
