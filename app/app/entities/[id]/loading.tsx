import { LoadingPage, PageHeaderSkeleton, StatTilesSkeleton, TableSkeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** A property / job: totals, then its records. Shown instantly while the page loads. */
export default function EntitiesDetailLoading() {
  return (
    <LoadingPage label={shellCopy.loading.entity}>
      <PageHeaderSkeleton actions={2} />
      <StatTilesSkeleton count={4} />
      <TableSkeleton rows={6} columns={5} />
    </LoadingPage>
  );
}
