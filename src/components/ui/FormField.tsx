import React from "react";
import clsx from "clsx";

export interface FormFieldProps {
  label: React.ReactNode;
  htmlFor?: string;
  helpText?: React.ReactNode;
  error?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  helpText,
  error,
  className,
  children,
}) => {
  return (
    <div className={clsx("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-xs font-bold text-szz-text">
        {label}
      </label>
      {children}
      {helpText && !error && (
        <p className="text-xs text-szz-subtext-0 leading-relaxed">{helpText}</p>
      )}
      {error && (
        <p role="alert" className="text-xs text-szz-berry leading-relaxed">
          {error}
        </p>
      )}
    </div>
  );
};
