import assert from "node:assert/strict";
import test from "node:test";
import { attach, auth, bugs, call, chat, hasHost, lobby, patches, player } from "../src/index.ts";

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

test("player and lobby helpers forward to godotCall", async () => {
  const seen: string[] = [];
  (globalThis as { Blazium?: unknown }).Blazium = {
    godotCall: (name: string, _params: string, cb: (text: string) => void) => {
      seen.push(name);
      cb(JSON.stringify({ ok: true }));
    },
  };
  try {
    await auth.logout();
    await bugs.notices();
    await patches.notices();
    await player.ownership();
    await player.achievement("first");
    await chat.token();
    await lobby.send("wave");
    await lobby.start();
    await lobby.ready();
    await lobby.kick("p1");
    await lobby.chat("hi");
    await lobby.data();
    assert.deepEqual(seen, [
      "auth.logout", "bugs.notices", "patches.notices", "player.ownership", "player.achievement",
      "chat.token", "lobby.send", "lobby.start", "lobby.ready", "lobby.kick", "lobby.chat", "lobby.data",
    ]);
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
