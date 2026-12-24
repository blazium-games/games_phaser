export type BridgeError = { code?: string; message?: string; retryable?: boolean; details?: Record<string, unknown> };
export type BridgeResult<T = Record<string, unknown>> = {
  ok?: boolean;
  data?: T;
  error?: BridgeError;
  [key: string]: unknown;
};

type Host = {
  godotCall?: (method: string, params: string, cb: (text: string) => void) => void;
  godotOnEvent?: (cb: (event: string, json: string) => void) => void;
  getSessionId?: () => string;
};

export type PhaserEventEmitter = {
  on?: (event: string, fn: (...args: unknown[]) => void) => unknown;
  off?: (event: string, fn: (...args: unknown[]) => void) => unknown;
};

export type PhaserSceneLike = {
  key?: string;
  events?: PhaserEventEmitter;
  scene?: { key?: string };
  sys?: {
    settings?: { key?: string };
    events?: PhaserEventEmitter;
  };
};

export type PhaserHost = {
  scene: {
    isPaused: (key?: string) => boolean;
    pause: (key?: string) => void;
    resume: (key?: string) => void;
    start?: (key?: string, data?: unknown) => unknown;
    launch?: (key?: string, data?: unknown) => unknown;
    wake?: (key?: string, data?: unknown) => unknown;
    scenes?: PhaserSceneLike[];
  };
  sound: { mute: boolean };
  events?: PhaserEventEmitter;
};

export type AnalyticsConfig = {
  app_id?: string;
  build_id?: string;
  app_version?: string;
  engine_version?: string;
  os_version?: string;
  config_version?: string;
  test_version?: string;
  endpoint?: string;
  require_consent?: boolean;
  debug_build?: boolean;
  editor?: boolean;
  editor_test?: boolean;
  flush_interval_ms?: number;
  flush_threshold?: number;
  max_queue_events?: number;
  max_queue_bytes?: number;
  max_queue_age_ms?: number;
  session_timeout_ms?: number;
};

export type LevelEventFields = {
  level: string;
  world?: string;
  stage?: string;
  score?: number;
  attempt?: number;
  seconds?: number;
  reason?: string;
};

export type CurrencyEventFields = {
  currency: string;
  amount: number;
  item_type?: string;
  item_id?: string;
  balance?: number;
};

export type ItemEventFields = {
  item_id: string;
  item_type?: string;
  amount?: number;
  source?: string;
};

export type MatchEventFields = {
  mode?: string;
  map?: string;
  result?: string;
  score?: number;
  seconds?: number;
  players?: number;
};

export type TutorialStepFields = {
  step: string | number;
  name?: string;
  completed?: boolean;
};

export type UiActionFields = {
  name: string;
  screen?: string;
};

export type PurchaseEventFields = {
  currency: string;
  amount: number;
  item_id: string;
  item_type?: string;
  place?: string;
  store?: string;
  transaction_id?: string;
};

export type AdEventFields = {
  action: string;
  ad_type: string;
  network?: string;
  placement?: string;
  revenue?: number;
  currency?: string;
  reason?: string;
  seconds?: number;
};

export type ErrorEventFields = {
  severity: string;
  message: string;
  where?: string;
};

export type ConsentChoice = boolean | { analytics?: boolean; consent?: boolean; required?: boolean };

export type SceneTrackOptions = {
  screenName?: string;
  level?: string;
  world?: string;
  stage?: string;
  fields?: Record<string, unknown>;
};

export type TrackScenesOptions = {
  prefix?: string;
  ignore?: string[];
};

export type AttachOptions = {
  trackScenes?: boolean | TrackScenesOptions;
  autoSession?: boolean;
};

export type LevelTracker = {
  start: (extra?: Partial<LevelEventFields>) => Promise<BridgeResult>;
  complete: (extra?: Partial<LevelEventFields>) => Promise<BridgeResult>;
  fail: (extra?: Partial<LevelEventFields>) => Promise<BridgeResult>;
  elapsedSeconds: () => number;
  destroy: () => void;
};

const UNSUPPORTED = new Set(["ads", "iap", "ugc", "purchases"]);

function hostOf(): Host | null {
  const win = globalThis as { Blazium?: Host };
  const host = win.Blazium;
  if (host && typeof host.godotCall === "function") return host;
  return null;
}

