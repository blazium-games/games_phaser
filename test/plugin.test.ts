import assert from "node:assert/strict";
import test from "node:test";
import {
  analytics,
  attach,
  auth,
  bugs,
  call,
  chat,
  createLevelTracker,
  hasHost,
  lobby,
  newRequestId,
  patches,
  player,
  trackScene,
  trackScenes,
} from "../src/index.ts";

function fakeEmitter() {
  const map = new Map<string, Set<(...args: unknown[]) => void>>();
  return {
    on(event: string, fn: (...args: unknown[]) => void) {
      if (!map.has(event)) map.set(event, new Set());
      map.get(event)!.add(fn);
    },
    off(event: string, fn: (...args: unknown[]) => void) {
      map.get(event)?.delete(fn);
    },
    emit(event: string, ...args: unknown[]) {
      for (const fn of map.get(event) ?? []) fn(...args);
    },
    count(event: string) {
      return map.get(event)?.size ?? 0;
    },
  };
}

test("an absent host does not throw and reports NO_HOST", async () => {
  assert.equal(hasHost(), false);
  const result = await call("auth.getState");
  assert.equal(result.ok, false);
  assert.equal(result.error?.code, "NO_HOST");
});

test("unsupported namespaces are NOT_SUPPORTED without a host", async () => {
  for (const name of ["ads.show", "iap.purchase", "ugc.upload", "purchases.list"]) {
    const result = await call(name);
    assert.equal(result.error?.code, "NOT_SUPPORTED", name);
  }
});

test("player and lobby helpers forward to godotCall and auto-generate request_id on player.events", async () => {
  const seen: Array<{ method: string; params: Record<string, unknown> }> = [];
  (globalThis as { Blazium?: unknown }).Blazium = {
    godotCall: (name: string, params: string, cb: (text: string) => void) => {
      seen.push({ method: name, params: JSON.parse(params || "{}") as Record<string, unknown> });
      cb(JSON.stringify({ ok: true }));
    },
  };
  try {
    await auth.logout();
    await bugs.notices();
    await patches.notices();
    await player.ownership();
    await player.achievement("first");
    await player.events([{ event: "custom" }]);
    await player.events([{ event: "custom" }], "caller-id-1");
    await chat.token();
    await lobby.send("wave");
    await lobby.start();
    await lobby.ready();
    await lobby.kick("p1");
    await lobby.chat("hi");
    await lobby.data();
    assert.deepEqual(seen.map((s) => s.method), [
      "auth.logout", "bugs.notices", "patches.notices", "player.ownership", "player.achievement",
      "player.events", "player.events",
      "chat.token", "lobby.send", "lobby.start", "lobby.ready", "lobby.kick", "lobby.chat", "lobby.data",
    ]);
    const autoReq = seen[5]!.params.request_id as string;
    assert.match(autoReq, /^[0-9a-f]{32}$/, "player.events auto-generates 32-hex request_id");
    assert.equal(seen[6]!.params.request_id, "caller-id-1", "explicit request_id is preserved");
    assert.notEqual(newRequestId(), newRequestId());
  } finally {
    delete (globalThis as { Blazium?: unknown }).Blazium;
  }
});

test("typed analytics helpers forward every #754/#755 method cleanly", async () => {
  const seen: Array<{ method: string; params: Record<string, unknown> }> = [];
  (globalThis as { Blazium?: unknown }).Blazium = {
    godotCall: (name: string, params: string, cb: (text: string) => void) => {
      seen.push({ method: name, params: JSON.parse(params || "{}") as Record<string, unknown> });
      cb(JSON.stringify({ ok: true, data: {} }));
    },
  };
  try {
    await analytics.configure({ app_version: "1.0.0", require_consent: true });
    await analytics.setConsent(true);
    await analytics.startSession();
    await analytics.setGlobalFields({ mode: "endless" });
    await analytics.setPlayerGroup("exp_a");
    await analytics.screen("title");
    await analytics.levelStart({ level: "1-1", world: "meadow" });
    await analytics.levelComplete({ level: "1-1", score: 500, seconds: 24 });
    await analytics.levelFail({ level: "1-2", reason: "spikes" });
    await analytics.currencyEarned({ currency: "gems", amount: 20 });
    await analytics.currencySpent({ currency: "gems", amount: 5, item_id: "hat" });
    await analytics.itemAcquired({ item_id: "hat", source: "shop" });
    await analytics.itemUsed({ item_id: "potion", amount: 1 });
    await analytics.matchStart({ mode: "coop", map: "dock" });
    await analytics.matchEnd({ mode: "coop", result: "win", seconds: 120 });
    await analytics.tutorialStep({ step: 2, name: "dash", completed: true });
    await analytics.uiAction({ name: "pause_click", screen: "hud" });
    await analytics.purchase({ currency: "USD", amount: 299, item_id: "bundle" });
    await analytics.adEvent({ action: "rewarded", ad_type: "video", placement: "bonus" });
    await analytics.errorEvent({ severity: "error", message: "atlas missing", where: "preload" });
    await analytics.track("secret_room", { room: 7 });
    await analytics.flush();
    await analytics.endSession({ seconds: 42 });
    await analytics.resetInstallId();
    await analytics.deleteMyData();

    assert.deepEqual(seen.map((s) => s.method), [
      "analytics.configure",
      "analytics.setConsent",
      "analytics.startSession",
      "analytics.setGlobalFields",
      "analytics.setPlayerGroup",
      "analytics.screen",
      "analytics.levelStart",
      "analytics.levelComplete",
      "analytics.levelFail",
      "analytics.currencyEarned",
      "analytics.currencySpent",
      "analytics.itemAcquired",
      "analytics.itemUsed",
      "analytics.matchStart",
      "analytics.matchEnd",
      "analytics.tutorialStep",
      "analytics.uiAction",
      "analytics.purchase",
      "analytics.adEvent",
      "analytics.errorEvent",
      "analytics.track",
      "analytics.flush",
      "analytics.endSession",
      "analytics.resetInstallId",
      "analytics.deleteMyData",
    ]);
    assert.deepEqual(seen[1]!.params, { analytics: true });
    assert.deepEqual(seen[6]!.params, { level: "1-1", world: "meadow" });
    assert.deepEqual(seen[17]!.params, { currency: "USD", amount: 299, item_id: "bundle" });
  } finally {
    delete (globalThis as { Blazium?: unknown }).Blazium;
  }
});

