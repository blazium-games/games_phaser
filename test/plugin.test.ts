import assert from "node:assert/strict";
import test from "node:test";
import { attach, call, hasHost } from "../src/index.ts";

test("an absent host does not throw and reports NO_HOST", async () => {
  assert.equal(hasHost(), false);
  const result = await call("auth.getState");
  assert.equal(result.ok, false);
  assert.equal(result.error?.code, "NO_HOST");
});

test("unsupported namespaces are NOT_SUPPORTED without a host", async () => {
  const result = await call("ads.show");
  assert.equal(result.error?.code, "NOT_SUPPORTED");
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
