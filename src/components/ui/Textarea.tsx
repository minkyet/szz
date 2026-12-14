import React from "react";
import { fieldControlClassName } from "./fieldControl";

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
        className={fieldControlClassName({ error, fullWidth, className })}
        {...rest}
      />
    );
  }
);

Textarea.displayName = "Textarea";
