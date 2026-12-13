import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import clsx from "clsx";
import {
  AlertTriangle,
  Box,
  Cpu,
  FileCode,
  FolderOpen,
  Gamepad2,
  HardDrive,
  Info,
  Layers,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Sun,
  Trash2,
} from "lucide-react";
import { COMMON_COPY } from "../copy/common";
import { formatLauncherError } from "../copy/errors";
import { SETTINGS_COPY, SETTINGS_TABS, type SettingsTab } from "../copy/settings";
import { useLinearScroll } from "../hooks/useLinearScroll";
import {
  LauncherBehaviorOnLaunch,
  SystemMemoryInfo,
  UserSettings,
} from "../types/settings";
import {
  CleanOptions,
  CleanSummary,
  StorageUsageReport,
  formatBytes,
} from "../types/storage";
import { Alert, Button, ConfirmModal, Input, Modal } from "./ui";

export type { SettingsTab };

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: SettingsTab;
  onClose: () => void;
  settings: UserSettings;
  onSaveSettings: (newSettings: UserSettings) => Promise<void>;
  onResetSettings: () => Promise<void>;
  isAnyInstanceRunning?: boolean;
  runningInstanceId?: string | null;
}

const STORAGE_CATEGORIES = [
  {
    key: "mods" as const,
    icon: Box,
    iconColor: "text-szz-matcha",
    gaugeColor: "bg-szz-matcha",
  },
  {
    key: "runtimes" as const,
    icon: Cpu,
    iconColor: "text-szz-subtext-1",
    gaugeColor: "bg-szz-matcha/60",
  },
  {
    key: "assets" as const,
    icon: Layers,
    iconColor: "text-szz-amber",
    gaugeColor: "bg-szz-amber",
  },
  {
    key: "libraries" as const,
    icon: FileCode,
    iconColor: "text-szz-subtext-0",
    gaugeColor: "bg-szz-subtext-0",
  },
] as const;

