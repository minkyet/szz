import test from "node:test";
import assert from "node:assert/strict";
import {
  createStudioMarkdownManager,
  roundTripStudioMarkdown,
  sanitizePastedHtml,
} from "./studioMarkdown";

test("studioMarkdown round-trips pure GFM headings, formatting, lists, task lists, quotes, tables, safe links, and registered blob images", () => {
  const registeredBlob = "blob:https://szz.nz/editor-inline-1";
  const allowed = new Set([registeredBlob]);

  const input = [
    "# 대제목",
    "",
    "## 중제목",
    "",
    "### 소제목",
    "",
    "**굵게** *기울임* ~~취소선~~ `코드`",
    "",
    "- 글머리 항목",
    "",
    "1. 번호 항목",
    "",
    "- [x] 완료됨",
    "- [ ] 진행 중",
    "",
    "> 인용 문구",
    "",
    "| 항목 | 값 |",
    "| --- | --- |",
    "| 버전 | 1.21.1 |",
    "",
    "[공식 사이트](https://szz.nz)",
    "",
    `![인포그래픽](${registeredBlob})`,
  ].join("\n");

  const output = roundTripStudioMarkdown(input, {
    getAllowedBlobUrls: () => allowed,
  });

  assert.ok(output.includes("# 대제목"));
  assert.ok(output.includes("## 중제목"));
  assert.ok(output.includes("### 소제목"));
  assert.ok(output.includes("**굵게**"));
  assert.ok(output.includes("*기울임*"));
  assert.ok(output.includes("~~취소선~~"));
  assert.ok(output.includes("`코드`"));
  assert.ok(output.includes("- 글머리 항목"));
  assert.ok(output.includes("1. 번호 항목"));
  assert.ok(output.includes("- [x] 완료됨"));
  assert.ok(output.includes("- [ ] 진행 중"));
  assert.ok(output.includes("> 인용 문구"));
  assert.ok(output.includes("| 항목"));
  assert.ok(output.includes("| 버전"));
  assert.ok(output.includes("[공식 사이트](https://szz.nz/)"));
  assert.ok(output.includes(`![인포그래픽](${registeredBlob})`));
});

test("studioMarkdown strips raw block and inline HTML including script, iframe, event handlers, and raw img tags", () => {
  const input = [
    "# 소개",
    "",
    "<script>alert(1)</script>",
    "",
    '<div onclick="evil()">raw div</div>',
    "",
    '<iframe src="https://evil.example"></iframe>',
    "",
    '앞 <img src="https://evil.example/a.png" /> 중간 <span onclick="y">인라인</span> 뒤',
    "",
    "인라인 <script>alert(2)</script> 끝",
  ].join("\n");

  const output = roundTripStudioMarkdown(input, {
    getAllowedBlobUrls: () => new Set(),
  });

  assert.ok(output.includes("# 소개"));
  assert.ok(!output.includes("<script"));
  assert.ok(!output.includes("alert(1)"));
  assert.ok(!output.includes("alert(2)"));
  assert.ok(!output.includes("<div"));
  assert.ok(!output.includes("onclick="));
  assert.ok(!output.includes("<iframe"));
  assert.ok(!output.includes("<img"));
  assert.ok(!output.includes("evil.example"));
  assert.ok(!output.includes("<span"));
});

test("studioMarkdown blocks unsafe link schemes, external/data images, and reflects live allowedBlobUrls updates", () => {
  let allowed = new Set<string>();
  const mgr = createStudioMarkdownManager({
    getAllowedBlobUrls: () => allowed,
  });

  const md = [
    "[안전 링크](https://discord.gg/szz)",
    "[위험 JS](javascript:alert(1))",
    "[비보안 HTTP](http://insecure.example)",
    "[자격증명 링크](https://user:pass@evil.example)",
    "",
    "![data 이미지](data:image/png;base64,AAAA)",
    "![외부 이미지](https://evil.example/track.png)",
    "![동적 로컬 이미지](blob:https://szz.nz/dynamic-1)",
  ].join("\n");

  const beforeAllow = mgr.serialize(mgr.parse(md));
  assert.ok(beforeAllow.includes("[안전 링크](https://discord.gg/szz)"));
  assert.ok(!beforeAllow.includes("javascript:"));
  assert.ok(!beforeAllow.includes("http://insecure.example"));
  assert.ok(!beforeAllow.includes("user:pass@"));
  assert.ok(!beforeAllow.includes("data:image/png"));
  assert.ok(!beforeAllow.includes("evil.example"));
  assert.ok(!beforeAllow.includes("blob:https://szz.nz/dynamic-1"));

  // Updating the live set immediately allows the registered blob URL without recreating extensions
  allowed = new Set(["blob:https://szz.nz/dynamic-1"]);
  const afterAllow = mgr.serialize(mgr.parse("![동적 로컬 이미지](blob:https://szz.nz/dynamic-1)"));
  assert.ok(afterAllow.includes("![동적 로컬 이미지](blob:https://szz.nz/dynamic-1)"));
});

test("sanitizePastedHtml removes active HTML and disallowed images while flagging blockedImages", () => {
  const allowedBlob = "blob:https://szz.nz/pasted-ok";
  const allowed = new Set([allowedBlob]);

  const result = sanitizePastedHtml(
    `<p onclick="bad()">Hello</p><script>x()</script><svg><path /></svg><img src="https://evil.example/pixel.png" /><img src="${allowedBlob}" alt="ok" />`,
    allowed
  );

  assert.equal(result.blockedImages, true);
  assert.ok(!result.html.includes("onclick="));
  assert.ok(!result.html.includes("<script"));
  assert.ok(!result.html.includes("<svg"));
  assert.ok(!result.html.includes("evil.example"));
  assert.ok(result.html.includes(allowedBlob));

  const clean = sanitizePastedHtml(`<p>Safe <strong>text</strong></p>`, allowed);
  assert.equal(clean.blockedImages, false);
  assert.ok(clean.html.includes("Safe"));
});
