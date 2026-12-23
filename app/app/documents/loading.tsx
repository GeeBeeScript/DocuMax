import { LoadingPage, PageHeaderSkeleton, PanelSkeleton, TableSkeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** Documents: upload panel, then the document list. Shown instantly while the page loads. */
export default function DocumentsLoading() {
  return (
    <LoadingPage label={shellCopy.loading.documents}>
      <PageHeaderSkeleton />
      <PanelSkeleton className="h-56" />
      <TableSkeleton rows={6} columns={5} />
    </LoadingPage>
  );
}
