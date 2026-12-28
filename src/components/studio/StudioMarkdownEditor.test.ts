import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StudioMarkdownEditor } from "./StudioMarkdownEditor";

test("StudioMarkdownEditor renders safely with immediatelyRender: false, toolbar ARIA roles, and selectable skeleton area", () => {
  const html = renderToStaticMarkup(
    React.createElement(StudioMarkdownEditor, {
      value: "# 서버 소개\n\n본문입니다.",
      onChange: () => {},
      allowedBlobUrls: new Set<string>(),
      onInsertLocalImage: () => null,
    })
  );

  assert.ok(html.includes('role="toolbar"'));
  assert.ok(html.includes('aria-label="본문 서식 도구 모음"'));
  assert.ok(html.includes('aria-label="제목 1"'));
  assert.ok(html.includes('aria-label="로컬 이미지 삽입"'));
  assert.ok(html.includes('aria-label="링크 삽입/편집"'));
  assert.ok(html.includes("min-h-[280px]"));
  assert.ok(html.includes("select-text"));
  assert.ok(html.includes('accept="image/png,image/jpeg,image/webp,image/gif"'));
});