let cachedStorageUsage: StorageUsageReport | null = null;
let cachedSystemMemory: SystemMemoryInfo | null = null;

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialTab = "game",
  onClose,
  settings,
  onSaveSettings,
  onResetSettings,
  isAnyInstanceRunning = false,
  runningInstanceId = null,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  useLinearScroll(scrollContainerRef, { enabled: isOpen });

  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [jvmArgsText, setJvmArgsText] = useState<string>(
    settings.java.customJvmArgs.join(" ")
  );
  const [sysMem, setSysMem] = useState<SystemMemoryInfo>(
    cachedSystemMemory ?? { totalMemoryMb: 16384, availableMemoryMb: 8192 }
  );
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unsavedCloseWarning, setUnsavedCloseWarning] = useState<boolean>(false);

  const [usage, setUsage] = useState<StorageUsageReport | null>(cachedStorageUsage);
  const [loadingStorage, setLoadingStorage] = useState<boolean>(!cachedStorageUsage);
  const [isCleaning, setIsCleaning] = useState<boolean>(false);
  const [confirmCleanOpen, setConfirmCleanOpen] = useState<boolean>(false);
  const [selectedCategories, setSelectedCategories] = useState({
    mods: true,
    runtimes: true,
    assets: true,
    libraries: true,
  });

  useEffect(() => {
    setDraft(settings);
    setJvmArgsText(settings.java.customJvmArgs.join(" "));
  }, [settings]);

  useEffect(() => {
    if (isOpen) {
      setSuccessMsg(null);
      setErrorMsg(null);
      setUnsavedCloseWarning(false);
      invoke<SystemMemoryInfo>("get_system_memory_info")
        .then((info) => {
          cachedSystemMemory = info;
          setSysMem(info);
        })
        .catch((err) => {
          console.error("[szz-ui] Failed to fetch system memory info:", err);
        });
    } else {
      setConfirmCleanOpen(false);
    }
  }, [isOpen]);

  const parsedJvmArgs = useMemo(
    () => jvmArgsText.split(/\s+/).filter(Boolean),
    [jvmArgsText]
  );

  const isDirty = useMemo(() => {
    if (
      draft.game.resolutionWidth !== settings.game.resolutionWidth ||
      draft.game.resolutionHeight !== settings.game.resolutionHeight ||
      draft.game.fullscreen !== settings.game.fullscreen ||
      draft.game.autoConnect !== settings.game.autoConnect ||
      draft.java.allocatedMemoryMb !== settings.java.allocatedMemoryMb ||
      draft.launcher.behaviorOnLaunch !== settings.launcher.behaviorOnLaunch ||
      draft.launcher.theme !== settings.launcher.theme
    ) {
      return true;
    }
    if (parsedJvmArgs.length !== settings.java.customJvmArgs.length) {
      return true;
    }
    for (let i = 0; i < parsedJvmArgs.length; i += 1) {
      if (parsedJvmArgs[i] !== settings.java.customJvmArgs[i]) {
        return true;
      }
    }
    return false;
  }, [draft, parsedJvmArgs, settings]);

  useEffect(() => {
    if (isDirty) {
      setSuccessMsg(null);
    } else {
      setUnsavedCloseWarning(false);
    }
  }, [isDirty]);

  const handleAttemptClose = useCallback(() => {
    if (isSaving || isCleaning) return;
    if (isDirty) {
      setUnsavedCloseWarning(true);
      return;
    }
    onClose();
  }, [isSaving, isCleaning, isDirty, onClose]);

  const handleDiscardChanges = useCallback(() => {
    setDraft(settings);
    setJvmArgsText(settings.java.customJvmArgs.join(" "));
    setUnsavedCloseWarning(false);
    setErrorMsg(null);
  }, [settings]);

  useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const fetchStorageUsage = useCallback(async () => {
    try {
      if (!cachedStorageUsage) {
        setLoadingStorage(true);
      }
      setErrorMsg(null);
      const res = await invoke<StorageUsageReport>("get_storage_usage");
      cachedStorageUsage = res;
      setUsage(res);
    } catch (err: unknown) {
      console.error("[szz-ui] Failed to load storage usage:", err);
      setErrorMsg(formatLauncherError("storageUsage", err));
    } finally {
      setLoadingStorage(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && activeTab === "storage") {
      void fetchStorageUsage();
    }
  }, [isOpen, activeTab, fetchStorageUsage]);

  const maxAllowedMemoryMb = useMemo(() => {
    const rawMax = Math.floor((sysMem.totalMemoryMb * 0.9) / 512) * 512;
    return Math.max(2048, Math.min(32768, rawMax));
  }, [sysMem.totalMemoryMb]);

  const memoryRatio = useMemo(() => {
    if (sysMem.totalMemoryMb <= 0) return 0;
    return draft.java.allocatedMemoryMb / sysMem.totalMemoryMb;
  }, [draft.java.allocatedMemoryMb, sysMem.totalMemoryMb]);

  const selectedReclaimableBytes = useMemo(() => {
    if (!usage) return 0;
    let sum = 0;
    if (selectedCategories.mods) sum += usage.mods.reclaimableBytes;
    if (selectedCategories.runtimes) sum += usage.runtimes.reclaimableBytes;
    if (selectedCategories.assets) sum += usage.assets.reclaimableBytes;
    if (selectedCategories.libraries) sum += usage.libraries.reclaimableBytes;
    return sum;
  }, [usage, selectedCategories]);

  useEffect(() => {
    if (isAnyInstanceRunning || selectedReclaimableBytes <= 0) {
      setConfirmCleanOpen(false);
    }
  }, [isAnyInstanceRunning, selectedReclaimableBytes]);

  const handleToggleCategory = (category: keyof typeof selectedCategories) => {
    setSelectedCategories((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  const handleCleanStorage = async () => {
    if (!usage || selectedReclaimableBytes <= 0 || isAnyInstanceRunning || isCleaning) {
      return;
    }

    try {
      setIsCleaning(true);
      setErrorMsg(null);
      setSuccessMsg(null);
      setConfirmCleanOpen(false);

      const options: CleanOptions = {
        cleanMods: selectedCategories.mods,
        cleanRuntimes: selectedCategories.runtimes,
        cleanAssets: selectedCategories.assets,
        cleanLibraries: selectedCategories.libraries,
        dryRun: false,
      };

      const summary = await invoke<CleanSummary>("clean_storage_cache", {
        options,
      });

      setSuccessMsg(SETTINGS_COPY.feedback.cleaned(formatBytes(summary.reclaimedBytes)));
      await fetchStorageUsage();
    } catch (err: unknown) {
      console.error("[szz-ui] Failed to clean storage cache:", err);
      setErrorMsg(formatLauncherError("storageClean", err));
    } finally {
      setIsCleaning(false);
    }
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      setErrorMsg(null);
      setUnsavedCloseWarning(false);

      const nextSettings: UserSettings = {
        ...draft,
        java: {
          ...draft.java,
          customJvmArgs: parsedJvmArgs,
        },
      };

      await onSaveSettings(nextSettings);
      setSuccessMsg(SETTINGS_COPY.feedback.saved);
    } catch (err: unknown) {
      setErrorMsg(formatLauncherError("settingsSave", err));
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    try {
      setIsSaving(true);
      setErrorMsg(null);
      setUnsavedCloseWarning(false);
      await onResetSettings();
      setSuccessMsg(SETTINGS_COPY.feedback.reset);
    } catch (err: unknown) {
      setErrorMsg(formatLauncherError("settingsReset", err));
    } finally {
      setIsSaving(false);
    }
  };

  const getMemoryBarColorClass = (): string => {
    if (memoryRatio > 0.8) return "bg-szz-berry";
    if (memoryRatio > 0.65) return "bg-szz-amber";
    return "bg-szz-matcha";
  };

  if (!isOpen) return null;

  const tabs: { id: SettingsTab; label: string; icon: React.ElementType }[] = [
    { id: "game", label: SETTINGS_TABS.game, icon: Gamepad2 },
    { id: "java", label: SETTINGS_TABS.java, icon: Cpu },
    { id: "storage", label: SETTINGS_TABS.storage, icon: HardDrive },
    { id: "launcher", label: SETTINGS_TABS.launcher, icon: Monitor },
    { id: "system", label: SETTINGS_TABS.system, icon: Info },
  ];

  const totalGb = (sysMem.totalMemoryMb / 1024).toFixed(1);
  const availableGb = (sysMem.availableMemoryMb / 1024).toFixed(1);
  const maxAllowedGb = (maxAllowedMemoryMb / 1024).toFixed(1);

  const tabHeader = (
    <div
      role="tablist"
      aria-label={SETTINGS_COPY.header.title}
      className="pt-2 flex items-center gap-1 overflow-x-auto"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              setActiveTab(tab.id);
              setErrorMsg(null);
            }}
            className={clsx(
              "px-3.5 py-2.5 rounded-t-xl font-pixel text-xs font-bold flex items-center gap-2 border-b-2 transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha",
              active
                ? "border-szz-matcha text-szz-text bg-szz-base"
                : "border-transparent text-szz-subtext-1 hover:text-szz-text hover:bg-szz-surface-1"
            )}
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );

  const footerContent = (
    <div className="w-full flex flex-wrap items-center justify-between gap-3">
      {isDirty ? (
        <>
          <div className="flex items-center gap-2 text-xs font-pixel min-w-0">
            <AlertTriangle
              className={clsx(
                "w-4 h-4 shrink-0",
                unsavedCloseWarning ? "text-szz-berry" : "text-szz-amber"
              )}
              aria-hidden="true"
            />
            <span className="font-bold text-szz-text">
              {unsavedCloseWarning
                ? SETTINGS_COPY.feedback.unsavedCloseBlocked
                : SETTINGS_COPY.feedback.unsavedDirty}
            </span>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <Button
              variant="ghost"
              size="md"
              onClick={handleDiscardChanges}
              disabled={isSaving || isCleaning}
            >
              {SETTINGS_COPY.footer.discardChanges}
            </Button>
            <Button
              variant="primary"
              size="md"
              loading={isSaving}
              disabled={isCleaning}
              onClick={handleSave}
            >
              {!isSaving && <Save className="w-4 h-4 shrink-0" aria-hidden="true" />}
              <span>{SETTINGS_COPY.footer.saveChanges}</span>
            </Button>
          </div>
        </>
      ) : (
        <>
          <Button
            variant="ghost"
            size="md"
            onClick={handleReset}
            disabled={isSaving || isCleaning}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{SETTINGS_COPY.footer.resetToDefaults}</span>
          </Button>
          <Button
            variant="ghost"
            size="md"
            onClick={handleAttemptClose}
            disabled={isSaving || isCleaning}
          >
            {COMMON_COPY.actions.close}
          </Button>
        </>
      )}
    </div>
  );

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={handleAttemptClose}
        title={SETTINGS_COPY.header.title}
        subtitle={SETTINGS_COPY.header.subtitle}
        icon={<Settings className="w-5 h-5" aria-hidden="true" />}
        iconTone="success"
        size="lg"
        zIndex={50}
        subHeader={tabHeader}
        footer={footerContent}
        bodyRef={scrollContainerRef}
        dismissible={!(isSaving || isCleaning)}
        bodyClassName="min-h-[420px] space-y-6"
      >
        {errorMsg && (
          <Alert variant="danger" onDismiss={() => setErrorMsg(null)}>
            {errorMsg}
          </Alert>
        )}

        {successMsg && (
          <Alert variant="success" onDismiss={() => setSuccessMsg(null)}>
            {successMsg}
          </Alert>
        )}

        {activeTab === "game" && (
          <div className="space-y-6">
            <section className="space-y-4 pb-6 border-b border-szz-border">
              <div>
                <h3 className="text-base font-bold text-szz-text">
                  {SETTINGS_COPY.game.resolutionTitle}
                </h3>
                <p className="text-xs text-szz-subtext-1 mt-1">
                  {SETTINGS_COPY.game.resolutionDescription}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-szz-subtext-1">
                  <span>{SETTINGS_COPY.game.widthLabel}</span>
                  <Input
                    type="number"
                    min={320}
                    max={7680}
                    fullWidth={false}
                    className="w-24 font-mono text-xs py-1.5"
                    value={draft.game.resolutionWidth}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        game: {
                          ...prev.game,
                          resolutionWidth: Math.max(320, Number(e.target.value) || 1280),
                        },
                      }))
                    }
                  />
                </label>
                <span className="text-xs text-szz-subtext-0 font-bold" aria-hidden="true">
                  ×
                </span>
                <label className="flex items-center gap-2 text-xs text-szz-subtext-1">
                  <span>{SETTINGS_COPY.game.heightLabel}</span>
                  <Input
                    type="number"
                    min={240}
                    max={4320}
                    fullWidth={false}
                    className="w-24 font-mono text-xs py-1.5"
                    value={draft.game.resolutionHeight}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        game: {
                          ...prev.game,
                          resolutionHeight: Math.max(240, Number(e.target.value) || 720),
                        },
                      }))
                    }
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                {SETTINGS_COPY.game.resolutionPresets.map((preset) => {
                  const isSelected =
                    draft.game.resolutionWidth === preset.width &&
                    draft.game.resolutionHeight === preset.height;
                  return (
                    <Button
                      key={preset.label}
                      variant={isSelected ? "primary" : "secondary"}
                      size="sm"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          game: {
                            ...prev.game,
                            resolutionWidth: preset.width,
                            resolutionHeight: preset.height,
                          },
                        }))
                      }
                      className="font-mono"
                    >
                      {preset.label}
                    </Button>
                  );
                })}
              </div>
            </section>

            <label className="flex items-center justify-between gap-4 py-2 cursor-pointer rounded-xl hover:bg-szz-surface-1 px-3 transition-colors duration-150">
              <div>
                <div className="text-base font-bold text-szz-text">
                  {SETTINGS_COPY.game.fullscreenTitle}
                </div>
                <div className="text-xs text-szz-subtext-1 mt-0.5">
                  {SETTINGS_COPY.game.fullscreenDescription}
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.game.fullscreen}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    game: { ...prev.game, fullscreen: e.target.checked },
                  }))
                }
                className="w-4 h-4 rounded accent-szz-matcha cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-2 cursor-pointer rounded-xl hover:bg-szz-surface-1 px-3 transition-colors duration-150">
              <div>
                <div className="text-base font-bold text-szz-text">
                  {SETTINGS_COPY.game.autoConnectTitle}
                </div>
                <div className="text-xs text-szz-subtext-1 mt-0.5">
                  {SETTINGS_COPY.game.autoConnectDescription}
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.game.autoConnect}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    game: { ...prev.game, autoConnect: e.target.checked },
                  }))
                }
                className="w-4 h-4 rounded accent-szz-matcha cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha"
              />
            </label>
          </div>
        )}

        {activeTab === "java" && (
          <div className="space-y-6">
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-szz-text">
                    {SETTINGS_COPY.java.memoryTitle}
                  </h3>
                  <p className="text-xs text-szz-subtext-1 mt-1">
                    {SETTINGS_COPY.java.memoryDescription}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-2xl font-mono font-bold text-szz-matcha">
                    {(draft.java.allocatedMemoryMb / 1024).toFixed(1)} GB
                  </span>
                  <span className="block text-xs font-mono text-szz-subtext-0">
                    {draft.java.allocatedMemoryMb} MB
                  </span>
                </div>
              </div>

              <input
                type="range"
                aria-label={SETTINGS_COPY.java.memoryTitle}
                min={1024}
                max={maxAllowedMemoryMb}
                step={512}
                value={draft.java.allocatedMemoryMb}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    java: {
                      ...prev.java,
                      allocatedMemoryMb: Number(e.target.value),
                    },
                  }))
                }
                className="w-full accent-szz-matcha cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha rounded"
              />

              <div className="flex justify-between text-xs font-mono text-szz-subtext-0">
                <span>{SETTINGS_COPY.java.memoryRangeMin}</span>
                <span>{SETTINGS_COPY.java.memoryRangeRecommended}</span>
                <span>{SETTINGS_COPY.java.memoryRangeMax(maxAllowedGb)}</span>
              </div>

              <div className="p-4 rounded-xl bg-szz-surface-1 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-szz-subtext-1 font-bold">
                    {SETTINGS_COPY.java.memoryRatioLabel}
                  </span>
                  <span className="font-mono text-szz-text font-bold">
                    {SETTINGS_COPY.java.memoryRatioSummary(
                      totalGb,
                      Math.round(memoryRatio * 100),
                      availableGb
                    )}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-szz-surface-2 overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, Math.round(memoryRatio * 100))}%` }}
                    className={clsx(
                      "h-full transition-all duration-150",
                      getMemoryBarColorClass()
                    )}
                  />
                </div>
                {memoryRatio > 0.7 && (
                  <Alert variant="warning">{SETTINGS_COPY.java.memoryHighWarning}</Alert>
                )}
              </div>
            </section>

            <section className="space-y-2 pt-4 border-t border-szz-border">
              <div className="text-base font-bold text-szz-text">
                {SETTINGS_COPY.java.runtimePathTitle}
              </div>
              <p className="text-xs text-szz-subtext-1">
                {SETTINGS_COPY.java.runtimePathDescription}
              </p>
            </section>

            <section className="space-y-2.5 pt-4 border-t border-szz-border">
              <div>
                <h3 className="text-base font-bold text-szz-text">
                  {SETTINGS_COPY.java.jvmArgsTitle}
                </h3>
                <p className="text-xs text-szz-subtext-1 mt-0.5">
                  {SETTINGS_COPY.java.jvmArgsDescription}
                </p>
              </div>
              <Input
                type="text"
                placeholder={SETTINGS_COPY.java.jvmArgsPlaceholder}
                value={jvmArgsText}
                onChange={(e) => setJvmArgsText(e.target.value)}
                className="font-mono text-xs"
              />
            </section>
          </div>
        )}

        {activeTab === "storage" && (
          <div className="space-y-5">
            {isAnyInstanceRunning && (
              <Alert variant="warning">
                {SETTINGS_COPY.storage.runningInstanceWarning(runningInstanceId ?? "active")}
              </Alert>
            )}

            {loadingStorage && !usage ? (
              <div className="space-y-4 animate-pulse">
                <div className="h-24 rounded-xl bg-szz-surface-1" />
                <div className="h-12 rounded-xl bg-szz-surface-1" />
                <div className="h-44 rounded-xl bg-szz-surface-1" />
              </div>
            ) : usage ? (
              <>
                <div className="p-4 rounded-xl bg-szz-surface-1 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-szz-subtext-1 flex items-center gap-1.5">
                      <FolderOpen className="w-4 h-4 text-szz-matcha shrink-0" aria-hidden="true" />
                      {SETTINGS_COPY.storage.totalUsageLabel}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-base text-szz-text">
                        {formatBytes(usage.totalBytes)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={fetchStorageUsage}
                        disabled={loadingStorage || isCleaning}
                        title={SETTINGS_COPY.storage.recalculateTooltip}
                        aria-label={SETTINGS_COPY.storage.recalculateTooltip}
                      >
                        <RefreshCw
                          className={clsx("w-3.5 h-3.5", loadingStorage && "animate-spin")}
                          aria-hidden="true"
                        />
                      </Button>
                    </div>
                  </div>

                  <div className="w-full h-3 rounded-full bg-szz-surface-2 overflow-hidden flex">
                    {usage.totalBytes > 0 && (
                      <>
                        <div
                          style={{ width: `${(usage.mods.totalBytes / usage.totalBytes) * 100}%` }}
                          className="bg-szz-matcha"
                        />
                        <div
                          style={{
                            width: `${(usage.runtimes.totalBytes / usage.totalBytes) * 100}%`,
                          }}
                          className="bg-szz-matcha/60"
                        />
                        <div
                          style={{
                            width: `${(usage.assets.totalBytes / usage.totalBytes) * 100}%`,
                          }}
                          className="bg-szz-amber"
                        />
                        <div
                          style={{
                            width: `${(usage.libraries.totalBytes / usage.totalBytes) * 100}%`,
                          }}
                          className="bg-szz-subtext-0"
                        />
                        <div
                          style={{
                            width: `${(usage.instances.totalBytes / usage.totalBytes) * 100}%`,
                          }}
                          className="bg-szz-overlay-1"
                        />
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-szz-subtext-1 pt-1">
                    {STORAGE_CATEGORIES.map((cat) => (
                      <span key={cat.key} className="flex items-center gap-1.5">
                        <span className={clsx("w-2.5 h-2.5 rounded-full", cat.gaugeColor)} />
                        {SETTINGS_COPY.storage.categories[cat.key].legendLabel(
                          formatBytes(usage[cat.key].totalBytes)
                        )}
                      </span>
                    ))}
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-szz-overlay-1" />
                      {SETTINGS_COPY.storage.instancesLegend(
                        formatBytes(usage.instances.totalBytes)
                      )}
                    </span>
                  </div>
                </div>

                {usage.reclaimableBytes > 0 ? (
                  <div className="p-3.5 rounded-xl bg-szz-matcha/15 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-bold text-szz-text">
                      {SETTINGS_COPY.storage.reclaimableSummary(
                        formatBytes(usage.reclaimableBytes)
                      )}
                    </span>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={isCleaning}
                      disabled={
                        loadingStorage ||
                        selectedReclaimableBytes <= 0 ||
                        isAnyInstanceRunning
                      }
                      onClick={() => setConfirmCleanOpen(true)}
                    >
                      {!isCleaning && <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                      <span>
                        {SETTINGS_COPY.storage.cleanSelectedButton(
                          formatBytes(selectedReclaimableBytes)
                        )}
                      </span>
                    </Button>
                  </div>
                ) : (
                  <Alert variant="info">{SETTINGS_COPY.storage.emptyReclaimable}</Alert>
                )}

                <div className="space-y-1.5">
                  {STORAGE_CATEGORIES.map((cat) => {
                    const isSelected = selectedCategories[cat.key];
                    const data = usage[cat.key];
                    const copyCat = SETTINGS_COPY.storage.categories[cat.key];
                    const Icon = cat.icon;
                    return (
                      <label
                        key={cat.key}
                        className={clsx(
                          "p-3 rounded-xl transition-colors duration-150 cursor-pointer flex items-center justify-between select-none",
                          isSelected
                            ? "bg-szz-surface-1 text-szz-text"
                            : "bg-transparent opacity-65 hover:bg-szz-surface-1/60"
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleCategory(cat.key)}
                            className="w-4 h-4 rounded accent-szz-matcha cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha"
                          />
                          <div
                            className={clsx(
                              "w-8 h-8 rounded-lg bg-szz-surface-2 flex items-center justify-center shrink-0",
                              cat.iconColor
                            )}
                          >
                            <Icon className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-szz-text flex items-center gap-2">
                              <span>{copyCat.title}</span>
                              <span className="font-mono text-szz-subtext-0">{copyCat.path}</span>
                            </div>
                            <div className="text-xs text-szz-subtext-1 mt-0.5">
                              {copyCat.itemSummary(data.itemCount, formatBytes(data.totalBytes))}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 pl-3">
                          <span className="text-xs font-mono font-bold text-szz-matcha block">
                            +{formatBytes(data.reclaimableBytes)}
                          </span>
                          <span className="text-xs text-szz-subtext-0">
                            {copyCat.reclaimSummary(data.reclaimableCount)}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </>
            ) : (
              <Alert variant="danger" title={SETTINGS_COPY.storage.loadRetryHint}>
                <div className="pt-2">
                  <Button variant="secondary" size="sm" onClick={fetchStorageUsage}>
                    {COMMON_COPY.actions.reload}
                  </Button>
                </div>
              </Alert>
            )}
          </div>
        )}

        {activeTab === "launcher" && (
          <div className="space-y-6">
            <section className="space-y-3 pb-6 border-b border-szz-border">
              <div>
                <h3 className="text-base font-bold text-szz-text">
                  {SETTINGS_COPY.launcher.behaviorTitle}
                </h3>
                <p className="text-xs text-szz-subtext-1 mt-0.5">
                  {SETTINGS_COPY.launcher.behaviorDescription}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {(["keep_open", "minimize", "close"] as LauncherBehaviorOnLaunch[]).map((val) => {
                  const opt = SETTINGS_COPY.launcher.behaviorOptions[val];
                  const selected = draft.launcher.behaviorOnLaunch === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          launcher: {
                            ...prev.launcher,
                            behaviorOnLaunch: val,
                          },
                        }))
                      }
                      className={clsx(
                        "p-3.5 rounded-xl text-left transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha",
                        selected
                          ? "bg-szz-matcha/15 text-szz-text ring-2 ring-szz-matcha"
                          : "bg-szz-surface-1 text-szz-subtext-1 hover:text-szz-text hover:bg-szz-surface-2"
                      )}
                    >
                      <div className="text-xs font-bold text-szz-text">{opt.title}</div>
                      <div className="text-xs text-szz-subtext-1 mt-1 leading-relaxed">
                        {opt.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-3">
              <div>
                <h3 className="text-base font-bold text-szz-text">
                  {SETTINGS_COPY.launcher.themeTitle}
                </h3>
                <p className="text-xs text-szz-subtext-1 mt-0.5">
                  {SETTINGS_COPY.launcher.themeDescription}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      launcher: { ...prev.launcher, theme: "latte" },
                    }))
                  }
                  className={clsx(
                    "p-3.5 rounded-xl flex items-center gap-3 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha",
                    draft.launcher.theme === "latte"
                      ? "bg-szz-matcha/15 text-szz-text ring-2 ring-szz-matcha"
                      : "bg-szz-surface-1 text-szz-subtext-1 hover:text-szz-text"
                  )}
                >
                  <Sun className="w-5 h-5 text-szz-amber shrink-0" aria-hidden="true" />
                  <div className="text-left">
                    <div className="text-xs font-bold text-szz-text">
                      {SETTINGS_COPY.launcher.themes.latte.title}
                    </div>
                    <div className="text-xs text-szz-subtext-1">
                      {SETTINGS_COPY.launcher.themes.latte.description}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      launcher: { ...prev.launcher, theme: "dark" },
                    }))
                  }
                  className={clsx(
                    "p-3.5 rounded-xl flex items-center gap-3 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha",
                    draft.launcher.theme === "dark"
                      ? "bg-szz-matcha/15 text-szz-text ring-2 ring-szz-matcha"
                      : "bg-szz-surface-1 text-szz-subtext-1 hover:text-szz-text"
                  )}
                >
                  <Moon className="w-5 h-5 text-szz-matcha shrink-0" aria-hidden="true" />
                  <div className="text-left">
                    <div className="text-xs font-bold text-szz-text">
                      {SETTINGS_COPY.launcher.themes.dark.title}
                    </div>
                    <div className="text-xs text-szz-subtext-1">
                      {SETTINGS_COPY.launcher.themes.dark.description}
                    </div>
                  </div>
                </button>
              </div>
            </section>
          </div>
        )}

        {activeTab === "system" && (
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-szz-surface-1 flex items-center justify-between gap-3">
              <div>
                <div className="text-base font-bold text-szz-text">
                  {SETTINGS_COPY.system.appTitle}
                </div>
                <div className="text-xs text-szz-subtext-1 mt-0.5">
                  {SETTINGS_COPY.system.appSubtitle}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-szz-surface-2 text-szz-text font-mono text-xs font-bold shrink-0">
                {SETTINGS_COPY.system.versionLabel}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="py-2 border-b border-szz-border">
                <span className="text-szz-subtext-0 block">
                  {SETTINGS_COPY.system.architectureLabel}
                </span>
                <span className="font-mono font-bold text-szz-text mt-1 block">
                  {SETTINGS_COPY.system.architectureValue}
                </span>
              </div>
              <div className="py-2 border-b border-szz-border">
                <span className="text-szz-subtext-0 block">
                  {SETTINGS_COPY.system.hostMemoryLabel}
                </span>
                <span className="font-mono font-bold text-szz-text mt-1 block">
                  {SETTINGS_COPY.system.hostMemoryValue(totalGb, availableGb)}
                </span>
              </div>
              <div className="py-2 border-b border-szz-border">
                <span className="text-szz-subtext-0 block">
                  {SETTINGS_COPY.system.storageMethodLabel}
                </span>
                <span className="font-mono font-bold text-szz-text mt-1 block">
                  {SETTINGS_COPY.system.storageMethodValue}
                </span>
              </div>
              <div className="py-2 border-b border-szz-border">
                <span className="text-szz-subtext-0 block">
                  {SETTINGS_COPY.system.javaProvisioningLabel}
                </span>
                <span className="font-mono font-bold text-szz-text mt-1 block">
                  {SETTINGS_COPY.system.javaProvisioningValue}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        isOpen={confirmCleanOpen && !isAnyInstanceRunning && selectedReclaimableBytes > 0}
        onClose={() => setConfirmCleanOpen(false)}
        onConfirm={handleCleanStorage}
        title={SETTINGS_COPY.storage.cleanConfirmTitle}
        confirmLabel={SETTINGS_COPY.storage.cleanConfirmAction}
        variant="danger"
        zIndex={60}
        loading={isCleaning}
        dismissible={!isCleaning}
      >
        <p>{SETTINGS_COPY.storage.cleanConfirmBody(formatBytes(selectedReclaimableBytes))}</p>
      </ConfirmModal>
    </>
  );
};
