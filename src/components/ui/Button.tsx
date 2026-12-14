import React from "react";
import clsx from "clsx";
import { Loader2 } from "lucide-react";

export type ButtonVariant = "primary" | "secondary" | "warning" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "icon";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-szz-matcha text-szz-matcha-text hover:bg-szz-matcha/90",
  secondary: "bg-szz-surface-2 text-szz-text hover:bg-szz-surface-1",
  warning: "bg-szz-amber text-szz-amber-text hover:bg-szz-amber/90",
  danger: "bg-szz-berry text-szz-berry-text hover:bg-szz-berry/90",
  ghost: "bg-transparent text-szz-subtext-1 hover:bg-szz-surface-1 hover:text-szz-text",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs min-h-[32px]",
  md: "px-4 py-2 text-xs min-h-[40px]",
  icon: "w-8 h-8 p-0 text-xs shrink-0",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      fullWidth = false,
      disabled,
      type = "button",
      className,
      children,
      ...rest
    },
    ref
  ) => {
    const isDisabled = Boolean(disabled || loading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={clsx(
          "inline-flex items-center justify-center gap-2 rounded-lg font-pixel font-bold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha focus-visible:ring-offset-2 focus-visible:ring-offset-szz-base disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          fullWidth && "w-full",
          className
        )}
        {...rest}
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
