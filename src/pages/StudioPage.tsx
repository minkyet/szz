import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowUpRight, Eye, Plus, RotateCcw, Trash2 } from "lucide-react";
import { ServerDetail } from "../components/ServerDetail";
import { StudioMarkdownEditor } from "../components/studio/StudioMarkdownEditor";
import { StudioMediaSlots } from "../components/studio/StudioMediaSlots";
import { Alert, Button, ConfirmModal, FormField, Input } from "../components/ui";
import { STUDIO_COPY } from "../copy/studio";
import { useLinearScroll } from "../hooks/useLinearScroll";
import {
  MAX_STUDIO_EXTERNAL_LINKS,
  isStudioDraftDirty,
  studioChannelToCatalogItem,
  type StudioChannelData,
  type StudioSessionState,
  type StudioTransitionResult,
  type StudioValidationErrors,
  type StudioValidationField,
} from "../lib/studioSession";

export interface StudioPageProps {
  session: StudioSessionState | null;
  onCreateChannel: () => void;
  onUpdateDraft: (updater: (prev: StudioChannelData) => StudioChannelData) => void;
  onRegisterLocalImage: (
    file: File
  ) => { ok: true; url: string } | { ok: false; error: string };
  onSave: () => StudioTransitionResult;
  onRevertDraft: () => void;
  onPublish: () => StudioTransitionResult;
  onUnpublish: () => void;
  onDeleteChannel: () => void;
  onOpenPublicDetail: (serverId: string) => void;
  initialPreviewMode?: boolean;
  initialValidationErrors?: StudioValidationErrors;
}

const VALIDATION_FIELD_ORDER: readonly StudioValidationField[] = [
  "name",
  "serverAddress",
  "externalLinks",
  "whitelistApplyUrl",
];

