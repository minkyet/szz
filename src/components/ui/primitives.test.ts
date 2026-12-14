import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Alert,
  Button,
  ConfirmModal,
  FormField,
  Input,
  Modal,
  Textarea,
  getTopModalId,
  isTopModal,
  pushModal,
  removeModal,
} from "./index";

test("modalStack LIFO tracking grants Escape priority only to topmost modal", () => {
  pushModal("settings-modal");
  assert.equal(getTopModalId(), "settings-modal");
  assert.equal(isTopModal("settings-modal"), true);

  pushModal("confirm-clean");
  assert.equal(getTopModalId(), "confirm-clean");
  assert.equal(isTopModal("settings-modal"), false);
  assert.equal(isTopModal("confirm-clean"), true);

  removeModal("confirm-clean");
  assert.equal(getTopModalId(), "settings-modal");
  assert.equal(isTopModal("settings-modal"), true);

  removeModal("settings-modal");
  assert.equal(getTopModalId(), null);
});

test("Button renders 5 variants, 3 sizes, loading spinner, focus-visible ring, and zero prohibited classes", () => {
  const variants = ["primary", "secondary", "warning", "danger", "ghost"] as const;
  for (const variant of variants) {
    const html = renderToStaticMarkup(
      React.createElement(Button, { variant, size: "md" }, "동작")
    );
    assert.ok(html.includes("rounded-lg"));
    assert.ok(html.includes("focus-visible:"));
    assert.ok(!html.includes("active:scale"));
    assert.ok(!html.includes("shadow-szz-"));
    assert.ok(!html.includes("backdrop-blur-sm"));
    assert.ok(!html.includes("animate-pulse"));
    if (variant === "ghost") {
      assert.ok(html.includes("bg-transparent"));
    } else {
      assert.ok(!html.includes("border-szz-"));
    }
  }

  const iconHtml = renderToStaticMarkup(
    React.createElement(Button, { variant: "ghost", size: "icon", "aria-label": "더보기" }, "⋯")
  );
  assert.ok(iconHtml.includes("w-8 h-8"));
  assert.ok(!iconHtml.includes("px-4"));

  const loadingHtml = renderToStaticMarkup(
    React.createElement(Button, { variant: "primary", loading: true }, "저장")
  );
  assert.ok(loadingHtml.includes("disabled"));
  assert.ok(loadingHtml.includes("animate-spin"));
});

test("Input and Textarea enforce bordered surface, select-text, focus-visible ring, and fullWidth option", () => {
  const fullHtml = renderToStaticMarkup(
    React.createElement(Input, { value: "Steve", readOnly: true })
  );
  assert.ok(fullHtml.includes("w-full"));
  assert.ok(fullHtml.includes("border-szz-border"));
  assert.ok(fullHtml.includes("select-text"));
  assert.ok(fullHtml.includes("focus-visible:"));
  assert.ok(fullHtml.includes("rounded-lg"));

  const compactHtml = renderToStaticMarkup(
    React.createElement(Input, { fullWidth: false, className: "w-24", error: true })
  );
  assert.ok(!compactHtml.includes("w-full"));
  assert.ok(compactHtml.includes("w-24"));
  assert.ok(compactHtml.includes("border-szz-berry"));

  const areaHtml = renderToStaticMarkup(
    React.createElement(Textarea, { defaultValue: "메모" })
  );
  assert.ok(areaHtml.includes("border-szz-border"));
  assert.ok(areaHtml.includes("select-text"));
  assert.ok(areaHtml.includes("focus-visible:"));

  const fieldHtml = renderToStaticMarkup(
    React.createElement(
      FormField,
      { label: "창 너비", htmlFor: "win-w", helpText: "픽셀 단위", error: "최소 800 이상" },
      React.createElement(Input, { id: "win-w" })
    )
  );
  assert.ok(fieldHtml.includes('for="win-w"'));
  assert.ok(fieldHtml.includes('role="alert"'));
  assert.ok(fieldHtml.includes("최소 800 이상"));
});

test("Alert renders borderless tonal fills with high-contrast text-szz-text across all 4 variants and dismiss button", () => {
  const cases = [
    { variant: "info" as const, expectedBg: "bg-szz-surface-1" },
    { variant: "success" as const, expectedBg: "bg-szz-matcha/15" },
    { variant: "warning" as const, expectedBg: "bg-szz-amber/15" },
    { variant: "danger" as const, expectedBg: "bg-szz-berry/15" },
  ];

  for (const item of cases) {
    const html = renderToStaticMarkup(
      React.createElement(Alert, { variant: item.variant, onDismiss: () => {} }, "상태 메시지")
    );
    assert.ok(html.includes('role="alert"'));
    assert.ok(html.includes(item.expectedBg));
    assert.ok(html.includes("text-szz-text"));
    assert.ok(html.includes("rounded-xl"));
    assert.ok(!html.includes("border-szz-"));
    assert.ok(!html.includes("animate-pulse"));
  }
});

test("Modal and ConfirmModal render neutral outer border, solid scrim, semantic action tone only, and lock on non-dismissible state", () => {
  const modalHtml = renderToStaticMarkup(
    React.createElement(
      Modal,
      {
        isOpen: true,
        onClose: () => {},
        title: "런처 환경설정",
        subtitle: "공통 설정",
        size: "lg",
        zIndex: 60,
        footer: React.createElement("span", null, "푸터"),
      },
      "본문"
    )
  );
  assert.ok(modalHtml.includes('role="dialog"'));
  assert.ok(modalHtml.includes('aria-modal="true"'));
  assert.ok(modalHtml.includes("z-60"));
  assert.ok(modalHtml.includes("bg-black/55"));
  assert.ok(modalHtml.includes("border-szz-border"));
  assert.ok(modalHtml.includes("rounded-2xl"));
  assert.ok(modalHtml.includes("shadow-xl"));
  assert.ok(modalHtml.includes("max-h-[90vh]"));
  assert.ok(!modalHtml.includes("backdrop-blur-sm"));
  assert.ok(!modalHtml.includes("shadow-szz-"));

  const dangerConfirmHtml = renderToStaticMarkup(
    React.createElement(
      ConfirmModal,
      {
        isOpen: true,
        onClose: () => {},
        onConfirm: () => {},
        title: "인스턴스 삭제",
        confirmLabel: "영구 삭제",
        variant: "danger",
        zIndex: 60,
        dismissible: false,
        loading: true,
      },
      React.createElement("p", null, "정말 삭제하시겠습니까?")
    )
  );
  assert.ok(dangerConfirmHtml.includes("border-szz-border"));
  assert.ok(!dangerConfirmHtml.includes("border-szz-berry"));
  assert.ok(dangerConfirmHtml.includes("bg-szz-berry/15"));
  assert.ok(dangerConfirmHtml.includes("bg-szz-berry text-szz-berry-text"));
  assert.ok(dangerConfirmHtml.includes("disabled"));
  assert.ok(dangerConfirmHtml.includes("animate-spin"));
});
