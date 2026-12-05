import type { Metadata } from "next";
import { DemoLauncher } from "@/components/marketing/demo-launcher";
import { tryDemoCopy, type DemoErrorCode } from "@/content/try-demo";

export const metadata: Metadata = { title: "Try the demo", description: tryDemoCopy.page.description };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const KINDS = ["property", "job"] as const;
const isKind = (v: unknown): v is (typeof KINDS)[number] => KINDS.includes(v as never);
const isError = (v: unknown): v is DemoErrorCode =>
  typeof v === "string" && Object.hasOwn(tryDemoCopy.page.errors, v);

export default async function DemoPage({ searchParams }: { searchParams: SearchParams }) {
  const { kind, error } = await searchParams;
  return (
    <DemoLauncher highlight={isKind(kind) ? kind : undefined} error={isError(error) ? error : undefined} />
  );
}
