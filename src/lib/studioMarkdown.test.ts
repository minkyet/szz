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

test("studioMarkdown drops standalone blocked images without leaking alt text, splits inline block images out of paragraphs, and preserves Minecraft angle-bracket text", () => {
  const allowedBlob = "blob:https://szz.nz/block-split-1";
  const allowed = new Set([allowedBlob]);
  let blockedCount = 0;

  const mgr = createStudioMarkdownManager({
    getAllowedBlobUrls: () => allowed,
    onBlockedImage: () => {
      blockedCount += 1;
    },
  });

  const standaloneBlocked = mgr.parse("![leakme](https://evil.example/x.png)");
  assert.equal(blockedCount, 1);
  assert.equal(mgr.serialize(standaloneBlocked), "");
  assert.ok(!JSON.stringify(standaloneBlocked).includes("leakme"));

  const splitDoc = mgr.parse(`앞 ![인포](${allowedBlob}) 뒤`);
  assert.deepEqual(
    (splitDoc.content ?? []).map((node) => node.type),
    ["paragraph", "image", "paragraph"]
  );

  const mcInput = "/tp <player> <x> <y> <z>\n\n<ServerNotice>공지</ServerNotice>\n\na < b and c > d";
  const mcParsed = JSON.stringify(mgr.parse(mcInput));
  assert.ok(mcParsed.includes("<player>"));
  assert.ok(mcParsed.includes("<ServerNotice>공지</ServerNotice>"));
  assert.ok(mcParsed.includes("a < b and c > d"));

  const mcText = roundTripStudioMarkdown(mcInput, { getAllowedBlobUrls: () => allowed });
  assert.ok(mcText.includes("&lt;player&gt;"));
  assert.ok(mcText.includes("&lt;ServerNotice&gt;공지&lt;/ServerNotice&gt;"));
  assert.ok(mcText.includes("a &lt; b and c &gt; d"));

  const mcReparsed = JSON.stringify(mgr.parse(mcText));
  assert.ok(mcReparsed.includes("<player>"));
  assert.ok(mcReparsed.includes("<ServerNotice>공지</ServerNotice>"));
  assert.ok(mcReparsed.includes("a < b and c > d"));
});

test("studioMarkdown escapes image alt brackets, backslashes, and link titles against delimiter injection", () => {
  const allowedBlob = "blob:https://szz.nz/12345678-1111-2222-3333-444444444444";
  const mgr = createStudioMarkdownManager({
    getAllowedBlobUrls: () => new Set([allowedBlob]),
  });

  const bracketedMd = mgr.serialize({
    type: "doc",
    content: [{ type: "image", attrs: { src: allowedBlob, alt: "foo]bar" } }],
  });
  assert.equal(bracketedMd, `![foo\\]bar](${allowedBlob})`);
  assert.deepEqual(
    (mgr.parse(bracketedMd).content ?? []).map((node) => node.type),
    ["image"]
  );

  const altInjectionMd = mgr.serialize({
    type: "doc",
    content: [
      {
        type: "image",
        attrs: { src: allowedBlob, alt: "a](https://cdn.szz.nz/evil.png)![b" },
      },
    ],
  });
  const reparsedAlt = mgr.parse(altInjectionMd);
  assert.equal((reparsedAlt.content ?? []).length, 1);
  assert.equal(reparsedAlt.content?.[0].type, "image");
  assert.equal(reparsedAlt.content?.[0].attrs?.src, allowedBlob);

  const titleInjectionMd = mgr.serialize({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "safe",
            marks: [
              {
                type: "link",
                attrs: {
                  href: "https://szz.nz/",
                  title: 'x\\" )[phish](https://evil.example "\nline2',
                },
              },
            ],
          },
        ],
      },
    ],
  });
  assert.ok(titleInjectionMd.includes('\\"'));
  assert.ok(titleInjectionMd.includes("\\\\"));
  assert.ok(!titleInjectionMd.includes("\n"));
});

test("sanitizePastedHtml resists nested tags, non-whitespace separators, data-src confusion, quoted > leakage, and prose corruption", () => {
  const allowedBlob = "blob:https://szz.nz/pasted-safe-1";
  const allowed = new Set([allowedBlob]);

  const nested = sanitizePastedHtml("<if<embed/>rame src=https://evil.example></iframe>", allowed);
  assert.ok(!nested.html.includes("<iframe"));

  const slashSep = sanitizePastedHtml(
    '<video/src=x/onerror=alert(1)><a href="javascript:alert(1)"onclick=alert(2)>hi</a>',
    allowed
  );
  assert.ok(!slashSep.html.includes("onerror="));
  assert.ok(!slashSep.html.includes("onclick="));
  assert.ok(!slashSep.html.includes("javascript:"));
  assert.ok(slashSep.html.includes("hi"));

  const dataSrc = sanitizePastedHtml(
    '<img data-src="https://cdn.szz.nz/ok.png" src="https://evil.example/x.png" />',
    allowed
  );
  assert.equal(dataSrc.blockedImages, true);
  assert.equal(dataSrc.html, "");

  const quotedGt = sanitizePastedHtml(
    `<p>keep</p><img alt="a>b" src="${allowedBlob}">`,
    allowed
  );
  assert.equal(quotedGt.blockedImages, false);
  assert.ok(quotedGt.html.includes('alt="a&gt;b"'));
  assert.ok(quotedGt.html.includes(allowedBlob));

  const prose = sanitizePastedHtml("<p>Example: onerror=foo bar</p>", allowed);
  assert.equal(prose.html, "<p>Example: onerror=foo bar</p>");

  const entityAlt = sanitizePastedHtml(
    '<img alt="&quot; onerror=alert(1)" src="https://cdn.szz.nz/a.png">',
    allowed
  );
  assert.equal(entityAlt.blockedImages, false);
  assert.ok(entityAlt.html.includes("https://cdn.szz.nz/a.png"));
  assert.ok(!entityAlt.html.includes('" onerror='));
});
