import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_R2_PUBLIC_HOST,
  resolveAllowedR2Host,
  sanitizeR2ImageUrl,
  sanitizePreviewImageUrl,
  sanitizeExternalHttpsUrl,
  extractUrlDisplayHost,
} from "./urlPolicy";

test("resolveAllowedR2Host defaults to cdn.szz.nz and normalizes optional domain overrides", () => {
  assert.equal(resolveAllowedR2Host(undefined), DEFAULT_R2_PUBLIC_HOST);
  assert.equal(resolveAllowedR2Host(""), DEFAULT_R2_PUBLIC_HOST);
  assert.equal(resolveAllowedR2Host("   "), DEFAULT_R2_PUBLIC_HOST);
  assert.equal(resolveAllowedR2Host("https://CDN.Example.COM/assets"), "cdn.example.com");
  assert.equal(resolveAllowedR2Host("r2.example.org"), "r2.example.org");
  assert.equal(resolveAllowedR2Host("http://insecure.example.com"), DEFAULT_R2_PUBLIC_HOST);
});

test("sanitizeR2ImageUrl allows exact https R2 host matches and blocks spoofing, http, and userinfo", () => {
  assert.equal(
    sanitizeR2ImageUrl("https://cdn.szz.nz/banners/cobblemon.webp"),
    "https://cdn.szz.nz/banners/cobblemon.webp"
  );
  assert.equal(
    sanitizeR2ImageUrl("https://assets.example.com/img.png", "https://assets.example.com"),
    "https://assets.example.com/img.png"
  );

  // Blocked cases
  assert.equal(sanitizeR2ImageUrl("http://cdn.szz.nz/banners/cobblemon.webp"), null);
  assert.equal(sanitizeR2ImageUrl("https://cdn.szz.nz.evil.com/track.png"), null);
  assert.equal(sanitizeR2ImageUrl("https://evil.com/https://cdn.szz.nz/a.png"), null);
  assert.equal(sanitizeR2ImageUrl("https://user:pass@cdn.szz.nz/a.png"), null);
  assert.equal(sanitizeR2ImageUrl("https://cdn.szz.nz@evil.com/a.png"), null);
  assert.equal(sanitizeR2ImageUrl("/relative/banner.png"), null);
  assert.equal(sanitizeR2ImageUrl("//cdn.szz.nz/banner.png"), null);
  assert.equal(sanitizeR2ImageUrl("javascript:alert(1)"), null);
});

test("sanitizeExternalHttpsUrl allows clean https links and blocks http, custom schemes, and userinfo", () => {
  assert.equal(
    sanitizeExternalHttpsUrl("https://discord.gg/szz"),
    "https://discord.gg/szz"
  );
  assert.equal(extractUrlDisplayHost("https://discord.gg/szz"), "discord.gg");

  assert.equal(sanitizeExternalHttpsUrl("http://example.com"), null);
  assert.equal(sanitizeExternalHttpsUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeExternalHttpsUrl("data:text/html,<script>"), null);
  assert.equal(sanitizeExternalHttpsUrl("file:///etc/passwd"), null);
  assert.equal(sanitizeExternalHttpsUrl("szz://launch/cobblemon"), null);
  assert.equal(sanitizeExternalHttpsUrl("//evil.com/path"), null);
  assert.equal(sanitizeExternalHttpsUrl("https://discord.gg@evil.com/phish"), null);
  assert.equal(sanitizeExternalHttpsUrl("https://user:secret@example.com"), null);
});

test("sanitizeR2ImageUrl always rejects blob URLs while sanitizePreviewImageUrl allows only exact registered blob members", () => {
  const registeredBlob = "blob:https://szz.nz/11111111-2222-3333-4444-555555555555";
  const unregisteredBlob = "blob:https://szz.nz/99999999-8888-7777-6666-555555555555";
  const allowed = new Set([registeredBlob, "https://evil.example/bypass.png"]);

  assert.equal(sanitizeR2ImageUrl(registeredBlob), null);
  assert.equal(sanitizePreviewImageUrl(registeredBlob, allowed), registeredBlob);
  assert.equal(sanitizePreviewImageUrl(`  ${registeredBlob}  `, allowed), registeredBlob);
  assert.equal(sanitizePreviewImageUrl(unregisteredBlob, allowed), null);
  assert.equal(sanitizePreviewImageUrl(registeredBlob), null);
  assert.equal(sanitizePreviewImageUrl("data:image/png;base64,AAAA", allowed), null);
  assert.equal(sanitizePreviewImageUrl("https://evil.example/bypass.png", allowed), null);
  assert.equal(
    sanitizePreviewImageUrl("https://cdn.szz.nz/servers/test-01/banner.webp", allowed),
    "https://cdn.szz.nz/servers/test-01/banner.webp"
  );
});
