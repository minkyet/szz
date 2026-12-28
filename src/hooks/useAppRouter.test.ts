import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parsePathnameToRoute,
  parsePathnameToView,
  viewToPathname,
} from "./useAppRouter";

test("parsePathnameToRoute parses home, detail, download, and gates studio by allowStudio", () => {
  assert.deepEqual(parsePathnameToRoute("/"), { view: "home" });
  assert.deepEqual(parsePathnameToRoute("/servers/cobblemon-1-21-1"), {
    view: "detail",
    serverId: "cobblemon-1-21-1",
  });
  assert.deepEqual(parsePathnameToRoute("/servers/skyfactory-4/extra/path"), {
    view: "detail",
    serverId: "skyfactory-4",
  });
  assert.deepEqual(parsePathnameToRoute("/servers/"), { view: "home" });
  assert.deepEqual(parsePathnameToRoute("/download"), { view: "download" });
  assert.deepEqual(parsePathnameToRoute("/download/installer"), { view: "download" });
  assert.deepEqual(parsePathnameToRoute("/studio"), { view: "home" });
  assert.deepEqual(parsePathnameToRoute("/studio", { allowStudio: false }), { view: "home" });
  assert.deepEqual(parsePathnameToRoute("/studio", { allowStudio: true }), { view: "studio" });
  assert.deepEqual(parsePathnameToRoute("/studio/new", { allowStudio: true }), { view: "studio" });
  assert.deepEqual(parsePathnameToRoute("/studio/new", { allowStudio: false }), { view: "home" });
  assert.deepEqual(parsePathnameToRoute(""), { view: "home" });
});

test("parsePathnameToView respects allowStudio option", () => {
  assert.equal(parsePathnameToView("/"), "home");
  assert.equal(parsePathnameToView("/servers/cobblemon"), "detail");
  assert.equal(parsePathnameToView("/download"), "download");
  assert.equal(parsePathnameToView("/download/windows"), "download");
  assert.equal(parsePathnameToView("/studio"), "home");
  assert.equal(parsePathnameToView("/studio", { allowStudio: true }), "studio");
  assert.equal(parsePathnameToView("/studio", { allowStudio: false }), "home");
  assert.equal(parsePathnameToView(""), "home");
});

test("viewToPathname round-trips home, detail, download, and studio URLs", () => {
  assert.equal(viewToPathname("home"), "/");
  assert.equal(viewToPathname("detail", "cobblemon-1-21-1"), "/servers/cobblemon-1-21-1");
  assert.equal(viewToPathname("detail", "vanilla paper 26.3"), "/servers/vanilla%20paper%2026.3");
  assert.equal(viewToPathname("detail"), "/");
  assert.equal(viewToPathname("download"), "/download");
  assert.equal(viewToPathname("studio"), "/studio");
  assert.equal(viewToPathname("studio", undefined, { allowStudio: true }), "/studio");
  assert.equal(viewToPathname("studio", undefined, { allowStudio: false }), "/");
});
