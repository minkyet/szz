import React from "react";
import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { AUTH_COPY } from "../../copy/auth";
import { AccountProfile } from "../../types/auth";
import { PlayerAvatar } from "./PlayerAvatar";

interface AccountHeaderProps {
  activeAccount: AccountProfile | null;
  isOpen: boolean;
  onToggle: () => void;
  triggerRef?: React.Ref<HTMLButtonElement>;
}

export const AccountHeader: React.FC<AccountHeaderProps> = ({
  activeAccount,
  isOpen,
  onToggle,
  triggerRef,
}) => {
  const isMicrosoft = activeAccount?.account_type === "microsoft";
  const accountType = activeAccount?.account_type ?? "dev";

  return (
    <button
      ref={triggerRef}
      type="button"
      data-focus-inset=""
      onClick={onToggle}
      aria-expanded={isOpen}
      className={clsx(
        "w-full flex items-center gap-3 px-1.5 sm:px-2 py-1.5 rounded-xl transition-colors duration-150 cursor-pointer select-none text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-szz-matcha",
        isOpen
          ? "bg-szz-surface-1 text-szz-text"
          : "hover:bg-szz-surface-1 text-szz-subtext-1 hover:text-szz-text"
      )}
      title={AUTH_COPY.header.manageAccountsLabel}
    >
      <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-szz-surface-2">
        <PlayerAvatar
          uuid={activeAccount?.uuid}
          username={activeAccount?.username}
          isMicrosoft={isMicrosoft}
          className="w-6 h-6 rounded"
          iconClassName="w-5 h-5 text-szz-subtext-1"
        />
      </div>

      <div className="flex flex-col min-w-0 opacity-0 max-w-0 overflow-hidden group-hover:opacity-100 group-hover:max-w-xs transition-all duration-300 whitespace-nowrap">
        <span className="text-xs font-bold text-szz-text truncate max-w-[130px] font-pixel">
          {activeAccount ? activeAccount.username : AUTH_COPY.header.offlinePlayerName}
        </span>
        <span className="text-xs text-szz-subtext-1 truncate">
          {AUTH_COPY.header.accountTypeBadge(accountType)} {AUTH_COPY.header.accountSubtitle}
        </span>
      </div>

      <ChevronDown
        aria-hidden="true"
        className={clsx(
          "w-4 h-4 text-szz-subtext-0 ml-auto shrink-0 transition-transform duration-150 hidden group-hover:block",
          isOpen && "rotate-180 text-szz-text"
        )}
      />
    </button>
  );
};
