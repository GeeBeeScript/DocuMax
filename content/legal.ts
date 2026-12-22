import { contactEmails, operatedBy, seller } from "./site";
/**
 * Terms of Service, Privacy Policy and Refund Policy, in effect from launch (2026-12-06, owner decision). They describe
 * how DocuMax actually works (data, sub-processors, retention) and have not been reviewed by a lawyer. The seller's
 * legal name comes from `seller` in content/site.ts. `draftNotice` shows a banner on a page if one is ever needed again.
 */

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

export interface LegalDocument {
  title: string;
  updated: string;
  draftNotice: string | null;
  intro: string;
  sections: LegalSection[];
}

export const terms: LegalDocument = {
  title: "Terms of Service",
  updated: "2026-12-06",
  draftNotice: null,
  intro: [
    "These terms govern your organization's use of DocuMax, a service that turns supplier invoices and receipts into checked, structured data and reports.",
    seller.legalName ? operatedBy(seller.legalName) : null,
  ]
    .filter(Boolean)
    .join(" "),
  sections: [
    {
      heading: "Your account and organization",
      paragraphs: [
        "You need an account to use DocuMax. The person who creates an organization is its owner and is responsible for who they invite and which roles they give.",
        "Keep your password confidential. Tell us right away if you think your account has been used without permission.",
      ],
    },
    {
      heading: "Your data",
      paragraphs: [
        "Documents you upload and the data extracted from them belong to your organization. We process them only to provide the service: reading the text, extracting fields, validating them, and producing the reports you ask for.",
        "AI extraction proposes values; your reviewers approve them. Figures in statements are calculated by DocuMax from approved data. You remain responsible for checking documents before relying on them.",
      ],
    },
    {
      heading: "Plans, billing and limits",
      paragraphs: [
        "Paid plans renew automatically each month or year until canceled. Payments are processed by Paddle.com, our reseller and merchant of record, which also handles sales tax and VAT. Cancellations and downgrades take effect at the end of the current period. Refunds are covered by our Refund Policy.",
        "Each plan includes a monthly number of documents and seats. When a limit is reached, new uploads or invites are paused until the next month or an upgrade.",
      ],
    },
    {
      heading: "Acceptable use",
      paragraphs: [
        "Don't upload content you don't have the right to process, try to access other organizations' data, overload or probe the service, or use it for anything unlawful.",
      ],
    },
    {
      heading: "Ending your use",
      paragraphs: [
        "Owners can export their data at any time and delete their organization, which permanently removes its documents, data and files.",
        "We may suspend accounts that break these terms or leave invoices unpaid, after notice where possible.",
      ],
    },
    {
      heading: "Liability",
      paragraphs: [
        "DocuMax is provided as is. To the extent the law allows, our liability is limited to the fees you paid in the twelve months before a claim.",
      ],
    },
  ],
};

export const privacy: LegalDocument = {
  title: "Privacy Policy",
  updated: "2026-12-06",
  draftNotice: null,
  intro: "This policy explains what personal data DocuMax processes, why, and the choices you have.",
  sections: [
    {
      heading: "What we collect",
      paragraphs: [
        "Account data: your name, email address and password (stored hashed by our authentication provider).",
        "Organization data: the documents your team uploads and the data extracted from them. These can contain names and addresses of suppliers or clients; we process them on your organization's behalf.",
        "Usage data: which actions were taken and when (the audit log your owners and admins can see), and error reports without personal details.",
      ],
    },
    {
      heading: "How we use it",
      paragraphs: [
        "To run the service: extraction, validation, review, reports, billing and support. We don't sell personal data and don't use your documents to train AI models.",
      ],
    },
    {
      heading: "Service providers",
      paragraphs: [
        "Supabase (database, authentication, file storage), our cloud server provider (application hosting and queues), Paddle (payments, as merchant of record), Sentry (error reports, scrubbed of personal details), and an AI model provider for extraction, configured so prompts are not retained or used for training.",
      ],
    },
    {
      heading: "Retention",
      paragraphs: [
        "Organization data is kept while the organization exists. Deleting an organization removes its documents, data and files immediately; backups expire on our provider's schedule.",
      ],
    },
    {
      heading: "Your rights",
      paragraphs: [
        `You can access and export your organization's data in the app, correct your profile, and ask us to delete your account. Contact ${contactEmails.privacy}.`,
      ],
    },
    {
      heading: "Cookies",
      paragraphs: [
        "We use only the cookies needed to keep you signed in. There are no analytics or advertising cookies, so there's no cookie banner.",
      ],
    },
  ],
};

/**
 * Days after the first payment for a paid plan in which a full refund is given (owner decision 2026-12-05: 14 days from
 * the first payment; renewals only if unused - ADR-027).
 */
export const REFUND_WINDOW_DAYS = 14;

export const refundPolicy: LegalDocument = {
  title: "Refund Policy",
  updated: "2026-12-06",
  draftNotice: null,
  intro: `If DocuMax isn't right for you, you can get a full refund within ${REFUND_WINDOW_DAYS} days of your first payment for a paid plan.`,
  sections: [
    {
      heading: `Full refund within ${REFUND_WINDOW_DAYS} days of your first payment`,
      paragraphs: [
        `Ask within ${REFUND_WINDOW_DAYS} days of your first payment for a paid plan and we'll refund the full amount you paid, including any tax charged.`,
        "The free trial and the Free plan cost nothing, so there's nothing to refund. Because you can try every feature during the trial first, the refund window is counted from your first payment, not from when you signed up.",
      ],
    },
    {
      heading: "Renewals",
      paragraphs: [
        `Monthly and yearly renewals are refunded in full if you ask within ${REFUND_WINDOW_DAYS} days of the renewal and nobody in your organization has uploaded or processed a document since it. Otherwise renewals aren't refunded, so cancel before the next renewal date to avoid being charged.`,
      ],
    },
    {
      heading: "How to ask for a refund",
      paragraphs: [
        `Email ${contactEmails.general} from the address on your account and include your organization's name, or reply to the receipt you received from Paddle.`,
        "The refund goes back to the payment method you used. How long it takes to appear depends on your bank or card provider.",
      ],
    },
    {
      heading: "Canceling",
      paragraphs: [
        "You can cancel at any time from your billing settings, and you won't be charged again. Your plan stays active until the end of the period you've paid for.",
      ],
    },
    {
      heading: "Our payment partner",
      paragraphs: [
        "Payments are processed by Paddle.com, our reseller and merchant of record, which issues refunds on our behalf. Nothing in this policy limits your rights under Paddle's buyer terms or the law where you live.",
      ],
    },
  ],
};
