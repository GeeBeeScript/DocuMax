import Link from "next/link";
import { Inbox } from "lucide-react";
import { shellCopy } from "@/content/app";

/** Top-bar shortcut to the review queue, with a count badge while records are waiting (99+ caps the badge). */
export function ReviewInboxButton({ count }: { count: number }) {
  return (
    <Link
      href="/app/review"
      aria-label={shellCopy.reviewInbox.label(count)}
      title={shellCopy.reviewInbox.label(count)}
      className="relative inline-flex size-10 items-center justify-center rounded-full text-ink transition-colors hover:bg-gray-100 focus-visible:ring-3 focus-visible:ring-ink/30 focus-visible:outline-none"
    >
      <Inbox aria-hidden className="size-5" />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-yellow px-1 text-[0.6875rem] font-bold text-ink tabular-nums ring-2 ring-paper"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}
