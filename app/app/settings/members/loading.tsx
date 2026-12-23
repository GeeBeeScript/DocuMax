import { LoadingPage, PageHeaderSkeleton, PanelSkeleton, TableSkeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** Team: invite form, then members. Shown instantly while the page loads. */
export default function SettingsMembersLoading() {
  return (
    <LoadingPage label={shellCopy.loading.members}>
      <PageHeaderSkeleton />
      <PanelSkeleton className="h-40" />
      <TableSkeleton rows={4} columns={4} />
    </LoadingPage>
  );
}
