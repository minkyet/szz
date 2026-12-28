import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PureMarkdown } from "./PureMarkdown";
import { ConfirmModal } from "./ui";

test("PureMarkdown renders GFM markdown and allowed R2 images while stripping raw HTML and external images", () => {
  const md = [
    "# 서버 소개",
    "",
    "공식 **코블몬** 서버입니다.",
    "",
    "<script>alert('xss')</script>",
    "<div onclick=\"evil()\">raw html</div>",
    "<img src=\"https://evil.example/pixel.png\" />",
    "",
    "![허용 배너](https://cdn.szz.nz/content/banner.webp)",
    "![외부 이미지](https://cdn.szz.nz.evil.com/track.png)",
    "![HTTP 이미지](http://cdn.szz.nz/plain.png)",
  ].join("\n");

  const html = renderToStaticMarkup(
    React.createElement(PureMarkdown, {
      content: md,
      allowedImageHost: "cdn.szz.nz",
    })
  );

  assert.ok(html.includes("<h1"));
  assert.ok(html.includes("서버 소개"));
  assert.match(html, /<strong[^>]*>코블몬<\/strong>/);
  assert.ok(html.includes("select-text"));

  // Raw HTML stripped
  assert.ok(!html.includes("<script"));
  assert.ok(!html.includes("raw html"));
  assert.ok(!html.includes("onclick="));

  // Only valid R2 https image mounted with 16:9 loading reservation and squircle surface styling
  assert.ok(html.includes('src="https://cdn.szz.nz/content/banner.webp"'));
  assert.ok(html.includes('width="1280"'));
  assert.ok(html.includes('height="720"'));
  assert.ok(html.includes("rounded-2xl"));
  assert.ok(html.includes("w-full"));
  assert.ok(html.includes("bg-szz-surface-1"));
  assert.ok(!html.includes("evil.example"));
  assert.ok(!html.includes("cdn.szz.nz.evil.com"));
  assert.ok(!html.includes("http://cdn.szz.nz"));
});

test("PureMarkdown renders valid https links as buttons without href and neutralizes blocked schemes", () => {
  const md = [
    "[디스코드 참여](https://discord.gg/szz)",
    "[위험 스크립트](javascript:alert(1))",
    "[HTTP 링크](http://example.com)",
    "[딥링크](szz://launch/test)",
    "[스푸핑](https://discord.gg@evil.com/login)",
  ].join("\n\n");

  const html = renderToStaticMarkup(
    React.createElement(PureMarkdown, {
      content: md,
      onRequestOpenExternal: () => {},
    })
  );

  assert.ok(!html.includes("<a "), "Must never render raw <a href> anchors");
  assert.ok(!html.includes("href="));
  assert.ok(html.includes("<button"));
  assert.ok(html.includes("focus-visible:"));
  assert.ok(html.includes("디스코드 참여"));
  assert.ok(html.includes("<span"));
  assert.ok(html.includes("위험 스크립트"));
});

test("ConfirmModal renders .z-50 overlay, neutral border, custom link details, and single-button info variant", () => {
  const warnHtml = renderToStaticMarkup(
    React.createElement(
      ConfirmModal,
      {
        isOpen: true,
        variant: "warning",
        title: "외부 링크 이동 경고",
        confirmLabel: "외부 브라우저로 열기",
        onClose: () => {},
        onConfirm: () => {},
      },
      React.createElement("p", null, "이동하시겠습니까?"),
      React.createElement("span", { className: "select-text" }, "https://discord.gg/szz")
    )
  );

  assert.ok(warnHtml.includes("z-50"));
  assert.ok(warnHtml.includes("border-szz-border"));
  assert.ok(!warnHtml.includes("border-szz-amber"));
  assert.ok(warnHtml.includes("https://discord.gg/szz"));
  assert.ok(warnHtml.includes("취소"));

  const infoHtml = renderToStaticMarkup(
    React.createElement(
      ConfirmModal,
      {
        isOpen: true,
        variant: "info",
        hideCancel: true,
        title: "웹 로그인 안내",
        confirmLabel: "확인",
        onClose: () => {},
        onConfirm: () => {},
      },
      React.createElement("p", null, "Phase 5에서 제공될 예정입니다.")
    )
  );

  assert.ok(infoHtml.includes("z-50"));
  assert.ok(infoHtml.includes("확인"));
  assert.ok(!infoHtml.includes("취소"));
});

test("PureMarkdown allows only exact-match registered blob images, keeps skipHtml active, and blocks blob links", () => {
  const registeredBlob = "blob:https://szz.nz/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
  const unregisteredBlob = "blob:https://szz.nz/ffffffff-1111-2222-3333-444444444444";
  const allowedBlobUrls = new Set([registeredBlob]);

  const md = [
    `![등록된 인포그래픽](${registeredBlob})`,
    `![미등록 로컬 이미지](${unregisteredBlob})`,
    `![외부 이미지](https://evil.example/x.png)`,
    `[로컬 링크](${registeredBlob})`,
    `<img src="${registeredBlob}" alt="raw html img" />`,
    "<script>alert(1)</script>",
    "",
    "- [x] 완료 항목",
    "- [ ] 미완료 항목",
  ].join("\n");

  const html = renderToStaticMarkup(
    React.createElement(PureMarkdown, {
      content: md,
      allowedImageHost: "cdn.szz.nz",
      allowedBlobUrls,
    })
  );

  assert.ok(html.includes(`src="${registeredBlob}"`));
  assert.ok(!html.includes(unregisteredBlob));
  assert.ok(!html.includes("evil.example"));
  assert.ok(!html.includes("raw html img"));
  assert.ok(!html.includes("<script"));
  assert.ok(!html.includes("href="));
  assert.ok(html.includes("로컬 링크"));
  assert.ok(html.includes("cursor-not-allowed"));

  // Task list ul must not keep list-disc alongside checkboxes
  const taskUlMatch = html.match(/<ul[^>]*contains-task-list[^>]*>/);
  assert.ok(taskUlMatch, "expected contains-task-list ul");
  assert.ok(!taskUlMatch[0].includes("list-disc"), `unexpected list-disc in ${taskUlMatch[0]}`);
});
