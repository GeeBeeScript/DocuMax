import { FormSkeleton, LoadingPage, PageHeaderSkeleton } from "@/components/app/skeleton";
import { shellCopy } from "@/content/app";

/** Settings pages without their own placeholder: a form. Shown instantly while the page loads. */
export default function SettingsLoading() {
  return (
    <LoadingPage label={shellCopy.loading.settings}>
      <PageHeaderSkeleton />
      <FormSkeleton fields={4} />
    </LoadingPage>
  );
}
