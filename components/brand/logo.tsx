import type { ComponentProps } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { siteConfig } from "@/content/site";

/** Logo artwork in public/brand/. The small version is drawn for 48 px and below (every on-screen use). */
export const LOGO_SRC = {
  small: "/brand/documax-icon-small.svg",
  large: "/brand/documax-icon.svg",
} as const;

export type LogoProps = ComponentProps<"span"> & {
  /** Hide the wordmark (sidebar collapsed, favicons, PDFs with tight headers). */
  markOnly?: boolean;
  /** Mark size in px (default 32). */
  size?: number;
};

/** DocuMax logo: the document-stack mark (rounded tile) plus wordmark. */
export function Logo({ markOnly = false, size = 32, className, ...props }: LogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-ink", className)} {...props}>
      <Image
        src={size > 48 ? LOGO_SRC.large : LOGO_SRC.small}
        width={size}
        height={size}
        alt={markOnly ? siteConfig.name : ""}
        unoptimized
        priority
        data-slot="logo-mark"
        className="shrink-0 rounded-[22%]"
      />
      {!markOnly && (
        <span className="font-heading text-xl font-extrabold tracking-tight">{siteConfig.name}</span>
      )}
    </span>
  );
}
