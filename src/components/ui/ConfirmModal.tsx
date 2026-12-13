import React from "react";
import { AlertTriangle, Info } from "lucide-react";
import { COMMON_COPY } from "../../copy/common";
import { Button, type ButtonVariant } from "./Button";
import { Modal } from "./Modal";

export type ConfirmModalVariant = "info" | "warning" | "danger";

export interface ConfirmModalProps {
  isOpen: boolean;
  title: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  variant?: ConfirmModalVariant;
  zIndex?: 50 | 60;
  hideCancel?: boolean;
  loading?: boolean;
  disabled?: boolean;
  dismissible?: boolean;
  children?: React.ReactNode;
}

const CONFIRM_BUTTON_VARIANT: Record<ConfirmModalVariant, ButtonVariant> = {
  info: "primary",
  warning: "warning",
  danger: "danger",
};

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  confirmLabel,
  cancelLabel = COMMON_COPY.actions.cancel,
  onClose,
  onConfirm,
  variant = "warning",
  zIndex = 50,
  hideCancel = false,
  loading = false,
  disabled = false,
  dismissible = true,
  children,
}) => {
  const canDismiss = dismissible && !loading;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      size="sm"
      zIndex={zIndex}
      dismissible={canDismiss}
      iconTone={variant}
      icon={
        variant === "info" ? (
          <Info className="w-5 h-5" aria-hidden="true" />
        ) : (
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        )
      }
      footer={
        <>
          {!hideCancel && (
            <Button variant="ghost" size="md" onClick={onClose} disabled={!canDismiss}>
              {cancelLabel}
            </Button>
          )}
          <Button
            variant={CONFIRM_BUTTON_VARIANT[variant]}
            size="md"
            loading={loading}
            disabled={disabled || loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-base text-szz-text leading-relaxed space-y-3">{children}</div>
    </Modal>
  );
};
