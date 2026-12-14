import React from "react";
import { Cpu, Download, HardDrive, Zap } from "lucide-react";
import { COMMON_COPY } from "../copy/common";
import { LAUNCHER_COPY } from "../copy/launcher";
import { Button, Modal } from "./ui";

export interface LauncherInstallModalProps {
  isOpen: boolean;
  serverName?: string;
  onClose: () => void;
  onDownload: () => void;
  onRetry: () => void;
  isRetrying?: boolean;
}

export const LauncherInstallModal: React.FC<LauncherInstallModalProps> = ({
  isOpen,
  serverName = LAUNCHER_COPY.installModal.defaultServerName,
  onClose,
  onDownload,
  onRetry,
  isRetrying = false,
}) => {
  if (!isOpen) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={LAUNCHER_COPY.installModal.title}
      subtitle={LAUNCHER_COPY.installModal.subtitle}
      size="sm"
      iconTone="success"
      icon={<span className="font-bold text-base">szz</span>}
      bodyClassName="space-y-4"
      footer={
        <div className="w-full flex items-center justify-between gap-3">
          <Button variant="ghost" size="sm" loading={isRetrying} onClick={onRetry}>
            {COMMON_COPY.actions.retry}
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="md" onClick={onClose}>
              {COMMON_COPY.actions.later}
            </Button>
            <Button variant="primary" size="md" onClick={onDownload}>
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{LAUNCHER_COPY.installModal.downloadCta}</span>
            </Button>
          </div>
        </div>
      }
    >
      <div className="rounded-xl bg-szz-surface-1 p-3.5 flex items-center justify-between">
        <div className="flex flex-col min-w-0">
          <span className="text-xs text-szz-subtext-0">
            {LAUNCHER_COPY.installModal.targetServerLabel}
          </span>
          <span className="font-bold text-base text-szz-text truncate">
            {serverName}
          </span>
        </div>
      </div>

      <p className="text-base text-szz-subtext-1 leading-relaxed">
        {LAUNCHER_COPY.installModal.description}
      </p>

      <div className="space-y-2.5 pt-1">
        <div className="flex items-start gap-2.5 text-base text-szz-subtext-1">
          <Zap className="w-4 h-4 text-szz-matcha shrink-0 mt-1" aria-hidden="true" />
          <span>
            <strong className="text-szz-text">
              {LAUNCHER_COPY.installModal.features.quickPlayTitle}
            </strong>
            : {LAUNCHER_COPY.installModal.features.quickPlayDesc}
          </span>
        </div>
        <div className="flex items-start gap-2.5 text-base text-szz-subtext-1">
          <Cpu className="w-4 h-4 text-szz-amber shrink-0 mt-1" aria-hidden="true" />
          <span>
            <strong className="text-szz-text">
              {LAUNCHER_COPY.installModal.features.javaIsolationTitle}
            </strong>
            : {LAUNCHER_COPY.installModal.features.javaIsolationDesc}
          </span>
        </div>
        <div className="flex items-start gap-2.5 text-base text-szz-subtext-1">
          <HardDrive className="w-4 h-4 text-szz-subtext-1 shrink-0 mt-1" aria-hidden="true" />
          <span>
            <strong className="text-szz-text">
              {LAUNCHER_COPY.installModal.features.storageDedupeTitle}
            </strong>
            : {LAUNCHER_COPY.installModal.features.storageDedupeDesc}
          </span>
        </div>
      </div>
    </Modal>
  );
};
