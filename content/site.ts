/**
 * Global site copy. All user-facing marketing text lives in /content as typed
 * config so components stay presentational (see docs/CONVENTIONS.md).
 */
export const siteConfig = {
  name: "DocuMax",
  tagline: "Paperwork in. Polished statements out.",
  description:
    "DocuMax turns supplier invoices and receipts into checked, structured data and polished monthly cost statements per property or job.",
  /** Canonical origin for metadata, sitemap and OG images. */
  url: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
} as const;

/**
 * The seller of record behind DocuMax, shown in the Terms of Service and the site footer (Paddle's website review
 * asks for it). Type it EXACTLY as it appears on the Paddle account: your full legal name if you sell as an
 * individual or sole trader, or the registered company name. `null` hides it.
 */
export const seller: { legalName: string | null } = {
  legalName: "Sodimu Oluwagbemiga Mitchel",
};

/** "DocuMax is operated by …" - used by the Terms intro and the footer. */
export const operatedBy = (legalName: string) => `${siteConfig.name} is operated by ${legalName}.`;

/** Shown in tables and PDFs where a value is missing (an en dash: the typographic "no value" mark). */
export const EMPTY_VALUE = "–";

/** Mailboxes on our own domain (forwarded to the team's inbox). Every page takes its address from here. */
const EMAIL_DOMAIN = "documax.online";
export const contactEmails = {
  general: `hello@${EMAIL_DOMAIN}`,
  sales: `sales@${EMAIL_DOMAIN}`,
  privacy: `privacy@${EMAIL_DOMAIN}`,
} as const;

/** Public marketing routes - used by the sitemap. */
export const publicRoutes = [
  "/",
  "/pricing",
  "/property-managers",
  "/contractors",
  "/signup",
  "/login",
  "/terms",
  "/privacy",
  "/refunds",
] as const;
