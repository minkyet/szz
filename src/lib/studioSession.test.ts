import test from "node:test";
import assert from "node:assert/strict";
import {
  ALLOWED_STUDIO_IMAGE_MIME_TYPES,
  MAX_STUDIO_EXTERNAL_LINKS,
  MAX_STUDIO_IMAGE_BYTES,
  generateStudioChannelId,
  createInitialStudioSession,
  isStudioChannelId,
  isStudioDraftDirty,
  revertStudioDraft,
  validateStudioChannel,
  saveStudioDraft,
  publishStudioChannel,
  unpublishStudioChannel,
  registerStudioBlobUrl,
  collectStudioBlobUrlsForCleanup,
  validateStudioImageFile,
  studioChannelToCatalogItem,
  mergeCatalogWithStudioChannel,
} from "./studioSession";
import { enrichServerPresentation } from "./catalogPresentation";
import type { ServerCatalogItem } from "../types/launcher";

const makeRemoteServer = (id: string): ServerCatalogItem => ({
  id,
  name: `Remote ${id}`,
  manifestPath: `/servers/${id}.json`,
  tagline: "Remote tagline",
  status: "NotInstalled",
  serverStatus: "online",
  livePlayers: 10,
  maxPlayers: 100,
  tags: ["survival"],
});

test("createInitialStudioSession creates a private draft with a namespaced ASCII studio ID", () => {
  const session = createInitialStudioSession();
  assert.equal(session.saved.visibility, "private");
  assert.equal(session.draft.visibility, "private");
  assert.equal(isStudioChannelId(session.saved.id), true);
  assert.match(session.saved.id, /^studio-[0-9a-f]{8}$/);
  assert.equal(isStudioDraftDirty(session), false);

  const existing = new Set([session.saved.id, "test-01", "cobblemon-1-21-1"]);
  const nextId = generateStudioChannelId(existing);
  assert.notEqual(nextId, session.saved.id);
  assert.ok(!existing.has(nextId));
  assert.equal(isStudioChannelId("test-01"), false);
  assert.equal(isStudioChannelId("cobblemon-1-21-1"), false);
});

test("private channel stays excluded from catalog merge while public channel includes neutral live status", () => {
  const remote = [makeRemoteServer("test-01")];
  let session = createInitialStudioSession("studio-1234abcd");
  assert.equal(mergeCatalogWithStudioChannel(remote, null).length, 1);
  assert.equal(mergeCatalogWithStudioChannel(remote, undefined).length, 1);
  assert.equal(mergeCatalogWithStudioChannel(remote, session.saved).length, 1);

  session = {
    ...session,
    draft: {
      ...session.draft,
      name: "내 야생 서버",
      serverAddress: "play.myserver.kr",
      tagline: "작은 커뮤니티",
      descriptionMd: "# 안녕하세요",
      externalLinks: [
        { label: "디스코드", url: "https://discord.gg/myserver" },
        { label: "", url: "https://myserver.kr" },
      ],
    },
  };
  const published = publishStudioChannel(session);
  assert.equal(published.ok, true);
  if (!published.ok) return;

  const merged = mergeCatalogWithStudioChannel(remote, published.session.saved);
  assert.equal(merged.length, 2);
  const replaced = mergeCatalogWithStudioChannel(merged, {
    ...published.session.saved,
    name: "이름 변경 서버",
  });
  assert.equal(replaced.length, 2);
  assert.equal(replaced.find((entry) => entry.id === "studio-1234abcd")?.name, "이름 변경 서버");
  const item = merged.find((entry) => entry.id === "studio-1234abcd");
  assert.ok(item);
  assert.equal(item.serverStatus, "unknown");
  assert.equal(item.livePlayers, null);
  assert.equal(item.maxPlayers, null);

  // enrichServerPresentation must not replace neutral studio metadata with mock presets
  const enriched = enrichServerPresentation(item);
  assert.equal(enriched.serverStatus, "unknown");
  assert.equal(enriched.livePlayers, null);
  assert.deepEqual(enriched.tags, []);
  assert.deepEqual(enriched.externalLinks, [
    { label: "디스코드", url: "https://discord.gg/myserver" },
    { label: "", url: "https://myserver.kr/" },
  ]);
  assert.equal(enriched.featured, false);

  const catalogItem = studioChannelToCatalogItem({
    ...published.session.saved,
    externalLinks: [
      { label: "공식 카페", url: "https://cafe.example.com" },
      { label: "", url: "   " },
    ],
    whitelistEnabled: false,
    whitelistApplyUrl: "https://forms.example/hidden",
  });
  assert.equal(catalogItem.whitelistApplyUrl, null);
  assert.equal(catalogItem.discordUrl, null);
  assert.equal(catalogItem.websiteUrl, null);
  assert.deepEqual(catalogItem.externalLinks, [
    { label: "공식 카페", url: "https://cafe.example.com/" },
  ]);
});

