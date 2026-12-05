import { RealtimeRefresh } from "@/components/app/realtime-refresh";
import { demoSamples, type DemoKind } from "@/lib/demo/samples";

/**
 * A new demo workspace gets its sample documents from the worker a few seconds after the visitor arrives (ADR-028).
 * Document lists only follow status changes of rows they already show, so until every sample is there this
 * re-renders the page as rows arrive. Renders nothing for regular organizations or once seeding is done.
 */
export function DemoSeedingRefresh({
  org,
  documentCount,
}: {
  org: { id: string; entity_kind: DemoKind; demo_expires_at: string | null };
  documentCount: number;
}) {
  if (!org.demo_expires_at || documentCount >= demoSamples(org.entity_kind).documents.length) return null;
  return <RealtimeRefresh orgId={org.id} tables={["documents"]} active />;
}