export const StudioPage: React.FC<StudioPageProps> = ({
  session,
  onCreateChannel,
  onUpdateDraft,
  onRegisterLocalImage,
  onSave,
  onRevertDraft,
  onPublish,
  onUnpublish,
  onDeleteChannel,
  onOpenPublicDetail,
  initialPreviewMode = false,
  initialValidationErrors,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  useLinearScroll(scrollContainerRef);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const addressInputRef = useRef<HTMLInputElement>(null);
  const externalLinkUrlRefs = useRef<Array<HTMLInputElement | null>>([]);
  const applyUrlInputRef = useRef<HTMLInputElement>(null);

  const applyUrlErrorId = useId();
  const externalLinksIdPrefix = useId();

  const [previewMode, setPreviewMode] = useState(initialPreviewMode);
  const [validationErrors, setValidationErrors] = useState<StudioValidationErrors>(
    initialValidationErrors ?? {}
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const channelId = session?.saved.id ?? null;
  useEffect(() => {
    if (!channelId) {
      setPreviewMode(false);
      setValidationErrors({});
      setStatusNotice(null);
      setMediaError(null);
      setIsDeleteModalOpen(false);
    }
  }, [channelId]);

  const draftForPreview = session?.draft ?? null;
  const previewServer = useMemo(
    () => (previewMode && draftForPreview ? studioChannelToCatalogItem(draftForPreview) : null),
    [previewMode, draftForPreview]
  );

  if (previewMode && session && previewServer) {
    return (
      <ServerDetail
        server={previewServer}
        status="NotInstalled"
        progress={null}
        isOperating={false}
        serverStatus={{ status: "unknown" }}
        allowedBlobUrls={session.blobUrls}
        isStudioPreview={true}
        onBack={() => setPreviewMode(false)}
        onInstall={() => {}}
        onLaunch={() => {}}
        onUninstall={() => {}}
      />
    );
  }

  if (!session) {
    return (
      <div
        ref={scrollContainerRef}
        className="flex-1 flex flex-col h-full overflow-y-auto bg-szz-base text-szz-text select-none"
      >
        <div className="w-full max-w-[800px] mx-auto px-4 sm:px-6 py-10 sm:py-16">
          <div className="rounded-2xl bg-szz-surface-1 p-8 space-y-5">
            <div className="space-y-2">
              <h1 className="text-[32px] leading-tight font-bold text-szz-text font-pixel">
                {STUDIO_COPY.startScreen.title}
              </h1>
              <p className="text-base leading-relaxed text-szz-subtext-1">
                {STUDIO_COPY.startScreen.subtitle}
              </p>
            </div>

            <Alert variant="info">{STUDIO_COPY.sessionNotice}</Alert>

            <div>
              <Button variant="primary" size="md" onClick={onCreateChannel}>
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{STUDIO_COPY.startScreen.createCta}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const { draft, saved } = session;
  const isPublic = saved.visibility === "public";
  const isDirty = isStudioDraftDirty(session);
  const errorEntries = VALIDATION_FIELD_ORDER.filter((field) => Boolean(validationErrors[field]));

  const focusFirstError = (errors: StudioValidationErrors) => {
    const firstField = VALIDATION_FIELD_ORDER.find((field) => Boolean(errors[field]));
    if (!firstField) return;
    if (firstField === "name") {
      nameInputRef.current?.focus();
    } else if (firstField === "serverAddress") {
      addressInputRef.current?.focus();
    } else if (firstField === "externalLinks") {
      const firstIndex = Object.keys(errors.externalLinkErrors ?? {})
        .map(Number)
        .sort((a, b) => a - b)[0];
      if (firstIndex !== undefined) {
        externalLinkUrlRefs.current[firstIndex]?.focus();
      }
    } else if (firstField === "whitelistApplyUrl") {
      applyUrlInputRef.current?.focus();
    }
  };

  const clearFieldError = (field: StudioValidationField) => {
    if (!validationErrors[field]) return;
    setValidationErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const clearExternalLinkError = (index: number) => {
    if (!validationErrors.externalLinkErrors?.[index] && !validationErrors.externalLinks) {
      return;
    }
    setValidationErrors((prev) => {
      const nextRowErrors = { ...(prev.externalLinkErrors ?? {}) };
      delete nextRowErrors[index];
      const next = { ...prev };
      if (Object.keys(nextRowErrors).length > 0) {
        next.externalLinkErrors = nextRowErrors;
      } else {
        delete next.externalLinkErrors;
        delete next.externalLinks;
      }
      return next;
    });
  };

  const handleSave = () => {
    const res = onSave();
    if (!res.ok) {
      setStatusNotice(null);
      setValidationErrors(res.errors);
      focusFirstError(res.errors);
      return;
    }
    setValidationErrors({});
    setStatusNotice(STUDIO_COPY.status.saved);
  };

  const handlePublish = () => {
    const res = onPublish();
    if (!res.ok) {
      setStatusNotice(null);
      setValidationErrors(res.errors);
      focusFirstError(res.errors);
      return;
    }
    setValidationErrors({});
    setStatusNotice(STUDIO_COPY.status.published);
  };

  const handleUnpublish = () => {
    onUnpublish();
    setValidationErrors({});
    setStatusNotice(STUDIO_COPY.status.unpublished);
  };

  const handleRevert = () => {
    onRevertDraft();
    setValidationErrors({});
    setStatusNotice(null);
    setMediaError(null);
  };

  const handleSelectMedia = (slot: "icon" | "banner", file: File) => {
    const res = onRegisterLocalImage(file);
    if (!res.ok) {
      setMediaError(res.error);
      return;
    }
    setMediaError(null);
    onUpdateDraft((prev) =>
      slot === "icon" ? { ...prev, iconUrl: res.url } : { ...prev, bannerUrl: res.url }
    );
  };

  const handleAddExternalLink = () => {
    if (draft.externalLinks.length >= MAX_STUDIO_EXTERNAL_LINKS) return;
    onUpdateDraft((prev) => ({
      ...prev,
      externalLinks: [...prev.externalLinks, { label: "", url: "" }],
    }));
  };

  const handleUpdateExternalLink = (
    index: number,
    patch: Partial<{ label: string; url: string }>
  ) => {
    clearExternalLinkError(index);
    onUpdateDraft((prev) => ({
      ...prev,
      externalLinks: prev.externalLinks.map((item, i) =>
        i === index ? { ...item, ...patch } : item
      ),
    }));
  };

  const handleRemoveExternalLink = (index: number) => {
    setValidationErrors((prev) => {
      const next = { ...prev };
      delete next.externalLinkErrors;
      delete next.externalLinks;
      return next;
    });
    onUpdateDraft((prev) => ({
      ...prev,
      externalLinks: prev.externalLinks.filter((_, i) => i !== index),
    }));
  };

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 flex flex-col h-full overflow-y-auto bg-szz-base text-szz-text select-none"
    >
      <div className="w-full max-w-[800px] mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
        <div className="rounded-2xl bg-szz-surface-1 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-szz-surface-2 text-xs font-bold text-szz-text">
                <span
                  className={clsx(
                    "w-2 h-2 rounded-full shrink-0",
                    isPublic ? "bg-szz-matcha" : "bg-szz-overlay-2"
                  )}
                  aria-hidden="true"
                />
                <span>{isPublic ? STUDIO_COPY.status.public : STUDIO_COPY.status.private}</span>
              </span>

              {isDirty && (
                <span className="text-xs text-szz-subtext-1">{STUDIO_COPY.status.dirty}</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isDirty && (
                <Button variant="ghost" size="sm" onClick={handleRevert}>
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{STUDIO_COPY.actions.revert}</span>
                </Button>
              )}

              <Button variant="ghost" size="sm" onClick={() => setPreviewMode(true)}>
                <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{STUDIO_COPY.actions.preview}</span>
              </Button>

              {isPublic && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpenPublicDetail(saved.id)}
                >
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{STUDIO_COPY.actions.openPublicDetail}</span>
                </Button>
              )}

              <Button variant="primary" size="sm" onClick={handleSave}>
                {STUDIO_COPY.actions.save}
              </Button>
            </div>
          </div>

          <p className="text-xs text-szz-subtext-0 leading-relaxed">{STUDIO_COPY.sessionNotice}</p>
        </div>

        {statusNotice && <Alert variant="success">{statusNotice}</Alert>}

        {errorEntries.length > 0 && (
          <Alert variant="danger">
            <div className="space-y-1">
              <p className="font-bold">{STUDIO_COPY.validationSummaryTitle}</p>
              <ul className="list-disc pl-5 space-y-0.5">
                {errorEntries.map((field) => (
                  <li key={field}>{validationErrors[field]}</li>
                ))}
              </ul>
            </div>
          </Alert>
        )}

        <section className="space-y-4">
          <h2 className="text-xl font-bold text-szz-text">{STUDIO_COPY.fields.sectionTitle}</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label={STUDIO_COPY.fields.nameLabel}
              htmlFor="studio-server-name"
              error={validationErrors.name}
            >
              <Input
                ref={nameInputRef}
                id="studio-server-name"
                value={draft.name}
                onChange={(e) => {
                  clearFieldError("name");
                  onUpdateDraft((prev) => ({ ...prev, name: e.target.value }));
                }}
                placeholder={STUDIO_COPY.fields.namePlaceholder}
                aria-invalid={Boolean(validationErrors.name)}
                className="select-text cursor-text"
              />
            </FormField>

            <FormField
              label={STUDIO_COPY.fields.addressLabel}
              htmlFor="studio-server-address"
              error={validationErrors.serverAddress}
            >
              <Input
                ref={addressInputRef}
                id="studio-server-address"
                value={draft.serverAddress}
                onChange={(e) => {
                  clearFieldError("serverAddress");
                  onUpdateDraft((prev) => ({ ...prev, serverAddress: e.target.value }));
                }}
                placeholder={STUDIO_COPY.fields.addressPlaceholder}
                aria-invalid={Boolean(validationErrors.serverAddress)}
                className="select-text cursor-text"
              />
            </FormField>
          </div>

          <FormField label={STUDIO_COPY.fields.taglineLabel} htmlFor="studio-server-tagline">
            <Input
              id="studio-server-tagline"
              value={draft.tagline}
              onChange={(e) => onUpdateDraft((prev) => ({ ...prev, tagline: e.target.value }))}
              placeholder={STUDIO_COPY.fields.taglinePlaceholder}
              className="select-text cursor-text"
            />
          </FormField>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-szz-text">
                  {STUDIO_COPY.externalLinks.label}
                </span>
                <span className="text-xs text-szz-subtext-0">
                  {draft.externalLinks.length}/{MAX_STUDIO_EXTERNAL_LINKS}
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                disabled={draft.externalLinks.length >= MAX_STUDIO_EXTERNAL_LINKS}
                onClick={handleAddExternalLink}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{STUDIO_COPY.externalLinks.addButton}</span>
              </Button>
            </div>

            {draft.externalLinks.length > 0 && (
              <div className="space-y-2">
                {draft.externalLinks.map((link, index) => {
                  const rowError = validationErrors.externalLinkErrors?.[index];
                  const rowErrorId = `${externalLinksIdPrefix}-err-${index}`;
                  return (
                    <div key={index} className="space-y-1">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <Input
                          value={link.label}
                          aria-label={`${STUDIO_COPY.externalLinks.namePlaceholder} ${index + 1}`}
                          onChange={(e) =>
                            handleUpdateExternalLink(index, { label: e.target.value })
                          }
                          placeholder={STUDIO_COPY.externalLinks.namePlaceholder}
                          className="sm:w-44 shrink-0 select-text cursor-text"
                        />
                        <Input
                          ref={(el) => {
                            externalLinkUrlRefs.current[index] = el;
                          }}
                          type="url"
                          value={link.url}
                          aria-label={`${STUDIO_COPY.externalLinks.label} URL ${index + 1}`}
                          aria-invalid={Boolean(rowError)}
                          aria-describedby={rowError ? rowErrorId : undefined}
                          onChange={(e) =>
                            handleUpdateExternalLink(index, { url: e.target.value })
                          }
                          placeholder={STUDIO_COPY.externalLinks.urlPlaceholder}
                          className="flex-1 select-text cursor-text"
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`${STUDIO_COPY.externalLinks.removeButton} ${index + 1}`}
                          onClick={() => handleRemoveExternalLink(index)}
                          className="shrink-0 text-szz-subtext-1 hover:text-szz-berry"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </Button>
                      </div>
                      {rowError && (
                        <p id={rowErrorId} role="alert" className="text-xs text-szz-berry">
                          {rowError}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-bold text-szz-text">
                {STUDIO_COPY.whitelist.toggleLabel}
              </span>

              <button
                type="button"
                role="switch"
                aria-checked={draft.whitelistEnabled}
                aria-label={STUDIO_COPY.whitelist.toggleLabel}
                onClick={() => {
                  clearFieldError("whitelistApplyUrl");
                  onUpdateDraft((prev) => ({
                    ...prev,
                    whitelistEnabled: !prev.whitelistEnabled,
                  }));
                }}
                className={clsx(
                  "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha focus-visible:ring-offset-2 focus-visible:ring-offset-szz-base",
                  draft.whitelistEnabled ? "bg-szz-matcha" : "bg-szz-overlay-1"
                )}
              >
                <span
                  className={clsx(
                    "inline-block h-4 w-4 rounded-full bg-szz-surface-0 transition-transform duration-150",
                    draft.whitelistEnabled ? "translate-x-6" : "translate-x-1"
                  )}
                />
              </button>
            </div>

            {draft.whitelistEnabled && (
              <FormField
                label={STUDIO_COPY.whitelist.applyUrlLabel}
                htmlFor="studio-whitelist-apply-url"
              >
                <Input
                  ref={applyUrlInputRef}
                  id="studio-whitelist-apply-url"
                  type="url"
                  value={draft.whitelistApplyUrl}
                  onChange={(e) => {
                    clearFieldError("whitelistApplyUrl");
                    onUpdateDraft((prev) => ({
                      ...prev,
                      whitelistApplyUrl: e.target.value,
                    }));
                  }}
                  placeholder={STUDIO_COPY.whitelist.applyUrlPlaceholder}
                  aria-invalid={Boolean(validationErrors.whitelistApplyUrl)}
                  aria-describedby={
                    validationErrors.whitelistApplyUrl ? applyUrlErrorId : undefined
                  }
                  className="select-text cursor-text"
                />
                {validationErrors.whitelistApplyUrl && (
                  <p
                    id={applyUrlErrorId}
                    role="alert"
                    className="text-xs text-szz-berry leading-relaxed"
                  >
                    {validationErrors.whitelistApplyUrl}
                  </p>
                )}
              </FormField>
            )}
          </div>
        </section>

        <StudioMediaSlots
          name={draft.name}
          iconUrl={draft.iconUrl}
          bannerUrl={draft.bannerUrl}
          allowedBlobUrls={session.blobUrls}
          onSelectIcon={(file) => handleSelectMedia("icon", file)}
          onRemoveIcon={() => onUpdateDraft((prev) => ({ ...prev, iconUrl: null }))}
          onSelectBanner={(file) => handleSelectMedia("banner", file)}
          onRemoveBanner={() => onUpdateDraft((prev) => ({ ...prev, bannerUrl: null }))}
          error={mediaError}
        />

        <section className="space-y-3">
          <h2 className="text-xl font-bold text-szz-text">{STUDIO_COPY.editor.sectionTitle}</h2>
          <StudioMarkdownEditor
            value={draft.descriptionMd}
            onChange={(nextMd) => onUpdateDraft((prev) => ({ ...prev, descriptionMd: nextMd }))}
            allowedBlobUrls={session.blobUrls}
            onInsertLocalImage={(file) => {
              const res = onRegisterLocalImage(file);
              return res.ok ? res.url : null;
            }}
          />
        </section>

        <section className="border-t border-szz-border pt-6 mt-4 space-y-3">
          <h2 className="text-base font-bold text-szz-text">{STUDIO_COPY.dangerZone.title}</h2>
          <div className="rounded-2xl border border-szz-berry/40 divide-y divide-szz-border bg-szz-surface-0 overflow-hidden">
            <div className="p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <h3 className="text-sm font-bold text-szz-text">
                  {STUDIO_COPY.dangerZone.visibilityTitle}
                </h3>
                <p className="text-xs text-szz-subtext-0 leading-relaxed">
                  {isPublic
                    ? STUDIO_COPY.dangerZone.visibilityDescriptionPublic
                    : STUDIO_COPY.dangerZone.visibilityDescriptionPrivate}
                </p>
              </div>
              {isPublic ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleUnpublish}
                  className="shrink-0"
                >
                  {STUDIO_COPY.actions.unpublish}
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handlePublish}
                  className="shrink-0"
                >
                  {STUDIO_COPY.actions.publish}
                </Button>
              )}
            </div>

            <div className="p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <h3 className="text-sm font-bold text-szz-text">
                  {STUDIO_COPY.dangerZone.deleteTitle}
                </h3>
                <p className="text-xs text-szz-subtext-0 leading-relaxed">
                  {STUDIO_COPY.dangerZone.deleteDescription}
                </p>
              </div>
              <Button
                variant="danger"
                size="sm"
                onClick={() => setIsDeleteModalOpen(true)}
                className="shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{STUDIO_COPY.actions.deleteChannel}</span>
              </Button>
            </div>
          </div>
        </section>
      </div>

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        variant="danger"
        title={STUDIO_COPY.deleteModal.title}
        confirmLabel={STUDIO_COPY.deleteModal.confirmLabel}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={() => {
          setIsDeleteModalOpen(false);
          onDeleteChannel();
        }}
      >
        <p className="text-szz-subtext-1">{STUDIO_COPY.deleteModal.description}</p>
      </ConfirmModal>
    </div>
  );
};