export function newRequestId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    c.getRandomValues(bytes);
    let out = "";
    for (let i = 0; i < bytes.length; i++) {
      out += (bytes[i]! < 16 ? "0" : "") + bytes[i]!.toString(16);
    }
    return out;
  }
  let out = "";
  for (let i = 0; i < 32; i++) out += Math.floor(Math.random() * 16).toString(16);
  return out;
}

export function hasHost(): boolean {
  return hostOf() !== null;
}

export function notSupported(namespace: string): BridgeResult {
  return { ok: false, error: { code: "NOT_SUPPORTED", message: namespace + " is not supported on the web" } };
}

export function call<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}): Promise<BridgeResult<T>> {
  const namespace = method.split(".")[0] ?? "";
  if (UNSUPPORTED.has(namespace)) return Promise.resolve(notSupported(namespace) as BridgeResult<T>);
  const host = hostOf();
  if (!host?.godotCall) {
    return Promise.resolve({ ok: false, error: { code: "NO_HOST", message: "window.Blazium is not available" } });
  }
  return new Promise((resolve) => {
    host.godotCall!(method, JSON.stringify(params), (text) => {
      try {
        resolve(JSON.parse(text) as BridgeResult<T>);
      } catch {
        resolve({ ok: false, error: { code: "SERVER_ERROR", message: "the result could not be read" } });
      }
    });
  });
}

export const analytics = {
  configure: (config: AnalyticsConfig = {}) => call("analytics.configure", config as Record<string, unknown>),
  track: (name: string, fields: Record<string, unknown> = {}) => call("analytics.track", { name, fields }),
  levelStart: (fields: LevelEventFields) => call("analytics.levelStart", fields as unknown as Record<string, unknown>),
  levelComplete: (fields: LevelEventFields) => call("analytics.levelComplete", fields as unknown as Record<string, unknown>),
  levelFail: (fields: LevelEventFields) => call("analytics.levelFail", fields as unknown as Record<string, unknown>),
  currencyEarned: (fields: CurrencyEventFields) => call("analytics.currencyEarned", fields as unknown as Record<string, unknown>),
  currencySpent: (fields: CurrencyEventFields) => call("analytics.currencySpent", fields as unknown as Record<string, unknown>),
  itemAcquired: (fields: ItemEventFields) => call("analytics.itemAcquired", fields as unknown as Record<string, unknown>),
  itemUsed: (fields: ItemEventFields) => call("analytics.itemUsed", fields as unknown as Record<string, unknown>),
  matchStart: (fields: MatchEventFields = {}) => call("analytics.matchStart", fields as Record<string, unknown>),
  matchEnd: (fields: MatchEventFields = {}) => call("analytics.matchEnd", fields as Record<string, unknown>),
  tutorialStep: (fields: TutorialStepFields) => call("analytics.tutorialStep", fields as unknown as Record<string, unknown>),
  uiAction: (fields: UiActionFields) => call("analytics.uiAction", fields as unknown as Record<string, unknown>),
  purchase: (fields: PurchaseEventFields) => call("analytics.purchase", fields as unknown as Record<string, unknown>),
  adEvent: (fields: AdEventFields) => call("analytics.adEvent", fields as unknown as Record<string, unknown>),
  ad: (fields: AdEventFields) => call("analytics.adEvent", fields as unknown as Record<string, unknown>),
  errorEvent: (fields: ErrorEventFields) => call("analytics.errorEvent", fields as unknown as Record<string, unknown>),
  error: (fields: ErrorEventFields) => call("analytics.errorEvent", fields as unknown as Record<string, unknown>),
  screen: (screen: string, fields: Record<string, unknown> = {}) => call("analytics.screen", { screen, fields }),
  setGlobalFields: (fields: Record<string, unknown> | null) =>
    call("analytics.setGlobalFields", fields === null ? { clear: true } : { fields }),
  setPlayerGroup: (group: string | null) => call("analytics.setPlayerGroup", { group: group ?? "" }),
  startSession: (opts: { session_id?: string; force?: boolean } = {}) => call("analytics.startSession", opts),
  endSession: (opts: { seconds?: number } = {}) => call("analytics.endSession", opts),
  setConsent: (choice: ConsentChoice) =>
    call("analytics.setConsent", typeof choice === "boolean" ? { analytics: choice } : choice),
  flush: (opts: { keepalive?: boolean } = {}) => call("analytics.flush", opts),
  resetInstallId: () => call("analytics.resetInstallId"),
  deleteMyData: () => call("analytics.deleteMyData"),
  getState: () => call("analytics.getState"),
};

