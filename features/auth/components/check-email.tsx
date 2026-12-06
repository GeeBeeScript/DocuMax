"use client";

import { useEffect, useState, useTransition } from "react";
import { MailCheck } from "lucide-react";
import { FormAlert } from "@/components/app/form-alert";
import { pillButtonVariants } from "@/components/brand/pill-button";
import { authContent } from "@/content/auth";
import { cn } from "@/lib/utils";
import { resendConfirmation } from "../actions";

/** Supabase sends at most one confirmation email per address per minute. */
export const RESEND_COOLDOWN_SECONDS = 60;

/** Shown after sign-up when the email must be confirmed: where the link went, tips, and a resend button. */
export function CheckEmail({
  email,
  next,
  onUseDifferent,
}: {
  email: string;
  next?: string;
  onUseDifferent: () => void;
}) {
  const copy = authContent.checkEmail;
  const [wait, setWait] = useState(RESEND_COOLDOWN_SECONDS);
  const [notice, setNotice] = useState<{ tone: "danger" | "success"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const resend = () =>
    startTransition(async () => {
      setNotice(null);
      const result = await resendConfirmation({ email, next });
      setNotice(result.ok ? { tone: "success", text: copy.resent } : { tone: "danger", text: result.error });
      setWait(RESEND_COOLDOWN_SECONDS);
    });

  return (
    <section aria-labelledby="check-email-title" className="flex flex-col gap-5">
      <div className="grid size-12 place-items-center rounded-2xl bg-yellow text-ink">
        <MailCheck aria-hidden className="size-6" />
      </div>
      <h2 id="check-email-title" className="text-2xl font-extrabold">
        {copy.title}
      </h2>
      <p role="status" className="text-ink-soft">
        {copy.sentTo(email)}
      </p>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
        {copy.tips.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
      {notice && <FormAlert tone={notice.tone}>{notice.text}</FormAlert>}
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={resend}
          disabled={pending || wait > 0}
          className={cn(pillButtonVariants({ variant: "outline", size: "lg" }), "w-full")}
        >
          {wait > 0 ? copy.resendIn(wait) : copy.resend}
        </button>
        <button
          type="button"
          onClick={onUseDifferent}
          className="text-sm font-semibold text-ink underline underline-offset-4"
        >
          {copy.useDifferent}
        </button>
      </div>
    </section>
  );
}
