import { LoadingPage, PageHeaderSkeleton, Skeleton, TableSkeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** Audit log: filters, then entries. Shown instantly while the page loads. */
export default function SettingsAuditLoading() {
  return (
    <LoadingPage label={shellCopy.loading.audit}>
      <PageHeaderSkeleton />
      <div className="flex flex-wrap items-end gap-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-10 w-40 rounded-xl" />
        ))}
      </div>
      <TableSkeleton rows={10} columns={5} />
    </LoadingPage>
  );
}
