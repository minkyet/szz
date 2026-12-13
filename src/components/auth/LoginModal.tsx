import React, { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import clsx from "clsx";
import { Check, Copy, ExternalLink, Globe, Loader2, RefreshCw, Smartphone } from "lucide-react";
import { AUTH_COPY } from "../../copy/auth";
import { COMMON_COPY } from "../../copy/common";
import { formatLauncherError } from "../../copy/errors";
import { sanitizeExternalHttpsUrl } from "../../lib/urlPolicy";
import { AccountProfile, DeviceCodeResponse } from "../../types/auth";
import { Alert, Button, Modal } from "../ui";

export interface LoopbackLoginState {
  isWaiting: boolean;
  error: string | null;
  onStart: () => void;
  onCancel: () => void;
}

export interface LoginModalProps {
  isOpen: boolean;
  initialTab?: "loopback" | "devicecode";
  initialError?: string | null;
  activeAccountId?: string | null;
  onStaleAuthResolution?: (
    resolvedProfileId: string,
    expectedAccountId: string | null
  ) => Promise<void> | void;
  loopbackState?: LoopbackLoginState;
  onClose: () => void;
  onLoginSuccess: (account: AccountProfile) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  initialTab = "loopback",
  initialError = null,
  activeAccountId = null,
  onStaleAuthResolution,
  loopbackState,
  onClose,
  onLoginSuccess,
}) => {
  const [activeTab, setActiveTab] = useState<"loopback" | "devicecode">(initialTab);
  const [localLoopbackWaiting, setLocalLoopbackWaiting] = useState(false);
  const [deviceCodeData, setDeviceCodeData] = useState<DeviceCodeResponse | null>(null);
  const [isDeviceCodePolling, setIsDeviceCodePolling] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);

  const attemptSeqRef = useRef(0);
  const pollTimeoutRef = useRef<number | null>(null);
  const copyTimeoutRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const activeAccountIdRef = useRef<string | null>(activeAccountId);
  activeAccountIdRef.current = activeAccountId;
  const onStaleAuthResolutionRef = useRef(onStaleAuthResolution);
  onStaleAuthResolutionRef.current = onStaleAuthResolution;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const stopDevicePolling = useCallback(() => {
    attemptSeqRef.current += 1;
    if (pollTimeoutRef.current !== null) {
      clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
    setIsDeviceCodePolling(false);
  }, []);

  const clearCopyTimer = useCallback(() => {
    if (copyTimeoutRef.current !== null) {
      clearTimeout(copyTimeoutRef.current);
      copyTimeoutRef.current = null;
    }
    setIsCopied(false);
  }, []);

  const onCancelLoopbackRef = useRef(loopbackState?.onCancel);
  onCancelLoopbackRef.current = loopbackState?.onCancel;

  const cancelLoopback = useCallback(() => {
    if (onCancelLoopbackRef.current) {
      onCancelLoopbackRef.current();
    } else {
      attemptSeqRef.current += 1;
      setLocalLoopbackWaiting(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopDevicePolling();
      clearCopyTimer();
      if (!onCancelLoopbackRef.current) {
        attemptSeqRef.current += 1;
        setLocalLoopbackWaiting(false);
      }
      setDeviceCodeData(null);
      setErrorMessage(null);
      setActiveTab(initialTab);
      return;
    }

    setActiveTab(initialTab);
    setErrorMessage(initialError);

    return () => {
      stopDevicePolling();
      clearCopyTimer();
    };
  }, [isOpen, initialTab, initialError, stopDevicePolling, clearCopyTimer]);

  if (!isOpen) return null;

  const isLoopbackWaiting = loopbackState ? loopbackState.isWaiting : localLoopbackWaiting;
  const displayedError =
    activeTab === "loopback" && loopbackState?.error ? loopbackState.error : errorMessage;

  const handleClose = () => {
    stopDevicePolling();
    clearCopyTimer();
    cancelLoopback();
    onClose();
  };

  const handleStartLoopback = async () => {
    setErrorMessage(null);
    if (loopbackState) {
      loopbackState.onStart();
      return;
    }

    const seq = ++attemptSeqRef.current;
    setLocalLoopbackWaiting(true);
    try {
      const profile = await invoke<AccountProfile>("start_login_loopback");
      if (!isMountedRef.current || seq !== attemptSeqRef.current) return;
      setLocalLoopbackWaiting(false);
      onLoginSuccess(profile);
      onClose();
    } catch (err) {
      if (!isMountedRef.current || seq !== attemptSeqRef.current) return;
      setLocalLoopbackWaiting(false);
      setErrorMessage(formatLauncherError("loginLoopback", err));
    }
  };

  const handleStartDeviceCode = async () => {
    stopDevicePolling();
    clearCopyTimer();
    setErrorMessage(null);
    setDeviceCodeData(null);

    const seq = ++attemptSeqRef.current;
    const expectedAccountId = activeAccountIdRef.current;
    setIsDeviceCodePolling(true);

    try {
      const data = await invoke<DeviceCodeResponse>("start_login_device_code");
      if (!isMountedRef.current || seq !== attemptSeqRef.current) return;

      setDeviceCodeData(data);
      const intervalMs = Math.max((data.interval || 5) * 1000, 3000);

      const scheduleNextPoll = () => {
        if (!isMountedRef.current || seq !== attemptSeqRef.current) return;
        pollTimeoutRef.current = window.setTimeout(async () => {
          if (!isMountedRef.current || seq !== attemptSeqRef.current) return;
          try {
            const profile = await invoke<AccountProfile | null>("poll_login_device_code", {
              deviceCode: data.device_code,
            });
            if (!isMountedRef.current || seq !== attemptSeqRef.current) {
              if (profile) {
                void onStaleAuthResolutionRef.current?.(profile.id, expectedAccountId);
              }
              return;
            }

            if (profile) {
              stopDevicePolling();
              onLoginSuccess(profile);
              onClose();
              return;
            }
            scheduleNextPoll();
          } catch (pollErr) {
            if (!isMountedRef.current || seq !== attemptSeqRef.current) return;
            stopDevicePolling();
            setDeviceCodeData(null);
            setErrorMessage(formatLauncherError("loginDeviceCode", pollErr));
          }
        }, intervalMs);
      };

      scheduleNextPoll();
    } catch (err) {
      if (!isMountedRef.current || seq !== attemptSeqRef.current) return;
      stopDevicePolling();
      setDeviceCodeData(null);
      setErrorMessage(formatLauncherError("loginDeviceCode", err));
    }
  };

  const handleSelectLoopbackTab = () => {
    if (activeTab === "loopback") return;
    stopDevicePolling();
    clearCopyTimer();
    setDeviceCodeData(null);
    setErrorMessage(null);
    setActiveTab("loopback");
  };

  const handleSelectDeviceCodeTab = () => {
    if (activeTab === "devicecode") return;
    cancelLoopback();
    setErrorMessage(null);
    setActiveTab("devicecode");
    void handleStartDeviceCode();
  };

  const handleCopyCode = async () => {
    if (!deviceCodeData) return;
    try {
      await navigator.clipboard.writeText(deviceCodeData.user_code);
      clearCopyTimer();
      setIsCopied(true);
      copyTimeoutRef.current = window.setTimeout(() => {
        if (isMountedRef.current) {
          setIsCopied(false);
        }
        copyTimeoutRef.current = null;
      }, 2000);
    } catch {
      // ignore clipboard write failure
    }
  };

  const handleOpenLink = async (rawUrl: string) => {
    const safeUrl = sanitizeExternalHttpsUrl(rawUrl);
    if (!safeUrl) {
      setErrorMessage(formatLauncherError("externalUrl", null));
      return;
    }
    try {
      await invoke("open_external_url", { url: safeUrl });
    } catch (err) {
      setErrorMessage(formatLauncherError("externalUrl", err));
    }
  };

  const renderDeviceCodeContent = () => {
    if (!deviceCodeData) {
      if (isDeviceCodePolling) {
        return (
          <div className="py-6 flex flex-col items-center gap-3">
            <Loader2 className="w-6 h-6 text-szz-matcha animate-spin" aria-hidden="true" />
            <span className="text-xs text-szz-subtext-1">
              {AUTH_COPY.loginModal.deviceCode.requesting}
            </span>
          </div>
        );
      }
      return (
        <div className="py-4 w-full flex flex-col items-center gap-3">
          <Button variant="secondary" size="md" fullWidth onClick={handleStartDeviceCode}>
            <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{AUTH_COPY.loginModal.deviceCode.reissueCode}</span>
          </Button>
        </div>
      );
    }

    return (
      <>
        <ol className="w-full text-left text-xs text-szz-subtext-1 space-y-2 list-decimal list-inside">
          {AUTH_COPY.loginModal.deviceCode.steps.map((stepText) => (
            <li key={stepText} className="leading-relaxed">
              {stepText}
            </li>
          ))}
        </ol>

        <div className="w-full bg-szz-surface-1 rounded-xl p-4 flex items-center justify-between gap-3">
          <span className="text-2xl font-mono font-bold text-szz-matcha select-text">
            {deviceCodeData.user_code}
          </span>
          <Button variant="secondary" size="sm" onClick={handleCopyCode}>
            {isCopied ? (
              <>
                <Check className="w-3.5 h-3.5 text-szz-matcha shrink-0" aria-hidden="true" />
                <span>{AUTH_COPY.loginModal.deviceCode.copiedCode}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{AUTH_COPY.loginModal.deviceCode.copyCode}</span>
              </>
            )}
          </Button>
        </div>

        <Button
          variant="secondary"
          size="md"
          fullWidth
          onClick={() => handleOpenLink(deviceCodeData.verification_uri)}
        >
          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{AUTH_COPY.loginModal.deviceCode.openVerificationPage}</span>
        </Button>

        {isDeviceCodePolling ? (
          <div className="flex items-center gap-2 text-xs text-szz-subtext-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-szz-matcha" aria-hidden="true" />
            <span>{AUTH_COPY.loginModal.deviceCode.pollingStatus}</span>
          </div>
        ) : (
          <Button variant="ghost" size="sm" onClick={handleStartDeviceCode}>
            <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{AUTH_COPY.loginModal.deviceCode.reissueCode}</span>
          </Button>
        )}
      </>
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={AUTH_COPY.loginModal.title}
      subtitle={AUTH_COPY.loginModal.subtitle}
      size="sm"
      iconTone="success"
      icon={<Globe className="w-4 h-4" aria-hidden="true" />}
      bodyClassName="space-y-4"
    >
      <div
        role="tablist"
        aria-label={AUTH_COPY.loginModal.title}
        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-szz-surface-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "loopback"}
          onClick={handleSelectLoopbackTab}
          className={clsx(
            "flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha",
            activeTab === "loopback"
              ? "bg-szz-surface-0 text-szz-text"
              : "text-szz-subtext-1 hover:text-szz-text"
          )}
        >
          <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{AUTH_COPY.loginModal.tabs.loopback}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "devicecode"}
          onClick={handleSelectDeviceCodeTab}
          className={clsx(
            "flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha",
            activeTab === "devicecode"
              ? "bg-szz-surface-0 text-szz-text"
              : "text-szz-subtext-1 hover:text-szz-text"
          )}
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{AUTH_COPY.loginModal.tabs.devicecode}</span>
        </button>
      </div>

      {displayedError && <Alert variant="danger">{displayedError}</Alert>}

      {activeTab === "loopback" && (
        <div className="pt-2 flex flex-col items-center text-center space-y-5">
          {!isLoopbackWaiting ? (
            <>
              <p className="text-xs text-szz-subtext-1 leading-relaxed">
                {AUTH_COPY.loginModal.loopback.description}
              </p>
              <Button variant="primary" size="md" fullWidth onClick={handleStartLoopback}>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{AUTH_COPY.loginModal.loopback.startButton}</span>
              </Button>
            </>
          ) : (
            <div className="py-6 flex flex-col items-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-szz-matcha/15 flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-szz-matcha animate-spin" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-szz-text">
                  {AUTH_COPY.loginModal.loopback.waitingTitle}
                </h3>
                <p className="text-xs text-szz-subtext-1 max-w-xs leading-relaxed">
                  {AUTH_COPY.loginModal.loopback.waitingDescription}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={cancelLoopback}>
                {COMMON_COPY.actions.cancel}
              </Button>
            </div>
          )}
        </div>
      )}

      {activeTab === "devicecode" && (
        <div className="pt-2 flex flex-col items-center text-center space-y-4">
          {renderDeviceCodeContent()}
        </div>
      )}
    </Modal>
  );
};
