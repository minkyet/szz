import React, { useEffect } from "react";
import { AlertTriangle, Info, X } from "lucide-react";
import { extractUrlDisplayHost } from "../lib/urlPolicy";

export interface WarningModalProps {
  isOpen?: boolean;
  title: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
  variant?: "warning" | "info";
  borderTone?: "accent" | "default";
  hideCancel?: boolean;
  targetUrl?: string;
  children?: React.ReactNode;
}

export const WarningModal: React.FC<WarningModalProps> = ({
  isOpen = true,
  title,
  confirmLabel,
  onClose,
  onConfirm,
  variant = "warning",
  borderTone = "accent",
  hideCancel = false,
  targetUrl,
  children,
}) => {
  useEffect(() => {
    if (!isOpen || typeof window === "undefined") {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  const isInfo = variant === "info";
  const accentHeaderText = isInfo ? "text-szz-matcha" : "text-szz-amber";
  const modalBorder =
    borderTone === "default"
      ? "border-szz-border"
      : isInfo
      ? "border-szz-matcha"
      : "border-szz-amber";
  const accentButton = isInfo
    ? "bg-szz-matcha text-szz-action-play-text"
    : "bg-szz-amber text-szz-crust";
  const targetHost = targetUrl ? extractUrlDisplayHost(targetUrl) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full max-w-md rounded-2xl bg-szz-base border ${modalBorder} shadow-2xl overflow-hidden flex flex-col font-pixel text-szz-text`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-szz-border bg-szz-surface-0">
          <div className={`flex items-center gap-2.5 ${accentHeaderText}`}>
            {isInfo ? (
              <Info className="w-5 h-5 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0" />
            )}
            <h3 className="text-xl font-bold leading-snug">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-1 rounded-lg hover:bg-szz-surface-1 text-szz-subtext-0 hover:text-szz-text cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 text-base leading-relaxed space-y-3">
          {targetUrl && (
            <div className="rounded-xl bg-szz-surface-0 border border-szz-border p-3 space-y-1">
              {targetHost && (
                <div className="text-xs font-bold text-szz-text">
                  이동 대상 호스트: <span className={accentHeaderText}>{targetHost}</span>
                </div>
              )}
              <div className="font-mono text-xs text-szz-subtext-1 break-all select-text">
                {targetUrl}
              </div>
            </div>
          )}
          {children}
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-szz-border bg-szz-mantle">
          {!hideCancel && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-szz-surface-1 hover:bg-szz-surface-2 text-base text-szz-subtext-0 hover:text-szz-text cursor-pointer"
            >
              취소
            </button>
          )}
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg ${accentButton} text-base font-bold hover:opacity-90 cursor-pointer`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
