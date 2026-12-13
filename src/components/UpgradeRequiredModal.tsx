import React, { useEffect, useState } from "react";
import { AlertCircle, AlertTriangle, ExternalLink, X } from "lucide-react";
import { COMMON_COPY } from "../copy/common";
import { ERROR_CONTEXT_MESSAGES, extractErrorMessage, sanitizeErrorDetail } from "../copy/errors";
import { LAUNCHER_COPY } from "../copy/launcher";
import { LAUNCHER_DOWNLOAD_URL, UpgradeRequiredInfo } from "../types/launcher";
import { Alert, Button, Modal } from "./ui";

export type UpgradeDownloadResult =
  | { ok: true }
  | { ok: false; error: string; downloadUrl: string };

/**
 * Opens the fixed szz download URL (ignoring any remote URL until Phase 6 auto-updater lands)
 * and captures failures so the modal can surface inline fallback text.
 */
export async function executeUpgradeDownload(
  openExternalUrl: (url: string) => Promise<void>
): Promise<UpgradeDownloadResult> {
  try {
    await openExternalUrl(LAUNCHER_DOWNLOAD_URL);
    return { ok: true };
  } catch (err) {
    const detail = sanitizeErrorDetail(extractErrorMessage(err));
    return {
      ok: false,
      error: detail || ERROR_CONTEXT_MESSAGES.externalUrl,
      downloadUrl: LAUNCHER_DOWNLOAD_URL,
    };
  }
}

export function formatMinVersionLabel(minVersion?: string | null): string {
  return minVersion?.trim() || LAUNCHER_COPY.upgradeModal.defaultMinVersion;
}

export interface UpgradeWarningBannerProps {
  upgradeInfo: UpgradeRequiredInfo;
  onOpenUpgradeModal: () => void;
}

export const UpgradeWarningBanner: React.FC<UpgradeWarningBannerProps> = ({
  upgradeInfo,
  onOpenUpgradeModal,
}) => {
  const minVersionLabel = formatMinVersionLabel(upgradeInfo.minVersion);

  return (
    <div className="bg-szz-amber/15 border-b border-szz-border text-szz-text px-4 py-2.5 text-xs flex items-center justify-between gap-3 shrink-0 z-20">
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-4 h-4 text-szz-amber shrink-0" aria-hidden="true" />
        <span className="font-bold text-szz-text shrink-0">
          {LAUNCHER_COPY.upgradeModal.bannerTitle}
        </span>
        <span className="truncate text-szz-text">
          {LAUNCHER_COPY.upgradeModal.bannerSummary(upgradeInfo.currentVersion, minVersionLabel)}
        </span>
      </div>
      <Button variant="warning" size="sm" onClick={onOpenUpgradeModal}>
        {LAUNCHER_COPY.upgradeModal.bannerAction}
      </Button>
    </div>
  );
};

export interface TopBannerStackProps {
  upgradeInfo: UpgradeRequiredInfo | null;
  onOpenUpgradeModal: () => void;
  errorBanner: string | null;
  onDismissError: () => void;
}

export const TopBannerStack: React.FC<TopBannerStackProps> = ({
  upgradeInfo,
  onOpenUpgradeModal,
  errorBanner,
  onDismissError,
}) => {
  if (!upgradeInfo && !errorBanner) {
    return null;
  }

  return (
    <div className="flex flex-col shrink-0 z-20">
      {upgradeInfo && (
        <UpgradeWarningBanner
          upgradeInfo={upgradeInfo}
          onOpenUpgradeModal={onOpenUpgradeModal}
        />
      )}
      {errorBanner && (
        <div
          role="alert"
          className="bg-szz-berry border-b border-szz-border text-szz-berry-text px-4 py-2.5 text-xs flex items-center justify-between gap-3 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-bold select-text break-words">{errorBanner}</span>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onDismissError}
            aria-label={COMMON_COPY.actions.close}
            className="text-szz-berry-text hover:bg-black/15 hover:text-szz-berry-text"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
};

export interface UpgradeRequiredModalProps {
  isOpen: boolean;
  upgradeInfo: UpgradeRequiredInfo | null;
  initialError?: string | null;
  onClose: () => void;
  onOpenExternalUrl: (url: string) => Promise<void>;
}

export const UpgradeRequiredModal: React.FC<UpgradeRequiredModalProps> = ({
  isOpen,
  upgradeInfo,
  initialError = null,
  onClose,
  onOpenExternalUrl,
}) => {
  const [isOpening, setIsOpening] = useState(false);
  const [openError, setOpenError] = useState<string | null>(initialError);

  useEffect(() => {
    if (!isOpen) {
      setOpenError(null);
      setIsOpening(false);
    } else {
      setOpenError(initialError);
    }
  }, [isOpen, initialError]);

  if (!isOpen || !upgradeInfo) return null;

  const minVersionLabel = formatMinVersionLabel(upgradeInfo.minVersion);

  const handleClose = () => {
    setOpenError(null);
    setIsOpening(false);
    onClose();
  };

  const handleDownloadClick = async () => {
    if (isOpening) return;
    setIsOpening(true);
    setOpenError(null);
    const result = await executeUpgradeDownload(onOpenExternalUrl);
    setIsOpening(false);
    if (!result.ok) {
      setOpenError(result.error);
    }
  };

  const displayedError = openError ? sanitizeErrorDetail(openError) || ERROR_CONTEXT_MESSAGES.externalUrl : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={LAUNCHER_COPY.upgradeModal.title}
      subtitle={LAUNCHER_COPY.upgradeModal.subtitle}
      size="sm"
      zIndex={50}
      iconTone="warning"
      icon={<AlertTriangle className="w-4 h-4" aria-hidden="true" />}
      bodyClassName="space-y-4"
      footer={
        <>
          <Button variant="ghost" size="md" onClick={handleClose}>
            {COMMON_COPY.actions.close}
          </Button>
          <Button
            variant="warning"
            size="md"
            loading={isOpening}
            onClick={handleDownloadClick}
          >
            {!isOpening && <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            <span>{LAUNCHER_COPY.upgradeModal.downloadCta}</span>
          </Button>
        </>
      }
    >
      <div className="bg-szz-surface-1 rounded-xl p-3.5 grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-szz-subtext-0">
            {LAUNCHER_COPY.upgradeModal.currentVersionLabel}
          </span>
          <span className="font-mono font-bold text-xs text-szz-text">
            v{upgradeInfo.currentVersion}
          </span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-szz-subtext-0">
            {LAUNCHER_COPY.upgradeModal.minVersionLabel}
          </span>
          <span className="font-mono font-bold text-xs text-szz-text">
            {minVersionLabel}
          </span>
        </div>
      </div>

      <p className="text-base text-szz-subtext-1 leading-relaxed">{upgradeInfo.message}</p>

      {displayedError && (
        <Alert
          variant="danger"
          title={LAUNCHER_COPY.upgradeModal.openBrowserErrorTitle(displayedError)}
        >
          <p className="text-szz-text">{LAUNCHER_COPY.upgradeModal.manualDownloadGuide}</p>
          <div className="font-mono text-xs text-szz-text break-all select-text pt-1">
            {LAUNCHER_DOWNLOAD_URL}
          </div>
        </Alert>
      )}
    </Modal>
  );
};
