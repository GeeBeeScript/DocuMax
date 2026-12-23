import { LoadingPage, PageHeaderSkeleton, PanelSkeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** Import & export: the two panels. Shown instantly while the page loads. */
export default function DataLoading() {
  return (
    <LoadingPage label={shellCopy.loading.data}>
      <PageHeaderSkeleton />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <PanelSkeleton className="h-72" />
        <PanelSkeleton className="h-72" />
      </div>
    </LoadingPage>
  );
}
