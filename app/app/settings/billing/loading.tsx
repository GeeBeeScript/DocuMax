import { CardGridSkeleton, LoadingPage, PageHeaderSkeleton, PanelSkeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** Billing: current plan, then the plans. Shown instantly while the page loads. */
export default function SettingsBillingLoading() {
  return (
    <LoadingPage label={shellCopy.loading.billing}>
      <PageHeaderSkeleton />
      <PanelSkeleton className="h-36" />
      <CardGridSkeleton count={3} />
    </LoadingPage>
  );
}