test("whitelist mode requires a valid https application URL without falling back to discord or website", () => {
  const base = createInitialStudioSession("studio-deadbeef");
  const invalidUrls = ["", "   ", "http://forms.example/apply", "javascript:alert(1)", "https://user:pass@forms.example/apply"];

  for (const applyUrl of invalidUrls) {
    const withInvalid = {
      ...base,
      draft: {
        ...base.draft,
        name: "화이트리스트 서버",
        serverAddress: "wl.example.kr",
        externalLinks: [
          { label: "디스코드", url: "https://discord.gg/ok" },
          { label: "웹사이트", url: "https://ok.example.kr" },
        ],
        whitelistEnabled: true,
        whitelistApplyUrl: applyUrl,
      },
    };
    const saveRes = saveStudioDraft(withInvalid);
    assert.equal(saveRes.ok, false);
    if (!saveRes.ok) {
      assert.ok(saveRes.errors.whitelistApplyUrl);
    }

    const pubRes = publishStudioChannel(withInvalid);
    assert.equal(pubRes.ok, false);
    if (!pubRes.ok) {
      assert.ok(pubRes.errors.whitelistApplyUrl);
    }
  }

  const valid = {
    ...base,
    draft: {
      ...base.draft,
      name: "화이트리스트 서버",
      serverAddress: "wl.example.kr",
      whitelistEnabled: true,
      whitelistApplyUrl: "https://forms.example/apply",
    },
  };
  assert.equal(publishStudioChannel(valid).ok, true);
});

test("split validation allows empty name/address on private save, blocks them on public save/publish, and always allows unpublish preserving draft", () => {
  const session = createInitialStudioSession("studio-cafe1234");
  const privateBlank = {
    ...session,
    draft: {
      ...session.draft,
      name: "  ",
      serverAddress: "",
      externalLinks: [
        { label: "디스코드", url: "https://discord.gg/valid" },
        { label: "", url: "" },
      ],
    },
  };
  assert.deepEqual(validateStudioChannel(privateBlank.draft, "private"), {});
  const savedPrivate = saveStudioDraft(privateBlank);
  assert.equal(savedPrivate.ok, true);

  const pubErrors = validateStudioChannel(privateBlank.draft, "public");
  assert.ok(pubErrors.name);
  assert.ok(pubErrors.serverAddress);
  assert.equal(publishStudioChannel(privateBlank).ok, false);

  const published = publishStudioChannel({
    ...session,
    draft: {
      ...session.draft,
      name: "공개 서버",
      serverAddress: "play.example.kr",
    },
  });
  assert.equal(published.ok, true);
  if (!published.ok) return;

  const brokenPublicDraft = {
    ...published.session,
    draft: {
      ...published.session.draft,
      name: "",
      serverAddress: "",
      externalLinks: [
        { label: "웹사이트", url: "http://not-https.example" },
        { label: "라벨만 있음", url: "" },
      ],
    },
  };
  const publicSave = saveStudioDraft(brokenPublicDraft);
  assert.equal(publicSave.ok, false);
  if (!publicSave.ok) {
    assert.ok(publicSave.errors.name);
    assert.ok(publicSave.errors.serverAddress);
    assert.ok(publicSave.errors.externalLinks);
    assert.ok(publicSave.errors.externalLinkErrors?.[0]);
    assert.ok(publicSave.errors.externalLinkErrors?.[1]);
  }
  assert.equal(brokenPublicDraft.saved.name, "공개 서버");

  const tooManyLinks = validateStudioChannel(
    {
      ...session.draft,
      externalLinks: Array.from({ length: MAX_STUDIO_EXTERNAL_LINKS + 1 }, (_, i) => ({
        label: `링크 ${i + 1}`,
        url: `https://example.com/${i + 1}`,
      })),
    },
    "private"
  );
  assert.ok(tooManyLinks.externalLinks);

  const unpublished = unpublishStudioChannel(brokenPublicDraft);
  assert.equal(unpublished.saved.visibility, "private");
  assert.equal(unpublished.draft.externalLinks[0].url, "http://not-https.example");
  assert.equal(mergeCatalogWithStudioChannel([makeRemoteServer("test-01")], unpublished.saved).length, 1);
});

test("isStudioDraftDirty, revertStudioDraft, and flat blob registry track unsaved edits and cleanup URLs", () => {
  let session = createInitialStudioSession("studio-00112233");
  session = registerStudioBlobUrl(session, "blob:https://szz.nz/icon-1");
  session = registerStudioBlobUrl(session, "blob:https://szz.nz/banner-1");
  session = registerStudioBlobUrl(session, "https://evil.example/not-blob.png");

  const dirty = {
    ...session,
    draft: {
      ...session.draft,
      name: "Edited Name",
      externalLinks: [{ label: "위키", url: "https://wiki.example.com" }],
    },
  };
  assert.equal(isStudioDraftDirty(dirty), true);

  const reverted = revertStudioDraft(dirty);
  assert.equal(isStudioDraftDirty(reverted), false);
  assert.equal(reverted.draft.name, "");
  assert.deepEqual(reverted.draft.externalLinks, []);
  assert.deepEqual(
    collectStudioBlobUrlsForCleanup(reverted).sort(),
    ["blob:https://szz.nz/banner-1", "blob:https://szz.nz/icon-1"]
  );
  assert.deepEqual(collectStudioBlobUrlsForCleanup(null), []);
});

test("validateStudioImageFile permits raster images up to 5 MB and rejects SVG, non-images, and oversized files", () => {
  for (const mime of ALLOWED_STUDIO_IMAGE_MIME_TYPES) {
    assert.deepEqual(validateStudioImageFile({ type: mime, size: 1024 }), { ok: true });
  }
  assert.deepEqual(
    validateStudioImageFile({ type: "image/png", size: MAX_STUDIO_IMAGE_BYTES }),
    { ok: true }
  );
  assert.deepEqual(
    validateStudioImageFile({ type: "image/png", size: MAX_STUDIO_IMAGE_BYTES + 1 }),
    { ok: false, reason: "size" }
  );
  assert.deepEqual(
    validateStudioImageFile({ type: "image/svg+xml", size: 100 }),
    { ok: false, reason: "mime" }
  );
  assert.deepEqual(
    validateStudioImageFile({ type: "application/java-archive", size: 100 }),
    { ok: false, reason: "mime" }
  );
});