test("scene lifecycle helpers track screens and active level duration across pause/resume", async () => {
  const seen: Array<{ method: string; params: Record<string, unknown> }> = [];
  (globalThis as { Blazium?: unknown }).Blazium = {
    godotCall: (name: string, params: string, cb: (text: string) => void) => {
      seen.push({ method: name, params: JSON.parse(params || "{}") as Record<string, unknown> });
      cb(JSON.stringify({ ok: true, data: {} }));
    },
  };
  try {
    const em = fakeEmitter();
    const scene = { sys: { settings: { key: "Level1Scene" }, events: em } };
    const stopScene = trackScene(scene, { level: "1-1", world: "ice" });
    em.emit("create");
    em.emit("resume");
    assert.equal(seen[0]!.method, "analytics.screen");
    assert.equal(seen[0]!.params.screen, "Level1Scene");
    assert.equal(seen[1]!.method, "analytics.levelStart");
    assert.equal(seen[1]!.params.level, "1-1");
    assert.equal(seen[2]!.method, "analytics.screen");
    stopScene();
    assert.equal(em.count("create"), 0);

    // Level tracker excludes paused time from reported seconds.
    seen.length = 0;
    let clock = 1000;
    const tracker = createLevelTracker(scene, { level: "1-1", now: () => clock });
    await tracker.start();
    clock += 10000; // 10s active
    em.emit("pause");
    clock += 60000; // 60s paused (excluded!)
    em.emit("resume");
    clock += 5000; // 5s active -> total 15s
    await tracker.complete({ score: 999 });
    assert.equal(seen[0]!.method, "analytics.levelStart");
    assert.equal(seen[1]!.method, "analytics.levelComplete");
    assert.equal(seen[1]!.params.seconds, 15);
    assert.equal(seen[1]!.params.score, 999);
    tracker.destroy();

    // trackScenes wraps scene.start / launch / wake and unwraps cleanly.
    seen.length = 0;
    const started: string[] = [];
    const game = {
      scene: {
        isPaused: () => false,
        pause: () => {},
        resume: () => {},
        start: (key?: string) => { if (key) started.push(key); },
        launch: () => {},
        wake: () => {},
      },
      sound: { mute: false },
    };
    const stopAll = trackScenes(game, { ignore: ["BootScene"] });
    game.scene.start("BootScene");
    game.scene.start("MenuScene");
    assert.deepEqual(started, ["BootScene", "MenuScene"]);
    assert.deepEqual(seen.map((s) => s.params.screen), ["MenuScene"]);
    stopAll();
    game.scene.start("ShopScene");
    assert.equal(seen.length, 1, "cleanup restores scene manager methods");
  } finally {
    delete (globalThis as { Blazium?: unknown }).Blazium;
  }
});

test("a host call is forwarded and events pause and mute", async () => {
  let method = "";
  let listened = false;
  const game = {
    paused: false,
    scene: {
      isPaused: () => game.paused,
      pause: () => { game.paused = true; },
      resume: () => { game.paused = false; },
    },
    sound: { mute: false },
  };
  (globalThis as { Blazium?: unknown }).Blazium = {
    godotCall: (name: string, _params: string, cb: (text: string) => void) => {
      method = name;
      cb(JSON.stringify({ ok: true }));
    },
    godotOnEvent: (cb: (event: string, json: string) => void) => {
      listened = true;
      cb("overlay.changed", JSON.stringify({ open: true }));
      cb("audio.host_mute", JSON.stringify({ muted: true }));
      cb("overlay.changed", JSON.stringify({ open: false }));
    },
  };
  try {
    assert.equal(hasHost(), true);
    const result = await call("lifecycle.ready");
    assert.equal(method, "lifecycle.ready");
    assert.equal(result.ok, true);
    attach(game);
    assert.equal(listened, true);
    assert.equal(game.paused, false);
    assert.equal(game.sound.mute, true);
  } finally {
    delete (globalThis as { Blazium?: unknown }).Blazium;
  }
});
