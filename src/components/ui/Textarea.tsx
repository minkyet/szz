import React from "react";
import clsx from "clsx";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
  fullWidth?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ error = false, fullWidth = true, className, ...rest }, ref) => {
    return (
      <textarea
        ref={ref}
        aria-invalid={error || undefined}
        className={clsx(
          "rounded-lg bg-szz-surface-0 border px-3 py-2 font-pixel text-base text-szz-text placeholder:text-szz-subtext-0 select-text transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha disabled:opacity-50 disabled:cursor-not-allowed",
          error
            ? "border-szz-berry focus:border-szz-berry"
            : "border-szz-border focus:border-szz-matcha",
          fullWidth && "w-full",
          className
        )}
        {...rest}
      />
    );
  }
);

Textarea.displayName = "Textarea";
