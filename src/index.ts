export type BridgeError = { code?: string; message?: string };
export type BridgeResult = { ok?: boolean; error?: BridgeError; [key: string]: unknown };

type Host = {
  godotCall?: (method: string, params: string, cb: (text: string) => void) => void;
  godotOnEvent?: (cb: (event: string, json: string) => void) => void;
};

export type PhaserHost = {
  scene: {
    isPaused: (key?: string) => boolean;
    pause: (key?: string) => void;
    resume: (key?: string) => void;
  };
  sound: { mute: boolean };
};

const UNSUPPORTED = new Set(["ads", "iap", "ugc", "purchases"]);

function hostOf(): Host | null {
  const win = globalThis as { Blazium?: Host };
  const host = win.Blazium;
  if (host && typeof host.godotCall === "function") return host;
  return null;
}

export function hasHost(): boolean {
  return hostOf() !== null;
}

export function notSupported(namespace: string): BridgeResult {
  return { ok: false, error: { code: "NOT_SUPPORTED", message: namespace + " is not supported on the web" } };
}

export function call(method: string, params: Record<string, unknown> = {}): Promise<BridgeResult> {
  const namespace = method.split(".")[0] ?? "";
  if (UNSUPPORTED.has(namespace)) return Promise.resolve(notSupported(namespace));
  const host = hostOf();
  if (!host?.godotCall) {
    return Promise.resolve({ ok: false, error: { code: "NO_HOST", message: "window.Blazium is not available" } });
  }
  return new Promise((resolve) => {
    host.godotCall!(method, JSON.stringify(params), (text) => {
      try {
        resolve(JSON.parse(text) as BridgeResult);
      } catch {
        resolve({ ok: false, error: { code: "SERVER_ERROR", message: "the result could not be read" } });
      }
    });
  });
}

export const lifecycle = {
  ready: () => call("lifecycle.ready"),
  gameplayStart: () => call("lifecycle.gameplayStart"),
  gameplayStop: () => call("lifecycle.gameplayStop"),
};

export const auth = {
  getState: () => call("auth.getState"),
  promptSignIn: () => call("auth.promptSignIn"),
  logout: () => call("auth.logout"),
};

export const hostApi = {
  requestFullscreen: () => call("host.requestFullscreen"),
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
  iceServers: () => call("lobby.iceServers"),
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
  events: (events: unknown[], requestId: string) => call("player.events", { events, request_id: requestId }),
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

// attach listens for host events. An overlay pauses the current scene. Host mute
// sets game.sound.mute. It returns a no-op when the web player is absent.
export function attach(game: PhaserHost): () => void {
  const host = hostOf();
  if (!host?.godotOnEvent) return () => {};
  host.godotOnEvent((event, json) => {
    const data = payload(json);
    if (event === "overlay.changed") {
      if (data.open === false) game.scene.resume();
      else game.scene.pause();
    }
    if (event === "audio.host_mute") game.sound.mute = data.muted !== false;
  });
  return () => {};
}
