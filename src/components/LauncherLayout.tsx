import React from "react";

export interface LauncherLayoutProps {
  isWeb?: boolean;
  sidebar: React.ReactNode;
  errorBanner?: React.ReactNode;
  children: React.ReactNode;
  drawer?: React.ReactNode;
  modals?: React.ReactNode;
}

/**
 * Unified layout shell used by both Desktop (Tauri) and Web (Browser) environments.
 * Manages the floating left rail sidebar, error banner, active view content,
 * log drawer, and modal containers without a top WebHeader.
 */
export const LauncherLayout: React.FC<LauncherLayoutProps> = ({
  sidebar,
  errorBanner,
  children,
  drawer,
  modals,
}) => {
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-szz-base text-szz-text font-pixel select-none">
      {/* Floating Hover-Expanding Rail Sidebar */}
      {sidebar}

      {/* Main Content Area (Protected by responsive rail offset) */}
      <main className="flex-1 flex flex-col h-full overflow-hidden pl-[56px] sm:pl-[72px] bg-szz-base text-szz-text relative transform-gpu [backface-visibility:hidden] isolate">
        {/* Global Error Banner */}
        {errorBanner}

        {/* Primary Content View Container */}
        <div className="flex-1 overflow-hidden relative flex flex-col">
          {children}
        </div>

        {/* Log Drawer */}
        {drawer}
      </main>

      {/* Modal Container */}
      {modals}
    </div>
  );
};
