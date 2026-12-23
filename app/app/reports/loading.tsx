import { LoadingPage, PageHeaderSkeleton, TableSkeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** Reports: generate actions, then past reports. Shown instantly while the page loads. */
export default function ReportsLoading() {
  return (
    <LoadingPage label={shellCopy.loading.reports}>
      <PageHeaderSkeleton actions={2} />
      <TableSkeleton rows={6} columns={5} />
    </LoadingPage>
  );
}
