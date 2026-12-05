import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";
import { refundPolicy } from "@/content/legal";

export const metadata: Metadata = { title: refundPolicy.title, description: refundPolicy.intro };

export default function RefundPolicyPage() {
  return <LegalPage doc={refundPolicy} />;
}
