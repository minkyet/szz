import clsx from "clsx";

/**
 * Shared Tailwind utility string for single-line Input and multiline Textarea controls.
 */
export function fieldControlClassName(options: {
  error?: boolean;
  fullWidth?: boolean;
  className?: string;
}): string {
  return clsx(
    "rounded-lg bg-szz-surface-0 border px-3 py-2 font-pixel text-base text-szz-text placeholder:text-szz-subtext-0 select-text transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha disabled:opacity-50 disabled:cursor-not-allowed",
    options.error
      ? "border-szz-berry focus:border-szz-berry"
      : "border-szz-border focus:border-szz-matcha",
    options.fullWidth && "w-full",
    options.className
  );
}