export const lifecycle = {
  ready: () => call("lifecycle.ready"),
  gameplayStart: (mode = "") => call("lifecycle.gameplayStart", mode ? { mode } : {}),
  gameplayStop: () => call("lifecycle.gameplayStop"),
};

export const auth = {
  getState: () => call("auth.getState"),
  promptSignIn: (reason = "") => call("auth.promptSignIn", reason ? { reason } : {}),
  logout: () => call("auth.logout"),
};

export const hostApi = {
  requestFullscreen: (on = true) => call("host.requestFullscreen", { on }),
};

export const time = {
  now: () => call("time.now"),
};

export const sapi = {
  call: (logic: string, body: Record<string, unknown> = {}) => call("sapi.call", { logic, ...body }),
};

export const lobby = {
  config: () => call("lobby.config"),
  token: () => call("lobby.token"),
  iceServers: (sessionId = "") => call("lobby.iceServers", sessionId ? { session_id: sessionId } : {}),
  forget: () => call("lobby.forget"),
  send: (actionId: string, params: Record<string, unknown> = {}) => call("lobby.send", { action_id: actionId, params }),
  start: (params: Record<string, unknown> = {}) => call("lobby.start", { params }),
  ready: (ready = true) => call("lobby.ready", { ready }),
  kick: (peerId: string) => call("lobby.kick", { peer_id: peerId }),
  chat: (message: string) => call("lobby.chat", { message }),
  data: (keys?: string[]) => call("lobby.data", keys ? { keys } : {}),
};

export const bugs = {
  report: (message: string, extra: Record<string, unknown> = {}) => call("bugs.report", { message, ...extra }),
  notices: () => call("bugs.notices"),
  ack: (uids: string[]) => call("bugs.ack", { uids }),
};

export const patches = {
  notices: () => call("patches.notices"),
  ack: (uids: string[]) => call("patches.ack", { uids }),
};

export const player = {
  ownership: () => call("player.ownership"),
  progress: () => call("player.progress"),
  achievement: (slug: string) => call("player.achievement", { slug }),
  stat: (slug: string, value: number) => call("player.stat", { slug, value }),
  event: (event: string, extra: Record<string, unknown> = {}) => call("player.event", { event, ...extra }),
  events: (events: unknown[], requestId?: string) =>
    call("player.events", { events, request_id: requestId && requestId.trim() ? requestId : newRequestId() }),
  transfer: (body: Record<string, unknown>) => call("player.transfer", body),
};

export const chat = {
  token: () => call("chat.token"),
};

