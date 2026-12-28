import React, { useState } from "react";
import clsx from "clsx";
import { sanitizePreviewImageUrl } from "../lib/urlPolicy";

export type ServerMediaVariant = "icon" | "card" | "banner";

export interface ServerMediaProps {
  variant: ServerMediaVariant;
  src?: string | null;
  name: string;
  allowedHost?: string | null;
  allowedBlobUrls?: ReadonlySet<string>;
  className?: string;
  overlay?: React.ReactNode;
}

function getFallbackInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : "S";
}

/**
 * Renders server icon (1:1 circle), card cover (4:3), or detail banner (2.5:1) from R2 URLs
 * or session-registered local preview blob URLs. Falls back to flat tonal fills when blocked or missing.
 */
export const ServerMedia: React.FC<ServerMediaProps> = ({
  variant,
  src,
  name,
  allowedHost,
  allowedBlobUrls,
  className = "",
  overlay,
}) => {
  const safeSrc = sanitizePreviewImageUrl(src, allowedBlobUrls, allowedHost);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const hasError = safeSrc !== null && failedSrc === safeSrc;
  const showImage = Boolean(safeSrc) && !hasError;
  const initial = getFallbackInitial(name);

  if (variant === "icon") {
    return (
      <div
        className={clsx(
          "w-10 h-10 aspect-square rounded-full overflow-hidden shrink-0 bg-szz-surface-2 flex items-center justify-center",
          className
        )}
      >
        {showImage ? (
          <img
            src={safeSrc!}
            alt={name}
            loading="lazy"
            onError={() => setFailedSrc(safeSrc)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <span className="text-xs font-bold text-szz-matcha font-pixel select-none">
            {initial}
          </span>
        )}
      </div>
    );
  }

  const ratioClass = variant === "banner" ? "aspect-[2.5/1] rounded-2xl" : "aspect-[4/3] rounded-2xl";

  return (
    <div
      className={clsx(
        "w-full overflow-hidden bg-szz-surface-1 relative flex items-center justify-center",
        ratioClass,
        className
      )}
    >
      {showImage ? (
        <img
          src={safeSrc!}
          alt={name}
          loading="lazy"
          onError={() => setFailedSrc(safeSrc)}
          className="w-full h-full object-cover object-center"
        />
      ) : (
        <div
          className={clsx(
            "w-full h-full flex items-center justify-center px-4 text-center bg-szz-surface-1",
            overlay && "pb-8"
          )}
        >
          <span className="text-2xl font-bold text-szz-matcha font-pixel select-none truncate">
            {initial}
          </span>
        </div>
      )}
      {overlay}
    </div>
  );
};
