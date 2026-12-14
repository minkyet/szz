import React, { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { X } from "lucide-react";
import { COMMON_COPY } from "../../copy/common";
import { Button } from "./Button";
import { isTopModal, pushModal, removeModal } from "./modalStack";

export type ModalSize = "sm" | "md" | "lg";
export type ModalIconTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  iconTone?: ModalIconTone;
  size?: ModalSize;
  zIndex?: 50 | 60;
  subHeader?: React.ReactNode;
  footer?: React.ReactNode;
  bodyRef?: React.Ref<HTMLDivElement>;
  bodyClassName?: string;
  dismissible?: boolean;
  children?: React.ReactNode;
}

const SIZE_CLASSES: Record<ModalSize, string> = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-3xl",
};

const ICON_TONE_CLASSES: Record<ModalIconTone, string> = {
  neutral: "bg-szz-surface-1 text-szz-subtext-1",
  info: "bg-szz-surface-1 text-szz-matcha",
  success: "bg-szz-matcha/15 text-szz-matcha",
  warning: "bg-szz-amber/15 text-szz-amber",
  danger: "bg-szz-berry/15 text-szz-berry",
};

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  iconTone = "neutral",
  size = "md",
  zIndex = 50,
  subHeader,
  footer,
  bodyRef,
  bodyClassName,
  dismissible = true,
  children,
}) => {
  const modalId = useId();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const mouseDownOnBackdropRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousActive =
      typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;

    pushModal(modalId);
    panelRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && dismissibleRef.current && isTopModal(modalId)) {
        event.preventDefault();
        onCloseRef.current();
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      removeModal(modalId);
      if (typeof window !== "undefined") {
        window.removeEventListener("keydown", handleKeyDown);
      }
      if (previousActive && typeof previousActive.focus === "function") {
        previousActive.focus();
      }
    };
  }, [isOpen, modalId]);

  if (!isOpen) {
    return null;
  }

  const handleBackdropMouseDown = (event: React.MouseEvent<HTMLDivElement>) => {
    mouseDownOnBackdropRef.current = event.target === event.currentTarget;
    event.stopPropagation();
  };

  const handleBackdropClick = (event: React.MouseEvent<HTMLDivElement>) => {
    event.stopPropagation();
    const shouldClose =
      dismissible &&
      mouseDownOnBackdropRef.current &&
      event.target === event.currentTarget &&
      isTopModal(modalId);
    mouseDownOnBackdropRef.current = false;
    if (shouldClose) {
      onClose();
    }
  };

  const overlay = (
    <div
      className={clsx(
        "fixed inset-0 flex items-center justify-center bg-black/55 p-4",
        zIndex === 60 ? "z-60" : "z-50"
      )}
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-modal-id={modalId}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        className={clsx(
          "w-full rounded-2xl bg-szz-base border border-szz-border shadow-xl text-szz-text font-pixel max-h-[90vh] flex flex-col overflow-hidden focus:outline-none",
          SIZE_CLASSES[size]
        )}
      >
        <div className="flex items-center justify-between gap-3 px-6 py-4 bg-szz-mantle border-b border-szz-border shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <div
                className={clsx(
                  "w-9 h-9 rounded-xl flex items-center justify-center shrink-0",
                  ICON_TONE_CLASSES[iconTone]
                )}
              >
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2 id={titleId} className="text-2xl font-bold text-szz-text leading-snug truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs text-szz-subtext-1 mt-0.5 truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            disabled={!dismissible}
            aria-label={COMMON_COPY.actions.close}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </Button>
        </div>

        {subHeader && (
          <div className="px-6 bg-szz-mantle border-b border-szz-border shrink-0">
            {subHeader}
          </div>
        )}

        <div
          ref={bodyRef}
          className={clsx("flex-1 overflow-y-auto px-6 py-5", bodyClassName)}
        >
          {children}
        </div>

        {footer && (
          <div className="px-6 py-4 bg-szz-mantle border-t border-szz-border flex items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== "undefined" && document.body) {
    return createPortal(overlay, document.body);
  }
  return overlay;
};
