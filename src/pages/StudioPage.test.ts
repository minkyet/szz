import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StudioMediaSlots } from "../components/studio/StudioMediaSlots";
import { StudioPage } from "./StudioPage";
import {
  createInitialStudioSession,
  registerStudioBlobUrl,
} from "../lib/studioSession";
import { PlatformProvider } from "../platform/context";
import { WebAdapter } from "../platform/webAdapter";

function renderStudio(props: React.ComponentProps<typeof StudioPage>): string {
  return renderToStaticMarkup(
    React.createElement(
      PlatformProvider,
      { adapter: new WebAdapter(), children: React.createElement(StudioPage, props) }
    )
  );
}

const baseCallbacks = {
  onCreateChannel: () => {},
  onUpdateDraft: () => {},
  onRegisterLocalImage: () => ({ ok: false as const, error: "noop" }),
  onSave: () => ({ ok: false as const, errors: {} }),
  onRevertDraft: () => {},
  onPublish: () => ({ ok: false as const, errors: {} }),
  onUnpublish: () => {},
  onDeleteChannel: () => {},
  onOpenPublicDetail: () => {},
};

test("StudioPage renders creation start screen with session notice when session is null", () => {
  const html = renderStudio({
    session: null,
    ...baseCallbacks,
  });

  assert.ok(html.includes("비공개 채널 개설하기"));
  assert.ok(html.includes("새로고침하면 편집 내용"));
  assert.ok(!html.includes('role="switch"'));
  assert.ok(!html.includes('aria-label="서버 소개 마크다운 본문 편집기"'));
});

test("StudioMediaSlots renders 1:1 icon, 2.5:1 detail banner, and 4:3 home card previews with format hint and change/remove controls", () => {
  const iconBlob = "blob:https://szz.nz/icon-slot-1";
  const bannerBlob = "blob:https://szz.nz/banner-slot-1";

  const html = renderToStaticMarkup(
    React.createElement(StudioMediaSlots, {
      name: "두루미 야생",
      iconUrl: iconBlob,
      bannerUrl: bannerBlob,
      allowedBlobUrls: new Set([iconBlob, bannerBlob]),
      onSelectIcon: () => {},
      onRemoveIcon: () => {},
      onSelectBanner: () => {},
      onRemoveBanner: () => {},
    })
  );

  assert.ok(html.includes("PNG·JPG·WebP·GIF, 최대 5 MB"));
  assert.ok(html.includes('accept="image/png,image/jpeg,image/webp,image/gif"'));
  assert.ok(html.includes(`src="${iconBlob}"`));
  assert.ok(html.includes(`src="${bannerBlob}"`));
  assert.ok(html.includes("aspect-square"));
  assert.ok(html.includes("aspect-[2.5/1]"));
  assert.ok(html.includes("aspect-[4/3]"));
  assert.ok(html.includes("변경"));
  assert.ok(html.includes("제거"));
});

test("StudioPage renders whitelist switch, required apply URL with aria-describedby error, dirty revert button, and separated bottom delete button", () => {
  let session = createInitialStudioSession("studio-1122aabb");
  session = registerStudioBlobUrl(session, "blob:https://szz.nz/draft-banner");
  session = {
    ...session,
    draft: {
      ...session.draft,
      name: "화이트리스트 야생",
      serverAddress: "wl.example.kr",
      whitelistEnabled: true,
      whitelistApplyUrl: "http://bad.example/apply",
      bannerUrl: "blob:https://szz.nz/draft-banner",
    },
  };

  const html = renderStudio({
    session,
    ...baseCallbacks,
    initialValidationErrors: {
      whitelistApplyUrl: "화이트리스트가 켜져 있으면 https://로 시작하는 신청 링크를 반드시 입력해야 합니다.",
    },
  });

  assert.ok(html.includes('role="switch"'));
  assert.ok(html.includes('aria-checked="true"'));
  const applyInputMatch = html.match(/<input[^>]*id="studio-whitelist-apply-url"[^>]*>/);
  assert.ok(applyInputMatch, "expected whitelist apply URL input");
  assert.ok(applyInputMatch[0].includes('aria-invalid="true"'));
  const describedByMatch = applyInputMatch[0].match(/aria-describedby="([^"]+)"/);
  assert.ok(describedByMatch, "expected aria-describedby on whitelist apply URL input");
  const alertPattern = new RegExp(
    `<p id="${describedByMatch[1]}" role="alert"[^>]*>([^<]*https://[^<]*)</p>`
  );
  assert.match(html, alertPattern);
  assert.ok(html.includes("입력 내용을 확인한 뒤 다시 시도해 주세요."));
  assert.ok(html.includes("변경사항 되돌리기"));
  assert.ok(html.includes("border-t border-szz-border"));
  assert.ok(html.includes("채널 삭제"));
});

test("StudioPage preview mode returns ServerDetail directly without nested max-w-[800px] or overflow-y-auto wrappers", () => {
  let session = createInitialStudioSession("studio-9988ccdd");
  const blobBanner = "blob:https://szz.nz/preview-banner";
  session = registerStudioBlobUrl(session, blobBanner);
  session = {
    ...session,
    draft: {
      ...session.draft,
      name: "프리뷰 서버",
      serverAddress: "play.preview.kr",
      bannerUrl: blobBanner,
    },
  };

  const html = renderStudio({
    session,
    ...baseCallbacks,
    initialPreviewMode: true,
  });

  const overflowMatches = html.match(/overflow-y-auto/g) ?? [];
  assert.equal(overflowMatches.length, 1, "preview mode must have exactly one overflow-y-auto container");
  const maxWidthMatches = html.match(/max-w-\[800px\]/g) ?? [];
  assert.equal(maxWidthMatches.length, 1, "preview mode must have exactly one max-w-[800px] column");
  assert.ok(html.includes("편집으로 돌아가기"));
  assert.ok(!html.includes('aria-label="더보기"'));
  assert.ok(html.includes(`src="${blobBanner}"`));
});
