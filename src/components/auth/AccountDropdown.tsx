import React, { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Check, Plus, Terminal, Trash2 } from "lucide-react";
import { AUTH_COPY } from "../../copy/auth";
import { COMMON_COPY } from "../../copy/common";
import { AccountProfile } from "../../types/auth";
import { Button, Input } from "../ui";
import { PlayerAvatar } from "./PlayerAvatar";

interface AccountDropdownProps {
  accounts: AccountProfile[];
  onSwitchAccount: (id: string) => void;
  onRemoveAccount: (id: string) => void;
  onCreateDevAccount: (username: string) => void;
  onOpenLoginModal: () => void;
  onClose: () => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export const AccountDropdown: React.FC<AccountDropdownProps> = ({
  accounts,
  onSwitchAccount,
  onRemoveAccount,
  onCreateDevAccount,
  onOpenLoginModal,
  onClose,
  triggerRef,
}) => {
  const [showDevInput, setShowDevInput] = useState(false);
  const [devUsername, setDevUsername] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (target && triggerRef?.current?.contains(target)) {
        return;
      }
      if (dropdownRef.current && (!target || !dropdownRef.current.contains(target))) {
        onCloseRef.current();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [triggerRef]);

  const trimmedDevName = devUsername.trim();

  const handleCreateDev = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedDevName) return;
    onCreateDevAccount(trimmedDevName);
    setDevUsername("");
    setShowDevInput(false);
  };

  return (
    <div
      ref={dropdownRef}
      className="absolute bottom-16 left-2 w-72 bg-szz-base border border-szz-border rounded-xl shadow-md p-2 z-30 text-szz-text select-none"
    >
      <div className="px-2.5 py-1.5 text-xs font-bold text-szz-subtext-1 border-b border-szz-border mb-1 flex items-center justify-between font-pixel">
        <span>{AUTH_COPY.dropdown.accountCountLabel(accounts.length)}</span>
      </div>

      <div role="list" className="max-h-56 overflow-y-auto space-y-1 py-1">
        {accounts.length === 0 ? (
          <div className="text-center py-4 text-xs text-szz-subtext-0">
            {AUTH_COPY.dropdown.emptyState}
          </div>
        ) : (
          accounts.map((acc) => {
            const isSelected = acc.is_active;
            const isMs = acc.account_type === "microsoft";

            return (
              <div
                key={acc.id}
                role="listitem"
                className={clsx(
                  "flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg transition-colors duration-150 group",
                  isSelected ? "bg-szz-matcha/15" : "hover:bg-szz-surface-1"
                )}
              >
                <button
                  type="button"
                  onClick={() => onSwitchAccount(acc.id)}
                  aria-current={isSelected ? "true" : undefined}
                  className="flex-1 min-w-0 flex items-center gap-2.5 px-1.5 py-1 rounded-lg text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha"
                >
                  <PlayerAvatar
                    uuid={acc.uuid}
                    username={acc.username}
                    isMicrosoft={isMs}
                    className="w-6 h-6 shrink-0"
                    iconClassName="w-3.5 h-3.5"
                  />

                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-xs font-bold truncate text-szz-text">
                      {acc.username}
                    </span>
                    <span className="text-xs text-szz-subtext-0 truncate">
                      {AUTH_COPY.dropdown.accountTypeLabel(acc.account_type)}
                    </span>
                  </div>

                  {isSelected && (
                    <Check
                      className="w-4 h-4 text-szz-matcha shrink-0"
                      aria-label={AUTH_COPY.dropdown.activeLabel}
                    />
                  )}
                </button>

                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onRemoveAccount(acc.id)}
                  aria-label={AUTH_COPY.dropdown.removeAccountTooltip(acc.username)}
                  title={AUTH_COPY.dropdown.removeAccountTooltip(acc.username)}
                  className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 hover:bg-szz-berry/15 hover:text-szz-berry text-szz-subtext-0 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </Button>
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-szz-border mt-1 pt-1.5 space-y-1">
        <button
          type="button"
          onClick={onOpenLoginModal}
          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-bold text-szz-matcha hover:bg-szz-matcha/15 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{AUTH_COPY.dropdown.addMicrosoftAccount}</span>
        </button>

        {!showDevInput ? (
          <button
            type="button"
            onClick={() => setShowDevInput(true)}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-bold text-szz-subtext-1 hover:text-szz-text hover:bg-szz-surface-1 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-szz-matcha"
          >
            <Terminal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{AUTH_COPY.dropdown.addDevAccount}</span>
          </button>
        ) : (
          <form onSubmit={handleCreateDev} className="p-1.5 space-y-2">
            <Input
              type="text"
              placeholder={AUTH_COPY.dropdown.devUsernamePlaceholder}
              value={devUsername}
              onChange={(e) => setDevUsername(e.target.value)}
              className="text-xs py-1.5"
              autoFocus
            />
            <div className="flex justify-end gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowDevInput(false);
                  setDevUsername("");
                }}
              >
                {COMMON_COPY.actions.cancel}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!trimmedDevName}
              >
                {AUTH_COPY.dropdown.createDevAccount}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
