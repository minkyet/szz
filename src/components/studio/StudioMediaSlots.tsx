import React, { useRef, useState } from "react";
import clsx from "clsx";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { STUDIO_COPY } from "../../copy/studio";
import { ALLOWED_STUDIO_IMAGE_MIME_TYPES } from "../../lib/studioSession";
import { ServerMedia } from "../ServerMedia";
import { Alert, Button } from "../ui";

export interface StudioMediaSlotsProps {
  name: string;
  iconUrl: string | null;
  bannerUrl: string | null;
  allowedBlobUrls: ReadonlySet<string>;
  onSelectIcon: (file: File) => void;
  onRemoveIcon: () => void;
  onSelectBanner: (file: File) => void;
  onRemoveBanner: () => void;
  error?: string | null;
}

const IMAGE_ACCEPT = ALLOWED_STUDIO_IMAGE_MIME_TYPES.join(",");

export const StudioMediaSlots: React.FC<StudioMediaSlotsProps> = ({
  name,
  iconUrl,
  bannerUrl,
  allowedBlobUrls,
  onSelectIcon,
  onRemoveIcon,
  onSelectBanner,
  onRemoveBanner,
  error,
}) => {
  const iconInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const [dragTarget, setDragTarget] = useState<"icon" | "banner" | null>(null);

  const displayName = name.trim() || "S";

  const handleDrop = (
    event: React.DragEvent<HTMLDivElement>,
    target: "icon" | "banner"
  ) => {
    event.preventDefault();
    setDragTarget(null);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    if (target === "icon") {
      onSelectIcon(file);
    } else {
      onSelectBanner(file);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold text-szz-text">{STUDIO_COPY.media.sectionTitle}</h2>
        <span className="text-xs text-szz-subtext-0">{STUDIO_COPY.media.formatHint}</span>
      </div>

      {error && <Alert variant="danger">{error}</Alert>}

      <div className="grid grid-cols-1 gap-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragTarget("icon");
          }}
          onDragLeave={() => setDragTarget((prev) => (prev === "icon" ? null : prev))}
          onDrop={(e) => handleDrop(e, "icon")}
          className={clsx(
            "rounded-2xl border bg-szz-surface-0 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors duration-150",
            dragTarget === "icon" ? "border-szz-matcha" : "border-szz-border"
          )}
        >
          <div className="flex items-center gap-4 min-w-0">
            {iconUrl ? (
              <ServerMedia
                variant="icon"
                src={iconUrl}
                name={displayName}
                allowedBlobUrls={allowedBlobUrls}
                className="w-16 h-16"
              />
            ) : (
              <div className="w-16 h-16 aspect-square rounded-full bg-szz-surface-1 flex items-center justify-center shrink-0">
                <ImagePlus className="w-5 h-5 text-szz-subtext-0" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-bold text-szz-text">{STUDIO_COPY.media.iconLabel}</p>
              <p className="text-xs text-szz-subtext-0">
                {iconUrl ? STUDIO_COPY.media.formatHint : STUDIO_COPY.media.iconEmpty}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={iconInputRef}
              type="file"
              accept={IMAGE_ACCEPT}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) onSelectIcon(file);
              }}
              className="hidden"
              tabIndex={-1}
              aria-hidden="true"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => iconInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{iconUrl ? STUDIO_COPY.media.changeButton : STUDIO_COPY.media.uploadButton}</span>
            </Button>
            {iconUrl && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onRemoveIcon}
                className="text-szz-berry hover:text-szz-berry"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{STUDIO_COPY.media.removeButton}</span>
              </Button>
            )}
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragTarget("banner");
          }}
          onDragLeave={() => setDragTarget((prev) => (prev === "banner" ? null : prev))}
          onDrop={(e) => handleDrop(e, "banner")}
          className={clsx(
            "rounded-2xl border bg-szz-surface-0 p-4 space-y-4 transition-colors duration-150",
            dragTarget === "banner" ? "border-szz-matcha" : "border-szz-border"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-szz-text">{STUDIO_COPY.media.bannerLabel}</p>
              <p className="text-xs text-szz-subtext-0">
                {bannerUrl ? STUDIO_COPY.media.formatHint : STUDIO_COPY.media.bannerEmpty}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={bannerInputRef}
                type="file"
                accept={IMAGE_ACCEPT}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) onSelectBanner(file);
                }}
                className="hidden"
                tabIndex={-1}
                aria-hidden="true"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => bannerInputRef.current?.click()}
              >
                <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {bannerUrl ? STUDIO_COPY.media.changeButton : STUDIO_COPY.media.uploadButton}
                </span>
              </Button>
              {bannerUrl && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onRemoveBanner}
                  className="text-szz-berry hover:text-szz-berry"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{STUDIO_COPY.media.removeButton}</span>
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div className="space-y-1.5">
              <span className="text-xs text-szz-subtext-0 block">
                {STUDIO_COPY.media.bannerPreviewDetail}
              </span>
              {bannerUrl ? (
                <ServerMedia
                  variant="banner"
                  src={bannerUrl}
                  name={displayName}
                  allowedBlobUrls={allowedBlobUrls}
                />
              ) : (
                <div className="w-full aspect-[2.5/1] rounded-2xl bg-szz-surface-1 flex items-center justify-center text-xs text-szz-subtext-0">
                  2.5:1
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="text-xs text-szz-subtext-0 block">
                {STUDIO_COPY.media.bannerPreviewCard}
              </span>
              {bannerUrl ? (
                <ServerMedia
                  variant="card"
                  src={bannerUrl}
                  name={displayName}
                  allowedBlobUrls={allowedBlobUrls}
                  overlay={
                    <div className="absolute inset-x-0 bottom-0 pt-10 pb-3 px-3.5 bg-gradient-to-t from-black/80 via-black/45 to-transparent flex items-end">
                      <span className="text-base font-bold leading-snug text-white truncate">
                        {name.trim() || STUDIO_COPY.fields.namePlaceholder}
                      </span>
                    </div>
                  }
                />
              ) : (
                <div className="w-full aspect-[4/3] rounded-2xl bg-szz-surface-1 flex items-center justify-center text-xs text-szz-subtext-0">
                  4:3
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
