import React from "react";
import clsx from "clsx";
import { CheckCircle2, Loader2 } from "lucide-react";
import { LAUNCHER_COPY, LAUNCH_STEP_LABELS, STEP_TITLES } from "../copy/launcher";
import { ProgressPayload } from "../types/launcher";

interface LaunchProgressBarProps {
  progress: ProgressPayload | null;
  isActive: boolean;
  isCompleted: boolean;
  title?: string;
}

export const LaunchProgressBar: React.FC<LaunchProgressBarProps> = ({
  progress,
  isActive,
  isCompleted,
  title,
}) => {
  if (!isActive && !isCompleted && !progress) {
    return null;
  }

  const percentage = isCompleted
    ? 100
    : Math.min(100, Math.max(5, progress?.percentage ?? 10));

  const stepNumber = progress?.stepNumber ?? (isCompleted ? 6 : 1);
  const totalSteps = progress?.totalSteps ?? 6;
  const message = isCompleted
    ? LAUNCHER_COPY.progressBar.completedMessage
    : progress?.message ?? LAUNCHER_COPY.progressBar.defaultMessage;

  const stepTitle = progress?.step
    ? STEP_TITLES[progress.step]
    : LAUNCHER_COPY.progressBar.defaultStepTitle;

  return (
    <div className="w-full bg-szz-surface-1 rounded-xl p-4 select-none">
      <div className="flex items-center justify-between text-xs mb-2">
        <div className="flex items-center gap-2 min-w-0">
          {isActive ? (
            <Loader2 className="w-4 h-4 text-szz-matcha animate-spin shrink-0" aria-hidden="true" />
          ) : isCompleted ? (
            <CheckCircle2 className="w-4 h-4 text-szz-matcha shrink-0" aria-hidden="true" />
          ) : null}
          <span className="font-bold text-szz-text font-pixel truncate">
            {title
              ? title
              : isCompleted
              ? LAUNCHER_COPY.progressBar.completedTitle
              : LAUNCHER_COPY.progressBar.stepTitle(stepNumber, totalSteps, stepTitle)}
          </span>
        </div>
        <span className="font-mono font-bold text-szz-text text-xs shrink-0">
          {Math.round(percentage)}%
        </span>
      </div>

      <div className="w-full h-2.5 bg-szz-surface-2 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full bg-szz-matcha transition-[width] duration-300 ease-out"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <div className="mt-2 text-xs text-szz-subtext-1 truncate font-pixel">
        {message}
      </div>

      <div className="mt-3 pt-3 border-t border-szz-border grid grid-cols-3 sm:grid-cols-6 gap-1.5">
        {LAUNCH_STEP_LABELS.map((s) => {
          const isCurrent = s.num === stepNumber && isActive;
          const isDone = s.num < stepNumber || isCompleted;

          return (
            <div
              key={s.num}
              className={clsx(
                "flex items-center justify-center gap-1 px-1.5 py-1 rounded-lg text-xs font-pixel truncate",
                isCurrent
                  ? "bg-szz-surface-2 text-szz-text font-bold"
                  : isDone
                  ? "bg-szz-matcha/15 text-szz-text"
                  : "text-szz-subtext-0"
              )}
            >
              {isDone ? (
                <CheckCircle2 className="w-3 h-3 text-szz-matcha shrink-0" aria-hidden="true" />
              ) : isCurrent ? (
                <span className="w-1.5 h-1.5 rounded-full bg-szz-matcha shrink-0" aria-hidden="true" />
              ) : null}
              <span className="truncate">{s.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
