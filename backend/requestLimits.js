import { EVENTS } from "./shared/constants.js";

const DEFAULT_LIMITS = {
  eventBurst: 80,
  eventsPerSecond: 20,
  connectionsPerAddress: 40,
  roomsPerWindow: 30,
  joinsPerWindow: 120,
  windowMs: 10 * 60 * 1000
};
const MAX_TRACKED_ADDRESSES = 10000;

function isLoopback(address) {
  return address === "::1" || /^(?:::ffff:)?127\./.test(address);
}

// X-Real-IP pochodzi od Nginx na tej samej maszynie. Bezpośredni klient mógłby
// wpisać dowolny adres, dlatego nagłówek liczy się tylko dla połączeń lokalnych.
export function getClientAddress(socket) {
  const peer = String(socket?.handshake?.address || "");
  const forwarded = socket?.handshake?.headers?.["x-real-ip"];
  if (isLoopback(peer) && typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.trim().slice(0, 64);
  }
  return peer || "unknown";
}

export function createRequestLimiter(overrides = {}, now = Date.now) {
  const limits = { ...DEFAULT_LIMITS, ...overrides };
  const connections = new Map();
  const windows = new Map();

  const pruneWindows = (at) => {
    for (const [key, entry] of windows) {
      if (at >= entry.resetAt) windows.delete(key);
    }
  };

  const allowInWindow = (key, max) => {
    const at = now();
    let entry = windows.get(key);
    if (!entry || at >= entry.resetAt) {
      if (windows.size >= MAX_TRACKED_ADDRESSES) pruneWindows(at);
      if (windows.size >= MAX_TRACKED_ADDRESSES) return false;
      entry = { count: 0, resetAt: at + limits.windowMs };
      windows.set(key, entry);
    }
    if (entry.count >= max) return false;
    entry.count += 1;
    return true;
  };

  return {
    openConnection(address) {
      const count = connections.get(address) || 0;
      if (count >= limits.connectionsPerAddress) return false;
      connections.set(address, count + 1);
      return true;
    },
    closeConnection(address) {
      const count = (connections.get(address) || 0) - 1;
      if (count > 0) connections.set(address, count);
      else connections.delete(address);
    },
    createEventBucket() {
      let tokens = limits.eventBurst;
      let updatedAt = now();
      return () => {
        const at = now();
        tokens = Math.min(limits.eventBurst, tokens + ((at - updatedAt) / 1000) * limits.eventsPerSecond);
        updatedAt = at;
        if (tokens < 1) return false;
        tokens -= 1;
        return true;
      };
    },
    allowRoomRequest(address, event) {
      if (event === EVENTS.CREATE_ROOM) return allowInWindow(`create:${address}`, limits.roomsPerWindow);
      if (event === EVENTS.JOIN_ROOM) return allowInWindow(`join:${address}`, limits.joinsPerWindow);
      return true;
    }
  };
}