function payload(json: string): Record<string, unknown> {
  try {
    const value = JSON.parse(json || "{}") as unknown;
    return value && typeof value === "object" ? value as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

function sceneKeyOf(scene: PhaserSceneLike): string {
  return scene.sys?.settings?.key || scene.scene?.key || scene.key || "scene";
}

function sceneEmitterOf(scene: PhaserSceneLike): PhaserEventEmitter | null {
  return scene.sys?.events ?? scene.events ?? null;
}

// trackScene binds a Phaser 3 or 4 scene's lifecycle events to analytics.screen
// (and optional level_start when opts.level is provided).
export function trackScene(scene: PhaserSceneLike, opts: SceneTrackOptions = {}): () => void {
  const emitter = sceneEmitterOf(scene);
  if (!emitter?.on) return () => {};
  const screenName = opts.screenName || sceneKeyOf(scene);
  const onEnter = () => {
    void analytics.screen(screenName, opts.fields ?? {});
    if (opts.level) {
      const lf: LevelEventFields = { level: opts.level };
      if (opts.world !== undefined) lf.world = opts.world;
      if (opts.stage !== undefined) lf.stage = opts.stage;
      void analytics.levelStart(lf);
    }
  };
  const onResume = () => {
    void analytics.screen(screenName, opts.fields ?? {});
  };
  emitter.on("create", onEnter);
  emitter.on("wake", onEnter);
  emitter.on("resume", onResume);
  const cleanup = () => {
    emitter.off?.("create", onEnter);
    emitter.off?.("wake", onEnter);
    emitter.off?.("resume", onResume);
    emitter.off?.("destroy", cleanup);
  };
  emitter.on("destroy", cleanup);
  return cleanup;
}

// createLevelTracker tracks elapsed active playtime for a level (pausing when
// the Phaser scene pauses or sleeps) and emits typed level_start / complete / fail.
export function createLevelTracker(
  sceneOrLevel: PhaserSceneLike | string,
  opts: { level?: string; world?: string; stage?: string; now?: () => number } = {},
): LevelTracker {
  const isScene = typeof sceneOrLevel !== "string";
  const level = typeof sceneOrLevel === "string" ? sceneOrLevel : (opts.level || sceneKeyOf(sceneOrLevel));
  const now = opts.now ?? Date.now;
  let running = false;
  let startedAt = 0;
  let accruedMs = 0;

  const pauseTimer = () => {
    if (!running) return;
    accruedMs += Math.max(0, now() - startedAt);
    running = false;
  };
  const resumeTimer = () => {
    if (running || startedAt === 0) return;
    startedAt = now();
    running = true;
  };

  const emitter = isScene ? sceneEmitterOf(sceneOrLevel) : null;
  emitter?.on?.("pause", pauseTimer);
  emitter?.on?.("sleep", pauseTimer);
  emitter?.on?.("resume", resumeTimer);
  emitter?.on?.("wake", resumeTimer);

  const elapsedSeconds = () => {
    const ms = accruedMs + (running ? Math.max(0, now() - startedAt) : 0);
    return Math.max(0, Math.round(ms / 1000));
  };

  const baseFields = (extra?: Partial<LevelEventFields>): LevelEventFields => {
    const f: LevelEventFields = { level };
    if (opts.world !== undefined) f.world = opts.world;
    if (opts.stage !== undefined) f.stage = opts.stage;
    return Object.assign(f, extra || {});
  };

  return {
    start: (extra) => {
      accruedMs = 0;
      startedAt = now();
      running = true;
      return analytics.levelStart(baseFields(extra));
    },
    complete: (extra) => {
      pauseTimer();
      const fields = baseFields(extra);
      if (fields.seconds === undefined) fields.seconds = elapsedSeconds();
      return analytics.levelComplete(fields);
    },
    fail: (extra) => {
      pauseTimer();
      const fields = baseFields(extra);
      if (fields.seconds === undefined) fields.seconds = elapsedSeconds();
      return analytics.levelFail(fields);
    },
    elapsedSeconds,
    destroy: () => {
      pauseTimer();
      emitter?.off?.("pause", pauseTimer);
      emitter?.off?.("sleep", pauseTimer);
      emitter?.off?.("resume", resumeTimer);
      emitter?.off?.("wake", resumeTimer);
    },
  };
}

// trackScenes records analytics.screen whenever a scene starts, launches, wakes
// or resumes on a Phaser game instance.
export function trackScenes(game: PhaserHost, opts: TrackScenesOptions = {}): () => void {
  const ignore = new Set(opts.ignore ?? []);
  const prefix = opts.prefix ?? "";
  const cleanups: Array<() => void> = [];
  const report = (key?: string) => {
    if (!key || ignore.has(key)) return;
    void analytics.screen(prefix ? prefix + key : key);
  };
  if (Array.isArray(game.scene.scenes)) {
    for (const s of game.scene.scenes) {
      const k = sceneKeyOf(s);
      if (!ignore.has(k)) {
        cleanups.push(trackScene(s, { screenName: prefix ? prefix + k : k }));
      }
    }
  }
  const wrap = (prop: "start" | "launch" | "wake") => {
    const orig = game.scene[prop];
    if (typeof orig !== "function") return;
    const wrapped = function (this: unknown, key?: string, data?: unknown) {
      report(key);
      return orig.call(this, key, data);
    };
    game.scene[prop] = wrapped;
    cleanups.push(() => {
      if (game.scene[prop] === wrapped) game.scene[prop] = orig;
    });
  };
  wrap("start");
  wrap("launch");
  wrap("wake");
  return () => {
    for (const fn of cleanups) fn();
  };
}

// attach listens for host events. An overlay pauses the current scene. Host mute
// sets game.sound.mute. Optionally tracks scene screens and starts an analytics session.
export function attach(game: PhaserHost, opts: AttachOptions = {}): () => void {
  const cleanups: Array<() => void> = [];
  if (opts.trackScenes) {
    cleanups.push(trackScenes(game, typeof opts.trackScenes === "object" ? opts.trackScenes : {}));
  }
  if (opts.autoSession) {
    void analytics.startSession();
  }
  const host = hostOf();
  if (host?.godotOnEvent) {
    host.godotOnEvent((event, json) => {
      const data = payload(json);
      if (event === "overlay.changed") {
        if (data.open === false) game.scene.resume();
        else game.scene.pause();
      }
      if (event === "audio.host_mute") game.sound.mute = data.muted !== false;
    });
  }
  return () => {
    for (const fn of cleanups) fn();
  };
}
