import { LoadingPage, PageHeaderSkeleton, PanelSkeleton, Skeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** A document: tabs with the extracted data / preview, and the details column. Shown instantly while the page loads. */
export default function DocumentsDetailLoading() {
  return (
    <LoadingPage label={shellCopy.loading.document}>
      <PageHeaderSkeleton actions={2} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-64 rounded-full" />
          <PanelSkeleton className="h-[28rem]" />
        </div>
        <div className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-paper p-5">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col gap-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-4 w-32" />
            </div>
          ))}
        </div>
      </div>
    </LoadingPage>
  );
}
