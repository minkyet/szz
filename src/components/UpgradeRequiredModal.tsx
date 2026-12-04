import React, { useEffect, useState } from "react";
import { AlertCircle, AlertTriangle, ExternalLink, X } from "lucide-react";
import { LAUNCHER_DOWNLOAD_URL, UpgradeRequiredInfo } from "../types/launcher";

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
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      downloadUrl: LAUNCHER_DOWNLOAD_URL,
    };
  }
}

export function formatMinVersionLabel(minVersion?: string | null): string {
  return minVersion?.trim() || "최신 버전";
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
    <div className="bg-szz-amber/20 border-b border-szz-amber/40 text-szz-text px-4 py-2.5 text-xs flex items-center justify-between gap-3 shrink-0 z-30 shadow-sm">
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-4 h-4 text-szz-amber shrink-0" />
        <span className="font-bold text-szz-amber shrink-0">런처 업데이트 필요</span>
        <span className="truncate text-szz-subtext-0">
          현재 버전 v{upgradeInfo.currentVersion} (최소 지원 버전 {minVersionLabel}). 기설치 서버 실행은 가능하지만 설치·업데이트는 업데이트 후 이용할 수 있습니다.
        </span>
      </div>
      <button
        type="button"
        onClick={onOpenUpgradeModal}
        className="px-3 py-1 rounded-lg bg-szz-amber text-szz-crust font-bold text-xs hover:opacity-90 cursor-pointer shrink-0"
      >
        업데이트
      </button>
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
    <div className="flex flex-col shrink-0 z-30">
      {upgradeInfo && (
        <UpgradeWarningBanner
          upgradeInfo={upgradeInfo}
          onOpenUpgradeModal={onOpenUpgradeModal}
        />
      )}
      {errorBanner && (
        <div className="bg-szz-berry/90 border-b border-szz-berry text-white px-4 py-2.5 text-xs flex items-center justify-between shrink-0 shadow-md">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-white shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            className="hover:text-white px-2 py-0.5 rounded hover:bg-black/20 cursor-pointer text-xs"
          >
            닫기
          </button>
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="bg-szz-mantle border border-szz-border text-szz-text rounded-2xl max-w-md w-full shadow-2xl overflow-hidden font-pixel flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-szz-border bg-szz-crust/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-szz-amber/20 border border-szz-amber/40 flex items-center justify-center text-szz-amber">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm tracking-wide text-szz-text">
                런처 업데이트가 필요합니다
              </h3>
              <p className="text-[11px] text-szz-subtext-0">
                현재 버전으로는 신규 설치 및 업데이트를 진행할 수 없습니다
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1 rounded-lg text-szz-subtext-0 hover:text-szz-text hover:bg-szz-surface-0 transition-colors cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-4 text-xs">
          <div className="bg-szz-surface-0 border border-szz-border rounded-xl p-3.5 grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] text-szz-subtext-0">현재 런처 버전</span>
              <span className="font-mono font-bold text-sm text-szz-text">
                v{upgradeInfo.currentVersion}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] text-szz-subtext-0">최소 지원 버전</span>
              <span className="font-mono font-bold text-sm text-szz-amber">
                {minVersionLabel}
              </span>
            </div>
          </div>

          <p className="text-szz-subtext-0 leading-relaxed">{upgradeInfo.message}</p>

          {openError && (
            <div className="rounded-xl bg-szz-berry/15 border border-szz-berry/40 p-3 text-szz-text space-y-1">
              <div className="font-bold text-szz-berry">
                브라우저를 자동으로 열지 못했습니다 ({openError})
              </div>
              <div className="text-szz-subtext-0">
                아래 주소로 직접 이동해 최신 런처를 다운로드해 주세요:
              </div>
              <div className="font-mono text-[11px] text-szz-text break-all">
                {LAUNCHER_DOWNLOAD_URL}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-szz-border bg-szz-crust/50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="px-3.5 py-2 rounded-xl text-xs text-szz-subtext-0 hover:text-szz-text hover:bg-szz-surface-0 transition-colors cursor-pointer"
          >
            닫기
          </button>
          <button
            type="button"
            onClick={handleDownloadClick}
            disabled={isOpening}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-szz-amber text-szz-crust font-bold text-xs hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>다운로드 페이지 열기</span>
          </button>
        </div>
      </div>
    </div>
  );
};
