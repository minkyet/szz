import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountHeader } from "./AccountHeader";
import { AccountDropdown } from "./AccountDropdown";
import type { AccountProfile } from "../../types/auth";

const SAMPLE_ACCOUNTS: AccountProfile[] = [
  {
    id: "ms-1",
    account_type: "microsoft",
    uuid: "11111111-1111-1111-1111-111111111111",
    username: "Durumi",
    skin_url: null,
    is_active: true,
  },
  {
    id: "dev-1",
    account_type: "dev",
    uuid: "22222222-2222-2222-2222-222222222222",
    username: "Tester",
    skin_url: null,
    is_active: false,
  },
];

test("AccountHeader uses Korean copy, rounded-xl utility tile, inset focus-visible ring, and removes mini pills", () => {
  const html = renderToStaticMarkup(
    React.createElement(AccountHeader, {
      activeAccount: SAMPLE_ACCOUNTS[0],
      isOpen: false,
      onToggle: () => {},
    })
  );

  assert.ok(html.includes("Durumi"));
  assert.ok(html.includes("Microsoft"));
  assert.ok(html.includes("px-1.5 sm:px-2"));
  assert.ok(html.includes("rounded-xl"));
  assert.ok(html.includes("focus-visible:ring-inset"));
  assert.ok(!html.includes("Manage accounts"));
  assert.ok(!html.includes("Offline Player"));
  assert.ok(!html.includes("text-[9px]"));
  assert.ok(!html.includes("text-[10px]"));
  assert.ok(!html.includes("py-0.2"));
});

test("AccountDropdown renders z-30, shadow-md, Korean labels, sibling switch/delete buttons, and clean focus rings", () => {
  const html = renderToStaticMarkup(
    React.createElement(AccountDropdown, {
      accounts: SAMPLE_ACCOUNTS,
      onSwitchAccount: () => {},
      onRemoveAccount: () => {},
      onCreateDevAccount: () => {},
      onOpenLoginModal: () => {},
      onClose: () => {},
    })
  );

  assert.ok(html.includes("z-30"));
  assert.ok(html.includes("shadow-md"));
  assert.ok(html.includes("계정 (2)"));
  assert.ok(html.includes("Microsoft 계정 추가"));
  assert.ok(html.includes("개발자 오프라인 계정 추가"));
  assert.ok(html.includes("group-focus-within:opacity-100"));
  assert.ok(html.includes('role="listitem"'));
  assert.ok(!html.includes("z-50"));
  assert.ok(!html.includes("shadow-2xl"));
  assert.ok(!html.includes("animate-in"));
  assert.ok(!html.includes("text-[10px]"));
  assert.ok(!html.includes("text-[11px]"));
  assert.ok(!html.includes("tracking-wider"));
  assert.ok(!html.includes("action-play-text"));
  // Verify no nested interactive <button> inside <button>
  assert.doesNotMatch(html, /<button\b(?:(?!<\/button>)[\s\S])*?<button\b/);

  const src = fs.readFileSync(path.join(import.meta.dirname, "AccountDropdown.tsx"), "utf8");
  assert.ok(src.includes("triggerRef"));
  assert.ok(src.includes("devUsername.trim()"));
  assert.ok(src.includes("disabled={!trimmedDevName}"));
});
