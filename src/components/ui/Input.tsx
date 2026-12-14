import React from "react";
import { fieldControlClassName } from "./fieldControl";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  fullWidth?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ error = false, fullWidth = true, className, ...rest }, ref) => {
    return (
      <input
        ref={ref}
        aria-invalid={error || undefined}
        className={fieldControlClassName({ error, fullWidth, className })}
        {...rest}
      />
    );
  }
);

Input.displayName = "Input";
