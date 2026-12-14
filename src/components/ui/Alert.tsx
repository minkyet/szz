import React from "react";
import clsx from "clsx";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { COMMON_COPY } from "../../copy/common";
import { Button } from "./Button";

export type AlertVariant = "info" | "success" | "warning" | "danger";

export interface AlertProps {
  variant?: AlertVariant;
  title?: React.ReactNode;
  icon?: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
  children?: React.ReactNode;
}

const ALERT_BG: Record<AlertVariant, string> = {
  info: "bg-szz-surface-1",
  success: "bg-szz-matcha/15",
  warning: "bg-szz-amber/15",
  danger: "bg-szz-berry/15",
};

function renderDefaultIcon(variant: AlertVariant): React.ReactNode {
  switch (variant) {
    case "success":
      return <CheckCircle2 className="w-4 h-4 text-szz-matcha shrink-0 mt-0.5" aria-hidden="true" />;
    case "warning":
      return <AlertTriangle className="w-4 h-4 text-szz-amber shrink-0 mt-0.5" aria-hidden="true" />;
    case "danger":
      return <AlertCircle className="w-4 h-4 text-szz-berry shrink-0 mt-0.5" aria-hidden="true" />;
    default:
      return <Info className="w-4 h-4 text-szz-subtext-1 shrink-0 mt-0.5" aria-hidden="true" />;
  }
}

export const Alert: React.FC<AlertProps> = ({
  variant = "info",
  title,
  icon,
  onDismiss,
  className,
  children,
}) => {
  return (
    <div
      role="alert"
      className={clsx(
        "rounded-xl px-3.5 py-3 text-xs text-szz-text leading-relaxed flex items-start justify-between gap-2.5",
        ALERT_BG[variant],
        className
      )}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        {icon ?? renderDefaultIcon(variant)}
        <div className="min-w-0 flex-1 space-y-1">
          {title && <div className="font-bold text-szz-text">{title}</div>}
          {children && <div className="text-szz-text select-text">{children}</div>}
        </div>
      </div>
      {onDismiss && (
        <Button
          variant="ghost"
          size="icon"
          onClick={onDismiss}
          aria-label={COMMON_COPY.actions.close}
          className="text-szz-subtext-1 hover:text-szz-text shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
};
