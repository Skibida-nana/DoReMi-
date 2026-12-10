"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// electron-stub:electron-stub
var require_electron_stub = __commonJS({
  "electron-stub:electron-stub"(exports2, module2) {
    module2.exports = {};
  }
});

// qa/experiments/nrc14-tauri/sidecar/connect-sidecar.ts
var import_node_fs6 = __toESM(require("node:fs"), 1);
var import_node_http3 = __toESM(require("node:http"), 1);
var import_node_path6 = __toESM(require("node:path"), 1);
var import_node_readline = __toESM(require("node:readline"), 1);
var import_better_sqlite3 = __toESM(require("better-sqlite3"), 1);

// src/shared/contracts/media-protocol.ts
var MEDIA_PROTOCOL_SCHEME = "lossless-media";
var MEDIA_REMOTE_TRACK_HOST = "remote-track";
var MEDIA_REMOTE_ARTWORK_HOST = "remote-artwork";
var TRACK_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
var MANDATORY_AUDIO_EXTENSIONS = [".flac", ".mp3", ".wav"];
var OPTIONAL_AUDIO_EXTENSIONS = [".m4a", ".aac", ".ogg", ".opus"];
var SUPPORTED_AUDIO_EXTENSIONS = [
  ...MANDATORY_AUDIO_EXTENSIONS,
  ...OPTIONAL_AUDIO_EXTENSIONS
];
var MIME_BY_EXTENSION = {
  ".flac": "audio/flac",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".opus": "audio/ogg; codecs=opus"
};
function isValidTrackUuid(value) {
  return typeof value === "string" && TRACK_UUID_REGEX.test(value);
}
function getMimeTypeForExtension(extension) {
  return MIME_BY_EXTENSION[extension.toLowerCase()] ?? "application/octet-stream";
}
function parseRemoteTrackMediaUrl(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.length > 180) {
    return null;
  }
  if (rawUrl.includes("..") || rawUrl.includes("\\") || /%2f|%5c|%00/i.test(rawUrl)) {
    return null;
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== `${MEDIA_PROTOCOL_SCHEME}:` || parsed.hostname !== MEDIA_REMOTE_TRACK_HOST || parsed.hash || parsed.username || parsed.password || parsed.port) {
    return null;
  }
  if (parsed.search) {
    for (const [key, val] of parsed.searchParams.entries()) {
      if (key !== "ho" || !/^[0-9]{1,9}$/.test(val)) {
        return null;
      }
    }
  }
  const parts = parsed.pathname.slice(1).split("/");
  if (parts.length !== 2 || !isValidTrackUuid(parts[0]) || !isValidTrackUuid(parts[1])) {
    return null;
  }
  return {
    hostId: parts[0].toLowerCase(),
    trackId: parts[1].toLowerCase()
  };
}
function parseRemoteArtworkMediaUrl(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.length > 240) {
    return null;
  }
  if (rawUrl.includes("..") || rawUrl.includes("\\") || /%2f|%5c|%00/i.test(rawUrl)) {
    return null;
  }
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== `${MEDIA_PROTOCOL_SCHEME}:` || parsed.hostname !== MEDIA_REMOTE_ARTWORK_HOST || parsed.hash || parsed.username || parsed.password || parsed.port) {
    return null;
  }
  const parts = parsed.pathname.slice(1).split("/");
  if (parts.length !== 2 || !isValidTrackUuid(parts[0]) || !isValidTrackUuid(parts[1])) {
    return null;
  }
  const rawSize = parsed.searchParams.get("size");
  let size = "full";
  if (rawSize !== null) {
    if (rawSize !== "full" && rawSize !== "thumb") {
      return null;
    }
    size = rawSize;
  }
  const rawVersion = parsed.searchParams.get("v");
  const hasVersionToken = Boolean(rawVersion && /^[0-9a-f]{4,64}$/i.test(rawVersion));
  return {
    hostId: parts[0].toLowerCase(),
    trackId: parts[1].toLowerCase(),
    size,
    hasVersionToken
  };
}

// src/shared/contracts/connect-api.ts
var CONNECT_API_VERSION = "1";
var CONNECT_MIN_SUPPORTED_API_VERSION = "1";
var CONNECT_API_PREFIX = "/api/v1";
var CONNECT_DEFAULT_PORT = 48620;
var CONNECT_DEFAULT_MAX_CLIENTS = 3;
var CONNECT_DEFAULT_MAX_REQUESTS_PER_DEVICE = 16;
var CONNECT_DEFAULT_MAX_GLOBAL_REQUESTS = 48;
var CONNECT_DEFAULT_PAGE_LIMIT = 100;
var CONNECT_MAX_PAGE_LIMIT = 200;
var CONNECT_MAX_JSON_BODY_BYTES = 32 * 1024;
var CONNECT_INVITATION_TTL_MS = 5 * 60 * 1e3;
var CONNECT_STREAM_HIGH_WATER_MARK = 64 * 1024;
var CONNECT_MDNS_SERVICE_TYPE = "_doremi._tcp.local";
var CONNECT_MDNS_MULTICAST_ADDR = "224.0.0.251";
var CONNECT_MDNS_PORT = 5353;
function clampConnectPageLimit(rawLimit) {
  const num = typeof rawLimit === "number" ? rawLimit : Number(rawLimit);
  if (!Number.isFinite(num) || num <= 0) {
    return CONNECT_DEFAULT_PAGE_LIMIT;
  }
  return Math.min(CONNECT_MAX_PAGE_LIMIT, Math.max(1, Math.floor(num)));
}
function clampConnectPageOffset(rawOffset) {
  const num = typeof rawOffset === "number" ? rawOffset : Number(rawOffset);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.floor(num);
}

// src/main/services/connect/connect-client.ts
var import_node_crypto3 = __toESM(require("node:crypto"), 1);
var import_node_https = __toESM(require("node:https"), 1);
var import_node_tls = __toESM(require("node:tls"), 1);

// src/shared/contracts/connect-pairing.ts
var PAIRING_PAYLOAD_PROTOCOL = "doremi-pair";
var PAIRING_PAYLOAD_VERSION = 1;
var PAIRING_PAYLOAD_MAX_BYTES = 2048;
var FULL_SPKI_FINGERPRINT_REGEX = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
var INVITE_FORMAT_REGEX = /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
var UNSAFE_SCHEME_REGEX = /^(https?|javascript|data|vbscript|file|cmd|powershell|ms-msdt):/i;
var FORBIDDEN_JSON_KEYS = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
var utf8Encoder = new TextEncoder();
function getUtf8ByteLength(value) {
  return utf8Encoder.encode(value).byteLength;
}
function normalizeFullFingerprint(raw) {
  if (typeof raw !== "string") return null;
  const cleanHex = raw.replace(/[^0-9a-f]/gi, "").toUpperCase();
  if (cleanHex.length !== 64) {
    return null;
  }
  const pairs = [];
  for (let i = 0; i < cleanHex.length; i += 2) {
    pairs.push(cleanHex.slice(i, i + 2));
  }
  const formatted = pairs.join(":");
  return FULL_SPKI_FINGERPRINT_REGEX.test(formatted) ? formatted : null;
}
function sanitizeHostDisplayNameForPairing(raw) {
  if (typeof raw !== "string") return null;
  const clean = raw.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 48);
  return clean.length > 0 ? clean : null;
}
function isValidLanPairingAddress(address) {
  if (typeof address !== "string") return false;
  let trimmed = address.trim();
  if (!trimmed || trimmed.length > 64 || /\s/.test(trimmed) || trimmed.includes("/") || trimmed.includes("\\")) {
    return false;
  }
  if (trimmed === "localhost" || trimmed === "::1") {
    return true;
  }
  if (trimmed.startsWith("::ffff:")) {
    trimmed = trimmed.slice("::ffff:".length);
  }
  const parts = trimmed.split(".");
  if (parts.length !== 4 || parts.some((p) => !/^\d+$/.test(p))) {
    return false;
  }
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = nums;
  if (a === 127 || a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}
function serializePairingPayload(payload) {
  const encoded = JSON.stringify(payload);
  if (getUtf8ByteLength(encoded) > PAIRING_PAYLOAD_MAX_BYTES) {
    throw new Error("Pairing payload exceeded maximum safe QR size limit.");
  }
  return encoded;
}
function parseAndValidatePairingPayload(rawText, options) {
  if (typeof rawText !== "string") {
    return { ok: false, code: "MALFORMED_PAYLOAD", message: "D\u1EEF li\u1EC7u gh\xE9p n\u1ED1i ph\u1EA3i l\xE0 chu\u1ED7i k\xFD t\u1EF1." };
  }
  if (rawText.length > PAIRING_PAYLOAD_MAX_BYTES * 4) {
    return {
      ok: false,
      code: "PAYLOAD_TOO_LARGE",
      message: "M\xE3 gh\xE9p n\u1ED1i v\u01B0\u1EE3t qu\xE1 k\xEDch th\u01B0\u1EDBc an to\xE0n t\u1ED1i \u0111a (2 KB)."
    };
  }
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, code: "MALFORMED_PAYLOAD", message: "D\u1EEF li\u1EC7u gh\xE9p n\u1ED1i \u0111ang tr\u1ED1ng." };
  }
  if (getUtf8ByteLength(trimmed) > PAIRING_PAYLOAD_MAX_BYTES) {
    return {
      ok: false,
      code: "PAYLOAD_TOO_LARGE",
      message: "M\xE3 gh\xE9p n\u1ED1i v\u01B0\u1EE3t qu\xE1 k\xEDch th\u01B0\u1EDBc an to\xE0n t\u1ED1i \u0111a (2 KB)."
    };
  }
  if (UNSAFE_SCHEME_REGEX.test(trimmed)) {
    return {
      ok: false,
      code: "UNSUPPORTED_URI_SCHEME",
      message: "M\xE3 QR ch\u1EE9a \u0111\u01B0\u1EDDng d\u1EABn ngo\xE0i kh\xF4ng h\u1EE3p l\u1EC7 thay v\xEC \u0111\u1ECBnh d\u1EA1ng DoReMi Connect."
    };
  }
  let parsed;
  try {
    parsed = JSON.parse(trimmed, (key, value) => {
      if (FORBIDDEN_JSON_KEYS.has(key)) {
        throw new Error("FORBIDDEN_KEY");
      }
      return value;
    });
  } catch (err) {
    const code = err instanceof Error && err.message === "FORBIDDEN_KEY" ? "INJECTION_REJECTED" : "MALFORMED_PAYLOAD";
    return {
      ok: false,
      code,
      message: "Kh\xF4ng th\u1EC3 \u0111\u1ECDc c\u1EA5u tr\xFAc JSON h\u1EE3p l\u1EC7 t\u1EEB m\xE3 gh\xE9p n\u1ED1i."
    };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, code: "MALFORMED_PAYLOAD", message: "C\u1EA5u tr\xFAc payload gh\xE9p n\u1ED1i kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const obj = parsed;
  if (obj.protocol !== PAIRING_PAYLOAD_PROTOCOL) {
    return {
      ok: false,
      code: "INVALID_PROTOCOL",
      message: "M\xE3 QR kh\xF4ng thu\u1ED9c giao th\u1EE9c gh\xE9p n\u1ED1i DoReMi Connect."
    };
  }
  if (obj.version !== PAIRING_PAYLOAD_VERSION) {
    return {
      ok: false,
      code: "UNSUPPORTED_VERSION",
      message: `Phi\xEAn b\u1EA3n m\xE3 gh\xE9p n\u1ED1i (${String(obj.version)}) kh\xF4ng \u0111\u01B0\u1EE3c h\u1ED7 tr\u1EE3.`
    };
  }
  if (!isValidTrackUuid(obj.hostId)) {
    return { ok: false, code: "INVALID_HOST_ID", message: "Host ID trong m\xE3 gh\xE9p n\u1ED1i kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const hostName = sanitizeHostDisplayNameForPairing(obj.hostName);
  if (!hostName) {
    return { ok: false, code: "INVALID_HOST_NAME", message: "T\xEAn Host trong m\xE3 gh\xE9p n\u1ED1i kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  if (obj.identityAlgorithm !== "spki-sha256") {
    return {
      ok: false,
      code: "UNSUPPORTED_ALGORITHM",
      message: "Thu\u1EADt to\xE1n \u0111\u1ECBnh danh m\xE1y ch\u1EE7 trong m\xE3 QR kh\xF4ng \u0111\u01B0\u1EE3c h\u1ED7 tr\u1EE3."
    };
  }
  const fullFingerprint = normalizeFullFingerprint(obj.identityFingerprint);
  if (!fullFingerprint) {
    return {
      ok: false,
      code: "INVALID_FINGERPRINT",
      message: "V\xE2n tay m\u1EADt m\xE3 Host (SPKI SHA-256) kh\xF4ng \u0111\u1EA7y \u0111\u1EE7 ho\u1EB7c sai \u0111\u1ECBnh d\u1EA1ng."
    };
  }
  if (!Array.isArray(obj.endpoints) || obj.endpoints.length === 0 || obj.endpoints.length > 8) {
    return {
      ok: false,
      code: "INVALID_ENDPOINTS",
      message: "M\xE3 gh\xE9p n\u1ED1i kh\xF4ng ch\u1EE9a danh s\xE1ch \u0111\u1ECBa ch\u1EC9 m\u1EA1ng LAN h\u1EE3p l\u1EC7."
    };
  }
  const validatedEndpoints = [];
  for (const item of obj.endpoints) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, code: "INVALID_ENDPOINTS", message: "Endpoint trong m\xE3 gh\xE9p n\u1ED1i b\u1ECB h\u1ECFng." };
    }
    const ep = item;
    if (ep.transport !== "lan-https") {
      return {
        ok: false,
        code: "UNSUPPORTED_TRANSPORT",
        message: "Lo\u1EA1i k\u1EBFt n\u1ED1i trong m\xE3 gh\xE9p n\u1ED1i kh\xF4ng ph\u1EA3i m\u1EA1ng LAN tr\u1EF1c ti\u1EBFp."
      };
    }
    if (!isValidLanPairingAddress(ep.address)) {
      return {
        ok: false,
        code: "UNSAFE_ENDPOINT_ADDRESS",
        message: "\u0110\u1ECBa ch\u1EC9 IP trong m\xE3 gh\xE9p n\u1ED1i kh\xF4ng thu\u1ED9c m\u1EA1ng LAN h\u1EE3p l\u1EC7."
      };
    }
    if (typeof ep.port !== "number" || !Number.isInteger(ep.port) || ep.port < 1024 || ep.port > 65535) {
      return { ok: false, code: "INVALID_PORT", message: "C\u1ED5ng m\u1EA1ng trong m\xE3 gh\xE9p n\u1ED1i kh\xF4ng h\u1EE3p l\u1EC7." };
    }
    validatedEndpoints.push({
      transport: "lan-https",
      address: ep.address.trim(),
      port: ep.port
    });
  }
  if (typeof obj.invitation !== "string") {
    return { ok: false, code: "INVALID_INVITATION", message: "Thi\u1EBFu m\xE3 m\u1EDDi gh\xE9p n\u1ED1i." };
  }
  const cleanInvite = obj.invitation.trim().toUpperCase();
  if (!INVITE_FORMAT_REGEX.test(cleanInvite)) {
    return { ok: false, code: "INVALID_INVITATION", message: "\u0110\u1ECBnh d\u1EA1ng m\xE3 m\u1EDDi gh\xE9p n\u1ED1i kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  if (typeof obj.expiresAt !== "string") {
    return { ok: false, code: "INVALID_EXPIRATION", message: "Thi\u1EBFu th\u1EDDi gian h\u1EBFt h\u1EA1n c\u1EE7a m\xE3 gh\xE9p n\u1ED1i." };
  }
  const expMs = Date.parse(obj.expiresAt);
  if (!Number.isFinite(expMs)) {
    return { ok: false, code: "INVALID_EXPIRATION", message: "Th\u1EDDi gian h\u1EBFt h\u1EA1n kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const nowMs = options?.nowMs ?? Date.now();
  if (!options?.allowExpired && expMs <= nowMs) {
    return { ok: false, code: "INVITATION_EXPIRED", message: "M\xE3 gh\xE9p n\u1ED1i QR \u0111\xE3 h\u1EBFt h\u1EA1n. Vui l\xF2ng t\u1EA1o m\xE3 m\u1EDBi tr\xEAn Host." };
  }
  return {
    ok: true,
    payload: {
      protocol: PAIRING_PAYLOAD_PROTOCOL,
      version: PAIRING_PAYLOAD_VERSION,
      hostId: obj.hostId.trim().toLowerCase(),
      hostName,
      endpoints: validatedEndpoints,
      identityAlgorithm: "spki-sha256",
      identityFingerprint: fullFingerprint,
      invitation: cleanInvite,
      expiresAt: new Date(expMs).toISOString()
    }
  };
}

// src/shared/contracts/connect-remote.ts
var CONNECT_REMOTE_DEFAULT_MOUNT_PATH = "/doremi-connect";
var CONNECT_REMOTE_ALLOWED_PORTS = [443, 8443, 1e4];
var CONNECT_REMOTE_DESCRIPTOR_TTL_MS = 90 * 24 * 60 * 60 * 1e3;
var CONNECT_REMOTE_CHALLENGE_TTL_MS = 60 * 1e3;
var CONNECT_REMOTE_TOKEN_PREFIX = "r1.";
var TAILSCALE_WINDOWS_DOWNLOAD_URL = "https://tailscale.com/download/windows";
var DNS_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
var CLIENT_NONCE_REGEX = /^[A-Za-z0-9_-]{16,64}$/;
var ENCODED_TRAVERSAL_REGEX = /%(?:2e|2f|5c|00)/i;
function isAllowedFunnelPublicPort(port) {
  return port === 443 || port === 8443 || port === 1e4;
}
function normalizeRemoteMountPath(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.length < 2 || trimmed.length > 64) {
    return null;
  }
  if (trimmed.includes("//") || trimmed.includes("\\") || trimmed.includes("..") || trimmed.includes("?") || trimmed.includes("#") || ENCODED_TRAVERSAL_REGEX.test(trimmed) || !/^\/[a-z0-9/_-]+$/i.test(trimmed)) {
    return null;
  }
  return trimmed.endsWith("/") ? trimmed.slice(0, -1) : trimmed;
}
function isValidTailscaleFunnelHostname(rawHostname) {
  if (typeof rawHostname !== "string") return false;
  const trimmed = rawHostname.trim().toLowerCase().replace(/\.$/, "");
  if (!trimmed || trimmed.length > 253 || trimmed.includes("..")) {
    return false;
  }
  const labels = trimmed.split(".");
  if (labels.length < 4) {
    return false;
  }
  if (labels[labels.length - 2] !== "ts" || labels[labels.length - 1] !== "net") {
    return false;
  }
  return labels.every((label) => DNS_LABEL_REGEX.test(label));
}
function validateRemoteHttpsOrigin(rawUrlOrOrigin, providerId = "tailscale-funnel") {
  if (typeof rawUrlOrOrigin !== "string" || rawUrlOrOrigin.trim().length === 0) {
    return {
      ok: false,
      code: "INVALID_ORIGIN",
      message: "\u0110\u1ECBa ch\u1EC9 Remote HTTPS \u0111ang tr\u1ED1ng."
    };
  }
  const trimmed = rawUrlOrOrigin.trim();
  if (trimmed.length > 512 || /\s/.test(trimmed) || ENCODED_TRAVERSAL_REGEX.test(trimmed)) {
    return {
      ok: false,
      code: "INVALID_ORIGIN",
      message: "\u0110\u1ECBa ch\u1EC9 Remote HTTPS ch\u1EE9a k\xFD t\u1EF1 ho\u1EB7c m\xE3 h\xF3a kh\xF4ng h\u1EE3p l\u1EC7."
    };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      code: "INVALID_ORIGIN",
      message: "Kh\xF4ng th\u1EC3 ph\xE2n t\xEDch c\xFA ph\xE1p URL Remote HTTPS."
    };
  }
  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      code: "HTTPS_REQUIRED",
      message: "K\u1EBFt n\u1ED1i t\u1EEB xa b\u1EAFt bu\u1ED9c s\u1EED d\u1EE5ng giao th\u1EE9c HTTPS an to\xE0n."
    };
  }
  if (parsed.username || parsed.password) {
    return {
      ok: false,
      code: "EMBEDDED_CREDENTIALS_FORBIDDEN",
      message: "URL Remote HTTPS kh\xF4ng \u0111\u01B0\u1EE3c ph\xE9p ch\u1EE9a th\xF4ng tin \u0111\u0103ng nh\u1EADp nh\xFAng."
    };
  }
  if (parsed.search || parsed.hash) {
    return {
      ok: false,
      code: "UNEXPECTED_QUERY_OR_FRAGMENT",
      message: "Origin Remote HTTPS kh\xF4ng \u0111\u01B0\u1EE3c ch\u1EE9a query ho\u1EB7c fragment."
    };
  }
  if (parsed.pathname !== "/" && parsed.pathname !== "") {
    return {
      ok: false,
      code: "ORIGIN_MUST_NOT_HAVE_PATH",
      message: "Origin Remote HTTPS kh\xF4ng \u0111\u01B0\u1EE3c ch\u1EE9a \u0111\u01B0\u1EDDng d\u1EABn ph\u1EE5."
    };
  }
  const hostname = parsed.hostname.toLowerCase();
  if (providerId === "tailscale-funnel" && !isValidTailscaleFunnelHostname(hostname)) {
    return {
      ok: false,
      code: "UNTRUSTED_PROVIDER_DOMAIN",
      message: "T\xEAn mi\u1EC1n kh\xF4ng thu\u1ED9c \u0111\u1ECBnh d\u1EA1ng Tailscale Funnel h\u1EE3p l\u1EC7 (<node>.<tailnet>.ts.net)."
    };
  }
  const portNum = parsed.port ? Number(parsed.port) : 443;
  if (!Number.isInteger(portNum) || !isAllowedFunnelPublicPort(portNum)) {
    return {
      ok: false,
      code: "UNSUPPORTED_PUBLIC_PORT",
      message: "C\u1ED5ng HTTPS c\xF4ng c\u1ED9ng c\u1EE7a Funnel ch\u1EC9 h\u1ED7 tr\u1EE3 443, 8443 ho\u1EB7c 10000."
    };
  }
  const canonicalOrigin = portNum === 443 ? `https://${hostname}` : `https://${hostname}:${portNum}`;
  return {
    ok: true,
    canonicalOrigin,
    hostname,
    port: portNum
  };
}
function isValidRemoteChallengeNonce(nonce) {
  return typeof nonce === "string" && CLIENT_NONCE_REGEX.test(nonce);
}
function buildRemoteEndpointDescriptorSigningInput(params) {
  return [
    "DOREMI-REMOTE-ENDPOINT-V1",
    params.hostId.trim().toLowerCase(),
    params.providerId,
    params.publicOrigin,
    params.mountPath,
    params.apiBasePath,
    String(params.endpointGeneration),
    params.issuedAt,
    params.expiresAt,
    params.hostFingerprintSha256
  ].join("\n");
}
function buildRemoteHostProofSigningInput(params) {
  return [
    "DOREMI-REMOTE-HOST-PROOF-V1",
    params.hostId.trim().toLowerCase(),
    params.publicOrigin,
    params.apiBasePath,
    String(params.endpointGeneration),
    params.clientNonce,
    params.issuedAt,
    params.expiresAt
  ].join("\n");
}
function validateRemoteEndpointDescriptorShape(raw, options) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, code: "MALFORMED_DESCRIPTOR", message: "Descriptor Remote kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const obj = raw;
  if (obj.schema !== "doremi-remote-endpoint" || obj.version !== 1) {
    return {
      ok: false,
      code: "UNSUPPORTED_DESCRIPTOR_VERSION",
      message: "Phi\xEAn b\u1EA3n Remote Endpoint Descriptor kh\xF4ng \u0111\u01B0\u1EE3c h\u1ED7 tr\u1EE3."
    };
  }
  if (!isValidTrackUuid(obj.hostId)) {
    return { ok: false, code: "INVALID_HOST_ID", message: "Host ID trong descriptor kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  if (obj.providerId !== "tailscale-funnel") {
    return { ok: false, code: "UNSUPPORTED_PROVIDER", message: "Nh\xE0 cung c\u1EA5p k\u1EBFt n\u1ED1i t\u1EEB xa ch\u01B0a \u0111\u01B0\u1EE3c h\u1ED7 tr\u1EE3." };
  }
  const originCheck = validateRemoteHttpsOrigin(obj.publicOrigin, obj.providerId);
  if (!originCheck.ok) {
    return originCheck;
  }
  const mountPath = normalizeRemoteMountPath(obj.mountPath);
  if (!mountPath) {
    return { ok: false, code: "INVALID_MOUNT_PATH", message: "\u0110\u01B0\u1EDDng d\u1EABn mount Remote kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const expectedApiBase = `${mountPath}${CONNECT_API_PREFIX}`;
  if (obj.apiBasePath !== expectedApiBase) {
    return { ok: false, code: "INVALID_API_BASE_PATH", message: "\u0110\u01B0\u1EDDng d\u1EABn API Remote kh\xF4ng kh\u1EDBp mount path." };
  }
  if (typeof obj.endpointGeneration !== "number" || !Number.isSafeInteger(obj.endpointGeneration) || obj.endpointGeneration < 1) {
    return { ok: false, code: "INVALID_GENERATION", message: "S\u1ED1 th\u1EBF h\u1EC7 endpoint (generation) kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  if (obj.identityAlgorithm !== "ecdsa-p256-spki-sha256") {
    return { ok: false, code: "UNSUPPORTED_ALGORITHM", message: "Thu\u1EADt to\xE1n ch\u1EEF k\xFD Host kh\xF4ng \u0111\u01B0\u1EE3c h\u1ED7 tr\u1EE3." };
  }
  const normalizedFp = normalizeFullFingerprint(obj.hostFingerprintSha256);
  if (!normalizedFp) {
    return { ok: false, code: "INVALID_FINGERPRINT", message: "V\xE2n tay SPKI SHA-256 trong descriptor kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  if (typeof obj.hostPublicKeySpkiBase64 !== "string" || obj.hostPublicKeySpkiBase64.length < 64 || obj.hostPublicKeySpkiBase64.length > 512) {
    return { ok: false, code: "INVALID_PUBLIC_KEY", message: "Kh\xF3a c\xF4ng khai SPKI c\u1EE7a Host kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  if (typeof obj.signatureBase64 !== "string" || obj.signatureBase64.length < 64 || obj.signatureBase64.length > 512) {
    return { ok: false, code: "INVALID_SIGNATURE", message: "Ch\u1EEF k\xFD m\u1EADt m\xE3 c\u1EE7a descriptor b\u1ECB thi\u1EBFu ho\u1EB7c sai." };
  }
  const issuedMs = typeof obj.issuedAt === "string" ? Date.parse(obj.issuedAt) : NaN;
  const expiresMs = typeof obj.expiresAt === "string" ? Date.parse(obj.expiresAt) : NaN;
  if (!Number.isFinite(issuedMs) || !Number.isFinite(expiresMs) || expiresMs <= issuedMs) {
    return { ok: false, code: "INVALID_TIMESTAMPS", message: "Th\u1EDDi h\u1EA1n hi\u1EC7u l\u1EF1c c\u1EE7a descriptor kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const nowMs = options?.nowMs ?? Date.now();
  if (!options?.allowExpired && expiresMs <= nowMs) {
    return {
      ok: false,
      code: "DESCRIPTOR_EXPIRED",
      message: "Th\xF4ng tin Remote Endpoint \u0111\xE3 h\u1EBFt h\u1EA1n. H\xE3y k\u1EBFt n\u1ED1i qua LAN \u0111\u1EC3 \u0111\u1ED3ng b\u1ED9 l\u1EA1i."
    };
  }
  const hostDisplayName = typeof obj.hostDisplayName === "string" && obj.hostDisplayName.trim().length > 0 ? obj.hostDisplayName.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 48) : "DoReMi Host";
  return {
    ok: true,
    descriptor: {
      schema: "doremi-remote-endpoint",
      version: 1,
      hostId: obj.hostId.trim().toLowerCase(),
      hostDisplayName,
      providerId: "tailscale-funnel",
      publicOrigin: originCheck.canonicalOrigin,
      mountPath,
      apiBasePath: expectedApiBase,
      endpointGeneration: obj.endpointGeneration,
      issuedAt: new Date(issuedMs).toISOString(),
      expiresAt: new Date(expiresMs).toISOString(),
      identityAlgorithm: "ecdsa-p256-spki-sha256",
      hostFingerprintSha256: normalizedFp,
      hostPublicKeySpkiBase64: obj.hostPublicKeySpkiBase64.trim(),
      signatureBase64: obj.signatureBase64.trim()
    }
  };
}
function validateRemoteHostProofShape(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, code: "MALFORMED_PROOF", message: "Ph\u1EA3n h\u1ED3i x\xE1c minh danh t\xEDnh Host kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const obj = raw;
  if (obj.schema !== "doremi-remote-host-proof" || obj.version !== 1) {
    return { ok: false, code: "UNSUPPORTED_PROOF_VERSION", message: "Phi\xEAn b\u1EA3n b\u1EB1ng ch\u1EE9ng danh t\xEDnh Host kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  if (!isValidTrackUuid(obj.hostId)) {
    return { ok: false, code: "INVALID_HOST_ID", message: "Host ID trong b\u1EB1ng ch\u1EE9ng kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const originCheck = validateRemoteHttpsOrigin(obj.publicOrigin);
  if (!originCheck.ok) {
    return originCheck;
  }
  if (typeof obj.apiBasePath !== "string" || !obj.apiBasePath.endsWith(CONNECT_API_PREFIX)) {
    return { ok: false, code: "INVALID_API_BASE_PATH", message: "API base path trong b\u1EB1ng ch\u1EE9ng kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  if (typeof obj.endpointGeneration !== "number" || !Number.isSafeInteger(obj.endpointGeneration) || obj.endpointGeneration < 1) {
    return { ok: false, code: "INVALID_GENERATION", message: "Generation trong b\u1EB1ng ch\u1EE9ng kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  if (!isValidRemoteChallengeNonce(obj.clientNonce)) {
    return { ok: false, code: "INVALID_NONCE", message: "Nonce trong b\u1EB1ng ch\u1EE9ng kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  const issuedMs = typeof obj.issuedAt === "string" ? Date.parse(obj.issuedAt) : NaN;
  const expiresMs = typeof obj.expiresAt === "string" ? Date.parse(obj.expiresAt) : NaN;
  if (!Number.isFinite(issuedMs) || !Number.isFinite(expiresMs) || expiresMs <= issuedMs) {
    return { ok: false, code: "INVALID_TIMESTAMPS", message: "Th\u1EDDi gian hi\u1EC7u l\u1EF1c b\u1EB1ng ch\u1EE9ng kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  if (typeof obj.hostPublicKeySpkiBase64 !== "string" || obj.hostPublicKeySpkiBase64.length < 64 || obj.hostPublicKeySpkiBase64.length > 512 || typeof obj.signatureBase64 !== "string" || obj.signatureBase64.length < 64 || obj.signatureBase64.length > 512) {
    return { ok: false, code: "INVALID_SIGNATURE", message: "Ch\u1EEF k\xFD b\u1EB1ng ch\u1EE9ng danh t\xEDnh kh\xF4ng h\u1EE3p l\u1EC7." };
  }
  return {
    ok: true,
    proof: {
      schema: "doremi-remote-host-proof",
      version: 1,
      hostId: obj.hostId.trim().toLowerCase(),
      publicOrigin: originCheck.canonicalOrigin,
      apiBasePath: obj.apiBasePath,
      endpointGeneration: obj.endpointGeneration,
      clientNonce: obj.clientNonce,
      issuedAt: new Date(issuedMs).toISOString(),
      expiresAt: new Date(expiresMs).toISOString(),
      hostPublicKeySpkiBase64: obj.hostPublicKeySpkiBase64.trim(),
      signatureBase64: obj.signatureBase64.trim()
    }
  };
}

// src/main/services/alac-decoder.ts
var import_alac = require("@mgz-dev/alac");
var MAX_ALAC_FILE_BYTES = 256 * 1024 * 1024;
var MAX_MOOV_SCAN_BYTES = 16 * 1024 * 1024;
var WAV_HEADER_BYTES = 44;
function readUint64Safe(buf, offset) {
  const high = buf.readUInt32BE(offset);
  const low = buf.readUInt32BE(offset + 4);
  return high * 4294967296 + low;
}
var VALID_ALAC_BIT_DEPTHS = /* @__PURE__ */ new Set([8, 16, 20, 24, 32]);
function parseAlacSpecificConfigFromSampleEntry(entryBuf) {
  let offset = 36;
  const maxOffset = entryBuf.length - 8;
  if (entryBuf.length >= 18) {
    const version = entryBuf.readUInt16BE(16);
    if (version === 1 && entryBuf.length >= 52) {
      offset = 52;
    } else if (version === 2 && entryBuf.length >= 72) {
      offset = 72;
    }
  }
  const scanRange = (startOffset) => {
    let pos = startOffset;
    while (pos + 8 <= entryBuf.length) {
      const boxSize = entryBuf.readUInt32BE(pos);
      if (boxSize < 8 || pos + boxSize > entryBuf.length) {
        break;
      }
      const boxType = entryBuf.toString("ascii", pos + 4, pos + 8);
      if (boxType === "alac" && boxSize >= 36) {
        const cfg = pos + 12;
        if (cfg + 24 > pos + boxSize) {
          return null;
        }
        const frameLength = entryBuf.readUInt32BE(cfg);
        const bitDepth = entryBuf.readUInt8(cfg + 5);
        const channels = entryBuf.readUInt8(cfg + 9);
        const sampleRateHz = entryBuf.readUInt32BE(cfg + 20);
        const configValid = frameLength > 0 && frameLength <= 65536;
        return {
          codec: "alac",
          sampleRateHz: configValid && Number.isInteger(sampleRateHz) && sampleRateHz > 0 && sampleRateHz <= 768e3 ? sampleRateHz : null,
          bitDepth: configValid && VALID_ALAC_BIT_DEPTHS.has(bitDepth) ? bitDepth : null,
          channels: configValid && channels >= 1 && channels <= 8 ? channels : null
        };
      }
      pos += boxSize;
    }
    return null;
  };
  const direct = scanRange(offset);
  if (direct) {
    return direct;
  }
  for (let pos = 36; pos <= maxOffset; pos += 1) {
    if (entryBuf[pos + 4] === 97 && // 'a'
    entryBuf[pos + 5] === 108 && // 'l'
    entryBuf[pos + 6] === 97 && // 'a'
    entryBuf[pos + 7] === 99) {
      const candidate = scanRange(pos);
      if (candidate) {
        return candidate;
      }
    }
  }
  return {
    codec: "alac",
    sampleRateHz: null,
    bitDepth: null,
    channels: null
  };
}
function scanStsdBox(stsdBuf) {
  if (stsdBuf.length < 16) {
    return null;
  }
  const entryCount = stsdBuf.readUInt32BE(12);
  let offset = 16;
  let foundAac = false;
  for (let i = 0; i < entryCount && offset + 8 <= stsdBuf.length; i += 1) {
    const entrySize = stsdBuf.readUInt32BE(offset);
    if (entrySize < 8 || offset + entrySize > stsdBuf.length) {
      break;
    }
    const format = stsdBuf.toString("ascii", offset + 4, offset + 8);
    if (format === "alac") {
      return parseAlacSpecificConfigFromSampleEntry(stsdBuf.subarray(offset, offset + entrySize));
    }
    if (format === "mp4a") {
      foundAac = true;
    }
    offset += entrySize;
  }
  if (foundAac) {
    return {
      codec: "aac",
      sampleRateHz: null,
      bitDepth: null,
      channels: null
    };
  }
  return null;
}
var CONTAINER_BOXES = /* @__PURE__ */ new Set(["moov", "trak", "mdia", "minf", "stbl"]);
function readMediaHandlerType(buf, start, end) {
  let offset = start;
  while (offset + 8 <= end) {
    let size = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    let headerLen = 8;
    if (size === 1) {
      if (offset + 16 > end) break;
      size = readUint64Safe(buf, offset + 8);
      headerLen = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < headerLen || offset + size > end) {
      break;
    }
    if (type === "hdlr" && offset + headerLen + 12 <= offset + size) {
      return buf.toString("ascii", offset + headerLen + 8, offset + headerLen + 12);
    }
    offset += size;
  }
  return null;
}
function scanMoovContainer(buf, start, end) {
  let offset = start;
  let firstAudioTrackHit = null;
  while (offset + 8 <= end) {
    let size = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    let headerLen = 8;
    if (size === 1) {
      if (offset + 16 > end) {
        break;
      }
      size = readUint64Safe(buf, offset + 8);
      headerLen = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < headerLen || offset + size > end) {
      break;
    }
    if (type === "mdia") {
      const handler = readMediaHandlerType(buf, offset + headerLen, offset + size);
      if (handler !== null && handler !== "soun") {
        offset += size;
        continue;
      }
    }
    if (type === "stsd") {
      const hit = scanStsdBox(buf.subarray(offset, offset + size));
      if (hit && !firstAudioTrackHit) {
        firstAudioTrackHit = hit;
        if (hit.codec === "alac") {
          return hit;
        }
      }
    } else if (CONTAINER_BOXES.has(type)) {
      const nested = scanMoovContainer(buf, offset + headerLen, offset + size);
      if (nested) {
        if (!firstAudioTrackHit) {
          firstAudioTrackHit = nested;
          if (type === "trak") {
            return nested;
          }
        }
        if (type !== "moov" && nested.codec === "alac") {
          return nested;
        }
      }
    }
    offset += size;
  }
  return firstAudioTrackHit;
}
function buildPcmWavHeader(params) {
  const { sampleRate, channels, bitsPerSample, dataSize } = params;
  const blockAlign = channels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  const buf = Buffer.alloc(WAV_HEADER_BYTES);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

// src/main/services/flac-stream-sanitizer.ts
var FLAC_MAGIC = Buffer.from("fLaC", "ascii");
var MAX_FLAC_METADATA_BLOCKS = 128;
var MAX_NORMALIZED_HEADER_BYTES = 16 * 1024 * 1024;
var MAX_HEADER_CACHE_ENTRIES = 48;
var MAX_HEADER_CACHE_TOTAL_BYTES = 8 * 1024 * 1024;
var MAX_ID3_PADDING_SCAN_BYTES = 4096;
var CHROMIUM_SAFE_PICTURE_MIMES = /* @__PURE__ */ new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp"
]);
var SharedMediaWork = class {
  controller = new AbortController();
  promise;
  waiters = 0;
  settled = false;
  constructor(run) {
    this.promise = Promise.resolve().then(() => {
      this.controller.signal.throwIfAborted();
      return run(this.controller.signal);
    }).finally(() => {
      this.settled = true;
    });
    void this.promise.catch(() => {
    });
  }
  async wait(signal) {
    signal?.throwIfAborted();
    const combined = signal ? AbortSignal.any([signal, this.controller.signal]) : this.controller.signal;
    combined.throwIfAborted();
    this.waiters++;
    let onAbort = () => {
    };
    try {
      return await new Promise((resolve, reject) => {
        onAbort = () => reject(combined.reason);
        combined.addEventListener("abort", onAbort, { once: true });
        this.promise.then(resolve, reject);
      });
    } finally {
      combined.removeEventListener("abort", onAbort);
      if (--this.waiters === 0 && !this.settled) this.controller.abort();
    }
  }
};
var inflightPlans = /* @__PURE__ */ new Map();
var headerPlanCache = /* @__PURE__ */ new Map();
var cachedHeaderTotalBytes = 0;
function planHeaderBytes(plan) {
  return plan.normalized ? plan.headerBuffer.length : 0;
}
function getCachedPlan(key) {
  const existing = headerPlanCache.get(key);
  if (!existing) {
    return void 0;
  }
  headerPlanCache.delete(key);
  headerPlanCache.set(key, existing);
  return existing;
}
function setCachedPlan(key, plan) {
  const existing = headerPlanCache.get(key);
  if (existing) {
    cachedHeaderTotalBytes = Math.max(0, cachedHeaderTotalBytes - planHeaderBytes(existing));
    headerPlanCache.delete(key);
  }
  const incomingBytes = planHeaderBytes(plan);
  if (incomingBytes > MAX_HEADER_CACHE_TOTAL_BYTES) {
    return;
  }
  while (headerPlanCache.size > 0 && (headerPlanCache.size >= MAX_HEADER_CACHE_ENTRIES || cachedHeaderTotalBytes + incomingBytes > MAX_HEADER_CACHE_TOTAL_BYTES)) {
    const oldestKey = headerPlanCache.keys().next().value;
    if (oldestKey === void 0) {
      break;
    }
    const oldestPlan = headerPlanCache.get(oldestKey);
    headerPlanCache.delete(oldestKey);
    if (oldestPlan) {
      cachedHeaderTotalBytes = Math.max(0, cachedHeaderTotalBytes - planHeaderBytes(oldestPlan));
    }
  }
  headerPlanCache.set(key, plan);
  cachedHeaderTotalBytes += incomingBytes;
}
function invalidateFlacPlansByPrefix(prefix) {
  for (const [key, work] of inflightPlans) {
    if (key.startsWith(prefix)) {
      inflightPlans.delete(key);
      work.controller.abort();
    }
  }
  let removed = 0;
  for (const [key, plan] of headerPlanCache.entries()) {
    if (key.startsWith(prefix)) {
      headerPlanCache.delete(key);
      cachedHeaderTotalBytes = Math.max(0, cachedHeaderTotalBytes - planHeaderBytes(plan));
      removed += 1;
    }
  }
  return removed;
}
function hasCachedFlacStreamPlan(cacheKey) {
  return headerPlanCache.has(cacheKey);
}
async function findFlacStreamOffset(source) {
  if (source.fileSize < 42) {
    return null;
  }
  const head = await source.readAt(0, 10);
  if (head.length < 10) {
    return null;
  }
  if (head.subarray(0, 4).equals(FLAC_MAGIC)) {
    return { flacOffset: 0, hasPrependedId3: false };
  }
  if (head[0] === 73 && head[1] === 68 && head[2] === 51) {
    const majorVer = head[3];
    const minorVer = head[4];
    const flags = head[5];
    const s0 = head[6];
    const s1 = head[7];
    const s2 = head[8];
    const s3 = head[9];
    if (majorVer <= 4 && minorVer < 255 && (s0 | s1 | s2 | s3) < 128) {
      const id3BodySize = s0 << 21 | s1 << 14 | s2 << 7 | s3;
      const footerBytes = (flags & 16) !== 0 ? 10 : 0;
      const id3End = 10 + id3BodySize + footerBytes;
      if (id3End + 42 <= source.fileSize) {
        const scanLen = Math.min(MAX_ID3_PADDING_SCAN_BYTES, source.fileSize - id3End);
        const probeBuf = await source.readAt(id3End, scanLen);
        const relIndex = probeBuf.indexOf(FLAC_MAGIC);
        if (relIndex >= 0) {
          const candidateOffset = id3End + relIndex;
          if (candidateOffset + 42 <= source.fileSize) {
            const siHeader = await source.readAt(candidateOffset + 4, 4);
            if (siHeader.length === 4) {
              const blockType = siHeader[0] & 127;
              const blockLen = siHeader[1] << 16 | siHeader[2] << 8 | siHeader[3];
              if (blockType === 0 && blockLen === 34) {
                return { flacOffset: candidateOffset, hasPrependedId3: true };
              }
            }
          }
        }
      }
    }
  }
  return null;
}
async function isPictureBlockDemuxerSafe(source, bodyOffset, blockLength) {
  if (blockLength < 32) {
    return false;
  }
  const headerSlice = await source.readAt(bodyOffset, Math.min(blockLength, 128));
  if (headerSlice.length < 32) {
    return false;
  }
  const mimeLength = headerSlice.readUInt32BE(4);
  if (mimeLength === 0 || mimeLength > 96 || 8 + mimeLength + 24 > blockLength) {
    return false;
  }
  const mimeString = headerSlice.subarray(8, 8 + mimeLength).toString("latin1").trim().toLowerCase();
  if (!CHROMIUM_SAFE_PICTURE_MIMES.has(mimeString)) {
    return false;
  }
  const descOffset = 8 + mimeLength;
  const descSlice = descOffset + 4 <= headerSlice.length ? headerSlice : await source.readAt(bodyOffset + descOffset, 4);
  if (descSlice.length < 4) {
    return false;
  }
  const descLength = descOffset + 4 <= headerSlice.length ? headerSlice.readUInt32BE(descOffset) : descSlice.readUInt32BE(0);
  const dataLenOffset = descOffset + 4 + descLength + 16;
  if (dataLenOffset + 4 > blockLength) {
    return false;
  }
  const dataLenBuf = await source.readAt(bodyOffset + dataLenOffset, 4);
  if (dataLenBuf.length < 4) {
    return false;
  }
  const pictureDataLen = dataLenBuf.readUInt32BE(0);
  if (pictureDataLen === 0 || dataLenOffset + 4 + pictureDataLen > blockLength) {
    return false;
  }
  return true;
}
async function scanFlacMetadata(source) {
  const located = await findFlacStreamOffset(source);
  if (!located) return null;
  const { flacOffset, hasPrependedId3 } = located;
  let pos = flacOffset + 4;
  let isLast = false;
  const keptBlocks = [];
  let strippedPictureBlocks = 0;
  let normalizedHeaderBytes = FLAC_MAGIC.length;
  for (let index = 0; !isLast && index < MAX_FLAC_METADATA_BLOCKS; index += 1) {
    if (pos + 4 > source.fileSize) return null;
    const hdr = await source.readAt(pos, 4);
    if (hdr.length < 4) return null;
    isLast = (hdr[0] & 128) !== 0;
    const type = hdr[0] & 127;
    const length = hdr[1] << 16 | hdr[2] << 8 | hdr[3];
    const bodyDiskOffset = pos + 4;
    pos = bodyDiskOffset + length;
    if (pos > source.fileSize) return null;
    if (index === 0 && (type !== 0 || length !== 34)) return null;
    if (type === 6 && !await isPictureBlockDemuxerSafe(source, bodyDiskOffset, length)) {
      strippedPictureBlocks += 1;
    } else {
      keptBlocks.push({ type, length, bodyDiskOffset });
      normalizedHeaderBytes += 4 + length;
    }
  }
  if (!isLast) return null;
  if (!hasPrependedId3 && strippedPictureBlocks === 0) return { normalized: false, verified: true };
  if (normalizedHeaderBytes > MAX_NORMALIZED_HEADER_BYTES) return null;
  return {
    normalized: true,
    verified: true,
    keptBlocks,
    diskAudioOffset: pos,
    virtualFileSize: normalizedHeaderBytes + (source.fileSize - pos),
    strippedId3Header: hasPrependedId3,
    strippedPictureBlocks
  };
}
async function inspectFlacPlanHintFromSource(source) {
  const scan = await scanFlacMetadata(source);
  if (!scan) return { normalized: false, verified: false };
  if (!scan.normalized) return scan;
  const { keptBlocks, ...hint } = scan;
  return hint;
}
async function resolveFlacStreamPlanFromSource(cacheKey, source, signal) {
  signal?.throwIfAborted();
  const cached = getCachedPlan(cacheKey);
  if (cached) return cached;
  const pending = inflightPlans.get(cacheKey);
  if (pending && !pending.controller.signal.aborted) return pending.wait(signal);
  const work = new SharedMediaWork(async (sharedSignal) => {
    try {
      const plan = await inspectFlacStream({
        fileSize: source.fileSize,
        readAt: (offset, length) => {
          sharedSignal.throwIfAborted();
          return source.readAt(offset, length, sharedSignal);
        }
      });
      sharedSignal.throwIfAborted();
      const hasRoom = headerPlanCache.size < MAX_HEADER_CACHE_ENTRIES && cachedHeaderTotalBytes + planHeaderBytes(plan) <= MAX_HEADER_CACHE_TOTAL_BYTES;
      if ((plan.normalized || plan.verified) && (!source.cacheIfRoom || hasRoom)) setCachedPlan(cacheKey, plan);
      return plan;
    } finally {
      source.release?.();
    }
  });
  inflightPlans.set(cacheKey, work);
  void work.promise.finally(() => {
    if (inflightPlans.get(cacheKey) === work) inflightPlans.delete(cacheKey);
  }).catch(() => {
  });
  return work.wait(signal);
}
async function inspectFlacStream(source) {
  const passthrough = {
    normalized: false,
    virtualFileSize: source.fileSize
  };
  try {
    const scan = await scanFlacMetadata(source);
    if (!scan) return passthrough;
    if (!scan.normalized) return { ...passthrough, verified: true };
    const { keptBlocks, diskAudioOffset, virtualFileSize, strippedId3Header, strippedPictureBlocks } = scan;
    const headerParts = [FLAC_MAGIC];
    for (let i = 0; i < keptBlocks.length; i += 1) {
      const block = keptBlocks[i];
      const blockHdr = Buffer.allocUnsafe(4);
      const isFinalKept = i === keptBlocks.length - 1;
      blockHdr[0] = (isFinalKept ? 128 : 0) | block.type & 127;
      blockHdr[1] = block.length >> 16 & 255;
      blockHdr[2] = block.length >> 8 & 255;
      blockHdr[3] = block.length & 255;
      headerParts.push(blockHdr);
      if (block.length > 0) {
        const bodyBuf = await source.readAt(block.bodyDiskOffset, block.length);
        if (bodyBuf.length !== block.length) {
          return passthrough;
        }
        headerParts.push(bodyBuf);
      }
    }
    const headerBuffer = Buffer.concat(headerParts);
    const plan = {
      normalized: true,
      headerBuffer,
      diskAudioOffset,
      virtualFileSize,
      strippedId3Header,
      strippedPictureBlocks
    };
    return plan;
  } catch {
    return passthrough;
  }
}

// src/main/services/path-utils.ts
var import_node_path = __toESM(require("node:path"), 1);
var WINDOWS_DRIVE_REGEX = /^[A-Za-z]:[\\/]/;
var WINDOWS_UNC_REGEX = /^\\\\[^\\]/;
function isWindowsStylePath(inputPath, platform = process.platform) {
  return platform === "win32" || WINDOWS_DRIVE_REGEX.test(inputPath) || WINDOWS_UNC_REGEX.test(inputPath);
}
function normalizeTrackPath(rawPath, platform = process.platform) {
  const trimmed = rawPath.trim().normalize("NFC");
  if (!trimmed) {
    throw new Error("File path cannot be empty.");
  }
  if (isWindowsStylePath(trimmed, platform)) {
    const unified = trimmed.replace(/\//g, "\\");
    let normalized2 = import_node_path.default.win32.normalize(unified);
    if (normalized2.length > 3 && normalized2.endsWith("\\")) {
      normalized2 = normalized2.replace(/\\+$/, "");
    }
    return normalized2.toLocaleLowerCase("en-US");
  }
  let normalized = import_node_path.default.posix.normalize(trimmed);
  if (normalized.length > 1 && normalized.endsWith("/")) {
    normalized = normalized.replace(/\/+$/, "");
  }
  return normalized;
}
function extractFileExtension(filePath) {
  const useWin = isWindowsStylePath(filePath);
  const ext = useWin ? import_node_path.default.win32.extname(filePath) : import_node_path.default.posix.extname(filePath);
  return ext.toLowerCase();
}
function isNormalizedPathWithinRoot(candidateNormalizedPath, rootNormalizedPath) {
  if (!candidateNormalizedPath || !rootNormalizedPath) {
    return false;
  }
  if (candidateNormalizedPath === rootNormalizedPath) {
    return true;
  }
  const sep = isWindowsStylePath(rootNormalizedPath) ? "\\" : "/";
  const rootWithSep = rootNormalizedPath.endsWith(sep) ? rootNormalizedPath : `${rootNormalizedPath}${sep}`;
  return candidateNormalizedPath.startsWith(rootWithSep);
}

// src/main/services/audio-stream-handler.ts
function parseByteRangeHeader(rangeHeader, fileSize) {
  if (fileSize <= 0) {
    return { ok: false, status: 416 };
  }
  if (!rangeHeader) {
    return {
      ok: true,
      isPartial: false,
      start: 0,
      end: fileSize - 1
    };
  }
  const trimmed = rangeHeader.trim();
  const match = /^bytes=(\d*)-(\d*)$/i.exec(trimmed);
  if (!match) {
    return { ok: false, status: 416 };
  }
  const [, rawStart, rawEnd] = match;
  if (rawStart === "" && rawEnd === "") {
    return { ok: false, status: 416 };
  }
  let start;
  let end;
  if (rawStart === "") {
    const suffixLength = Number(rawEnd);
    if (!Number.isInteger(suffixLength) || suffixLength <= 0) {
      return { ok: false, status: 416 };
    }
    start = Math.max(0, fileSize - suffixLength);
    end = fileSize - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd === "" ? fileSize - 1 : Number(rawEnd);
    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      return { ok: false, status: 416 };
    }
    if (start < 0 || start >= fileSize) {
      return { ok: false, status: 416 };
    }
    if (end >= fileSize) {
      end = fileSize - 1;
    }
    if (end < start) {
      return { ok: false, status: 416 };
    }
  }
  return {
    ok: true,
    isPartial: true,
    start,
    end
  };
}
function isAllowedMediaCorsOrigin(originHeader) {
  if (originHeader === null || originHeader === "" || originHeader === "null") {
    return true;
  }
  try {
    const parsed = new URL(originHeader);
    if (parsed.protocol === "lossless-media:" || parsed.protocol === "file:") {
      return true;
    }
    if ((parsed.protocol === "http:" || parsed.protocol === "https:") && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
function buildMediaCorsHeaders(originHeader) {
  const allowOrigin = originHeader && originHeader !== "null" && isAllowedMediaCorsOrigin(originHeader) ? originHeader : "*";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Range",
    "Access-Control-Expose-Headers": "Content-Range, Content-Length, Accept-Ranges, Content-Type",
    "Cross-Origin-Resource-Policy": "cross-origin",
    Vary: "Origin"
  };
}

// src/main/services/connect/connect-work-barrier.ts
var ConnectWorkBarrier = class {
  closed = false;
  inFlight = /* @__PURE__ */ new Set();
  run(work) {
    if (this.closed) return Promise.reject(new Error("CONNECT_SHUTTING_DOWN"));
    const operation = Promise.resolve().then(() => {
      if (this.closed) throw new Error("CONNECT_SHUTTING_DOWN");
      return work();
    });
    this.inFlight.add(operation);
    const remove = () => this.inFlight.delete(operation);
    void operation.then(remove, remove);
    return operation;
  }
  close() {
    this.closed = true;
  }
  async drain() {
    await Promise.allSettled(this.inFlight);
  }
};

// src/main/services/connect/lan-discovery-service.ts
var import_node_dgram = __toESM(require("node:dgram"), 1);

// src/main/services/connect/network-interfaces.ts
var import_node_os = __toESM(require("node:os"), 1);
var VIRTUAL_ADAPTER_NAME_RE = /vethernet|hyper-v|wsl|vmware|virtualbox|vbox|docker|loopback|teredo|isatap|tailscale|wireguard|tun\d|tap\d|radmin|hamachi/i;
function normalizeIpAddress(raw) {
  if (!raw || typeof raw !== "string") {
    return "";
  }
  const trimmed = raw.trim();
  if (trimmed.startsWith("::ffff:")) {
    return trimmed.slice("::ffff:".length);
  }
  return trimmed;
}
function isLoopbackIp(raw) {
  const ip = normalizeIpAddress(raw);
  if (!ip) return false;
  if (ip === "::1" || ip === "localhost") return true;
  const parts = ip.split(".");
  return parts.length === 4 && Number(parts[0]) === 127;
}
function isPrivateLanIpv4(raw) {
  const ip = normalizeIpAddress(raw);
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}
function isEligibleLanSocketAddress(raw) {
  const ip = normalizeIpAddress(raw);
  return isLoopbackIp(ip) || isPrivateLanIpv4(ip);
}
function listEligibleLanInterfaces() {
  const ifaces = import_node_os.default.networkInterfaces();
  const physical = [];
  const virtual = [];
  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== "IPv4" || addr.internal) {
        continue;
      }
      if (!isPrivateLanIpv4(addr.address)) {
        continue;
      }
      const entry = {
        name,
        address: addr.address,
        netmask: addr.netmask,
        isLikelyVirtual: VIRTUAL_ADAPTER_NAME_RE.test(name)
      };
      if (entry.isLikelyVirtual) {
        virtual.push(entry);
      } else {
        physical.push(entry);
      }
    }
  }
  return [...physical, ...virtual];
}
function resolveBindHostForConfig(bindAddress) {
  const trimmed = bindAddress.trim();
  if (trimmed === "127.0.0.1" || trimmed === "localhost") {
    return {
      listenHost: "127.0.0.1",
      advertisedAddresses: ["127.0.0.1"]
    };
  }
  const eligible = listEligibleLanInterfaces();
  if (trimmed !== "auto-private" && isPrivateLanIpv4(trimmed)) {
    const matched = eligible.find((item) => item.address === trimmed);
    if (matched) {
      return {
        listenHost: matched.address,
        advertisedAddresses: [matched.address]
      };
    }
  }
  const preferred = eligible.filter((i) => !i.isLikelyVirtual);
  const chosen = preferred.length > 0 ? preferred : eligible;
  const ips = chosen.map((i) => i.address);
  if (ips.length === 0) {
    return {
      listenHost: "127.0.0.1",
      advertisedAddresses: ["127.0.0.1"]
    };
  }
  return {
    listenHost: "0.0.0.0",
    advertisedAddresses: ips
  };
}

// src/main/services/connect/lan-discovery-service.ts
var MDNS_HOST_DOMAIN = "local";
var RECORD_TTL_SECONDS = 90;
var RECORD_EXPIRY_MS = 12e4;
var ANNOUNCE_INTERVAL_MS = 25e3;
function encodeDnsName(name) {
  const labels = name.replace(/\.$/, "").split(".").filter((l) => l.length > 0);
  const parts = [];
  for (const label of labels) {
    const buf = Buffer.from(label, "utf8");
    if (buf.length > 63) {
      throw new Error(`DNS label too long: ${label}`);
    }
    parts.push(Buffer.from([buf.length]), buf);
  }
  parts.push(Buffer.from([0]));
  return Buffer.concat(parts);
}
function decodeDnsName(packet, startOffset) {
  const labels = [];
  let offset = startOffset;
  let jumped = false;
  let endOffset = startOffset;
  let safety = 0;
  while (offset < packet.length && safety < 64) {
    safety += 1;
    const len = packet[offset];
    if (len === 0) {
      if (!jumped) {
        endOffset = offset + 1;
      }
      return { name: labels.join("."), nextOffset: endOffset };
    }
    if ((len & 192) === 192) {
      if (offset + 1 >= packet.length) {
        return null;
      }
      const ptr = (len & 63) << 8 | packet[offset + 1];
      if (!jumped) {
        endOffset = offset + 2;
      }
      offset = ptr;
      jumped = true;
      continue;
    }
    offset += 1;
    if (offset + len > packet.length) {
      return null;
    }
    labels.push(packet.subarray(offset, offset + len).toString("utf8"));
    offset += len;
  }
  return null;
}
function encodeTxtRecord(kv) {
  const chunks = [];
  for (const [key, value] of Object.entries(kv)) {
    const raw = Buffer.from(`${key}=${value}`, "utf8");
    const bounded = raw.subarray(0, 255);
    chunks.push(Buffer.from([bounded.length]), bounded);
  }
  if (chunks.length === 0) {
    return Buffer.from([0]);
  }
  return Buffer.concat(chunks);
}
function decodeTxtRecord(buf) {
  const result = {};
  let offset = 0;
  while (offset < buf.length) {
    const len = buf[offset];
    offset += 1;
    if (offset + len > buf.length) {
      break;
    }
    const entry = buf.subarray(offset, offset + len).toString("utf8");
    offset += len;
    const eqIdx = entry.indexOf("=");
    if (eqIdx > 0) {
      result[entry.slice(0, eqIdx)] = entry.slice(eqIdx + 1);
    }
  }
  return result;
}
function buildResourceRecord(name, type, klass, ttl, rdata) {
  const nameBuf = encodeDnsName(name);
  const hdr = Buffer.alloc(10);
  hdr.writeUInt16BE(type, 0);
  hdr.writeUInt16BE(klass, 2);
  hdr.writeUInt32BE(ttl, 4);
  hdr.writeUInt16BE(rdata.length, 8);
  return Buffer.concat([nameBuf, hdr, rdata]);
}
function encodeMdnsAnnouncementPacket(adv, ttlSeconds = RECORD_TTL_SECONDS) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(0, 0);
  header.writeUInt16BE(33792, 2);
  header.writeUInt16BE(0, 4);
  header.writeUInt16BE(3, 6);
  header.writeUInt16BE(0, 8);
  header.writeUInt16BE(1, 10);
  const instanceFqdn = `doremi-${adv.hostId.slice(0, 12)}.${CONNECT_MDNS_SERVICE_TYPE}`;
  const targetHost = `doremi-${adv.hostId.slice(0, 12)}.${MDNS_HOST_DOMAIN}`;
  const ptrRdata = encodeDnsName(instanceFqdn);
  const ptrRr = buildResourceRecord(CONNECT_MDNS_SERVICE_TYPE, 12, 1, ttlSeconds, ptrRdata);
  const srvHead = Buffer.alloc(6);
  srvHead.writeUInt16BE(0, 0);
  srvHead.writeUInt16BE(0, 2);
  srvHead.writeUInt16BE(adv.port, 4);
  const srvRr = buildResourceRecord(
    instanceFqdn,
    33,
    32769,
    ttlSeconds,
    Buffer.concat([srvHead, encodeDnsName(targetHost)])
  );
  const txtRdata = encodeTxtRecord({
    v: adv.apiVersion,
    id: adv.hostId,
    name: adv.displayName.slice(0, 48),
    port: String(adv.port),
    mode: adv.mode,
    fp: adv.fingerprintPrefix.slice(0, 19),
    addr: adv.address
  });
  const txtRr = buildResourceRecord(instanceFqdn, 16, 32769, ttlSeconds, txtRdata);
  const ipParts = adv.address.split(".").map((p) => Number(p));
  const aRdata = ipParts.length === 4 && ipParts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) ? Buffer.from(ipParts) : Buffer.from([127, 0, 0, 1]);
  const aRr = buildResourceRecord(targetHost, 1, 32769, ttlSeconds, aRdata);
  return Buffer.concat([header, ptrRr, srvRr, txtRr, aRr]);
}
function encodeMdnsQueryPacket() {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(0, 0);
  header.writeUInt16BE(0, 2);
  header.writeUInt16BE(1, 4);
  const qname = encodeDnsName(CONNECT_MDNS_SERVICE_TYPE);
  const qtail = Buffer.alloc(4);
  qtail.writeUInt16BE(12, 0);
  qtail.writeUInt16BE(1, 2);
  return Buffer.concat([header, qname, qtail]);
}
function decodeMdnsPacket(packet, fallbackSenderIp) {
  if (!Buffer.isBuffer(packet) || packet.length < 12) {
    return { isQueryForDoremi: false, advertisement: null };
  }
  const flags = packet.readUInt16BE(2);
  const qdCount = packet.readUInt16BE(4);
  const anCount = packet.readUInt16BE(6);
  const nsCount = packet.readUInt16BE(8);
  const arCount = packet.readUInt16BE(10);
  let offset = 12;
  let isQueryForDoremi = false;
  for (let i = 0; i < qdCount && offset < packet.length; i += 1) {
    const qname = decodeDnsName(packet, offset);
    if (!qname || qname.nextOffset + 4 > packet.length) {
      return { isQueryForDoremi: false, advertisement: null };
    }
    offset = qname.nextOffset + 4;
    if (qname.name.toLowerCase() === CONNECT_MDNS_SERVICE_TYPE && (flags & 32768) === 0) {
      isQueryForDoremi = true;
    }
  }
  let hasDoremiPtr = false;
  let txtData = null;
  let srvPort = null;
  let aAddress = null;
  let minTtl = RECORD_TTL_SECONDS;
  const totalRrs = Math.min(32, anCount + nsCount + arCount);
  for (let i = 0; i < totalRrs && offset < packet.length; i += 1) {
    const rrName = decodeDnsName(packet, offset);
    if (!rrName || rrName.nextOffset + 10 > packet.length) {
      break;
    }
    const type = packet.readUInt16BE(rrName.nextOffset);
    const ttl = packet.readUInt32BE(rrName.nextOffset + 4);
    const rdLength = packet.readUInt16BE(rrName.nextOffset + 8);
    const rdataStart = rrName.nextOffset + 10;
    const rdataEnd = rdataStart + rdLength;
    if (rdataEnd > packet.length) {
      break;
    }
    const rdata = packet.subarray(rdataStart, rdataEnd);
    offset = rdataEnd;
    if (type === 12 && rrName.name.toLowerCase() === CONNECT_MDNS_SERVICE_TYPE) {
      hasDoremiPtr = true;
      minTtl = Math.min(minTtl, ttl);
    } else if (type === 16 && rrName.name.toLowerCase().includes(CONNECT_MDNS_SERVICE_TYPE)) {
      txtData = decodeTxtRecord(rdata);
      minTtl = Math.min(minTtl, ttl);
    } else if (type === 33 && rrName.name.toLowerCase().includes(CONNECT_MDNS_SERVICE_TYPE) && rdata.length >= 6) {
      srvPort = rdata.readUInt16BE(4);
      minTtl = Math.min(minTtl, ttl);
    } else if (type === 1 && rdata.length === 4) {
      aAddress = `${rdata[0]}.${rdata[1]}.${rdata[2]}.${rdata[3]}`;
    }
  }
  if (!hasDoremiPtr || !txtData || !txtData.id || !txtData.name) {
    return { isQueryForDoremi, advertisement: null };
  }
  const parsedPort = srvPort ?? Number(txtData.port);
  if (!Number.isInteger(parsedPort) || parsedPort < 1024 || parsedPort > 65535) {
    return { isQueryForDoremi, advertisement: null };
  }
  const chosenAddress = txtData.addr && isPrivateLanIpv4(txtData.addr) ? txtData.addr : aAddress && isPrivateLanIpv4(aAddress) ? aAddress : fallbackSenderIp;
  return {
    isQueryForDoremi,
    advertisement: {
      hostId: txtData.id,
      displayName: txtData.name,
      address: chosenAddress,
      port: parsedPort,
      apiVersion: txtData.v || "1",
      mode: txtData.mode === "lan-direct" ? "lan-direct" : "lan-direct",
      fingerprintPrefix: txtData.fp || "",
      ttl: minTtl
    }
  };
}
var LanDiscoveryService = class {
  socketFactory;
  hostSocket = null;
  announceTimer = null;
  currentAdvertisement = null;
  discoveryState = "stopped";
  lastError = null;
  discoveredHosts = /* @__PURE__ */ new Map();
  constructor(options) {
    this.socketFactory = options?.socketFactory ?? (() => import_node_dgram.default.createSocket({ type: "udp4", reuseAddr: true }));
  }
  getState() {
    return {
      state: this.discoveryState,
      lastError: this.lastError
    };
  }
  async startAdvertising(adv) {
    this.currentAdvertisement = adv;
    if (this.hostSocket) {
      this.sendAnnouncementNow(0);
      return;
    }
    const socket = this.socketFactory();
    this.hostSocket = socket;
    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      socket.on("error", (err) => {
        this.discoveryState = "unavailable";
        this.lastError = err.message;
        done();
      });
      socket.on("message", (msg, rinfo) => {
        const decoded = decodeMdnsPacket(msg, rinfo.address);
        if (decoded.isQueryForDoremi && this.currentAdvertisement) {
          this.sendAnnouncementNow(RECORD_TTL_SECONDS);
        }
      });
      try {
        socket.bind(CONNECT_MDNS_PORT, void 0, () => {
          try {
            const ifaces = listEligibleLanInterfaces();
            if (ifaces.length > 0) {
              for (const iface of ifaces) {
                try {
                  socket.addMembership(CONNECT_MDNS_MULTICAST_ADDR, iface.address);
                } catch {
                }
              }
            } else {
              socket.addMembership(CONNECT_MDNS_MULTICAST_ADDR);
            }
            socket.setMulticastTTL?.(255);
            socket.setMulticastLoopback?.(true);
            this.discoveryState = "advertising";
            this.lastError = null;
            this.sendAnnouncementNow(RECORD_TTL_SECONDS);
          } catch (err) {
            this.discoveryState = "unavailable";
            this.lastError = err instanceof Error ? err.message : String(err);
          }
          done();
        });
      } catch (err) {
        this.discoveryState = "unavailable";
        this.lastError = err instanceof Error ? err.message : String(err);
        done();
      }
    });
    if (!this.announceTimer) {
      this.announceTimer = setInterval(() => {
        if (this.currentAdvertisement) {
          this.sendAnnouncementNow(RECORD_TTL_SECONDS);
        }
      }, ANNOUNCE_INTERVAL_MS);
      this.announceTimer.unref?.();
    }
  }
  refreshAdvertisement(adv) {
    this.currentAdvertisement = adv;
    if (this.hostSocket && this.discoveryState === "advertising") {
      this.sendAnnouncementNow(RECORD_TTL_SECONDS);
    }
  }
  async stopAdvertising() {
    if (this.announceTimer) {
      clearInterval(this.announceTimer);
      this.announceTimer = null;
    }
    if (this.hostSocket && this.currentAdvertisement && this.discoveryState === "advertising") {
      this.sendAnnouncementNow(0);
    }
    const sock = this.hostSocket;
    this.hostSocket = null;
    this.currentAdvertisement = null;
    this.discoveryState = "stopped";
    if (sock) {
      await new Promise((resolve) => {
        try {
          sock.close(() => resolve());
        } catch {
          resolve();
        }
      });
    }
  }
  sendAnnouncementNow(ttlSeconds) {
    if (!this.hostSocket || !this.currentAdvertisement) {
      return;
    }
    try {
      const pkt = encodeMdnsAnnouncementPacket(this.currentAdvertisement, ttlSeconds);
      this.hostSocket.send(pkt, 0, pkt.length, CONNECT_MDNS_PORT, CONNECT_MDNS_MULTICAST_ADDR);
    } catch {
    }
  }
  /**
   * Performs a bounded active LAN mDNS scan (Client side, independent of Host state).
   * Cleans up socket immediately after timeout and prunes expired records.
   */
  async scanLanHosts(timeoutMs = 1500) {
    this.pruneExpiredDiscovered();
    const boundedTimeout = Math.max(250, Math.min(5e3, timeoutMs));
    const socket = this.socketFactory();
    await new Promise((resolve) => {
      let finished = false;
      let timer = null;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        try {
          socket.close(() => resolve());
        } catch {
          resolve();
        }
      };
      socket.on("error", () => {
        finish();
      });
      socket.on("message", (msg, rinfo) => {
        const decoded = decodeMdnsPacket(msg, rinfo.address);
        if (!decoded.advertisement) {
          return;
        }
        const adv = decoded.advertisement;
        if (adv.ttl === 0) {
          this.discoveredHosts.delete(adv.hostId);
          return;
        }
        const now = Date.now();
        this.discoveredHosts.set(adv.hostId, {
          hostId: adv.hostId,
          displayName: adv.displayName,
          address: adv.address,
          port: adv.port,
          apiVersion: adv.apiVersion,
          mode: adv.mode,
          fingerprintPrefix: adv.fingerprintPrefix,
          lastSeenAt: new Date(now).toISOString(),
          expiresAt: new Date(now + RECORD_EXPIRY_MS).toISOString()
        });
      });
      timer = setTimeout(finish, boundedTimeout);
      try {
        socket.bind(CONNECT_MDNS_PORT, void 0, () => {
          try {
            socket.addMembership(CONNECT_MDNS_MULTICAST_ADDR);
          } catch {
          }
          try {
            const query = encodeMdnsQueryPacket();
            socket.send(query, 0, query.length, CONNECT_MDNS_PORT, CONNECT_MDNS_MULTICAST_ADDR);
          } catch {
          }
        });
      } catch {
        finish();
      }
    });
    this.pruneExpiredDiscovered();
    return Array.from(this.discoveredHosts.values());
  }
  getCachedDiscoveredHosts() {
    this.pruneExpiredDiscovered();
    return Array.from(this.discoveredHosts.values());
  }
  ingestDiscoveryPacket(packet, senderAddress) {
    const decoded = decodeMdnsPacket(packet, senderAddress);
    if (!decoded.advertisement) {
      return;
    }
    const adv = decoded.advertisement;
    if (adv.ttl === 0) {
      this.discoveredHosts.delete(adv.hostId);
      return;
    }
    const now = Date.now();
    this.discoveredHosts.set(adv.hostId, {
      hostId: adv.hostId,
      displayName: adv.displayName,
      address: adv.address,
      port: adv.port,
      apiVersion: adv.apiVersion,
      mode: adv.mode,
      fingerprintPrefix: adv.fingerprintPrefix,
      lastSeenAt: new Date(now).toISOString(),
      expiresAt: new Date(now + RECORD_EXPIRY_MS).toISOString()
    });
  }
  pruneExpiredDiscovered() {
    const now = Date.now();
    for (const [hostId, item] of this.discoveredHosts.entries()) {
      if (Date.parse(item.expiresAt) <= now) {
        this.discoveredHosts.delete(hostId);
      }
    }
  }
};

// src/main/services/connect/network-monitor.ts
var import_node_os2 = __toESM(require("node:os"), 1);
function captureLocalNetworkObservation() {
  const ifaces = import_node_os2.default.networkInterfaces();
  const nonInternalParts = [];
  const lanAddresses = [];
  for (const [name, list] of Object.entries(ifaces)) {
    if (!list) continue;
    for (const entry of list) {
      if (entry.family !== "IPv4" || entry.internal) continue;
      nonInternalParts.push(`${name}=${entry.address}/${entry.netmask}`);
      if (isPrivateLanIpv4(entry.address)) {
        lanAddresses.push(entry.address);
      }
    }
  }
  const eligibleLan = listEligibleLanInterfaces().map((item) => item.address);
  const effectiveLan = eligibleLan.length > 0 ? eligibleLan : lanAddresses;
  nonInternalParts.sort();
  return {
    hasAnyExternalIpv4: nonInternalParts.length > 0,
    hasPrivateLanIpv4: effectiveLan.length > 0,
    lanAddresses: effectiveLan,
    signature: nonInternalParts.join("|")
  };
}
var NetworkChangeMonitor = class {
  pollIntervalMs;
  inspectFn;
  nowMs;
  listeners = /* @__PURE__ */ new Set();
  timer = null;
  lastSnapshot = null;
  active = false;
  constructor(options) {
    this.pollIntervalMs = Math.max(500, options?.pollIntervalMs ?? 4e3);
    this.inspectFn = options?.inspectInterfaces ?? captureLocalNetworkObservation;
    this.nowMs = options?.nowMs ?? (() => Date.now());
  }
  isRunning() {
    return this.active;
  }
  getCurrentSnapshot() {
    const snap = this.inspectFn();
    if (!this.lastSnapshot) {
      this.lastSnapshot = snap;
    }
    return snap;
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  start() {
    if (this.active) {
      return;
    }
    this.active = true;
    this.lastSnapshot = this.inspectFn();
    this.timer = setInterval(() => {
      this.checkNow();
    }, this.pollIntervalMs);
    this.timer.unref?.();
  }
  stop() {
    this.active = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
  dispose() {
    this.stop();
    this.listeners.clear();
  }
  /**
   * Called when Renderer/OS emits online/offline hint or after an active request fails.
   */
  notifyHint(hint) {
    const prev = this.lastSnapshot;
    const current = this.inspectFn();
    this.lastSnapshot = current;
    if (prev && prev.signature !== current.signature) {
      this.emitChange(this.classifyDiff(prev, current), prev, current);
      return;
    }
    if (hint === "offline") {
      this.emitChange("offline_hint", prev, current);
    } else if (hint === "online") {
      this.emitChange("online_hint", prev, current);
    }
  }
  checkNow() {
    const prev = this.lastSnapshot;
    const current = this.inspectFn();
    this.lastSnapshot = current;
    if (!prev || prev.signature === current.signature) {
      return null;
    }
    const kind = this.classifyDiff(prev, current);
    return this.emitChange(kind, prev, current);
  }
  /**
   * Controlled test helper to inject deterministic network transition events without OS adapter mutation.
   */
  emitSimulatedEvent(kind, overrideSnapshot) {
    const prev = this.lastSnapshot;
    const base = this.inspectFn();
    const current = {
      ...base,
      ...overrideSnapshot
    };
    this.lastSnapshot = current;
    return this.emitChange(kind, prev, current);
  }
  classifyDiff(prev, current) {
    if (!prev.hasAnyExternalIpv4 && current.hasAnyExternalIpv4) {
      return "network_connected";
    }
    if (prev.hasAnyExternalIpv4 && !current.hasAnyExternalIpv4) {
      return "network_disconnected";
    }
    if (prev.lanAddresses.join(",") !== current.lanAddresses.join(",")) {
      return "lan_ip_changed";
    }
    return "interface_changed";
  }
  emitChange(kind, prev, current) {
    const ev = {
      kind,
      timestampMs: this.nowMs(),
      previous: prev,
      current
    };
    for (const listener of this.listeners) {
      listener(ev);
    }
    return ev;
  }
};

// src/main/services/connect/remote-alac-decoder.ts
var import_alac2 = require("@mgz-dev/alac");
var MAX_MOOV_BYTES = 16 * 1024 * 1024;
var MAX_CACHED_INDEXES = 3;
var MAX_TOTAL_WINDOW_BYTES = 6 * 1024 * 1024;
var WINDOW_IDLE_MS = 2e4;
var INDEX_IDLE_MS = 6e4;
var SWEEP_INTERVAL_MS = 1e4;
var INITIAL_PROBE_BYTES = 128 * 1024;
var WARMUP_PCM_BYTES = 512 * 1024;
var MAX_WARMUP_INDEX_PACKETS = 4096;
var WINDOW_PACKET_COUNT = 48;
var INITIAL_WINDOW_PACKET_COUNT = 16;
function makeBox(type, ...parts) {
  const payloadLen = parts.reduce((sum, p) => sum + p.length, 0);
  const header = Buffer.allocUnsafe(8);
  header.writeUInt32BE(8 + payloadLen, 0);
  header.write(type, 4, 4, "ascii");
  return Buffer.concat([header, ...parts]);
}
function makeFullBox(type, version, flags, ...parts) {
  const vf = Buffer.allocUnsafe(4);
  vf.writeUInt32BE((version & 255) << 24 | flags & 16777215, 0);
  return makeBox(type, vf, ...parts);
}
function findChildBox(buf, start, end, targetType) {
  let offset = start;
  while (offset + 8 <= end) {
    let size = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    let headerLen = 8;
    if (size === 1) {
      if (offset + 16 > end) break;
      size = readUint64Safe(buf, offset + 8);
      headerLen = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < headerLen || offset + size > end) {
      break;
    }
    if (type === targetType) {
      return buf.subarray(offset, offset + size);
    }
    offset += size;
  }
  return null;
}
function findAllChildBoxes(buf, start, end, targetType) {
  const results = [];
  let offset = start;
  while (offset + 8 <= end) {
    let size = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    let headerLen = 8;
    if (size === 1) {
      if (offset + 16 > end) break;
      size = readUint64Safe(buf, offset + 8);
      headerLen = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < headerLen || offset + size > end) {
      break;
    }
    if (type === targetType) {
      results.push(buf.subarray(offset, offset + size));
    }
    offset += size;
  }
  return results;
}
function extractBoxHeaderLength(box) {
  const size32 = box.readUInt32BE(0);
  return size32 === 1 ? 16 : 8;
}
function parsePrimaryAlacTrak(moovBox, onWarmupLimit) {
  const moovHdrLen = extractBoxHeaderLength(moovBox);
  const traks = findAllChildBoxes(moovBox, moovHdrLen, moovBox.length, "trak");
  for (const trak of traks) {
    const trakHdr = extractBoxHeaderLength(trak);
    const mdia = findChildBox(trak, trakHdr, trak.length, "mdia");
    if (!mdia) continue;
    const mdiaHdr = extractBoxHeaderLength(mdia);
    const hdlr = findChildBox(mdia, mdiaHdr, mdia.length, "hdlr");
    if (hdlr && hdlr.length >= 20) {
      const handlerType = hdlr.toString("ascii", 16, 20);
      if (handlerType !== "soun") {
        continue;
      }
    }
    let mdhdTimescale = 0;
    const mdhd = findChildBox(mdia, mdiaHdr, mdia.length, "mdhd");
    if (mdhd && mdhd.length >= 24) {
      const version = mdhd.readUInt8(8);
      if (version === 1 && mdhd.length >= 32) {
        mdhdTimescale = mdhd.readUInt32BE(28);
      } else if (version === 0) {
        mdhdTimescale = mdhd.readUInt32BE(20);
      }
    }
    const minf = findChildBox(mdia, mdiaHdr, mdia.length, "minf");
    if (!minf) continue;
    const stbl = findChildBox(minf, extractBoxHeaderLength(minf), minf.length, "stbl");
    if (!stbl) continue;
    const stblHdr = extractBoxHeaderLength(stbl);
    const stsdBox = findChildBox(stbl, stblHdr, stbl.length, "stsd");
    if (!stsdBox) continue;
    const probe = scanMoovContainer(stbl, stblHdr, stbl.length);
    if (!probe || probe.codec !== "alac" || !probe.sampleRateHz || !probe.bitDepth || !probe.channels) {
      continue;
    }
    const timescale = mdhdTimescale > 0 ? mdhdTimescale : probe.sampleRateHz;
    const stsz = findChildBox(stbl, stblHdr, stbl.length, "stsz");
    if (!stsz || stsz.length < 20) continue;
    const constantSampleSize = stsz.readUInt32BE(12);
    const sampleCount = stsz.readUInt32BE(16);
    if (sampleCount === 0 || sampleCount > 5e6) continue;
    if (onWarmupLimit && sampleCount > MAX_WARMUP_INDEX_PACKETS) {
      onWarmupLimit();
      continue;
    }
    const sampleSizes = new Uint32Array(sampleCount);
    if (constantSampleSize > 0) {
      sampleSizes.fill(constantSampleSize);
    } else {
      if (stsz.length < 20 + sampleCount * 4) continue;
      for (let i = 0; i < sampleCount; i += 1) {
        sampleSizes[i] = stsz.readUInt32BE(20 + i * 4);
      }
    }
    const stts = findChildBox(stbl, stblHdr, stbl.length, "stts");
    const sttsDurations = new Uint32Array(sampleCount);
    if (stts && stts.length >= 16) {
      const entryCount = stts.readUInt32BE(12);
      let sIdx = 0;
      for (let e = 0; e < entryCount && sIdx < sampleCount && 16 + (e + 1) * 8 <= stts.length; e += 1) {
        const cnt = stts.readUInt32BE(16 + e * 8);
        const dur = stts.readUInt32BE(16 + e * 8 + 4);
        const scaledDur = timescale === probe.sampleRateHz ? dur : Math.max(1, Math.round(dur * probe.sampleRateHz / timescale));
        for (let k = 0; k < cnt && sIdx < sampleCount; k += 1) {
          sttsDurations[sIdx] = scaledDur;
          sIdx += 1;
        }
      }
      while (sIdx < sampleCount) {
        sttsDurations[sIdx] = 4096;
        sIdx += 1;
      }
    } else {
      sttsDurations.fill(4096);
    }
    const stco = findChildBox(stbl, stblHdr, stbl.length, "stco");
    const co64 = !stco ? findChildBox(stbl, stblHdr, stbl.length, "co64") : null;
    const chunkOffsets = [];
    if (stco && stco.length >= 16) {
      const cnt = stco.readUInt32BE(12);
      for (let i = 0; i < cnt && 16 + (i + 1) * 4 <= stco.length; i += 1) {
        chunkOffsets.push(stco.readUInt32BE(16 + i * 4));
      }
    } else if (co64 && co64.length >= 16) {
      const cnt = co64.readUInt32BE(12);
      for (let i = 0; i < cnt && 16 + (i + 1) * 8 <= co64.length; i += 1) {
        chunkOffsets.push(readUint64Safe(co64, 16 + i * 8));
      }
    } else {
      continue;
    }
    const stsc = findChildBox(stbl, stblHdr, stbl.length, "stsc");
    if (!stsc || stsc.length < 16) continue;
    const stscEntryCount = stsc.readUInt32BE(12);
    if (stscEntryCount === 0) continue;
    const runs = [];
    for (let i = 0; i < stscEntryCount && 16 + (i + 1) * 12 <= stsc.length; i += 1) {
      runs.push({
        firstChunk: stsc.readUInt32BE(16 + i * 12),
        samplesPerChunk: stsc.readUInt32BE(16 + i * 12 + 4)
      });
    }
    if (runs.length === 0) continue;
    const packets = new Array(sampleCount);
    let packetIdx = 0;
    let pcmCursor = 0;
    let runIdx = 0;
    for (let chunkNum = 1; chunkNum <= chunkOffsets.length && packetIdx < sampleCount; chunkNum += 1) {
      while (runIdx + 1 < runs.length && runs[runIdx + 1].firstChunk <= chunkNum) {
        runIdx += 1;
      }
      const spc = runs[runIdx].samplesPerChunk;
      let fileOffset = chunkOffsets[chunkNum - 1];
      for (let j = 0; j < spc && packetIdx < sampleCount; j += 1) {
        const size = sampleSizes[packetIdx];
        const pcmSamples = sttsDurations[packetIdx];
        packets[packetIdx] = {
          offset: fileOffset,
          size,
          pcmStart: pcmCursor,
          pcmSamples
        };
        fileOffset += size;
        pcmCursor += pcmSamples;
        packetIdx += 1;
      }
    }
    if (packetIdx !== sampleCount) {
      return null;
    }
    return {
      stsdBox: Buffer.from(stsdBox),
      mdhdTimescale: timescale,
      probe,
      packets,
      totalPcmSamples: pcmCursor
    };
  }
  return null;
}
function buildSyntheticWindowMp4(params) {
  const { stsdBox, sampleRateHz, packets, startPacket, endPacket, windowPayload } = params;
  const packetCount = endPacket - startPacket + 1;
  const baseFileOffset = packets[startPacket].offset;
  let totalPackedBytes = 0;
  for (let i = startPacket; i <= endPacket; i += 1) {
    totalPackedBytes += packets[i].size;
  }
  const mdatData = Buffer.allocUnsafe(totalPackedBytes);
  let writeCursor = 0;
  let expectedPcmSamples = 0;
  for (let i = startPacket; i <= endPacket; i += 1) {
    const pkt = packets[i];
    const rel = pkt.offset - baseFileOffset;
    windowPayload.copy(mdatData, writeCursor, rel, rel + pkt.size);
    writeCursor += pkt.size;
    expectedPcmSamples += pkt.pcmSamples;
  }
  const ftyp = makeBox(
    "ftyp",
    Buffer.from("M4A ", "ascii"),
    Buffer.from([0, 0, 0, 0]),
    Buffer.from("M4A mp42isom", "ascii")
  );
  const mvhdBody = Buffer.alloc(96);
  mvhdBody.writeUInt32BE(sampleRateHz, 8);
  mvhdBody.writeUInt32BE(expectedPcmSamples, 12);
  mvhdBody.writeUInt32BE(65536, 16);
  mvhdBody.writeUInt16BE(256, 20);
  mvhdBody.writeUInt32BE(65536, 32);
  mvhdBody.writeUInt32BE(65536, 48);
  mvhdBody.writeUInt32BE(1073741824, 64);
  mvhdBody.writeUInt32BE(2, 92);
  const mvhd = makeFullBox("mvhd", 0, 0, mvhdBody);
  const tkhdBody = Buffer.alloc(80);
  tkhdBody.writeUInt32BE(1, 8);
  tkhdBody.writeUInt32BE(expectedPcmSamples, 16);
  tkhdBody.writeUInt16BE(256, 28);
  tkhdBody.writeUInt32BE(65536, 32);
  tkhdBody.writeUInt32BE(65536, 48);
  tkhdBody.writeUInt32BE(1073741824, 64);
  const tkhd = makeFullBox("tkhd", 0, 3, tkhdBody);
  const mdhdBody = Buffer.alloc(20);
  mdhdBody.writeUInt32BE(sampleRateHz, 8);
  mdhdBody.writeUInt32BE(expectedPcmSamples, 12);
  mdhdBody.writeUInt16BE(21956, 16);
  const mdhd = makeFullBox("mdhd", 0, 0, mdhdBody);
  const hdlrBody = Buffer.alloc(21);
  hdlrBody.write("soun", 4, 4, "ascii");
  hdlrBody.write("SoundHandler", 12, 12, "ascii");
  const hdlr = makeFullBox("hdlr", 0, 0, hdlrBody);
  const smhd = makeFullBox("smhd", 0, 0, Buffer.alloc(4));
  const urlBox = makeFullBox("url ", 0, 1);
  const drefBody = Buffer.allocUnsafe(4);
  drefBody.writeUInt32BE(1, 0);
  const dref = makeFullBox("dref", 0, 0, drefBody, urlBox);
  const dinf = makeBox("dinf", dref);
  const sttsBody = Buffer.allocUnsafe(4 + packetCount * 8);
  sttsBody.writeUInt32BE(packetCount, 0);
  for (let i = 0; i < packetCount; i += 1) {
    sttsBody.writeUInt32BE(1, 4 + i * 8);
    sttsBody.writeUInt32BE(packets[startPacket + i].pcmSamples, 4 + i * 8 + 4);
  }
  const stts = makeFullBox("stts", 0, 0, sttsBody);
  const stscBody = Buffer.allocUnsafe(16);
  stscBody.writeUInt32BE(1, 0);
  stscBody.writeUInt32BE(1, 4);
  stscBody.writeUInt32BE(packetCount, 8);
  stscBody.writeUInt32BE(1, 12);
  const stsc = makeFullBox("stsc", 0, 0, stscBody);
  const stszBody = Buffer.allocUnsafe(8 + packetCount * 4);
  stszBody.writeUInt32BE(0, 0);
  stszBody.writeUInt32BE(packetCount, 4);
  for (let i = 0; i < packetCount; i += 1) {
    stszBody.writeUInt32BE(packets[startPacket + i].size, 8 + i * 4);
  }
  const stsz = makeFullBox("stsz", 0, 0, stszBody);
  const stcoPlaceholder = makeFullBox("stco", 0, 0, Buffer.from([0, 0, 0, 1, 0, 0, 0, 0]));
  const stbl = makeBox("stbl", stsdBox, stts, stsc, stsz, stcoPlaceholder);
  const minf = makeBox("minf", smhd, dinf, stbl);
  const mdia = makeBox("mdia", mdhd, hdlr, minf);
  const trak = makeBox("trak", tkhd, mdia);
  const moov = makeBox("moov", mvhd, trak);
  const stcoOffsetInsideMoov = moov.lastIndexOf(Buffer.from("stco", "ascii"));
  const mdatDataOffset = ftyp.length + moov.length + 8;
  moov.writeUInt32BE(mdatDataOffset, stcoOffsetInsideMoov + 12);
  const mdat = makeBox("mdat", mdatData);
  const full = Buffer.concat([ftyp, moov, mdat]);
  return {
    mp4Bytes: new Uint8Array(full.buffer, full.byteOffset, full.byteLength),
    expectedPcmSamples
  };
}
var RemoteAlacStreamManager = class {
  cache = /* @__PURE__ */ new Map();
  inflightProbe = /* @__PURE__ */ new Map();
  inflightWindow = /* @__PURE__ */ new Map();
  sweepTimer = null;
  windowIdleMs;
  indexIdleMs;
  constructor(options) {
    this.windowIdleMs = Math.max(1e3, options?.windowIdleMs ?? WINDOW_IDLE_MS);
    this.indexIdleMs = Math.max(2e3, options?.indexIdleMs ?? INDEX_IDLE_MS);
  }
  ensureSweepTimer() {
    if (this.sweepTimer || this.cache.size === 0) {
      return;
    }
    const interval = Math.min(
      SWEEP_INTERVAL_MS,
      Math.max(500, Math.floor(this.windowIdleMs / 2))
    );
    this.sweepTimer = setInterval(() => {
      this.sweepIdleState();
    }, interval);
    this.sweepTimer.unref?.();
  }
  stopSweepTimerIfEmpty() {
    if (this.cache.size === 0 && this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
  }
  sweepIdleState(now = Date.now()) {
    for (const [k, entry] of [...this.cache.entries()]) {
      const idleMs = now - entry.lastAccessMs;
      if (idleMs >= this.indexIdleMs) {
        if ("codec" in entry && entry.codec === "alac") {
          entry.cachedWindow = null;
        }
        this.cache.delete(k);
      } else if ("codec" in entry && entry.codec === "alac" && entry.cachedWindow && idleMs >= this.windowIdleMs) {
        entry.cachedWindow = null;
      }
    }
    this.stopSweepTimerIfEmpty();
  }
  enforceWindowByteBudget(preserveKey) {
    let totalBytes = 0;
    const alacEntries = [];
    for (const entry of this.cache.values()) {
      if ("codec" in entry && entry.codec === "alac" && entry.cachedWindow) {
        totalBytes += entry.cachedWindow.pcmBuffer.length;
        alacEntries.push(entry);
      }
    }
    if (totalBytes <= MAX_TOTAL_WINDOW_BYTES) {
      return;
    }
    alacEntries.sort((a, b) => a.lastAccessMs - b.lastAccessMs);
    for (const entry of alacEntries) {
      if (totalBytes <= MAX_TOTAL_WINDOW_BYTES) break;
      if (entry.cacheKey === preserveKey) continue;
      if (entry.cachedWindow) {
        totalBytes -= entry.cachedWindow.pcmBuffer.length;
        entry.cachedWindow = null;
      }
    }
  }
  getStats() {
    let activeWindows = 0;
    let windowBytes = 0;
    for (const entry of this.cache.values()) {
      if ("codec" in entry && entry.codec === "alac" && entry.cachedWindow) {
        activeWindows += 1;
        windowBytes += entry.cachedWindow.pcmBuffer.length;
      }
    }
    return {
      cachedIndexes: this.cache.size,
      activeWindows,
      windowBytes,
      sweepTimerActive: this.sweepTimer !== null
    };
  }
  clear() {
    if (this.sweepTimer) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = null;
    }
    for (const entry of this.cache.values()) {
      if ("codec" in entry && entry.codec === "alac") {
        entry.cachedWindow = null;
      }
    }
    this.cache.clear();
    for (const probe of this.inflightProbe.values()) probe.controller.abort();
    for (const window2 of this.inflightWindow.values()) window2.controller.abort();
    this.inflightProbe.clear();
    this.inflightWindow.clear();
  }
  invalidateForHost(hostId) {
    const prefix = `${hostId.toLowerCase()}::`;
    for (const [k, entry] of this.cache.entries()) {
      if (k.startsWith(prefix)) {
        if ("codec" in entry && entry.codec === "alac") {
          entry.cachedWindow = null;
        }
        this.cache.delete(k);
      }
    }
    this.stopSweepTimerIfEmpty();
  }
  invalidateTrack(hostId, trackId) {
    const prefix = `${hostId.toLowerCase()}::${trackId.toLowerCase()}`;
    for (const pending of [this.inflightProbe, this.inflightWindow]) {
      for (const [key, work] of pending) {
        if (key === prefix || key.startsWith(prefix + "::")) {
          pending.delete(key);
          work.controller.abort();
        }
      }
    }
    for (const [k, entry] of this.cache.entries()) {
      if (k === prefix || k.startsWith(`${prefix}::`)) {
        if ("codec" in entry && entry.codec === "alac") {
          entry.cachedWindow = null;
        }
        this.cache.delete(k);
      }
    }
    this.stopSweepTimerIfEmpty();
  }
  evictIfNeeded() {
    this.sweepIdleState();
    while (this.cache.size >= MAX_CACHED_INDEXES) {
      const oldest = this.cache.keys().next().value;
      if (oldest === void 0) break;
      const oldEntry = this.cache.get(oldest);
      if (oldEntry && "codec" in oldEntry && oldEntry.codec === "alac") {
        oldEntry.cachedWindow = null;
      }
      this.cache.delete(oldest);
    }
  }
  getCachedAlac(cacheKey) {
    const entry = this.cache.get(cacheKey);
    return entry?.codec === "alac" ? entry : void 0;
  }
  async resolveEntry(cacheKey, fetcher, signal) {
    signal?.throwIfAborted();
    const cached = this.cache.get(cacheKey);
    if (cached) {
      cached.lastAccessMs = Date.now();
      this.cache.delete(cacheKey);
      this.cache.set(cacheKey, cached);
      this.ensureSweepTimer();
      return cached;
    }
    const pending = this.inflightProbe.get(cacheKey);
    if (pending && !pending.controller.signal.aborted) return pending.wait(signal);
    const work = new SharedMediaWork(async (sharedSignal) => {
      const entry = await this.probeAndIndex(cacheKey, fetcher, sharedSignal);
      sharedSignal.throwIfAborted();
      this.evictIfNeeded();
      this.cache.set(cacheKey, entry);
      this.enforceWindowByteBudget(cacheKey);
      this.ensureSweepTimer();
      return entry;
    });
    this.inflightProbe.set(cacheKey, work);
    void work.promise.finally(() => {
      if (this.inflightProbe.get(cacheKey) === work) this.inflightProbe.delete(cacheKey);
    }).catch(() => {
    });
    return work.wait(signal);
  }
  async warmup(cacheKey, fetcher, signal, onMemoryLimit) {
    this.sweepIdleState();
    if (this.cache.has(cacheKey) || this.cache.size >= MAX_CACHED_INDEXES || this.inflightProbe.has(cacheKey)) {
      return false;
    }
    const availablePcm = () => Math.min(WARMUP_PCM_BYTES, MAX_TOTAL_WINDOW_BYTES - this.getStats().windowBytes);
    const entry = await this.probeAndIndex(cacheKey, fetcher, signal, availablePcm, onMemoryLimit);
    signal.throwIfAborted();
    if (entry.codec !== "alac") return false;
    const { endPacket, pcmBytes, rangeStart, rangeEnd } = this.initialWindow(entry);
    if (!entry.cachedWindow && pcmBytes <= availablePcm() && rangeEnd - rangeStart < 256 * 1024) {
      try {
        const response = await fetcher(rangeStart, rangeEnd, signal);
        this.checkSourceIdentity(entry.sourceIdentity, response);
        signal.throwIfAborted();
        if (pcmBytes <= availablePcm()) this.decodeWindowPayload(entry, 0, endPacket, response.buffer);
        else onMemoryLimit();
      } catch {
        signal.throwIfAborted();
      }
    }
    if (this.cache.has(cacheKey) || this.cache.size >= MAX_CACHED_INDEXES || this.inflightProbe.has(cacheKey)) {
      return false;
    }
    if (entry.cachedWindow) {
      if (this.getStats().windowBytes + entry.cachedWindow.pcmBuffer.length > MAX_TOTAL_WINDOW_BYTES) {
        onMemoryLimit();
        entry.cachedWindow = null;
      } else {
        entry.cachedWindow.warmupConsumedThrough = 0;
      }
    }
    this.cache.set(cacheKey, entry);
    this.ensureSweepTimer();
    return true;
  }
  startupPacketCount(entry) {
    return entry.bitDepth === 16 && entry.sampleRateHz <= 48e3 ? INITIAL_WINDOW_PACKET_COUNT : WINDOW_PACKET_COUNT;
  }
  initialWindow(entry) {
    const endPacket = Math.min(entry.packets.length, this.startupPacketCount(entry)) - 1;
    const last = entry.packets[endPacket];
    return {
      endPacket,
      rangeStart: entry.packets[0].offset,
      rangeEnd: last.offset + last.size - 1,
      pcmBytes: (last.pcmStart + last.pcmSamples) * entry.blockAlign
    };
  }
  async probeAndIndex(cacheKey, fetcher, signal, initialPcmLimit = () => MAX_TOTAL_WINDOW_BYTES, onWarmupLimit) {
    const headResp = await fetcher(0, INITIAL_PROBE_BYTES - 1, signal);
    const sourceIdentity = headResp.revision && headResp.etag ? { revision: headResp.revision, etag: headResp.etag } : void 0;
    const readRange = async (start, end) => {
      const result = await fetcher(start, end, signal);
      this.checkSourceIdentity(sourceIdentity, result);
      return result.buffer;
    };
    const headBuf = headResp.buffer;
    const fileSize = headResp.totalSize ?? headBuf.length;
    if (headBuf.length < 16 || fileSize < 16) {
      return { kind: "passthrough", codec: "unknown", lastAccessMs: Date.now() };
    }
    let offset = 0;
    let moovBuf = null;
    let tailWindowStart = -1;
    let tailWindowBuf = Buffer.alloc(0);
    const sliceFromCached = (start, endExclusive) => {
      if (endExclusive <= headBuf.length) {
        return headBuf.subarray(start, endExclusive);
      }
      if (tailWindowStart >= 0 && start >= tailWindowStart && endExclusive <= tailWindowStart + tailWindowBuf.length) {
        return tailWindowBuf.subarray(start - tailWindowStart, endExclusive - tailWindowStart);
      }
      return Buffer.alloc(0);
    };
    while (offset + 8 <= fileSize) {
      const hdrEnd = Math.min(fileSize, offset + 16);
      let hdr = sliceFromCached(offset, hdrEnd);
      if (hdr.length < hdrEnd - offset) {
        const fetchLen = Math.min(fileSize - offset, INITIAL_PROBE_BYTES);
        tailWindowStart = offset;
        tailWindowBuf = await readRange(offset, offset + fetchLen - 1);
        hdr = tailWindowBuf.subarray(0, Math.min(tailWindowBuf.length, hdrEnd - offset));
      }
      if (hdr.length < 8) {
        break;
      }
      let boxSize = hdr.readUInt32BE(0);
      const boxType = hdr.toString("ascii", 4, 8);
      let headerLen = 8;
      if (boxSize === 1) {
        if (hdr.length < 16) break;
        boxSize = readUint64Safe(hdr, 8);
        headerLen = 16;
      } else if (boxSize === 0) {
        boxSize = fileSize - offset;
      }
      if (boxSize < headerLen || offset + boxSize > fileSize) {
        break;
      }
      if (boxType === "moov") {
        if (boxSize > MAX_MOOV_BYTES) {
          onWarmupLimit?.();
          return { kind: "passthrough", codec: "unknown", lastAccessMs: Date.now() };
        }
        const cachedMoov = sliceFromCached(offset, offset + boxSize);
        if (cachedMoov.length === boxSize) {
          moovBuf = cachedMoov;
        } else {
          const available = tailWindowStart >= 0 && offset >= tailWindowStart && offset < tailWindowStart + tailWindowBuf.length ? tailWindowBuf.subarray(offset - tailWindowStart) : headBuf.subarray(offset);
          const alreadyRead = (available.length > hdr.length ? available : hdr).subarray(0, boxSize);
          const tail = alreadyRead.length < boxSize ? await readRange(offset + alreadyRead.length, offset + boxSize - 1) : Buffer.alloc(0);
          if (alreadyRead.length + tail.length !== boxSize) break;
          moovBuf = Buffer.concat([alreadyRead, tail], boxSize);
        }
        break;
      }
      offset += boxSize;
    }
    if (!moovBuf) {
      return { kind: "passthrough", codec: "unknown", lastAccessMs: Date.now() };
    }
    const moovHdr = extractBoxHeaderLength(moovBuf);
    const quickProbe = scanMoovContainer(moovBuf, moovHdr, moovBuf.length);
    if (!quickProbe || quickProbe.codec !== "alac") {
      return {
        kind: "passthrough",
        codec: quickProbe?.codec === "aac" ? "aac" : "unknown",
        lastAccessMs: Date.now()
      };
    }
    const parsed = parsePrimaryAlacTrak(moovBuf, onWarmupLimit);
    if (!parsed || !parsed.probe.sampleRateHz || !parsed.probe.bitDepth || !parsed.probe.channels) {
      return { kind: "passthrough", codec: "unknown", lastAccessMs: Date.now() };
    }
    const { sampleRateHz, bitDepth, channels } = parsed.probe;
    const blockAlign = channels * (bitDepth / 8);
    const dataSize = parsed.totalPcmSamples * blockAlign;
    const totalWavBytes = WAV_HEADER_BYTES + dataSize;
    const wavHeader = buildPcmWavHeader({
      sampleRate: sampleRateHz,
      channels,
      bitsPerSample: bitDepth,
      dataSize
    });
    const entry = {
      cacheKey,
      codec: "alac",
      fileSize,
      sourceIdentity,
      sampleRateHz,
      bitDepth,
      channels,
      blockAlign,
      totalPcmSamples: parsed.totalPcmSamples,
      dataSize,
      totalWavBytes,
      wavHeader,
      stsdBox: parsed.stsdBox,
      packets: parsed.packets,
      lastAccessMs: Date.now(),
      cachedWindow: null
    };
    const initial = this.initialWindow(entry);
    if (initial.pcmBytes > initialPcmLimit()) {
      onWarmupLimit?.();
    } else if (initial.rangeEnd < headBuf.length) {
      try {
        this.decodeWindowPayload(entry, 0, initial.endPacket, headBuf.subarray(initial.rangeStart, initial.rangeEnd + 1));
      } catch {
      }
    }
    return entry;
  }
  findPacketForSample(packets, targetSample) {
    let lo = 0;
    let hi = packets.length - 1;
    while (lo < hi) {
      const mid = lo + hi + 1 >> 1;
      if (packets[mid].pcmStart <= targetSample) {
        lo = mid;
      } else {
        hi = mid - 1;
      }
    }
    return lo;
  }
  async decodePacketWindow(entry, startPacket, endPacket, fetcher, signal) {
    const windowKey = `${entry.cacheKey}::${startPacket}-${endPacket}`;
    if (entry.cachedWindow && entry.cachedWindow.startPacket === startPacket && entry.cachedWindow.endPacket === endPacket) {
      return entry.cachedWindow.pcmBuffer;
    }
    const pending = this.inflightWindow.get(windowKey);
    if (pending && !pending.controller.signal.aborted) return pending.wait(signal);
    const work = new SharedMediaWork(async (sharedSignal) => {
      const rangeStart = entry.packets[startPacket].offset;
      const lastPacket = entry.packets[endPacket];
      const rangeEnd = lastPacket.offset + lastPacket.size - 1;
      const response = await fetcher(rangeStart, rangeEnd, sharedSignal);
      this.checkSourceIdentity(entry.sourceIdentity, response);
      sharedSignal.throwIfAborted();
      const pcm = this.decodeWindowPayload(entry, startPacket, endPacket, response.buffer);
      this.enforceWindowByteBudget(entry.cacheKey);
      this.ensureSweepTimer();
      return pcm;
    });
    this.inflightWindow.set(windowKey, work);
    void work.promise.finally(() => {
      if (this.inflightWindow.get(windowKey) === work) this.inflightWindow.delete(windowKey);
    }).catch(() => {
    });
    return work.wait(signal);
  }
  checkSourceIdentity(expected, response) {
    if (expected && (response.revision !== expected.revision || response.etag !== expected.etag)) {
      throw new Error("Remote ALAC source revision or ETag changed");
    }
  }
  decodeWindowPayload(entry, startPacket, endPacket, windowPayload) {
    const firstPkt = entry.packets[startPacket];
    const end = entry.packets[endPacket];
    if (windowPayload.length !== end.offset + end.size - firstPkt.offset) {
      throw new Error("Incomplete remote ALAC packet window");
    }
    const { mp4Bytes, expectedPcmSamples } = buildSyntheticWindowMp4({
      stsdBox: entry.stsdBox,
      sampleRateHz: entry.sampleRateHz,
      packets: entry.packets,
      startPacket,
      endPacket,
      windowPayload
    });
    const track = (0, import_alac2.openTrack)(mp4Bytes);
    if (!track) {
      throw new Error("ALAC WASM decoder failed to open remote M4A packet window");
    }
    let decodedChunks = [];
    let totalDecodedBytes = 0;
    try {
      const samplesToDecode = Math.min(expectedPcmSamples, track.samples || expectedPcmSamples);
      const pcmChunk = (0, import_alac2.decodeTrack)(track, 0, samplesToDecode);
      if (pcmChunk.byteLength > 0) {
        decodedChunks = [pcmChunk];
        totalDecodedBytes = pcmChunk.byteLength;
      }
    } finally {
      try {
        (0, import_alac2.closeTrack)(track);
      } catch {
      }
    }
    const pcmBuffer = decodedChunks.length === 1 ? Buffer.from(decodedChunks[0]) : Buffer.alloc(totalDecodedBytes);
    entry.cachedWindow = {
      startPacket,
      endPacket,
      pcmStartSample: firstPkt.pcmStart,
      pcmBuffer
    };
    entry.lastAccessMs = Date.now();
    return pcmBuffer;
  }
  /**
   * Builds a `200 OK`, `206 Partial Content`, `416 Range Not Satisfiable`, or `HEAD`
   * WAV PCM HTTP response backed lazily by authenticated Range fetches.
   */
  async createWavMediaResponse(params) {
    const {
      entry,
      method,
      rangeHeader,
      corsHeaders,
      fetcher,
      signal,
      onChunkDelivered,
      onWarmupConsumed,
      onCompleted
    } = params;
    entry.lastAccessMs = Date.now();
    const parsedRange = parseByteRangeHeader(rangeHeader, entry.totalWavBytes);
    if (!parsedRange.ok) {
      return new Response(null, {
        status: 416,
        headers: {
          ...corsHeaders,
          "Content-Range": `bytes */${entry.totalWavBytes}`,
          "Accept-Ranges": "bytes"
        }
      });
    }
    const { start, end, isPartial } = parsedRange;
    const contentLength = end - start + 1;
    const headers = {
      ...corsHeaders,
      "Content-Type": "audio/wav",
      "Accept-Ranges": "bytes",
      "Content-Length": String(contentLength),
      "Cache-Control": "no-store",
      "X-DoReMi-Transfer-Mode": "remote-alac-range-wasm"
    };
    if (isPartial) {
      headers["Content-Range"] = `bytes ${start}-${end}/${entry.totalWavBytes}`;
    }
    if (method === "HEAD") {
      onCompleted?.(0, null);
      return new Response(null, {
        status: isPartial ? 206 : 200,
        headers
      });
    }
    let cursor = start;
    let totalSent = 0;
    let finished = false;
    let sentPcm = false;
    const streamControllerAbort = new AbortController();
    const forwardAbort = () => streamControllerAbort.abort();
    if (signal?.aborted) forwardAbort();
    signal?.addEventListener("abort", forwardAbort, { once: true });
    const finishStream = (errorCode) => {
      if (finished) return;
      finished = true;
      signal?.removeEventListener("abort", forwardAbort);
      onCompleted?.(totalSent, errorCode);
    };
    const body = new ReadableStream({
      pull: async (controller) => {
        try {
          if (streamControllerAbort.signal.aborted || cursor > end) {
            finishStream(streamControllerAbort.signal.aborted ? "ABORTED" : null);
            controller.close();
            return;
          }
          if (cursor < WAV_HEADER_BYTES) {
            const headerEnd = Math.min(WAV_HEADER_BYTES - 1, end);
            const slice = entry.wavHeader.subarray(cursor, headerEnd + 1);
            const copy = new Uint8Array(slice);
            cursor = headerEnd + 1;
            totalSent += copy.byteLength;
            onChunkDelivered?.(copy.byteLength);
            controller.enqueue(copy);
            if (cursor > end) {
              finishStream(null);
              controller.close();
            }
            return;
          }
          const pcmByteOffset = cursor - WAV_HEADER_BYTES;
          const pcmEndByteOffset = end - WAV_HEADER_BYTES;
          const targetSample = Math.floor(pcmByteOffset / entry.blockAlign);
          const packetIdx = this.findPacketForSample(entry.packets, targetSample);
          const cached = entry.cachedWindow;
          const reuseWindow = cached && packetIdx >= cached.startPacket && packetIdx <= cached.endPacket;
          const startPacket = reuseWindow ? cached.startPacket : packetIdx;
          const packetCount = sentPcm ? WINDOW_PACKET_COUNT : this.startupPacketCount(entry);
          const lastRequestedPacket = this.findPacketForSample(
            entry.packets,
            Math.floor(pcmEndByteOffset / entry.blockAlign)
          );
          const endPacket = Math.min(lastRequestedPacket, startPacket + packetCount - 1);
          const pcmBuffer = reuseWindow ? cached.pcmBuffer : await this.decodePacketWindow(
            entry,
            startPacket,
            endPacket,
            fetcher,
            streamControllerAbort.signal
          );
          streamControllerAbort.signal.throwIfAborted();
          const windowStartByte = entry.packets[startPacket].pcmStart * entry.blockAlign;
          const windowEndByte = windowStartByte + pcmBuffer.length - 1;
          const sliceStartInWindow = Math.max(0, pcmByteOffset - windowStartByte);
          const sliceEndInWindow = Math.min(pcmBuffer.length - 1, pcmEndByteOffset - windowStartByte);
          if (sliceEndInWindow >= sliceStartInWindow && pcmBuffer.length > 0) {
            const out = Uint8Array.from(pcmBuffer.subarray(sliceStartInWindow, sliceEndInWindow + 1));
            cursor += out.byteLength;
            sentPcm = true;
            totalSent += out.byteLength;
            onChunkDelivered?.(out.byteLength);
            controller.enqueue(out);
            if (reuseWindow && cached.warmupConsumedThrough !== void 0 && sliceStartInWindow <= cached.warmupConsumedThrough && sliceEndInWindow >= cached.warmupConsumedThrough) {
              onWarmupConsumed?.(sliceEndInWindow + 1 - cached.warmupConsumedThrough);
              cached.warmupConsumedThrough = sliceEndInWindow + 1;
            }
            if (cursor > end) {
              finishStream(null);
              controller.close();
            }
            return;
          }
          if (pcmByteOffset > windowEndByte) {
            const remaining = Math.min(65536, end - cursor + 1);
            if (remaining > 0) {
              const pad = new Uint8Array(remaining);
              cursor += remaining;
              totalSent += remaining;
              onChunkDelivered?.(remaining);
              controller.enqueue(pad);
            }
            if (cursor > end) {
              finishStream(null);
              controller.close();
            }
            return;
          }
          finishStream(null);
          controller.close();
        } catch (err) {
          const code = streamControllerAbort.signal.aborted ? "ABORTED" : err instanceof Error && err.message.includes("ALAC") ? "ERR_DECODER_ALAC_FAILED" : "ERR_REMOTE_STREAM_INTERRUPTED";
          finishStream(code);
          controller.error(err);
        }
      },
      cancel: () => {
        streamControllerAbort.abort();
        finishStream("CANCELLED");
      }
    });
    return new Response(body, {
      status: isPartial ? 206 : 200,
      headers
    });
  }
};

// src/main/services/connect/remote-playback-buffer.ts
var REMOTE_BUFFER_BLOCK_BYTES = 256 * 1024;
var RAW_TARGET_BYTES = 4 * 1024 * 1024;
var WORK_LIMIT_BYTES = 2 * 1024 * 1024;
var ENTRY_LIMIT = 128;
var BOOKKEEPING_BYTES = 128 * 1024;
var IDLE_MS = 3e4;
function validateCacheableAudioRange(status, headers, requested) {
  const range = typeof headers["content-range"] === "string" ? /^bytes (\d+)-(\d+)\/(\d+)$/.exec(headers["content-range"]) : null;
  const revision = headers["x-doremi-source-revision"];
  const etag = headers.etag;
  const contentType = headers["content-type"];
  if (status !== 206 || !range || typeof revision !== "string" || !/^\d{1,16}:\d{1,16}$/.test(revision) || typeof etag !== "string" || !/^"[\x21\x23-\x7e]{1,160}"$/.test(etag) || typeof contentType !== "string" || contentType.length > 128 || !/^(audio\/[a-z0-9.+-]+|application\/ogg)(?:\s*;|$)/i.test(contentType) || headers["x-doremi-transfer-mode"] !== "direct-original" || headers["content-encoding"] && headers["content-encoding"] !== "identity") return null;
  const [start, end, total] = range.slice(1).map(Number);
  if (![start, end, total].every(Number.isSafeInteger) || end < start || end >= total || Number(revision.split(":")[0]) !== total) return null;
  const expected = parseByteRangeHeader(requested, total);
  const length = end - start + 1;
  if (!expected.ok || !expected.isPartial || start !== expected.start || end !== expected.end || headers["content-length"] !== String(length) || length > REMOTE_BUFFER_BLOCK_BYTES) return null;
  return { start, end, total, revision, etag, contentType };
}
var RemotePlaybackBuffer = class {
  entries = /* @__PURE__ */ new Set();
  pending = /* @__PURE__ */ new Map();
  idleTimer;
  bytes = 0;
  workBytes = 0;
  peakBytes = 0;
  peakWorkBytes = 0;
  rawBudgetBytes = RAW_TARGET_BYTES;
  workBudgetBytes = WORK_LIMIT_BYTES;
  epoch = 0;
  hits = 0;
  misses = 0;
  reusedBytes = 0;
  duplicateBytes = 0;
  samples = 0;
  throughput = null;
  firstByteMs = null;
  fastWindows = 0;
  ample = false;
  lastIncreaseMs = Number.NEGATIVE_INFINITY;
  get generation() {
    return this.epoch;
  }
  setByteBudgets(rawBudgetBytes, workBudgetBytes) {
    const nextRaw = Math.max(1024 * 1024, Math.min(RAW_TARGET_BYTES, Math.floor(rawBudgetBytes)));
    const nextWork = Math.max(1024 * 1024, Math.min(WORK_LIMIT_BYTES, Math.floor(workBudgetBytes)));
    this.rawBudgetBytes = nextRaw;
    this.workBudgetBytes = nextWork;
    if (this.bytes > this.rawBudgetBytes) {
      this.reclaimToBudget(this.rawBudgetBytes);
    }
  }
  reclaimToBudget(targetBytes) {
    const limit = Math.max(0, Math.floor(targetBytes));
    while (this.bytes > limit && this.entries.size > 0) {
      const oldest = this.entries.values().next().value;
      this.entries.delete(oldest);
      this.bytes -= oldest.bytes.byteLength;
    }
    return this.bytes;
  }
  clear() {
    this.epoch++;
    for (const cancel of this.pending.keys()) cancel();
    this.entries.clear();
    this.bytes = 0;
    this.samples = 0;
    this.throughput = null;
    this.firstByteMs = null;
    this.fastWindows = 0;
    this.ample = false;
    this.lastIncreaseMs = Number.NEGATIVE_INFINITY;
    clearTimeout(this.idleTimer);
    this.idleTimer = void 0;
  }
  refreshIdle() {
    if (this.idleTimer) {
      this.idleTimer.refresh();
    } else {
      this.idleTimer = setTimeout(() => this.clear(), IDLE_MS);
      this.idleTimer.unref();
    }
  }
  covering(key, range) {
    const pieces = [...this.entries].filter(
      (entry) => entry.key === key && entry.revision === range.revision && entry.etag === range.etag && entry.contentType === range.contentType && entry.total === range.total && entry.end >= range.start && entry.start <= range.end
    ).sort((a, b) => a.start - b.start || b.end - a.end);
    let next = range.start;
    for (const entry of pieces) {
      if (entry.start > next) return null;
      next = Math.max(next, entry.end + 1);
    }
    return next > range.end ? pieces : null;
  }
  mayReuse(key, header) {
    const sample = [...this.entries].reverse().find((entry) => entry.key === key);
    if (!sample) return false;
    const request = parseByteRangeHeader(header, sample.total);
    return request.ok && request.isPartial && request.end - request.start + 1 <= REMOTE_BUFFER_BLOCK_BYTES && this.covering(key, { ...sample, start: request.start, end: request.end }) !== null;
  }
  read(key, range, signal) {
    this.removeOtherRevisions(key, range);
    const pieces = this.covering(key, range);
    const length = range.end - range.start + 1;
    if (signal?.aborted || !pieces || !this.canReserve(length)) return null;
    this.workBytes += length;
    this.peakWorkBytes = Math.max(this.peakWorkBytes, this.workBytes);
    let bytes;
    try {
      bytes = Buffer.allocUnsafeSlow(length);
    } catch {
      this.workBytes -= length;
      return null;
    }
    let next = range.start;
    for (const entry of pieces) {
      if (entry.end < next) continue;
      const end = Math.min(entry.end, range.end) + 1;
      entry.bytes.copy(bytes, next - range.start, next - entry.start, end - entry.start);
      next = end;
      this.entries.delete(entry);
      this.entries.add(entry);
    }
    let controller;
    const release = () => {
      if (!bytes) return;
      bytes = null;
      this.workBytes -= length;
      this.pending.delete(abort);
      signal?.removeEventListener("abort", abort);
    };
    const abort = () => {
      controller.error(new DOMException("Cached media response was invalidated.", "AbortError"));
      release();
    };
    const stream = new ReadableStream({
      start: (target) => {
        controller = target;
      },
      pull: (target) => {
        if (!bytes) return;
        target.enqueue(bytes);
        target.close();
        release();
        this.hits++;
        this.reusedBytes += length;
        this.refreshIdle();
      },
      cancel: release
    }, { highWaterMark: 0 });
    this.pending.set(abort, { key, range });
    signal?.addEventListener("abort", abort, { once: true });
    this.refreshIdle();
    return stream;
  }
  canReserve(bytes) {
    return this.pending.size < ENTRY_LIMIT && this.workBytes + bytes + BOOKKEEPING_BYTES <= WORK_LIMIT_BYTES;
  }
  reserveTemporary(bytes) {
    if (!Number.isSafeInteger(bytes) || bytes <= 0 || !this.canReserve(bytes)) return null;
    this.workBytes += bytes;
    this.peakWorkBytes = Math.max(this.peakWorkBytes, this.workBytes);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.workBytes -= bytes;
    };
  }
  removeOtherRevisions(key, range) {
    const differs = (previous) => previous.revision !== range.revision || previous.etag !== range.etag || previous.contentType !== range.contentType || previous.total !== range.total;
    for (const work of this.pending.values()) {
      if (work.key === key && differs(work.range)) {
        this.clear();
        return;
      }
    }
    for (const entry of this.entries) {
      if (entry.key === key && differs(entry)) {
        this.clear();
        return;
      }
    }
  }
  capture(key, range, signal) {
    this.misses++;
    const length = range.end - range.start + 1;
    if (signal?.aborted || !this.canReserve(length)) return null;
    this.removeOtherRevisions(key, range);
    this.workBytes += length;
    this.peakWorkBytes = Math.max(this.peakWorkBytes, this.workBytes);
    let data;
    try {
      data = Buffer.allocUnsafeSlow(length);
    } catch {
      this.workBytes -= length;
      return null;
    }
    let offset = 0;
    const cancel = () => {
      if (!data) return;
      data = null;
      this.workBytes -= length;
      this.pending.delete(cancel);
      signal?.removeEventListener("abort", cancel);
    };
    this.pending.set(cancel, { key, range });
    signal?.addEventListener("abort", cancel, { once: true });
    this.refreshIdle();
    return {
      append: (chunk) => {
        if (!data) return;
        if (offset + chunk.byteLength > length) {
          cancel();
          return;
        }
        data.set(chunk, offset);
        offset += chunk.byteLength;
        this.refreshIdle();
      },
      finish: (complete) => {
        if (!data) return;
        const finished = data;
        cancel();
        if (!complete || offset !== length || signal?.aborted) return;
        let covered = 0;
        let cursor = range.start;
        const overlaps = [...this.entries].filter((entry) => entry.key === key && entry.revision === range.revision && entry.etag === range.etag && entry.start <= range.end && entry.end >= range.start).sort((a, b) => a.start - b.start);
        for (const entry of overlaps) {
          const start = Math.max(entry.start, range.start);
          const end = Math.min(entry.end, range.end) + 1;
          if (!entry.bytes.subarray(start - entry.start, end - entry.start).equals(finished.subarray(start - range.start, end - range.start))) {
            this.clear();
            return;
          }
          covered += Math.max(0, end - Math.max(cursor, start));
          cursor = Math.max(cursor, end);
        }
        this.duplicateBytes += covered;
        if (covered === length) return;
        while (this.bytes + length > this.rawBudgetBytes || this.entries.size >= ENTRY_LIMIT) {
          const oldest = this.entries.values().next().value;
          this.entries.delete(oldest);
          this.bytes -= oldest.bytes.byteLength;
        }
        this.entries.add({ ...range, key, bytes: finished });
        this.bytes += length;
        this.peakBytes = Math.max(this.peakBytes, this.bytes);
        this.refreshIdle();
      }
    };
  }
  observeNetwork(bytes, elapsedMs, firstByteMs, bitrateBps) {
    if (bytes <= 0 || elapsedMs <= 0 || firstByteMs < 0) return;
    const rate = bytes * 8e3 / elapsedMs;
    this.samples++;
    this.throughput = this.throughput === null ? rate : 0.75 * this.throughput + 0.25 * rate;
    this.firstByteMs = this.firstByteMs === null ? firstByteMs : 0.75 * this.firstByteMs + 0.25 * firstByteMs;
    const ratio = bitrateBps && bitrateBps > 0 ? this.throughput / bitrateBps : 0;
    this.fastWindows = this.samples >= 4 && ratio > 1.5 ? this.fastWindows + 1 : 0;
    if (ratio < 1.1) this.ample = false;
    const now = performance.now();
    if (this.fastWindows >= 2 && !this.ample && now - this.lastIncreaseMs >= 5e3) {
      this.ample = true;
      this.lastIncreaseMs = now;
    }
  }
  snapshot() {
    return {
      managedBytes: this.bytes,
      reservedBytes: this.workBytes,
      peakManagedBytes: this.peakBytes,
      peakReservedBytes: this.peakWorkBytes,
      cacheHitCount: this.hits,
      cacheMissCount: this.misses,
      reusedBytes: this.reusedBytes,
      duplicateDownloadedBytes: this.duplicateBytes,
      networkSamples: this.samples,
      estimatedThroughputBps: this.throughput,
      estimatedFirstByteMs: this.firstByteMs,
      networkHeadroom: this.ample,
      rawBudgetBytes: this.rawBudgetBytes,
      workBudgetBytes: this.workBudgetBytes,
      policyState: "SPECULATIVE_NETWORK_DISABLED"
    };
  }
};

// src/main/services/connect/remote-trust.ts
var import_node_crypto2 = __toESM(require("node:crypto"), 1);

// src/main/services/connect/x509-cert.ts
var import_node_crypto = __toESM(require("node:crypto"), 1);
function encodeDerLength(len) {
  if (len < 128) {
    return Buffer.from([len]);
  }
  const bytes = [];
  let rem = len;
  while (rem > 0) {
    bytes.unshift(rem & 255);
    rem >>= 8;
  }
  return Buffer.from([128 | bytes.length, ...bytes]);
}
function derTag(tag, content) {
  return Buffer.concat([Buffer.from([tag]), encodeDerLength(content.length), content]);
}
function derSequence(items) {
  return derTag(48, Buffer.concat(items));
}
function derSet(items) {
  return derTag(49, Buffer.concat(items));
}
function derInteger(bytes) {
  let buf = bytes;
  while (buf.length > 1 && buf[0] === 0 && (buf[1] & 128) === 0) {
    buf = buf.subarray(1);
  }
  if (buf[0] & 128) {
    buf = Buffer.concat([Buffer.from([0]), buf]);
  }
  return derTag(2, buf);
}
function derOid(oidParts) {
  const encoded = [oidParts[0] * 40 + oidParts[1]];
  for (let i = 2; i < oidParts.length; i += 1) {
    let val = oidParts[i];
    if (val < 128) {
      encoded.push(val);
    } else {
      const sub = [];
      sub.unshift(val & 127);
      val >>= 7;
      while (val > 0) {
        sub.unshift(val & 127 | 128);
        val >>= 7;
      }
      encoded.push(...sub);
    }
  }
  return derTag(6, Buffer.from(encoded));
}
function derUtf8String(text) {
  return derTag(12, Buffer.from(text, "utf8"));
}
function derBitString(bytes, unusedBits = 0) {
  return derTag(3, Buffer.concat([Buffer.from([unusedBits]), bytes]));
}
function derOctetString(bytes) {
  return derTag(4, bytes);
}
function derGeneralizedTime(date) {
  const yyyy = String(date.getUTCFullYear()).padStart(4, "0");
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mi = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return derTag(24, Buffer.from(`${yyyy}${mm}${dd}${hh}${mi}${ss}Z`, "ascii"));
}
function derExplicit(index, inner) {
  return derTag(160 | index, inner);
}
function buildName(commonName) {
  const attr = derSequence([derOid([2, 5, 4, 3]), derUtf8String(commonName)]);
  return derSequence([derSet([attr])]);
}
function toPem(label, der) {
  const b64 = der.toString("base64");
  const lines = [];
  for (let i = 0; i < b64.length; i += 64) {
    lines.push(b64.slice(i, i + 64));
  }
  return `-----BEGIN ${label}-----
${lines.join("\n")}
-----END ${label}-----
`;
}
function formatSha256Fingerprint(hex64) {
  const clean = hex64.replace(/[^0-9a-f]/gi, "").toUpperCase();
  const pairs = [];
  for (let i = 0; i < clean.length; i += 2) {
    pairs.push(clean.slice(i, i + 2));
  }
  const shortRaw = clean.slice(0, 16);
  const shortFingerprint = [
    shortRaw.slice(0, 4),
    shortRaw.slice(4, 8),
    shortRaw.slice(8, 12),
    shortRaw.slice(12, 16)
  ].filter(Boolean).join("-");
  return {
    fingerprintSha256: pairs.join(":"),
    shortFingerprint
  };
}
function computeCertSpkiFingerprint(certificatePem) {
  const cert = new import_node_crypto.default.X509Certificate(certificatePem);
  const spkiDer = cert.publicKey.export({ type: "spki", format: "der" });
  const digest = import_node_crypto.default.createHash("sha256").update(spkiDer).digest();
  const hex = digest.toString("hex");
  const formatted = formatSha256Fingerprint(hex);
  const hostId = deriveUuidV4ShapeFromDigest(digest);
  return {
    ...formatted,
    hostId
  };
}
function deriveUuidV4ShapeFromDigest(digest) {
  const bytes = Buffer.from(digest.subarray(0, 16));
  bytes[6] = bytes[6] & 15 | 64;
  bytes[8] = bytes[8] & 63 | 128;
  const h = bytes.toString("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
function generateSelfSignedHostCertificate(commonName = "DoReMi Personal Host", validityYears = 10) {
  const { publicKey, privateKey } = import_node_crypto.default.generateKeyPairSync("ec", {
    namedCurve: "prime256v1"
  });
  const spkiDer = publicKey.export({ type: "spki", format: "der" });
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" });
  const serial = import_node_crypto.default.randomBytes(15);
  serial[0] &= 127;
  if (serial[0] === 0) {
    serial[0] = 1;
  }
  const now = /* @__PURE__ */ new Date();
  const notBefore = new Date(now.getTime() - 6e4);
  const notAfter = new Date(now.getTime() + validityYears * 365 * 24 * 60 * 60 * 1e3);
  const sigAlg = derSequence([derOid([1, 2, 840, 10045, 4, 3, 2])]);
  const issuer = buildName(commonName.slice(0, 64) || "DoReMi Host");
  const validity = derSequence([
    derGeneralizedTime(notBefore),
    derGeneralizedTime(notAfter)
  ]);
  const basicConstraintsExt = derSequence([
    derOid([2, 5, 29, 19]),
    derTag(1, Buffer.from([255])),
    // critical = TRUE
    derOctetString(derSequence([]))
  ]);
  const keyUsageExt = derSequence([
    derOid([2, 5, 29, 15]),
    derTag(1, Buffer.from([255])),
    derOctetString(derBitString(Buffer.from([160]), 5))
  ]);
  const extKeyUsageExt = derSequence([
    derOid([2, 5, 29, 37]),
    derOctetString(derSequence([derOid([1, 3, 6, 1, 5, 5, 7, 3, 1])]))
  ]);
  const sanExt = derSequence([
    derOid([2, 5, 29, 17]),
    derOctetString(
      derSequence([
        derTag(130, Buffer.from("doremi.local", "ascii")),
        derTag(130, Buffer.from("localhost", "ascii")),
        derTag(135, Buffer.from([127, 0, 0, 1]))
      ])
    )
  ]);
  const extensions = derExplicit(
    3,
    derSequence([basicConstraintsExt, keyUsageExt, extKeyUsageExt, sanExt])
  );
  const tbsCertificate = derSequence([
    derExplicit(0, derInteger(Buffer.from([2]))),
    // v3
    derInteger(serial),
    sigAlg,
    issuer,
    validity,
    issuer,
    // self-signed subject === issuer
    spkiDer,
    extensions
  ]);
  const signature = import_node_crypto.default.sign("sha256", tbsCertificate, privateKey);
  const fullCertDer = derSequence([
    tbsCertificate,
    sigAlg,
    derBitString(signature, 0)
  ]);
  const certificatePem = toPem("CERTIFICATE", fullCertDer);
  const info = computeCertSpkiFingerprint(certificatePem);
  return {
    privateKeyPem,
    certificatePem,
    spkiFingerprintSha256: info.fingerprintSha256,
    shortFingerprint: info.shortFingerprint,
    hostId: info.hostId,
    createdAt: now.toISOString()
  };
}

// src/main/services/connect/remote-trust.ts
function extractCertSpkiDerBase64(certificatePem) {
  const cert = new import_node_crypto2.default.X509Certificate(certificatePem);
  const spkiDer = cert.publicKey.export({ type: "spki", format: "der" });
  return spkiDer.toString("base64");
}
function verifySpkiMatchesTrustedHost(spkiBase64, expectedHostId, expectedPinnedFingerprintSha256) {
  const expectedNorm = normalizeFullFingerprint(expectedPinnedFingerprintSha256);
  if (!expectedNorm) {
    return {
      ok: false,
      code: "INVALID_PINNED_FINGERPRINT",
      message: "V\xE2n tay Host \u0111\xE3 ghim tr\xEAn thi\u1EBFt b\u1ECB kh\xF4ng h\u1EE3p l\u1EC7."
    };
  }
  let spkiDer;
  try {
    spkiDer = Buffer.from(spkiBase64, "base64");
    if (spkiDer.length < 32 || spkiDer.length > 512) {
      return { ok: false, code: "INVALID_PUBLIC_KEY", message: "Kh\xF3a c\xF4ng khai SPKI c\xF3 k\xEDch th\u01B0\u1EDBc kh\xF4ng h\u1EE3p l\u1EC7." };
    }
  } catch {
    return { ok: false, code: "INVALID_PUBLIC_KEY", message: "Kh\xF4ng th\u1EC3 gi\u1EA3i m\xE3 kh\xF3a c\xF4ng khai SPKI." };
  }
  const digest = import_node_crypto2.default.createHash("sha256").update(spkiDer).digest();
  const formatted = formatSha256Fingerprint(digest.toString("hex")).fingerprintSha256;
  const observedNorm = normalizeFullFingerprint(formatted);
  if (!observedNorm || observedNorm !== expectedNorm) {
    return {
      ok: false,
      code: "HOST_IDENTITY_MISMATCH",
      message: "Kh\xF3a c\xF4ng khai c\u1EE7a Remote Endpoint kh\xF4ng kh\u1EDBp v\u1EDBi v\xE2n tay m\u1EADt m\xE3 Host \u0111\xE3 tin c\u1EADy."
    };
  }
  const derivedHostId = deriveUuidV4ShapeFromDigest(digest).toLowerCase();
  if (derivedHostId !== expectedHostId.trim().toLowerCase()) {
    return {
      ok: false,
      code: "HOST_IDENTITY_MISMATCH",
      message: "Host ID d\u1EABn xu\u1EA5t t\u1EEB kh\xF3a c\xF4ng khai kh\xF4ng kh\u1EDBp v\u1EDBi Host \u0111\xE3 tin c\u1EADy."
    };
  }
  try {
    const publicKey = import_node_crypto2.default.createPublicKey({
      key: spkiDer,
      format: "der",
      type: "spki"
    });
    return { ok: true, publicKey, formattedFp: observedNorm };
  } catch {
    return { ok: false, code: "INVALID_PUBLIC_KEY", message: "C\u1EA5u tr\xFAc kh\xF3a c\xF4ng khai ECDSA kh\xF4ng h\u1EE3p l\u1EC7." };
  }
}
function signRemoteEndpointDescriptor(params) {
  const originValidation = validateRemoteHttpsOrigin(params.publicOrigin, params.providerId);
  if (!originValidation.ok) {
    throw new Error(`Invalid Remote HTTPS origin: ${originValidation.message}`);
  }
  const mountPath = normalizeRemoteMountPath(params.mountPath);
  if (!mountPath) {
    throw new Error("Invalid Remote mount path.");
  }
  const normalizedFp = normalizeFullFingerprint(params.hostFingerprintSha256);
  if (!normalizedFp) {
    throw new Error("Invalid Host SPKI fingerprint.");
  }
  const nowMs = params.nowMs ?? Date.now();
  const ttlMs = Math.max(6e4, params.ttlMs ?? CONNECT_REMOTE_DESCRIPTOR_TTL_MS);
  const issuedAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + ttlMs).toISOString();
  const apiBasePath = `${mountPath}${CONNECT_API_PREFIX}`;
  const hostId = params.hostId.trim().toLowerCase();
  const spkiBase64 = extractCertSpkiDerBase64(params.certificatePem);
  const signingInput = buildRemoteEndpointDescriptorSigningInput({
    hostId,
    providerId: params.providerId,
    publicOrigin: originValidation.canonicalOrigin,
    mountPath,
    apiBasePath,
    endpointGeneration: params.endpointGeneration,
    issuedAt,
    expiresAt,
    hostFingerprintSha256: normalizedFp
  });
  const privKey = import_node_crypto2.default.createPrivateKey(params.privateKeyPem);
  const signature = import_node_crypto2.default.sign("sha256", Buffer.from(signingInput, "utf8"), privKey);
  return {
    schema: "doremi-remote-endpoint",
    version: 1,
    hostId,
    hostDisplayName: params.hostDisplayName.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 48) || "DoReMi Host",
    providerId: params.providerId,
    publicOrigin: originValidation.canonicalOrigin,
    mountPath,
    apiBasePath,
    endpointGeneration: params.endpointGeneration,
    issuedAt,
    expiresAt,
    identityAlgorithm: "ecdsa-p256-spki-sha256",
    hostFingerprintSha256: normalizedFp,
    hostPublicKeySpkiBase64: spkiBase64,
    signatureBase64: signature.toString("base64")
  };
}
function verifyRemoteEndpointDescriptor(rawDescriptor, expectedHostId, expectedPinnedFingerprintSha256, options) {
  const shape = validateRemoteEndpointDescriptorShape(rawDescriptor, options);
  if (!shape.ok) {
    return shape;
  }
  const desc = shape.descriptor;
  if (desc.hostId !== expectedHostId.trim().toLowerCase()) {
    return {
      ok: false,
      code: "HOST_IDENTITY_MISMATCH",
      message: "Host ID c\u1EE7a Remote Endpoint kh\xF4ng kh\u1EDBp v\u1EDBi Host \u0111\xE3 gh\xE9p n\u1ED1i."
    };
  }
  if (options?.minGeneration !== void 0 && desc.endpointGeneration < options.minGeneration) {
    return {
      ok: false,
      code: "SUPERSEDED_DESCRIPTOR",
      message: "Th\xF4ng tin Remote Endpoint \u0111\xE3 c\u0169 (b\u1ECB thay th\u1EBF b\u1EDFi th\u1EBF h\u1EC7 m\u1EDBi h\u01A1n)."
    };
  }
  const spkiCheck = verifySpkiMatchesTrustedHost(
    desc.hostPublicKeySpkiBase64,
    expectedHostId,
    expectedPinnedFingerprintSha256
  );
  if (!spkiCheck.ok) {
    return spkiCheck;
  }
  if (desc.hostFingerprintSha256 !== spkiCheck.formattedFp) {
    return {
      ok: false,
      code: "HOST_IDENTITY_MISMATCH",
      message: "V\xE2n tay trong descriptor kh\xF4ng kh\u1EDBp v\u1EDBi kh\xF3a c\xF4ng khai SPKI."
    };
  }
  const signingInput = buildRemoteEndpointDescriptorSigningInput({
    hostId: desc.hostId,
    providerId: desc.providerId,
    publicOrigin: desc.publicOrigin,
    mountPath: desc.mountPath,
    apiBasePath: desc.apiBasePath,
    endpointGeneration: desc.endpointGeneration,
    issuedAt: desc.issuedAt,
    expiresAt: desc.expiresAt,
    hostFingerprintSha256: desc.hostFingerprintSha256
  });
  try {
    const sigBuf = Buffer.from(desc.signatureBase64, "base64");
    const verified = import_node_crypto2.default.verify(
      "sha256",
      Buffer.from(signingInput, "utf8"),
      spkiCheck.publicKey,
      sigBuf
    );
    if (!verified) {
      return {
        ok: false,
        code: "INVALID_SIGNATURE",
        message: "Ch\u1EEF k\xFD m\u1EADt m\xE3 c\u1EE7a Remote Endpoint Descriptor kh\xF4ng h\u1EE3p l\u1EC7."
      };
    }
  } catch {
    return {
      ok: false,
      code: "INVALID_SIGNATURE",
      message: "Kh\xF4ng th\u1EC3 x\xE1c minh ch\u1EEF k\xFD ECDSA c\u1EE7a Remote Endpoint Descriptor."
    };
  }
  return { ok: true, descriptor: desc };
}
function signRemoteHostIdentityProof(params) {
  if (!isValidRemoteChallengeNonce(params.clientNonce)) {
    throw new Error("Invalid challenge nonce.");
  }
  const originValidation = validateRemoteHttpsOrigin(params.publicOrigin);
  if (!originValidation.ok) {
    throw new Error(originValidation.message);
  }
  const nowMs = params.nowMs ?? Date.now();
  const ttlMs = Math.max(5e3, Math.min(12e4, params.ttlMs ?? CONNECT_REMOTE_CHALLENGE_TTL_MS));
  const issuedAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + ttlMs).toISOString();
  const hostId = params.hostId.trim().toLowerCase();
  const spkiBase64 = extractCertSpkiDerBase64(params.certificatePem);
  const signingInput = buildRemoteHostProofSigningInput({
    hostId,
    publicOrigin: originValidation.canonicalOrigin,
    apiBasePath: params.apiBasePath,
    endpointGeneration: params.endpointGeneration,
    clientNonce: params.clientNonce,
    issuedAt,
    expiresAt
  });
  const privKey = import_node_crypto2.default.createPrivateKey(params.privateKeyPem);
  const signature = import_node_crypto2.default.sign("sha256", Buffer.from(signingInput, "utf8"), privKey);
  return {
    schema: "doremi-remote-host-proof",
    version: 1,
    hostId,
    publicOrigin: originValidation.canonicalOrigin,
    apiBasePath: params.apiBasePath,
    endpointGeneration: params.endpointGeneration,
    clientNonce: params.clientNonce,
    issuedAt,
    expiresAt,
    hostPublicKeySpkiBase64: spkiBase64,
    signatureBase64: signature.toString("base64")
  };
}
function verifyRemoteHostIdentityProof(rawProof, expected) {
  const shape = validateRemoteHostProofShape(rawProof);
  if (!shape.ok) {
    return shape;
  }
  const proof = shape.proof;
  if (proof.hostId !== expected.hostId.trim().toLowerCase()) {
    return {
      ok: false,
      code: "HOST_IDENTITY_MISMATCH",
      message: "Host ID ph\u1EA3n h\u1ED3i t\u1EEB Remote kh\xF4ng kh\u1EDBp v\u1EDBi Host \u0111\xE3 tin c\u1EADy."
    };
  }
  if (proof.publicOrigin !== expected.publicOrigin) {
    return {
      ok: false,
      code: "ORIGIN_MISMATCH",
      message: "Origin trong b\u1EB1ng ch\u1EE9ng danh t\xEDnh kh\xF4ng kh\u1EDBp v\u1EDBi Remote Endpoint \u0111\xE3 x\xE1c minh."
    };
  }
  if (proof.apiBasePath !== expected.apiBasePath) {
    return {
      ok: false,
      code: "API_PATH_MISMATCH",
      message: "API path trong b\u1EB1ng ch\u1EE9ng danh t\xEDnh kh\xF4ng kh\u1EDBp."
    };
  }
  if (proof.endpointGeneration < expected.minGeneration) {
    return {
      ok: false,
      code: "STALE_GENERATION",
      message: "Endpoint generation t\u1EEB Remote th\u1EA5p h\u01A1n th\u1EBF h\u1EC7 \u0111\xE3 x\xE1c minh."
    };
  }
  if (proof.clientNonce !== expected.clientNonce) {
    return {
      ok: false,
      code: "NONCE_MISMATCH",
      message: "Challenge nonce ph\u1EA3n h\u1ED3i t\u1EEB Remote kh\xF4ng kh\u1EDBp (nghi v\u1EA5n ph\xE1t l\u1EA1i/gi\u1EA3 m\u1EA1o)."
    };
  }
  const nowMs = expected.nowMs ?? Date.now();
  const skewMs = expected.maxClockSkewMs ?? 3e4;
  const issuedMs = Date.parse(proof.issuedAt);
  const expiresMs = Date.parse(proof.expiresAt);
  if (issuedMs > nowMs + skewMs || expiresMs <= nowMs - skewMs) {
    return {
      ok: false,
      code: "CHALLENGE_EXPIRED",
      message: "B\u1EB1ng ch\u1EE9ng danh t\xEDnh Host \u0111\xE3 h\u1EBFt h\u1EA1n ho\u1EB7c l\u1EC7ch \u0111\u1ED3ng h\u1ED3 qu\xE1 m\u1EE9c cho ph\xE9p."
    };
  }
  const spkiCheck = verifySpkiMatchesTrustedHost(
    proof.hostPublicKeySpkiBase64,
    expected.hostId,
    expected.pinnedFingerprintSha256
  );
  if (!spkiCheck.ok) {
    return spkiCheck;
  }
  const signingInput = buildRemoteHostProofSigningInput({
    hostId: proof.hostId,
    publicOrigin: proof.publicOrigin,
    apiBasePath: proof.apiBasePath,
    endpointGeneration: proof.endpointGeneration,
    clientNonce: proof.clientNonce,
    issuedAt: proof.issuedAt,
    expiresAt: proof.expiresAt
  });
  try {
    const sigBuf = Buffer.from(proof.signatureBase64, "base64");
    const verified = import_node_crypto2.default.verify(
      "sha256",
      Buffer.from(signingInput, "utf8"),
      spkiCheck.publicKey,
      sigBuf
    );
    if (!verified) {
      return {
        ok: false,
        code: "INVALID_SIGNATURE",
        message: "Ch\u1EEF k\xFD m\u1EADt m\xE3 ch\u1EE9ng minh danh t\xEDnh Host qua Remote kh\xF4ng h\u1EE3p l\u1EC7."
      };
    }
  } catch {
    return {
      ok: false,
      code: "INVALID_SIGNATURE",
      message: "L\u1ED7i x\xE1c minh ch\u1EEF k\xFD danh t\xEDnh Host qua Remote."
    };
  }
  return { ok: true, proof };
}

// src/main/services/connect/smart-connection-manager.ts
var MAX_RECENT_HANDOVERS = 24;
var DEFAULT_SMART_CONNECTION_POLICY = {
  networkDebounceMs: 800,
  lanRecoveryConfirmMs: 2500,
  switchCooldownMs: 15e3,
  failureThreshold: 2,
  retryBackoffMs: [500, 1e3, 2e3, 4e3, 8e3],
  maxAutoReconnectAttempts: 6,
  enableJitter: true
};
function classifyConnectFailure(errorCode, detailMessage) {
  switch (errorCode) {
    case "HOST_IDENTITY_MISMATCH":
    case "UNSUPPORTED_API_VERSION":
      return "security";
    case "ACCESS_REVOKED":
    case "AUTH_FAILED":
    case "REMOTE_ACCESS_NOT_GRANTED":
    case "REMOTE_ENDPOINT_NOT_CONFIGURED":
    case "REMOTE_ENDPOINT_EXPIRED":
    case "ENROLLMENT_EXPIRED":
    case "ENROLLMENT_REJECTED":
      return "authorization";
    case "UNSUPPORTED_FORMAT":
    case "CONTENT_CHANGED":
      return "content";
    case "HOST_UNAVAILABLE":
    case "NETWORK_INTERRUPTED":
    case "RATE_LIMITED":
    case "INSUFFICIENT_BANDWIDTH":
      return "recoverable_network";
    case "CONNECTION_FAILED": {
      const lower = (detailMessage ?? "").toLowerCase();
      if (lower.includes("certificate") || lower.includes("tls") || lower.includes("redirect") || lower.includes("altname") || lower.includes("self-signed") || lower.includes("origin") || lower.includes("descriptor")) {
        return "security";
      }
      return "recoverable_network";
    }
    default:
      return "recoverable_network";
  }
}
var SmartConnectionManager = class {
  driver;
  monitor;
  policy;
  nowMs;
  unsubscribeMonitor;
  smartState = "DISCONNECTED";
  selectedMode = "lan-only";
  intendedHostId = null;
  activeSession = null;
  connectionGeneration = 0;
  attemptCounter = 0;
  handoverSeq = 0;
  currentAttemptId = null;
  activeAbort = null;
  debounceTimer = null;
  lanConfirmTimer = null;
  retryTimer = null;
  retryCount = 0;
  backoffNextDelayMs = null;
  lastSwitchAtMs = null;
  lastTransportEvidenceAtMs = 0;
  systemSuspended = false;
  consecutiveActiveFailures = 0;
  healthCheckCount = 0;
  streamsCancelledCount = 0;
  lastSelectionReason = null;
  lastNetworkEvent = null;
  lastNetworkEventAt = null;
  identityOutcome = "not_checked";
  authOutcome = "not_checked";
  failureCategory = "none";
  lastErrorCode = null;
  lastErrorMessage = null;
  lastHandoverSignal = null;
  recentHandovers = [];
  lanCandidate = {
    transport: "lan-direct",
    availability: "eligible",
    lastVerifiedAt: null,
    lastLatencyMs: null,
    consecutiveFailures: 0,
    detail: null
  };
  remoteCandidate = {
    transport: "remote-https",
    availability: "unavailable",
    lastVerifiedAt: null,
    lastLatencyMs: null,
    consecutiveFailures: 0,
    detail: null
  };
  // Remembers if a transport hit a non-retryable auth/security block during this host session
  lanBlockedForSession = null;
  remoteBlockedForSession = null;
  constructor(options) {
    this.driver = options.driver;
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.policy = {
      ...DEFAULT_SMART_CONNECTION_POLICY,
      ...options.policy ?? {}
    };
    this.monitor = options.networkMonitor ?? new NetworkChangeMonitor({
      nowMs: this.nowMs
    });
    this.unsubscribeMonitor = this.monitor.subscribe((ev) => {
      this.handleNetworkChangeEvent(ev);
    });
  }
  getSmartState() {
    return this.smartState;
  }
  getSelectedMode() {
    return this.selectedMode;
  }
  getIntendedHostId() {
    return this.intendedHostId;
  }
  getConnectionGeneration() {
    return this.connectionGeneration;
  }
  getRetryCount() {
    return this.retryCount;
  }
  getActiveTimerCount() {
    return (this.debounceTimer ? 1 : 0) + (this.lanConfirmTimer ? 1 : 0) + (this.retryTimer ? 1 : 0);
  }
  getFailureCategory() {
    return this.failureCategory;
  }
  getLastErrorCode() {
    return this.lastErrorCode;
  }
  getLastErrorMessage() {
    return this.lastErrorMessage;
  }
  getLastHandoverSignal() {
    return this.lastHandoverSignal ? { ...this.lastHandoverSignal } : null;
  }
  getAlternativeTransportAvailable() {
    if (!this.intendedHostId || this.selectedMode !== "automatic") {
      return null;
    }
    const active = this.activeSession?.transport ?? null;
    if (active === "lan-direct") {
      return this.remoteCandidate.availability === "eligible" || this.remoteCandidate.availability === "connected" ? "remote-https" : null;
    }
    if (active === "remote-https") {
      return this.lanCandidate.availability === "eligible" || this.lanCandidate.availability === "connected" ? "lan-direct" : null;
    }
    return null;
  }
  recordHandoverPlaybackOutcome(params) {
    const match = this.recentHandovers.find((item) => item.handoverSeq === params.handoverSeq);
    if (!match) return;
    match.positionBeforeSec = params.positionBeforeSec;
    match.positionAfterSec = params.positionAfterSec;
    if (typeof params.positionBeforeSec === "number" && typeof params.positionAfterSec === "number" && Number.isFinite(params.positionBeforeSec) && Number.isFinite(params.positionAfterSec)) {
      match.positionErrorSec = Number(
        Math.abs(params.positionAfterSec - params.positionBeforeSec).toFixed(3)
      );
    }
    if (this.lastHandoverSignal?.handoverSeq === params.handoverSeq) {
      this.lastHandoverSignal = { ...match };
    }
  }
  getDiagnosticsSnapshot() {
    const cooldownUntilMs = this.lastSwitchAtMs !== null ? this.lastSwitchAtMs + this.policy.switchCooldownMs : null;
    const now = this.nowMs();
    return {
      selectedMode: this.selectedMode,
      smartState: this.smartState,
      activeTransport: this.activeSession?.transport ?? null,
      alternativeTransportAvailable: this.getAlternativeTransportAvailable(),
      intendedHostId: this.intendedHostId,
      attemptId: this.currentAttemptId,
      connectionGeneration: this.connectionGeneration,
      selectionReason: this.lastSelectionReason,
      lastNetworkEvent: this.lastNetworkEvent,
      lastNetworkEventAt: this.lastNetworkEventAt,
      identityVerificationOutcome: this.identityOutcome,
      authorizationOutcome: this.authOutcome,
      failureCategory: this.failureCategory,
      retryCount: this.retryCount,
      backoffNextDelayMs: this.backoffNextDelayMs,
      cooldownUntil: cooldownUntilMs !== null && cooldownUntilMs > now ? new Date(cooldownUntilMs).toISOString() : null,
      healthCheckCount: this.healthCheckCount,
      streamsCancelledCount: this.streamsCancelledCount,
      candidateTransports: {
        lanDirect: { ...this.lanCandidate },
        remoteHttps: { ...this.remoteCandidate }
      },
      recentHandovers: this.recentHandovers.map((h) => ({ ...h }))
    };
  }
  notifyExternalNetworkHint(hint) {
    if (!this.intendedHostId) {
      return;
    }
    this.monitor.notifyHint(hint);
  }
  /**
   * Records real application request/stream success as zero-overhead connection health evidence.
   */
  recordTransportSuccess(transport) {
    if (!this.activeSession || this.activeSession.transport !== transport) {
      return;
    }
    this.consecutiveActiveFailures = 0;
    const now = this.nowMs();
    this.lastTransportEvidenceAtMs = now;
    const iso = new Date(now).toISOString();
    if (transport === "lan-direct") {
      this.lanCandidate.consecutiveFailures = 0;
      this.lanCandidate.lastVerifiedAt = iso;
      this.lanCandidate.availability = "connected";
    } else {
      this.remoteCandidate.consecutiveFailures = 0;
      this.remoteCandidate.lastVerifiedAt = iso;
      this.remoteCandidate.availability = "connected";
    }
    if (this.smartState === "DEGRADED") {
      this.smartState = transport === "lan-direct" ? "CONNECTED_LAN" : "CONNECTED_REMOTE";
      this.driver.onStateUpdated();
    }
  }
  /**
   * Notifies SmartConnectionManager when an active request or audio stream encounters an error.
   * Content errors (404 missing track / codec) NEVER trigger transport switching.
   */
  async reportTransportFailure(params) {
    if (!this.intendedHostId || this.intendedHostId !== params.hostId.toLowerCase()) {
      return;
    }
    const category = classifyConnectFailure(params.errorCode, params.message);
    if (category === "content") {
      return;
    }
    if (category === "security") {
      this.blockSessionWithTerminalFailure(
        params.transport,
        "SECURITY_BLOCKED",
        params.errorCode,
        "security",
        params.message
      );
      return;
    }
    if (category === "authorization") {
      if (params.errorCode === "ACCESS_REVOKED") {
        this.blockSessionWithTerminalFailure(
          params.transport,
          "ACCESS_REVOKED",
          "ACCESS_REVOKED",
          "authorization",
          params.message
        );
        return;
      }
      if (params.transport === "remote-https") {
        this.remoteBlockedForSession = {
          code: params.errorCode,
          category: "authorization",
          message: params.message
        };
        this.remoteCandidate.availability = "permission_not_granted";
        this.remoteCandidate.detail = params.message;
        if (this.selectedMode === "automatic" && !this.lanBlockedForSession) {
          await this.initiateEmergencyRecovery("Remote permission removed; evaluating LAN Direct");
          return;
        }
      } else {
        this.lanBlockedForSession = {
          code: params.errorCode,
          category: "authorization",
          message: params.message
        };
        this.lanCandidate.availability = "missing_credentials";
        this.lanCandidate.detail = params.message;
      }
      this.blockSessionWithTerminalFailure(
        params.transport,
        "AUTHORIZATION_REQUIRED",
        params.errorCode,
        "authorization",
        params.message
      );
      return;
    }
    this.consecutiveActiveFailures += 1;
    if (params.transport === "lan-direct") {
      this.lanCandidate.consecutiveFailures += 1;
    } else {
      this.remoteCandidate.consecutiveFailures += 1;
    }
    if (!params.immediate && this.consecutiveActiveFailures < this.policy.failureThreshold) {
      if (this.smartState === "CONNECTED_LAN" || this.smartState === "CONNECTED_REMOTE") {
        this.smartState = "DEGRADED";
        this.driver.onStateUpdated();
      }
      return;
    }
    await this.initiateEmergencyRecovery(
      `Active ${params.transport} failed (${params.errorCode})`
    );
  }
  /**
   * Changes the persisted connection mode for a remembered Host and immediately enforces it
   * if that Host is currently selected/connected.
   */
  async setConnectionMode(hostId, mode) {
    const cleanHostId = hostId.toLowerCase();
    const validMode = mode === "automatic" || mode === "remote-only" ? mode : "lan-only";
    this.driver.setRememberedHostMode(cleanHostId, validMode);
    if (this.intendedHostId !== cleanHostId) {
      this.driver.onStateUpdated();
      return;
    }
    this.selectedMode = validMode;
    this.lanBlockedForSession = null;
    this.remoteBlockedForSession = null;
    this.refreshCandidateEligibilitySnapshot(cleanHostId);
    if (this.activeSession) {
      if (validMode === "lan-only" && this.activeSession.transport === "lan-direct") {
        this.cancelTimersOnly();
        this.smartState = "CONNECTED_LAN";
        this.lastSelectionReason = "User selected LAN Only while already on verified LAN Direct.";
        this.driver.onStateUpdated();
        return;
      }
      if (validMode === "remote-only" && this.activeSession.transport === "remote-https") {
        this.cancelTimersOnly();
        this.smartState = "CONNECTED_REMOTE";
        this.lastSelectionReason = "User selected Remote Only while already on verified Remote HTTPS.";
        this.driver.onStateUpdated();
        return;
      }
      if (validMode === "automatic") {
        if (this.activeSession.transport === "lan-direct") {
          this.monitor.start();
          this.smartState = "CONNECTED_LAN";
          this.lastSelectionReason = "Switched to Automatic; keeping verified LAN Direct.";
          this.driver.onStateUpdated();
          return;
        }
        this.monitor.start();
        await this.tryProactiveReturnToLan("User switched mode to Automatic while on Remote HTTPS", true);
        return;
      }
    }
    await this.connect(cleanHostId, {
      modeOverride: validMode,
      reason: `User changed connection mode to ${validMode}`,
      preserveActiveForHandover: Boolean(this.activeSession)
    });
  }
  /**
   * Establishes or transitions a connection to `hostId` according to `modeOverride` or persisted `connectionMode`.
   */
  async connect(hostId, options) {
    const cleanHostId = hostId.toLowerCase();
    const gen = this.beginNewOperation(cleanHostId, options?.preserveActiveForHandover ?? false);
    const signal = this.activeAbort.signal;
    const remembered = this.driver.findRememberedHost(cleanHostId);
    if (!remembered) {
      this.finishTerminal(
        gen,
        "HOST_UNAVAILABLE",
        "HOST_UNAVAILABLE",
        "recoverable_network",
        "Kh\xF4ng t\xECm th\u1EA5y th\xF4ng tin Host \u0111\xE3 l\u01B0u."
      );
      return;
    }
    const effectiveMode = options?.oneShotExplicitTransport ? options.oneShotExplicitTransport === "remote-https" ? "remote-only" : "lan-only" : options?.modeOverride ?? remembered.connectionMode ?? "lan-only";
    this.selectedMode = effectiveMode;
    this.lanBlockedForSession = null;
    this.remoteBlockedForSession = null;
    this.retryCount = 0;
    this.backoffNextDelayMs = null;
    this.failureCategory = "none";
    this.lastErrorCode = null;
    this.lastErrorMessage = null;
    this.lastSelectionReason = options?.reason ?? `Connect requested (${effectiveMode})`;
    this.monitor.start();
    await this.executeSelectionAttempt(gen, signal, {
      hostId: cleanHostId,
      mode: effectiveMode,
      overrideEndpoint: options?.overrideAddress !== void 0 || options?.overridePort !== void 0 ? {
        address: (options.overrideAddress ?? remembered.lastAddress).trim(),
        port: options.overridePort ?? remembered.port
      } : void 0,
      isHandoverAttempt: Boolean(options?.preserveActiveForHandover && this.activeSession),
      reason: this.lastSelectionReason
    });
  }
  async manualRetry() {
    if (!this.intendedHostId) {
      return;
    }
    this.lanBlockedForSession = null;
    this.remoteBlockedForSession = null;
    this.retryCount = 0;
    this.backoffNextDelayMs = null;
    await this.connect(this.intendedHostId, {
      modeOverride: this.selectedMode,
      reason: "Manual user retry",
      preserveActiveForHandover: Boolean(this.activeSession)
    });
  }
  disconnect(reason = "User disconnected") {
    this.connectionGeneration += 1;
    this.cancelInFlightAndTimers();
    this.monitor.stop();
    this.intendedHostId = null;
    this.activeSession = null;
    this.retryCount = 0;
    this.backoffNextDelayMs = null;
    this.consecutiveActiveFailures = 0;
    this.failureCategory = "none";
    this.lastErrorCode = null;
    this.lastErrorMessage = null;
    this.lastSelectionReason = reason;
    this.smartState = "DISCONNECTED";
  }
  shutdown() {
    this.systemSuspended = false;
    this.disconnect("Application shutdown");
    this.unsubscribeMonitor();
    this.monitor.dispose();
  }
  /**
   * Pauses active retry/discovery timers when Windows enters Suspend so the client
   * does not burn reconnect attempts against a suspended network stack.
   */
  handleSystemSuspend() {
    this.systemSuspended = true;
    this.cancelInFlightAndTimers();
    this.monitor.stop();
  }
  /**
   * Re-evaluates network & active session safely after Windows resumes from Sleep,
   * without resurrecting disconnected Hosts or overriding security blocks.
   */
  handleSystemResume() {
    this.systemSuspended = false;
    if (!this.intendedHostId) {
      return;
    }
    if (this.smartState === "SECURITY_BLOCKED" || this.smartState === "ACCESS_REVOKED") {
      return;
    }
    this.lastTransportEvidenceAtMs = 0;
    this.monitor.start();
    this.monitor.notifyHint("recheck");
  }
  notifyEnrolledSession(session) {
    this.connectionGeneration += 1;
    this.cancelInFlightAndTimers();
    this.intendedHostId = session.host.hostId.toLowerCase();
    this.selectedMode = session.host.connectionMode ?? "automatic";
    this.activeSession = session;
    this.lanBlockedForSession = null;
    this.remoteBlockedForSession = null;
    this.retryCount = 0;
    this.backoffNextDelayMs = null;
    this.consecutiveActiveFailures = 0;
    this.identityOutcome = "verified";
    this.authOutcome = "authorized";
    this.failureCategory = "none";
    this.lastSelectionReason = "Initial LAN pairing completed";
    this.smartState = "CONNECTED_LAN";
    this.refreshCandidateEligibilitySnapshot(this.intendedHostId);
    this.lanCandidate.availability = "connected";
    this.lanCandidate.lastVerifiedAt = new Date(this.nowMs()).toISOString();
    this.monitor.start();
  }
  beginNewOperation(hostId, preserveActiveSession) {
    this.connectionGeneration += 1;
    this.attemptCounter += 1;
    this.currentAttemptId = `scm-${this.connectionGeneration}-${this.attemptCounter}`;
    this.cancelInFlightAndTimers();
    if (this.intendedHostId && this.intendedHostId !== hostId) {
      const cleared = this.driver.clearActiveSession({
        smartState: "CHECKING_NETWORK",
        errorCode: null,
        category: "none",
        message: null
      });
      this.streamsCancelledCount += cleared.streamsCancelled;
      this.activeSession = null;
      this.lastSwitchAtMs = null;
    } else if (!preserveActiveSession && this.activeSession) {
      this.activeSession = null;
    }
    this.intendedHostId = hostId;
    this.activeAbort = new AbortController();
    return this.connectionGeneration;
  }
  cancelTimersOnly() {
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.lanConfirmTimer) {
      clearTimeout(this.lanConfirmTimer);
      this.lanConfirmTimer = null;
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.backoffNextDelayMs = null;
  }
  cancelInFlightAndTimers() {
    this.cancelTimersOnly();
    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
  }
  isCurrentGen(gen, signal) {
    return gen === this.connectionGeneration && !signal?.aborted && this.intendedHostId !== null;
  }
  refreshCandidateEligibilitySnapshot(hostId) {
    const host = this.driver.findRememberedHost(hostId);
    if (!host) {
      this.lanCandidate.availability = "unavailable";
      this.remoteCandidate.availability = "unavailable";
      return null;
    }
    if (this.selectedMode === "remote-only") {
      this.lanCandidate.availability = "disallowed_by_mode";
      this.lanCandidate.detail = "Ch\u1EBF \u0111\u1ED9 Ch\u1EC9 Remote \u0111ang b\u1EADt.";
    } else if (this.lanBlockedForSession) {
      this.lanCandidate.availability = this.lanBlockedForSession.category === "security" ? "security_blocked" : "missing_credentials";
      this.lanCandidate.detail = this.lanBlockedForSession.message;
    } else if (!this.driver.hasLanCredential(host)) {
      this.lanCandidate.availability = "missing_credentials";
      this.lanCandidate.detail = "Thi\u1EBFu LAN token.";
    } else if (this.activeSession?.transport === "lan-direct") {
      this.lanCandidate.availability = "connected";
      this.lanCandidate.detail = `${host.lastAddress}:${host.port}`;
    } else {
      this.lanCandidate.availability = "eligible";
      this.lanCandidate.detail = `${host.lastAddress}:${host.port}`;
    }
    if (this.selectedMode === "lan-only") {
      this.remoteCandidate.availability = "disallowed_by_mode";
      this.remoteCandidate.detail = "Ch\u1EBF \u0111\u1ED9 Ch\u1EC9 LAN \u0111ang b\u1EADt.";
    } else if (this.remoteBlockedForSession) {
      this.remoteCandidate.availability = this.remoteBlockedForSession.category === "security" ? "security_blocked" : "permission_not_granted";
      this.remoteCandidate.detail = this.remoteBlockedForSession.message;
    } else {
      const descCheck = this.driver.inspectRemoteDescriptorEligibility(host);
      if (!descCheck.eligible) {
        this.remoteCandidate.availability = descCheck.availability;
        this.remoteCandidate.detail = descCheck.message ?? null;
      } else if (!this.driver.hasRemoteCredential(host)) {
        this.remoteCandidate.availability = "permission_not_granted";
        this.remoteCandidate.detail = "Ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5p ho\u1EB7c ch\u01B0a \u0111\u1ED3ng b\u1ED9 Remote token.";
      } else if (this.activeSession?.transport === "remote-https") {
        this.remoteCandidate.availability = "connected";
        this.remoteCandidate.detail = host.remoteEndpoint?.publicOrigin ?? null;
      } else {
        this.remoteCandidate.availability = "eligible";
        this.remoteCandidate.detail = host.remoteEndpoint?.publicOrigin ?? null;
      }
    }
    return host;
  }
  async executeSelectionAttempt(gen, signal, params) {
    if (!this.isCurrentGen(gen, signal)) return;
    const handoverStartedMs = this.nowMs();
    const prevTransport = this.activeSession?.transport ?? null;
    const hadActiveSession = Boolean(this.activeSession);
    this.setSmartState(
      gen,
      params.isHandoverAttempt && hadActiveSession ? "HANDOVER_PENDING" : "CHECKING_NETWORK"
    );
    const netObs = this.monitor.getCurrentSnapshot();
    const host = this.refreshCandidateEligibilitySnapshot(params.hostId);
    if (!host) {
      this.finishTerminal(
        gen,
        "HOST_UNAVAILABLE",
        "HOST_UNAVAILABLE",
        "recoverable_network",
        "Kh\xF4ng t\xECm th\u1EA5y th\xF4ng tin Host \u0111\xE3 l\u01B0u."
      );
      return;
    }
    let lanFailure = null;
    if (params.mode === "automatic" || params.mode === "lan-only") {
      if (!this.driver.hasLanCredential(host)) {
        lanFailure = {
          code: "AUTH_FAILED",
          category: "authorization",
          message: "Kh\xF4ng t\xECm th\u1EA5y th\xF4ng tin x\xE1c th\u1EF1c LAN \u0111\xE3 m\xE3 h\xF3a cho Host n\xE0y."
        };
        this.lanCandidate.availability = "missing_credentials";
      } else if (this.lanBlockedForSession) {
        lanFailure = this.lanBlockedForSession;
      } else {
        this.lanCandidate.availability = "verifying";
        this.setSmartState(
          gen,
          hadActiveSession && params.isHandoverAttempt ? "HANDOVER_IN_PROGRESS" : "VERIFYING_LAN"
        );
        let lanRes = await this.driver.prepareLanTransport(host, signal, params.overrideEndpoint);
        if (!this.isCurrentGen(gen, signal)) return;
        if (!lanRes.ok && lanRes.category === "recoverable_network" && !params.overrideEndpoint) {
          this.setSmartState(gen, "DISCOVERING_LAN");
          const candidates = await this.driver.discoverLanCandidates(host.hostId, signal);
          if (!this.isCurrentGen(gen, signal)) return;
          for (const cand of candidates) {
            if (cand.hostId.toLowerCase() !== host.hostId.toLowerCase()) {
              continue;
            }
            if (cand.address === host.lastAddress && cand.port === host.port) {
              continue;
            }
            this.setSmartState(gen, "VERIFYING_LAN");
            const rediscoveredRes = await this.driver.prepareLanTransport(host, signal, {
              address: cand.address,
              port: cand.port
            });
            if (!this.isCurrentGen(gen, signal)) return;
            if (rediscoveredRes.ok) {
              lanRes = rediscoveredRes;
              break;
            }
            if (rediscoveredRes.errorCode === "ACCESS_REVOKED") {
              lanRes = rediscoveredRes;
              break;
            }
          }
        }
        if (lanRes.ok) {
          this.commitSuccess(gen, lanRes.session, {
            prevTransport,
            hadActiveSession,
            handoverStartedMs,
            strategy: hadActiveSession && prevTransport === "remote-https" ? "make-before-break" : "break-before-make",
            reason: params.mode === "automatic" ? `Selected verified LAN Direct (${lanRes.session.verifiedAddress}:${lanRes.session.verifiedPort})` : `Connected via LAN Only (${lanRes.session.verifiedAddress}:${lanRes.session.verifiedPort})`
          });
          return;
        }
        this.lanCandidate.consecutiveFailures += 1;
        this.lanCandidate.availability = lanRes.category === "security" ? "security_blocked" : "unavailable";
        this.lanCandidate.detail = lanRes.message;
        lanFailure = {
          code: lanRes.errorCode,
          category: lanRes.category,
          message: lanRes.message
        };
        if (lanRes.category === "security") {
          this.lanBlockedForSession = lanFailure;
          this.identityOutcome = "failed";
          this.finishTerminal(
            gen,
            "SECURITY_BLOCKED",
            lanRes.errorCode,
            "security",
            lanRes.message
          );
          return;
        }
        if (lanRes.errorCode === "ACCESS_REVOKED") {
          this.authOutcome = "revoked";
          this.finishTerminal(
            gen,
            "ACCESS_REVOKED",
            "ACCESS_REVOKED",
            "authorization",
            lanRes.message
          );
          return;
        }
        if (params.mode === "lan-only") {
          if (lanRes.category === "authorization") {
            this.authOutcome = "unauthorized";
            this.finishTerminal(
              gen,
              "AUTHORIZATION_REQUIRED",
              lanRes.errorCode,
              "authorization",
              lanRes.message
            );
            return;
          }
          await this.handleRecoverableExhausted(gen, signal, {
            netObs,
            errorCode: lanRes.errorCode,
            message: lanRes.message
          });
          return;
        }
      }
    }
    const refreshedHost = this.driver.findRememberedHost(params.hostId) ?? host;
    const descEligibility = this.driver.inspectRemoteDescriptorEligibility(refreshedHost);
    if (!descEligibility.eligible) {
      const errCode = descEligibility.errorCode ?? "REMOTE_ENDPOINT_NOT_CONFIGURED";
      const cat = descEligibility.category ?? "authorization";
      const msg = descEligibility.message ?? "Ch\u01B0a \u0111\u1ED3ng b\u1ED9 c\u1EA5u h\xECnh Remote HTTPS cho Host n\xE0y.";
      this.remoteCandidate.availability = descEligibility.availability;
      this.remoteCandidate.detail = msg;
      if (cat === "security") {
        this.identityOutcome = "failed";
        this.finishTerminal(gen, "SECURITY_BLOCKED", errCode, "security", msg);
        return;
      }
      if (params.mode === "remote-only") {
        this.authOutcome = "unauthorized";
        this.finishTerminal(gen, "AUTHORIZATION_REQUIRED", errCode, "authorization", msg);
        return;
      }
      if (errCode === "REMOTE_ENDPOINT_EXPIRED") {
        this.finishTerminal(
          gen,
          "AUTHORIZATION_REQUIRED",
          "REMOTE_ENDPOINT_EXPIRED",
          "authorization",
          msg
        );
        return;
      }
      await this.handleRecoverableExhausted(gen, signal, {
        netObs,
        errorCode: lanFailure?.code ?? errCode,
        message: lanFailure ? `${lanFailure.message} (Remote HTTPS ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5u h\xECnh cho thi\u1EBFt b\u1ECB n\xE0y.)` : msg
      });
      return;
    }
    if (!this.driver.hasRemoteCredential(refreshedHost)) {
      const msg = "Thi\u1EBFt b\u1ECB n\xE0y ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5p quy\u1EC1n Truy c\u1EADp t\u1EEB xa (Remote HTTPS) ho\u1EB7c ch\u01B0a \u0111\u1ED3ng b\u1ED9 Remote token.";
      this.remoteCandidate.availability = "permission_not_granted";
      this.remoteCandidate.detail = msg;
      if (params.mode === "remote-only") {
        this.authOutcome = "unauthorized";
        this.finishTerminal(
          gen,
          "AUTHORIZATION_REQUIRED",
          "REMOTE_ACCESS_NOT_GRANTED",
          "authorization",
          msg
        );
        return;
      }
      await this.handleRecoverableExhausted(gen, signal, {
        netObs,
        errorCode: lanFailure?.code ?? "REMOTE_ACCESS_NOT_GRANTED",
        message: lanFailure ? `${lanFailure.message} (${msg})` : msg
      });
      return;
    }
    if (this.remoteBlockedForSession) {
      const blk = this.remoteBlockedForSession;
      if (params.mode === "remote-only" || blk.category === "security") {
        this.finishTerminal(
          gen,
          blk.category === "security" ? "SECURITY_BLOCKED" : "AUTHORIZATION_REQUIRED",
          blk.code,
          blk.category,
          blk.message
        );
        return;
      }
      await this.handleRecoverableExhausted(gen, signal, {
        netObs,
        errorCode: lanFailure?.code ?? blk.code,
        message: lanFailure?.message ?? blk.message
      });
      return;
    }
    this.remoteCandidate.availability = "verifying";
    this.setSmartState(
      gen,
      hadActiveSession && params.isHandoverAttempt ? "HANDOVER_IN_PROGRESS" : "VERIFYING_REMOTE"
    );
    const remRes = await this.driver.prepareRemoteTransport(refreshedHost, signal);
    if (!this.isCurrentGen(gen, signal)) return;
    if (remRes.ok) {
      this.commitSuccess(gen, remRes.session, {
        prevTransport,
        hadActiveSession,
        handoverStartedMs,
        strategy: "break-before-make",
        reason: params.mode === "automatic" ? "LAN Direct unavailable; connected via verified Remote HTTPS" : "Connected via Remote Only (Remote HTTPS)"
      });
      return;
    }
    this.remoteCandidate.consecutiveFailures += 1;
    this.remoteCandidate.availability = remRes.category === "security" ? "security_blocked" : remRes.category === "authorization" ? "permission_not_granted" : "unavailable";
    this.remoteCandidate.detail = remRes.message;
    if (remRes.category === "security") {
      this.remoteBlockedForSession = {
        code: remRes.errorCode,
        category: "security",
        message: remRes.message
      };
      this.identityOutcome = "failed";
      this.finishTerminal(
        gen,
        "SECURITY_BLOCKED",
        remRes.errorCode,
        "security",
        remRes.message
      );
      return;
    }
    if (remRes.errorCode === "ACCESS_REVOKED") {
      this.authOutcome = "revoked";
      this.finishTerminal(
        gen,
        "ACCESS_REVOKED",
        "ACCESS_REVOKED",
        "authorization",
        remRes.message
      );
      return;
    }
    if (remRes.category === "authorization") {
      this.remoteBlockedForSession = {
        code: remRes.errorCode,
        category: "authorization",
        message: remRes.message
      };
      this.authOutcome = "unauthorized";
      if (params.mode === "remote-only") {
        this.finishTerminal(
          gen,
          "AUTHORIZATION_REQUIRED",
          remRes.errorCode,
          "authorization",
          remRes.message
        );
        return;
      }
    }
    await this.handleRecoverableExhausted(gen, signal, {
      netObs,
      errorCode: remRes.errorCode,
      message: remRes.message
    });
  }
  commitSuccess(gen, session, meta) {
    if (gen !== this.connectionGeneration) return;
    const now = this.nowMs();
    const nowIso = new Date(now).toISOString();
    const isTransportSwitch = meta.hadActiveSession && meta.prevTransport !== null && meta.prevTransport !== session.transport;
    const isSameTransportRecovery = meta.hadActiveSession && meta.prevTransport === session.transport;
    let handoverEvent = null;
    if (isTransportSwitch || isSameTransportRecovery) {
      this.handoverSeq += 1;
      handoverEvent = {
        handoverId: `ho-${gen}-${this.handoverSeq}`,
        handoverSeq: this.handoverSeq,
        hostId: session.host.hostId,
        fromTransport: meta.prevTransport,
        toTransport: session.transport,
        strategy: meta.strategy,
        reason: meta.reason,
        startedAt: new Date(meta.handoverStartedMs).toISOString(),
        completedAt: nowIso,
        durationMs: Math.max(0, now - meta.handoverStartedMs),
        streamsCancelled: 0,
        sourceConsistent: true,
        outcome: "completed"
      };
    }
    const commitRes = this.driver.commitPreparedSession(session, {
      isHandover: Boolean(handoverEvent),
      fromTransport: meta.prevTransport,
      strategy: meta.strategy,
      reason: meta.reason,
      handoverEvent
    });
    this.streamsCancelledCount += commitRes.streamsCancelled;
    if (handoverEvent) {
      handoverEvent.streamsCancelled = commitRes.streamsCancelled;
      this.lastHandoverSignal = handoverEvent;
      this.recentHandovers.unshift(handoverEvent);
      if (this.recentHandovers.length > MAX_RECENT_HANDOVERS) {
        this.recentHandovers.length = MAX_RECENT_HANDOVERS;
      }
      if (isTransportSwitch) {
        this.lastSwitchAtMs = now;
      }
    }
    this.activeSession = session;
    this.retryCount = 0;
    this.backoffNextDelayMs = null;
    this.consecutiveActiveFailures = 0;
    this.identityOutcome = "verified";
    this.authOutcome = "authorized";
    this.failureCategory = "none";
    this.lastErrorCode = null;
    this.lastErrorMessage = null;
    this.lastSelectionReason = meta.reason;
    this.smartState = session.transport === "lan-direct" ? "CONNECTED_LAN" : "CONNECTED_REMOTE";
    this.refreshCandidateEligibilitySnapshot(session.host.hostId);
    if (session.transport === "lan-direct") {
      this.lanCandidate.availability = "connected";
      this.lanCandidate.lastVerifiedAt = nowIso;
      this.lanCandidate.lastLatencyMs = session.latencyMs;
      this.lanCandidate.consecutiveFailures = 0;
    } else {
      this.remoteCandidate.availability = "connected";
      this.remoteCandidate.lastVerifiedAt = nowIso;
      this.remoteCandidate.lastLatencyMs = session.latencyMs;
      this.remoteCandidate.consecutiveFailures = 0;
    }
    this.driver.onStateUpdated();
  }
  async handleRecoverableExhausted(gen, signal, params) {
    if (!this.isCurrentGen(gen, signal)) return;
    this.failureCategory = "recoverable_network";
    this.lastErrorCode = params.errorCode;
    this.lastErrorMessage = params.message;
    if (this.activeSession) {
      const cleared = this.driver.clearActiveSession({
        smartState: "RECONNECTING",
        errorCode: params.errorCode,
        category: "recoverable_network",
        message: params.message
      });
      this.streamsCancelledCount += cleared.streamsCancelled;
      this.activeSession = null;
    }
    if (!params.netObs.hasAnyExternalIpv4) {
      this.backoffNextDelayMs = null;
      this.smartState = "NETWORK_UNAVAILABLE";
      this.driver.clearActiveSession({
        smartState: "NETWORK_UNAVAILABLE",
        errorCode: "NETWORK_INTERRUPTED",
        category: "recoverable_network",
        message: "Thi\u1EBFt b\u1ECB hi\u1EC7n kh\xF4ng c\xF3 k\u1EBFt n\u1ED1i m\u1EA1ng. S\u1EBD t\u1EF1 \u0111\u1ED9ng k\u1EBFt n\u1ED1i l\u1EA1i khi c\xF3 m\u1EA1ng."
      });
      this.driver.onStateUpdated();
      return;
    }
    if (this.retryCount >= this.policy.maxAutoReconnectAttempts) {
      this.backoffNextDelayMs = null;
      this.smartState = "HOST_UNAVAILABLE";
      this.driver.clearActiveSession({
        smartState: "HOST_UNAVAILABLE",
        errorCode: "HOST_UNAVAILABLE",
        category: "recoverable_network",
        message: params.message
      });
      this.driver.onStateUpdated();
      return;
    }
    this.retryCount += 1;
    const sched = this.policy.retryBackoffMs;
    const baseDelay = sched[Math.min(sched.length - 1, this.retryCount - 1)] ?? 8e3;
    const jitterFactor = this.policy.enableJitter ? 0.88 + Math.random() * 0.24 : 1;
    const delayMs = Math.max(50, Math.round(baseDelay * jitterFactor));
    this.backoffNextDelayMs = delayMs;
    this.smartState = "RECONNECTING";
    this.driver.clearActiveSession({
      smartState: "RECONNECTING",
      errorCode: params.errorCode,
      category: "recoverable_network",
      message: `\u0110ang th\u1EED k\u1EBFt n\u1ED1i l\u1EA1i (${this.retryCount}/${this.policy.maxAutoReconnectAttempts})...`
    });
    this.driver.onStateUpdated();
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (!this.isCurrentGen(gen, signal) || !this.intendedHostId) {
        return;
      }
      void this.executeSelectionAttempt(gen, signal, {
        hostId: this.intendedHostId,
        mode: this.selectedMode,
        isHandoverAttempt: true,
        reason: `Automatic reconnect attempt #${this.retryCount}`
      });
    }, delayMs);
    this.retryTimer.unref?.();
  }
  finishTerminal(gen, state, errorCode, category, message) {
    if (gen !== this.connectionGeneration) return;
    this.cancelTimersOnly();
    this.activeSession = null;
    this.backoffNextDelayMs = null;
    this.failureCategory = category;
    this.lastErrorCode = errorCode;
    this.lastErrorMessage = message;
    this.smartState = state;
    if (category === "security" || errorCode === "ACCESS_REVOKED") {
      this.monitor.stop();
    }
    const cleared = this.driver.clearActiveSession({
      smartState: state,
      errorCode,
      category,
      message
    });
    this.streamsCancelledCount += cleared.streamsCancelled;
    this.driver.onStateUpdated();
  }
  blockSessionWithTerminalFailure(_transport, state, errorCode, category, message) {
    this.connectionGeneration += 1;
    const gen = this.connectionGeneration;
    this.cancelInFlightAndTimers();
    this.finishTerminal(gen, state, errorCode, category, message);
  }
  async initiateEmergencyRecovery(reason) {
    if (!this.intendedHostId) return;
    const hostId = this.intendedHostId;
    const gen = this.beginNewOperation(hostId, true);
    const signal = this.activeAbort.signal;
    this.retryCount = 0;
    this.lastSelectionReason = reason;
    await this.executeSelectionAttempt(gen, signal, {
      hostId,
      mode: this.selectedMode,
      isHandoverAttempt: true,
      reason
    });
  }
  handleNetworkChangeEvent(ev) {
    if (!this.intendedHostId || this.systemSuspended) {
      return;
    }
    if (this.smartState === "SECURITY_BLOCKED" || this.smartState === "ACCESS_REVOKED" || this.smartState === "AUTHORIZATION_REQUIRED" && this.selectedMode !== "automatic") {
      return;
    }
    this.lastNetworkEvent = ev.kind;
    this.lastNetworkEventAt = new Date(ev.timestampMs).toISOString();
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.evaluateDebouncedNetworkChange(ev);
    }, this.policy.networkDebounceMs);
    this.debounceTimer.unref?.();
  }
  async evaluateDebouncedNetworkChange(ev) {
    if (!this.intendedHostId) return;
    const hostId = this.intendedHostId;
    if (ev.kind === "network_disconnected" || !ev.current.hasAnyExternalIpv4 && ev.kind === "offline_hint") {
      const gen = this.beginNewOperation(hostId, false);
      this.smartState = "NETWORK_UNAVAILABLE";
      this.failureCategory = "recoverable_network";
      this.lastErrorCode = "NETWORK_INTERRUPTED";
      this.lastErrorMessage = "M\u1EA5t k\u1EBFt n\u1ED1i m\u1EA1ng tr\xEAn thi\u1EBFt b\u1ECB. \u0110ang ch\u1EDD m\u1EA1ng kh\xF4i ph\u1EE5c...";
      if (gen === this.connectionGeneration) {
        const cleared = this.driver.clearActiveSession({
          smartState: "NETWORK_UNAVAILABLE",
          errorCode: "NETWORK_INTERRUPTED",
          category: "recoverable_network",
          message: this.lastErrorMessage
        });
        this.streamsCancelledCount += cleared.streamsCancelled;
        this.driver.onStateUpdated();
      }
      return;
    }
    if (!this.activeSession) {
      this.retryCount = 0;
      const gen = this.beginNewOperation(hostId, false);
      const signal = this.activeAbort.signal;
      this.lastSelectionReason = `Network change (${ev.kind}) triggered automatic recovery`;
      await this.executeSelectionAttempt(gen, signal, {
        hostId,
        mode: this.selectedMode,
        isHandoverAttempt: true,
        reason: this.lastSelectionReason
      });
      return;
    }
    if (this.activeSession.transport === "lan-direct") {
      if (ev.kind === "online_hint" && ev.current.hasPrivateLanIpv4 && this.nowMs() - this.lastTransportEvidenceAtMs < 2e3) {
        return;
      }
      this.healthCheckCount += 1;
      const probeAbort = new AbortController();
      const health = await this.driver.probeActiveTransportHealth(
        this.activeSession,
        probeAbort.signal
      );
      if (!this.intendedHostId || this.intendedHostId !== hostId) return;
      if (health.ok) {
        this.recordTransportSuccess("lan-direct");
        return;
      }
      await this.initiateEmergencyRecovery(
        `LAN Direct unreachable after ${ev.kind}; recovering`
      );
      return;
    }
    if (this.activeSession.transport === "remote-https") {
      if (this.selectedMode === "automatic" && ev.current.hasPrivateLanIpv4 && !this.lanBlockedForSession) {
        this.scheduleLanRecoveryConfirmation(`LAN interface detected (${ev.kind}) while on Remote HTTPS`);
      } else {
        this.healthCheckCount += 1;
        const probeAbort = new AbortController();
        const health = await this.driver.probeActiveTransportHealth(
          this.activeSession,
          probeAbort.signal
        );
        if (!this.intendedHostId || this.intendedHostId !== hostId) return;
        if (!health.ok) {
          await this.initiateEmergencyRecovery(
            `Remote HTTPS interrupted after ${ev.kind}; recovering`
          );
        }
      }
    }
  }
  scheduleLanRecoveryConfirmation(reason) {
    if (this.lanConfirmTimer) {
      clearTimeout(this.lanConfirmTimer);
      this.lanConfirmTimer = null;
    }
    const now = this.nowMs();
    const cooldownRemaining = this.lastSwitchAtMs !== null ? Math.max(0, this.lastSwitchAtMs + this.policy.switchCooldownMs - now) : 0;
    const waitMs = Math.max(this.policy.lanRecoveryConfirmMs, cooldownRemaining);
    this.lanConfirmTimer = setTimeout(() => {
      this.lanConfirmTimer = null;
      void this.tryProactiveReturnToLan(reason, false);
    }, waitMs);
    this.lanConfirmTimer.unref?.();
  }
  /**
   * Make-Before-Break proactive transition from healthy Remote HTTPS back to verified LAN Direct.
   * If LAN is NOT reachable or fails verification (except security mismatch), keeps Remote HTTPS uninterrupted!
   */
  async tryProactiveReturnToLan(reason, bypassCooldown) {
    if (!this.intendedHostId || this.selectedMode !== "automatic" || !this.activeSession || this.activeSession.transport !== "remote-https" || this.lanBlockedForSession) {
      return;
    }
    if (!bypassCooldown && this.lastSwitchAtMs !== null) {
      const elapsed = this.nowMs() - this.lastSwitchAtMs;
      if (elapsed < this.policy.switchCooldownMs) {
        this.scheduleLanRecoveryConfirmation(reason);
        return;
      }
    }
    const hostId = this.intendedHostId;
    const host = this.driver.findRememberedHost(hostId);
    if (!host || !this.driver.hasLanCredential(host)) {
      return;
    }
    const gen = this.connectionGeneration;
    const probeAbort = new AbortController();
    const startedMs = this.nowMs();
    let lanRes = await this.driver.prepareLanTransport(host, probeAbort.signal);
    if (gen !== this.connectionGeneration || this.intendedHostId !== hostId) {
      return;
    }
    if (!lanRes.ok && lanRes.category === "recoverable_network") {
      const candidates = await this.driver.discoverLanCandidates(host.hostId, probeAbort.signal);
      if (gen !== this.connectionGeneration || this.intendedHostId !== hostId) {
        return;
      }
      for (const cand of candidates) {
        if (cand.hostId.toLowerCase() !== host.hostId.toLowerCase()) continue;
        const rediscovered = await this.driver.prepareLanTransport(host, probeAbort.signal, {
          address: cand.address,
          port: cand.port
        });
        if (gen !== this.connectionGeneration || this.intendedHostId !== hostId) return;
        if (rediscovered.ok || rediscovered.errorCode === "ACCESS_REVOKED") {
          lanRes = rediscovered;
          break;
        }
      }
    }
    if (lanRes.ok) {
      this.commitSuccess(gen, lanRes.session, {
        prevTransport: "remote-https",
        hadActiveSession: true,
        handoverStartedMs: startedMs,
        strategy: "make-before-break",
        reason: `${reason} -> verified LAN Direct ready`
      });
      return;
    }
    if (lanRes.errorCode === "ACCESS_REVOKED") {
      this.authOutcome = "revoked";
      this.finishTerminal(gen, "ACCESS_REVOKED", "ACCESS_REVOKED", "authorization", lanRes.message);
      return;
    }
    this.lanCandidate.availability = "unavailable";
    this.lanCandidate.detail = "M\u1EA1ng LAN hi\u1EC7n t\u1EA1i kh\xF4ng c\xF3 Host n\xE0y; gi\u1EEF k\u1EBFt n\u1ED1i Remote HTTPS.";
    this.driver.onStateUpdated();
  }
  setSmartState(gen, next) {
    if (gen !== this.connectionGeneration) return;
    if (this.smartState !== next) {
      this.smartState = next;
      this.driver.onStateUpdated();
    }
  }
};

// src/main/services/connect/connect-client.ts
var CLIENT_REQUEST_TIMEOUT_MS = 1e4;
var REMOTE_HTTPS_REQUEST_TIMEOUT_MS = 15e3;
var ENROLL_POLL_INTERVAL_MS = 1e3;
var ENROLL_MAX_WAIT_MS = 12e4;
var MAX_RECOVERY_ATTEMPTS = 3;
var MAX_CLIENT_STREAM_TRACES = 64;
var MAX_CONCURRENT_ARTWORK_REQUESTS = 4;
var MAX_ARTWORK_ENTRY_BYTES = 1536 * 1024;
var WARMUP_METADATA_BYTES = 16 * 1024;
var WARMUP_AUDIO_BYTES = 512 * 1024;
var WARMUP_RANGE_BYTES = 256 * 1024;
var MAX_TRACK_META_CACHE = 1e3;
var MAX_CLIENT_LYRICS_CACHE = 32;
var AGENT_MAX_SOCKETS = 6;
var AGENT_MAX_FREE_SOCKETS = 2;
var AGENT_KEEP_ALIVE_MSECS = 15e3;
var STREAM_TRANSIENT_RETRY_DELAYS_MS = [80, 180];
function isAudioOrMediaContentType(contentType) {
  if (!contentType) return false;
  const lower = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (lower.startsWith("audio/")) return true;
  if (lower === "application/ogg" || lower === "application/octet-stream") return true;
  return false;
}
function parseTotalSizeFromContentRange(headerVal) {
  if (!headerVal) return null;
  const slashIdx = headerVal.lastIndexOf("/");
  if (slashIdx < 0) return null;
  const totalPart = headerVal.slice(slashIdx + 1).trim();
  if (!totalPart || totalPart === "*") return null;
  const parsed = Number(totalPart);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}
var ConnectClientRequestError = class extends Error {
  code;
  httpStatus;
  constructor(code, message, httpStatus) {
    super(message);
    this.name = "ConnectClientRequestError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
};
function getPeerCertSpkiSha256(socket) {
  const peer = socket.getPeerCertificate(true);
  if (!peer || !peer.raw) {
    return null;
  }
  const cert = new import_node_crypto3.default.X509Certificate(peer.raw);
  const spkiDer = cert.publicKey.export({ type: "spki", format: "der" });
  const digestHex = import_node_crypto3.default.createHash("sha256").update(spkiDer).digest("hex");
  return formatSha256Fingerprint(digestHex);
}
function mapNetworkErrorCode(err) {
  const code = err?.code ?? "";
  if (err instanceof ConnectClientRequestError) {
    return err.code;
  }
  if (code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" || code === "DEPTH_ZERO_SELF_SIGNED_CERT" || code === "SELF_SIGNED_CERT_IN_CHAIN" || code === "CERT_HAS_EXPIRED" || code === "ERR_TLS_CERT_ALTNAME_INVALID") {
    return "CONNECTION_FAILED";
  }
  if (code === "ECONNREFUSED" || code === "EHOSTUNREACH" || code === "ENETUNREACH" || code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return "HOST_UNAVAILABLE";
  }
  if (code === "ETIMEDOUT" || code === "ECONNRESET" || code === "EPIPE") {
    return "NETWORK_INTERRUPTED";
  }
  return "CONNECTION_FAILED";
}
function isRetryableErrorCode(code) {
  return code === "NETWORK_INTERRUPTED" || code === "HOST_UNAVAILABLE" || code === "CONNECTION_FAILED";
}
function isValidLanOrLoopbackTarget(address, port) {
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    return false;
  }
  const trimmed = address.trim();
  if (!trimmed || trimmed.includes("/") || trimmed.includes("\\") || /\s/.test(trimmed)) {
    return false;
  }
  if (trimmed === "localhost") {
    return true;
  }
  return isEligibleLanSocketAddress(trimmed);
}
function toPublicRememberedHost(row) {
  const { credentialRef: _ref, remoteCredentialRef: _remRef, ...rest } = row;
  return rest;
}
var ConnectClientService = class {
  connectRepo;
  secrets;
  discovery;
  publicHttpsOptions;
  status = "disconnected";
  activeHost = null;
  activeTransport = null;
  activeRemoteDescriptor = null;
  activeToken = null;
  activeSummary = null;
  discoveredHosts = [];
  isDiscovering = false;
  lastError = null;
  lastErrorCode = null;
  reconnectAttempt = 0;
  enrollmentState = { status: "idle" };
  activeEnrollmentAbort = null;
  remoteBuffer = new RemotePlaybackBuffer();
  managedReadAbort = new AbortController();
  playbackContext = null;
  demandCacheEnabled;
  backgroundWork = new ConnectWorkBarrier();
  shuttingDown = false;
  stateListeners = /* @__PURE__ */ new Set();
  remoteAlac = new RemoteAlacStreamManager();
  remoteTrackMetaCache = /* @__PURE__ */ new Map();
  inflightTrackMeta = /* @__PURE__ */ new Map();
  remoteLyricsCache = /* @__PURE__ */ new Map();
  inflightLyrics = /* @__PURE__ */ new Map();
  scopedAgents = /* @__PURE__ */ new Map();
  activeStreamAborts = /* @__PURE__ */ new Set();
  pendingBodyRecoveries = /* @__PURE__ */ new Set();
  recentTraces = [];
  securityEvents = [];
  lastTrackFailure = null;
  artworkInflight = 0;
  artworkWaiters = /* @__PURE__ */ new Set();
  inflightArtwork = /* @__PURE__ */ new Map();
  inflightAlacValidation = /* @__PURE__ */ new Map();
  artworkStats = {
    artworkRequestsTotal: 0,
    artworkInflightDedupHits: 0,
    artworkCacheHits: 0,
    artworkBytesSaved: 0
  };
  foregroundStartups = 0;
  mediaSessionAbort = new AbortController();
  warmupAbort = null;
  attemptedWarmup = null;
  preparedTrack = null;
  warmupStats = {
    warmupRequests: 0,
    warmupBytesDownloaded: 0,
    warmupBytesConsumed: 0,
    warmupMetadataHits: 0,
    // Speculative insertions refuse full caches and must reserve work bytes before I/O.
    warmupForegroundEvictions: 0,
    warmupMemoryCapViolations: 0
  };
  correlationSeq = 0;
  rotatingCredential = false;
  smartManager;
  networkMonitor;
  constructor(options) {
    this.connectRepo = options.connectRepo;
    this.secrets = options.secrets;
    this.discovery = options.discovery ?? new LanDiscoveryService();
    this.publicHttpsOptions = options.publicHttpsOptions;
    this.demandCacheEnabled = options.demandCacheEnabled !== false;
    this.networkMonitor = options.networkMonitor ?? new NetworkChangeMonitor({
      nowMs: options.nowMs
    });
    this.smartManager = new SmartConnectionManager({
      driver: {
        findRememberedHost: (hostId) => this.connectRepo.findRememberedHost(hostId),
        setRememberedHostMode: (hostId, mode) => this.connectRepo.setRememberedHostConnectionMode(hostId, mode),
        hasLanCredential: (host) => Boolean(this.secrets.getSecret(host.credentialRef)),
        hasRemoteCredential: (host) => Boolean(host.remoteCredentialRef && this.secrets.getSecret(host.remoteCredentialRef)),
        inspectRemoteDescriptorEligibility: (host) => this.inspectRemoteDescriptorEligibilityInternal(host),
        discoverLanCandidates: async (_hostId, signal) => {
          if (signal.aborted) return [];
          const found = await this.discovery.scanLanHosts(1200);
          this.discoveredHosts = found;
          return found;
        },
        prepareLanTransport: (host, signal, overrideEp) => this.backgroundWork.run(() => this.prepareLanTransportInternal(host, signal, overrideEp)),
        prepareRemoteTransport: (host, signal) => this.backgroundWork.run(() => this.prepareRemoteTransportInternal(host, signal)),
        probeActiveTransportHealth: (session, signal) => this.probeSessionHealthInternal(session, signal),
        commitPreparedSession: (session, meta) => this.commitPreparedSessionInternal(session, meta),
        clearActiveSession: (reason) => this.clearActiveSessionInternal(reason),
        onStateUpdated: () => {
          if (this.smartManager.getSmartState() !== "CONNECTED_REMOTE") this.cancelWarmup();
          this.emitSnapshot();
        }
      },
      networkMonitor: this.networkMonitor,
      policy: options.smartPolicy,
      nowMs: options.nowMs
    });
  }
  nextCorrelationId() {
    this.correlationSeq += 1;
    return `cl-${Date.now().toString(36)}-${this.correlationSeq.toString(36)}`;
  }
  recordStreamTrace(entry) {
    const enriched = {
      ...entry,
      transport: entry.transport ?? this.activeTransport ?? "lan-direct"
    };
    this.recentTraces.unshift(enriched);
    if (this.recentTraces.length > MAX_CLIENT_STREAM_TRACES) {
      this.recentTraces.length = MAX_CLIENT_STREAM_TRACES;
    }
    if (enriched.errorCode !== null && enriched.errorCode !== "CANCELLED" && enriched.errorCode !== "ABORTED" && enriched.kind !== "artwork" && !enriched.speculative) {
      this.lastTrackFailure = enriched;
      if (entry.trackId === this.playbackContext?.trackId) this.cancelWarmup();
    }
  }
  cacheRemoteTrackDto(hostId, dto) {
    const key = `${hostId.toLowerCase()}::${dto.trackId.toLowerCase()}`;
    const previous = this.remoteTrackMetaCache.get(key);
    if (previous?.sourceRevision && previous.sourceRevision !== dto.sourceRevision) {
      this.remoteAlac.invalidateTrack(hostId, dto.trackId);
    }
    if (previous && (previous.sourceRevision !== dto.sourceRevision || previous.artworkHash != null && previous.artworkHash !== dto.artworkHash)) {
      const matches = (artworkKey) => {
        const [cachedHost, , , cachedTrack] = artworkKey.split("::");
        return cachedHost === hostId.toLowerCase() && cachedTrack === dto.trackId.toLowerCase();
      };
      for (const [artworkKey, work] of this.inflightArtwork) {
        if (!matches(artworkKey)) continue;
        this.inflightArtwork.delete(artworkKey);
        work.work.controller.abort();
      }
    }
    if (previous) {
      if (!dto.flacPlanHint && previous.flacPlanHint && dto.sourceRevision === previous.sourceRevision) {
        dto = { ...dto, flacPlanHint: previous.flacPlanHint };
      }
      this.remoteTrackMetaCache.delete(key);
    }
    this.remoteTrackMetaCache.set(key, dto);
    while (this.remoteTrackMetaCache.size > MAX_TRACK_META_CACHE) {
      const oldest = this.remoteTrackMetaCache.keys().next().value;
      if (oldest === void 0) break;
      this.remoteTrackMetaCache.delete(oldest);
    }
  }
  abortActiveUpstreamStreams() {
    const count = this.activeStreamAborts.size;
    if (count === 0) {
      return 0;
    }
    for (const ctrl of Array.from(this.activeStreamAborts)) {
      this.activeStreamAborts.delete(ctrl);
      try {
        ctrl.abort();
      } catch {
      }
    }
    return count;
  }
  getScopedLanAgent(hostId, address, port, normalizedPinnedFp) {
    const key = `lan::${hostId.toLowerCase()}::${address.trim().toLowerCase()}:${port}::${normalizedPinnedFp}`;
    let agent = this.scopedAgents.get(key);
    if (!agent) {
      agent = new import_node_https.default.Agent({
        keepAlive: true,
        keepAliveMsecs: AGENT_KEEP_ALIVE_MSECS,
        maxSockets: AGENT_MAX_SOCKETS,
        maxFreeSockets: AGENT_MAX_FREE_SOCKETS,
        // Fresh LAN sockets need a peer certificate for the pinned SPKI check.
        // TLS session resumption can omit it, while keep-alive socket reuse still works.
        maxCachedSessions: 0
      });
      this.scopedAgents.set(key, agent);
    }
    return agent;
  }
  getScopedRemoteAgent(descriptor, canonicalOrigin) {
    const key = `remote::${descriptor.hostId.toLowerCase()}::${canonicalOrigin.toLowerCase()}::gen${descriptor.endpointGeneration}`;
    let agent = this.scopedAgents.get(key);
    if (!agent) {
      agent = new import_node_https.default.Agent({
        keepAlive: true,
        keepAliveMsecs: AGENT_KEEP_ALIVE_MSECS,
        maxSockets: AGENT_MAX_SOCKETS,
        maxFreeSockets: AGENT_MAX_FREE_SOCKETS,
        ...this.publicHttpsOptions?.ca ? { ca: this.publicHttpsOptions.ca } : {}
      });
      this.scopedAgents.set(key, agent);
    }
    return agent;
  }
  destroyScopedAgents(filter) {
    const hostToken = filter?.hostId ? `::${filter.hostId.toLowerCase()}::` : null;
    const transportPrefix = filter?.transport ? filter.transport === "remote-https" ? "remote::" : "lan::" : null;
    for (const [key, agent] of [...this.scopedAgents.entries()]) {
      if (hostToken && !key.includes(hostToken)) {
        continue;
      }
      if (transportPrefix && !key.startsWith(transportPrefix)) {
        continue;
      }
      this.scopedAgents.delete(key);
      try {
        agent.destroy();
      } catch {
      }
    }
  }
  getPooledSocketCounts() {
    let activeSockets = 0;
    let freeSockets = 0;
    for (const agent of this.scopedAgents.values()) {
      for (const list of Object.values(agent.sockets)) {
        activeSockets += list?.length ?? 0;
      }
      for (const list of Object.values(agent.freeSockets)) {
        freeSockets += list?.length ?? 0;
      }
    }
    return {
      agentCount: this.scopedAgents.size,
      activeSockets,
      freeSockets
    };
  }
  resetStreamingSessionCaches(options) {
    this.clearManagedBuffer();
    this.attemptedWarmup = null;
    this.clearPreparedMedia();
    if (!options?.preserveValidHostCache) this.playbackContext = null;
    let cancelled = 0;
    if (options?.gracefulDrainMs && options.gracefulDrainMs > 0) {
      const draining = Array.from(this.activeStreamAborts);
      cancelled = draining.length;
      this.activeStreamAborts.clear();
      if (draining.length > 0) {
        const timer = setTimeout(() => {
          for (const ctrl of draining) {
            try {
              ctrl.abort();
            } catch {
            }
          }
        }, options.gracefulDrainMs);
        timer.unref?.();
      }
    } else {
      cancelled = this.abortActiveUpstreamStreams();
    }
    if (!options?.preserveValidHostCache) {
      this.remoteAlac.clear();
      this.remoteTrackMetaCache.clear();
      this.inflightTrackMeta.clear();
      this.remoteLyricsCache.clear();
      this.inflightLyrics.clear();
      invalidateFlacPlansByPrefix("remote::");
    }
    this.lastTrackFailure = null;
    return cancelled;
  }
  recordSecurityEvent(category, outcome, detail, statusCode = null) {
    this.securityEvents.unshift({
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      category,
      correlationId: null,
      deviceId: this.activeHost?.deviceId ?? null,
      statusCode,
      outcome,
      detail: detail.replace(/[\u0000-\u001F\u007F]/g, "").slice(0, 240)
    });
    if (this.securityEvents.length > 64) {
      this.securityEvents.length = 64;
    }
  }
  getActiveEndpointDisplay() {
    if (!this.activeHost || this.status !== "connected") {
      return null;
    }
    if (this.activeTransport === "remote-https" && this.activeRemoteDescriptor) {
      return `${this.activeRemoteDescriptor.publicOrigin}${this.activeRemoteDescriptor.mountPath}`;
    }
    return `${this.activeHost.lastAddress}:${this.activeHost.port}`;
  }
  getClientDiagnosticsSnapshot() {
    return {
      sampledAt: (/* @__PURE__ */ new Date()).toISOString(),
      activeHostId: this.activeHost?.hostId ?? null,
      activeHostName: this.activeHost?.displayName ?? null,
      activeHostAddress: this.activeHost?.lastAddress ?? null,
      activeHostPort: this.activeHost?.port ?? null,
      activeTransport: this.activeTransport,
      activeEndpointDisplay: this.getActiveEndpointDisplay(),
      status: this.status,
      lastError: this.lastError,
      lastErrorCode: this.lastErrorCode,
      lastTrackFailure: this.lastTrackFailure ? { ...this.lastTrackFailure } : null,
      recentTraces: this.recentTraces.map((item) => ({ ...item })),
      recentSecurityEvents: this.securityEvents.map((ev) => ({ ...ev })),
      smartConnection: this.smartManager.getDiagnosticsSnapshot(),
      remoteBuffer: this.remoteBuffer.snapshot(),
      ...this.artworkStats,
      ...this.warmupStats
    };
  }
  subscribe(listener) {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }
  applyResourceBudgets(rawBudgetBytes, workBudgetBytes) {
    this.remoteBuffer.setByteBudgets(rawBudgetBytes, workBudgetBytes);
  }
  reclaimBufferOnPressure(targetBytes) {
    return this.remoteBuffer.reclaimToBudget(targetBytes);
  }
  getRemoteBufferSnapshot() {
    return this.remoteBuffer.snapshot();
  }
  getSnapshot() {
    const remembered = this.connectRepo.listRememberedHosts().map(toPublicRememberedHost);
    return {
      status: this.status,
      smartState: this.smartManager.getSmartState(),
      selectedMode: this.smartManager.getSelectedMode(),
      activeHost: this.activeHost ? toPublicRememberedHost(this.activeHost) : null,
      intendedHostId: this.smartManager.getIntendedHostId(),
      activeTransport: this.activeTransport,
      alternativeTransportAvailable: this.smartManager.getAlternativeTransportAvailable(),
      activeEndpointDisplay: this.getActiveEndpointDisplay(),
      summary: this.activeSummary,
      discoveredHosts: [...this.discoveredHosts],
      rememberedHosts: remembered,
      isDiscovering: this.isDiscovering,
      lastError: this.lastError,
      lastErrorCode: this.lastErrorCode,
      failureCategory: this.smartManager.getFailureCategory(),
      reconnectAttempt: this.reconnectAttempt,
      connectionGeneration: this.smartManager.getConnectionGeneration(),
      handoverSignal: this.smartManager.getLastHandoverSignal(),
      enrollment: { ...this.enrollmentState }
    };
  }
  async discoverHosts(timeoutMs = 1500) {
    this.isDiscovering = true;
    this.emitSnapshot();
    try {
      const found = await this.discovery.scanLanHosts(timeoutMs);
      this.discoveredHosts = found;
      return found;
    } finally {
      this.isDiscovering = false;
      this.emitSnapshot();
    }
  }
  /**
   * Probes a Host address:port over TLS to inspect its SPKI certificate fingerprint and `/api/v1/capabilities`.
   * Checks whether any remembered Host ID experienced an unexpected identity key change.
   */
  async probeHost(address, port) {
    const cleanAddr = address.trim();
    if (!isValidLanOrLoopbackTarget(cleanAddr, port)) {
      return {
        reachable: false,
        address: cleanAddr,
        port,
        capabilities: null,
        observedFingerprintSha256: null,
        observedShortFingerprint: null,
        pinnedFingerprintMismatch: false,
        expectedFingerprintSha256: null,
        errorCode: "CONNECTION_FAILED",
        errorMessage: "\u0110\u1ECBa ch\u1EC9 Host ph\u1EA3i l\xE0 IP m\u1EA1ng LAN n\u1ED9i b\u1ED9 (ho\u1EB7c localhost) v\u1EDBi c\u1ED5ng h\u1EE3p l\u1EC7 (1024-65535)."
      };
    }
    try {
      const inspected = await this.inspectTlsPeerFingerprint(cleanAddr, port);
      const capResp = await this.pinnedJsonRequest({
        address: cleanAddr,
        port,
        pinnedFingerprint: inspected.fingerprintSha256,
        method: "GET",
        apiPath: "/capabilities"
      });
      const apiMajor = Number.parseInt(capResp.apiVersion, 10);
      const minMajor = Number.parseInt(capResp.minSupportedApiVersion, 10);
      const clientMajor = Number.parseInt(CONNECT_API_VERSION, 10);
      const clientMin = Number.parseInt(CONNECT_MIN_SUPPORTED_API_VERSION, 10);
      if (!Number.isFinite(apiMajor) || apiMajor < clientMin || Number.isFinite(minMajor) && minMajor > clientMajor) {
        return {
          reachable: true,
          address: cleanAddr,
          port,
          capabilities: capResp,
          observedFingerprintSha256: inspected.fingerprintSha256,
          observedShortFingerprint: inspected.shortFingerprint,
          pinnedFingerprintMismatch: false,
          expectedFingerprintSha256: null,
          errorCode: "UNSUPPORTED_API_VERSION",
          errorMessage: `Phi\xEAn b\u1EA3n API c\u1EE7a Host (v${capResp.apiVersion}) kh\xF4ng t\u01B0\u01A1ng th\xEDch v\u1EDBi Client (v${CONNECT_API_VERSION}).`
        };
      }
      const remembered = this.connectRepo.findRememberedHost(capResp.hostId);
      const mismatch = Boolean(
        remembered && remembered.pinnedFingerprint !== inspected.fingerprintSha256
      );
      return {
        reachable: true,
        address: cleanAddr,
        port,
        capabilities: capResp,
        observedFingerprintSha256: inspected.fingerprintSha256,
        observedShortFingerprint: inspected.shortFingerprint,
        pinnedFingerprintMismatch: mismatch,
        expectedFingerprintSha256: remembered?.pinnedFingerprint ?? null,
        ...mismatch ? {
          errorCode: "HOST_IDENTITY_MISMATCH",
          errorMessage: "Ch\u1EE9ng ch\u1EC9 \u0111\u1ECBnh danh c\u1EE7a Host \u0111\xE3 thay \u0111\u1ED5i so v\u1EDBi l\u1EA7n gh\xE9p n\u1ED1i tr\u01B0\u1EDBc. Vui l\xF2ng x\xE1c minh l\u1EA1i v\xE2n tay tr\u01B0\u1EDBc khi k\u1EBFt n\u1ED1i."
        } : {}
      };
    } catch (err) {
      const code = mapNetworkErrorCode(err);
      return {
        reachable: false,
        address: cleanAddr,
        port,
        capabilities: null,
        observedFingerprintSha256: null,
        observedShortFingerprint: null,
        pinnedFingerprintMismatch: false,
        expectedFingerprintSha256: null,
        errorCode: code,
        errorMessage: err instanceof Error ? err.message : String(err)
      };
    }
  }
  /**
   * Parses and validates a versioned offline pairing payload (`doremi-pair` v1), verifies
   * the candidate LAN endpoint TLS certificate & Host ID, and completes enrollment.
   */
  async enrollFromPairingPayload(input) {
    const parsed = parseAndValidatePairingPayload(input.rawPayload);
    if (!parsed.ok) {
      const code = parsed.code === "INVITATION_EXPIRED" ? "ENROLLMENT_EXPIRED" : "CONNECTION_FAILED";
      this.enrollmentState = {
        status: "error",
        errorCode: code,
        message: parsed.message
      };
      this.recordSecurityEvent("auth_failed", "blocked", parsed.message);
      this.emitSnapshot();
      return this.getSnapshot();
    }
    const payload = parsed.payload;
    let selectedAddress = null;
    let observedFormattedFp = null;
    let lastProbeErr = "HOST_UNAVAILABLE";
    let lastProbeMsg = "Kh\xF4ng th\u1EC3 k\u1EBFt n\u1ED1i t\u1EDBi \u0111\u1ECBa ch\u1EC9 Host trong m\xE3 gh\xE9p n\u1ED1i.";
    for (const endpoint of payload.endpoints) {
      const candidateAddr = endpoint.address;
      const candidatePort = endpoint.port;
      if (!isValidLanOrLoopbackTarget(candidateAddr, candidatePort)) {
        continue;
      }
      try {
        const inspected = await this.inspectTlsPeerFingerprint(candidateAddr, candidatePort);
        if (normalizeFullFingerprint(inspected.fingerprintSha256) !== payload.identityFingerprint) {
          this.recordSecurityEvent(
            "identity_mismatch",
            "blocked",
            `T\u1EEB ch\u1ED1i gh\xE9p n\u1ED1i QR do ch\u1EE9ng ch\u1EC9 TLS c\u1EE7a Host t\u1EA1i ${candidateAddr}:${candidatePort} kh\xF4ng kh\u1EDBp v\xE2n tay trong m\xE3 gh\xE9p n\u1ED1i.`
          );
          this.enrollmentState = {
            status: "error",
            errorCode: "HOST_IDENTITY_MISMATCH",
            message: "V\xE2n tay ch\u1EE9ng ch\u1EC9 TLS c\u1EE7a Host kh\xF4ng kh\u1EDBp v\u1EDBi m\xE3 QR/Pairing Payload. \u0110\xE3 ch\u1EB7n k\u1EBFt n\u1ED1i \u0111\u1EC3 ph\xF2ng ch\u1ED1ng gi\u1EA3 m\u1EA1o."
          };
          this.emitSnapshot();
          return this.getSnapshot();
        }
        const caps = await this.pinnedJsonRequest({
          address: candidateAddr,
          port: candidatePort,
          pinnedFingerprint: inspected.fingerprintSha256,
          method: "GET",
          apiPath: "/capabilities"
        });
        if (caps.hostId.toLowerCase() !== payload.hostId) {
          this.recordSecurityEvent(
            "identity_mismatch",
            "blocked",
            `T\u1EEB ch\u1ED1i gh\xE9p n\u1ED1i QR do Host ID kh\xF4ng kh\u1EDBp (${caps.hostId}).`
          );
          this.enrollmentState = {
            status: "error",
            errorCode: "HOST_IDENTITY_MISMATCH",
            message: "Host ID kh\xF4ng kh\u1EDBp v\u1EDBi m\xE3 gh\xE9p n\u1ED1i. \u0110\xE3 h\u1EE7y y\xEAu c\u1EA7u."
          };
          this.emitSnapshot();
          return this.getSnapshot();
        }
        selectedAddress = candidateAddr;
        observedFormattedFp = inspected.fingerprintSha256;
        return this.enrollWithHost({
          address: selectedAddress,
          port: candidatePort,
          expectedFingerprintSha256: observedFormattedFp,
          inviteCode: payload.invitation,
          deviceName: input.deviceName,
          pollIntervalMs: input.pollIntervalMs,
          maxWaitMs: input.maxWaitMs
        });
      } catch (err) {
        lastProbeErr = mapNetworkErrorCode(err);
        lastProbeMsg = err instanceof Error ? err.message : String(err);
      }
    }
    this.enrollmentState = {
      status: "error",
      errorCode: lastProbeErr,
      message: lastProbeMsg
    };
    this.emitSnapshot();
    return this.getSnapshot();
  }
  /**
   * Executes secure device enrollment against a verified Host fingerprint,
   * waits for Host approval (or instant approval if Host enabled single-use auto-approve),
   * persists encrypted credentials in `safeStorage`, and connects automatically on success.
   */
  async enrollWithHost(input) {
    const cleanAddr = input.address.trim();
    if (!isValidLanOrLoopbackTarget(cleanAddr, input.port)) {
      this.enrollmentState = {
        status: "error",
        errorCode: "CONNECTION_FAILED",
        message: "\u0110\u1ECBa ch\u1EC9 Host kh\xF4ng n\u1EB1m trong m\u1EA1ng LAN h\u1EE3p l\u1EC7."
      };
      this.emitSnapshot();
      return this.getSnapshot();
    }
    this.activeEnrollmentAbort?.abort();
    const abort = new AbortController();
    this.activeEnrollmentAbort = abort;
    this.enrollmentState = {
      status: "submitting",
      message: "\u0110ang x\xE1c minh danh t\xEDnh Host v\xE0 g\u1EEDi y\xEAu c\u1EA7u gh\xE9p n\u1ED1i..."
    };
    this.emitSnapshot();
    try {
      const caps = await this.pinnedJsonRequest({
        address: cleanAddr,
        port: input.port,
        pinnedFingerprint: input.expectedFingerprintSha256,
        method: "GET",
        apiPath: "/capabilities",
        signal: abort.signal
      });
      const clientNonce = import_node_crypto3.default.randomBytes(16).toString("hex");
      const enrollResp = await this.pinnedJsonRequest({
        address: cleanAddr,
        port: input.port,
        pinnedFingerprint: input.expectedFingerprintSha256,
        method: "POST",
        apiPath: "/enrollment/requests",
        body: {
          inviteCode: input.inviteCode,
          deviceName: input.deviceName,
          platform: process.platform,
          clientNonce
        },
        signal: abort.signal
      });
      let deviceId = enrollResp.deviceId;
      let deviceToken = enrollResp.deviceToken;
      if (enrollResp.status === "pending") {
        this.enrollmentState = {
          status: "pending_approval",
          requestId: enrollResp.requestId,
          hostId: caps.hostId,
          hostDisplayName: caps.hostDisplayName,
          message: `\u0110ang ch\u1EDD m\xE1y Host "${caps.hostDisplayName}" x\xE1c nh\u1EADn ch\u1EA5p thu\u1EADn thi\u1EBFt b\u1ECB...`
        };
        this.emitSnapshot();
        const pollInterval = Math.max(150, input.pollIntervalMs ?? ENROLL_POLL_INTERVAL_MS);
        const deadline = Date.now() + Math.max(2e3, input.maxWaitMs ?? ENROLL_MAX_WAIT_MS);
        while (Date.now() < deadline && !abort.signal.aborted) {
          await new Promise((r) => setTimeout(r, pollInterval));
          if (abort.signal.aborted) {
            break;
          }
          const polled = await this.pinnedJsonRequest({
            address: cleanAddr,
            port: input.port,
            pinnedFingerprint: input.expectedFingerprintSha256,
            method: "GET",
            apiPath: `/enrollment/requests/${enrollResp.requestId}?pollToken=${encodeURIComponent(enrollResp.pollToken)}`,
            signal: abort.signal
          });
          if (polled.status === "approved" && polled.deviceId && polled.deviceToken) {
            deviceId = polled.deviceId;
            deviceToken = polled.deviceToken;
            break;
          }
          if (polled.status === "rejected") {
            throw new ConnectClientRequestError(
              "ENROLLMENT_REJECTED",
              "Y\xEAu c\u1EA7u gh\xE9p n\u1ED1i \u0111\xE3 b\u1ECB t\u1EEB ch\u1ED1i tr\xEAn m\xE1y Host."
            );
          }
          if (polled.status === "expired") {
            throw new ConnectClientRequestError(
              "ENROLLMENT_EXPIRED",
              "Y\xEAu c\u1EA7u gh\xE9p n\u1ED1i \u0111\xE3 h\u1EBFt h\u1EA1n."
            );
          }
        }
      }
      if (!deviceId || !deviceToken) {
        throw new ConnectClientRequestError(
          "ENROLLMENT_EXPIRED",
          "H\u1EBFt th\u1EDDi gian ch\u1EDD ch\u1EA5p thu\u1EADn t\u1EEB m\xE1y Host."
        );
      }
      const credentialRef = `client.host.${caps.hostId}.token`;
      await this.secrets.setSecret(credentialRef, deviceToken);
      this.connectRepo.upsertRememberedHost({
        hostId: caps.hostId,
        displayName: caps.hostDisplayName,
        lastAddress: cleanAddr,
        port: input.port,
        pinnedFingerprint: input.expectedFingerprintSha256,
        shortFingerprint: caps.shortFingerprint,
        deviceId,
        apiVersion: caps.apiVersion,
        credentialRef
      });
      this.enrollmentState = {
        status: "approved",
        hostId: caps.hostId,
        hostDisplayName: caps.hostDisplayName,
        message: "Gh\xE9p n\u1ED1i th\xE0nh c\xF4ng!"
      };
      this.recordSecurityEvent(
        "enrollment_approved",
        "success",
        `\u0110\xE3 gh\xE9p n\u1ED1i th\xE0nh c\xF4ng v\xE0 ghim ch\u1EE9ng ch\u1EC9 TLS cho Host "${caps.hostDisplayName}".`
      );
      return this.connectToRememberedHost(caps.hostId, cleanAddr, input.port);
    } catch (err) {
      const code = mapNetworkErrorCode(err);
      this.enrollmentState = {
        status: code === "ENROLLMENT_REJECTED" ? "rejected" : "error",
        errorCode: code,
        message: err instanceof Error ? err.message : String(err)
      };
      this.emitSnapshot();
      return this.getSnapshot();
    }
  }
  async setConnectionMode(hostId, mode) {
    await this.smartManager.setConnectionMode(hostId, mode);
    if (this.activeHost?.hostId === hostId.toLowerCase()) {
      this.activeHost = this.connectRepo.findRememberedHost(hostId) ?? this.activeHost;
    }
    this.emitSnapshot();
    return this.getSnapshot();
  }
  async setPreferredTransport(hostId, mode) {
    return this.setConnectionMode(
      hostId,
      mode === "remote-https" ? "remote-only" : "lan-only"
    );
  }
  async manualReconnect() {
    await this.smartManager.manualRetry();
    return this.getSnapshot();
  }
  notifyNetworkHint(hint) {
    if (hint !== "online") this.cancelWarmup();
    this.smartManager.notifyExternalNetworkHint(hint);
  }
  recordHandoverPlaybackOutcome(params) {
    this.smartManager.recordHandoverPlaybackOutcome(params);
  }
  async verifyTrackSourceConsistency(params) {
    const cleanHostId = params.hostId.toLowerCase();
    const cleanTrackId = params.trackId.toLowerCase();
    if (!this.activeHost || !this.activeToken || this.activeHost.hostId !== cleanHostId) {
      return {
        ok: false,
        sourceConsistent: false,
        missingOrUnshared: false,
        updatedTrack: null
      };
    }
    try {
      const host = this.activeHost;
      const token = this.activeToken;
      const dto = this.activeTransport === "remote-https" && this.activeRemoteDescriptor ? await this.publicHttpsJsonRequest({
        descriptor: this.activeRemoteDescriptor,
        method: "GET",
        apiPath: `/library/tracks/${cleanTrackId}`,
        bearerToken: token
      }) : await this.pinnedJsonRequest({
        hostId: host.hostId,
        address: host.lastAddress,
        port: host.port,
        pinnedFingerprint: host.pinnedFingerprint,
        method: "GET",
        apiPath: `/library/tracks/${cleanTrackId}`,
        bearerToken: token
      });
      const prevCached = this.remoteTrackMetaCache.get(`${cleanHostId}::${cleanTrackId}`) ?? null;
      const expectedSize = params.expectedFileSize ?? prevCached?.fileSizeBytes ?? null;
      const expectedRev = params.expectedSourceRevision ?? prevCached?.sourceRevision ?? null;
      let liveRev = dto.sourceRevision ?? null;
      try {
        const openedHead = await this.openPinnedUpstreamWithRetry({
          host,
          token,
          apiSubPath: `/stream/${cleanTrackId}`,
          method: "HEAD",
          correlationId: this.nextCorrelationId()
        });
        const hdrRev = openedHead.upstream.headers["x-doremi-source-revision"];
        if (typeof hdrRev === "string" && hdrRev.length > 0) {
          liveRev = hdrRev;
        }
        openedHead.upstream.resume();
        if (openedHead.status === 404 || openedHead.status === 403) {
          this.remoteAlac.invalidateTrack(cleanHostId, cleanTrackId);
          return {
            ok: false,
            sourceConsistent: false,
            missingOrUnshared: true,
            updatedTrack: null
          };
        }
      } catch {
      }
      const enrichedDto = liveRev ? { ...dto, sourceRevision: liveRev } : dto;
      this.cacheRemoteTrackDto(cleanHostId, enrichedDto);
      const sizeChanged = expectedSize !== null && enrichedDto.fileSizeBytes !== null && expectedSize !== enrichedDto.fileSizeBytes;
      let revChanged = false;
      if (expectedRev && liveRev && expectedRev !== liveRev) {
        const [expSizeStr, expMtimeStr] = expectedRev.split(":");
        const [liveSizeStr, liveMtimeStr] = liveRev.split(":");
        const expSize = Number(expSizeStr);
        const liveSize = Number(liveSizeStr);
        const expMtime = Number(expMtimeStr);
        const liveMtime = Number(liveMtimeStr);
        if (Number.isFinite(expSize) && Number.isFinite(liveSize) && Number.isFinite(expMtime) && Number.isFinite(liveMtime)) {
          revChanged = expSize !== liveSize || Math.abs(expMtime - liveMtime) > 2;
        } else {
          revChanged = true;
        }
      }
      if (sizeChanged || revChanged) {
        this.remoteAlac.invalidateTrack(cleanHostId, cleanTrackId);
        this.remoteLyricsCache.delete(`${cleanHostId}::${cleanTrackId}`);
        invalidateFlacPlansByPrefix(`remote::${cleanHostId}::${cleanTrackId}::`);
        return {
          ok: true,
          sourceConsistent: false,
          missingOrUnshared: false,
          updatedTrack: enrichedDto
        };
      }
      return {
        ok: true,
        sourceConsistent: true,
        missingOrUnshared: false,
        updatedTrack: enrichedDto
      };
    } catch (err) {
      if (err instanceof ConnectClientRequestError && (err.httpStatus === 404 || err.httpStatus === 403)) {
        this.remoteAlac.invalidateTrack(cleanHostId, cleanTrackId);
        return {
          ok: false,
          sourceConsistent: false,
          missingOrUnshared: true,
          updatedTrack: null
        };
      }
      return {
        ok: false,
        sourceConsistent: false,
        missingOrUnshared: false,
        updatedTrack: null
      };
    }
  }
  /**
   * Synchronizes verified signed Remote Endpoint Descriptor and scoped Remote Bearer credential
   * over the trusted SPKI-pinned LAN connection (`POST /api/v1/remote/provision`).
   */
  async syncRemoteAccessOverLan(hostId, options) {
    const remembered = this.connectRepo.findRememberedHost(hostId);
    if (!remembered) {
      if (!options?.silent) {
        this.lastErrorCode = "HOST_UNAVAILABLE";
        this.lastError = "Kh\xF4ng t\xECm th\u1EA5y Host \u0111\xE3 l\u01B0u \u0111\u1EC3 \u0111\u1ED3ng b\u1ED9 Remote HTTPS.";
        this.emitSnapshot();
      }
      return this.getSnapshot();
    }
    const lanToken = this.secrets.getSecret(remembered.credentialRef);
    if (!lanToken) {
      if (!options?.silent) {
        this.lastErrorCode = "AUTH_FAILED";
        this.lastError = "Thi\u1EBFu LAN token \u0111\u1EC3 \u0111\u1ED3ng b\u1ED9 th\xF4ng tin Remote t\u1EEB Host.";
        this.emitSnapshot();
      }
      return this.getSnapshot();
    }
    try {
      const bundle = await this.pinnedJsonRequest({
        address: remembered.lastAddress,
        port: remembered.port,
        pinnedFingerprint: remembered.pinnedFingerprint,
        method: "POST",
        apiPath: "/remote/provision",
        bearerToken: lanToken,
        body: {}
      });
      if (bundle.hostId.toLowerCase() !== remembered.hostId.toLowerCase()) {
        throw new ConnectClientRequestError(
          "HOST_IDENTITY_MISMATCH",
          "Host ID ph\u1EA3n h\u1ED3i khi \u0111\u1ED3ng b\u1ED9 Remote kh\xF4ng kh\u1EDBp."
        );
      }
      let verifiedDescriptor = remembered.remoteEndpoint ?? null;
      if (bundle.descriptor) {
        const minGen = remembered.remoteEndpoint?.endpointGeneration ?? 1;
        const verified = verifyRemoteEndpointDescriptor(
          bundle.descriptor,
          remembered.hostId,
          remembered.pinnedFingerprint,
          { minGeneration: minGen }
        );
        if (!verified.ok) {
          this.recordSecurityEvent("identity_mismatch", "blocked", verified.message);
          throw new ConnectClientRequestError("HOST_IDENTITY_MISMATCH", verified.message);
        }
        verifiedDescriptor = verified.descriptor;
      }
      const remoteCredRef = `client.host.${remembered.hostId}.remoteToken`;
      if (bundle.remoteAccessEnabled && bundle.remoteCredential) {
        if (!bundle.remoteCredential.startsWith(`${CONNECT_REMOTE_TOKEN_PREFIX}${remembered.deviceId}.`)) {
          throw new ConnectClientRequestError(
            "AUTH_FAILED",
            "Host tr\u1EA3 v\u1EC1 Remote credential sai \u0111\u1ECBnh d\u1EA1ng."
          );
        }
        await this.secrets.setSecret(remoteCredRef, bundle.remoteCredential);
        this.connectRepo.saveRememberedHostRemoteAssociation({
          hostId: remembered.hostId,
          descriptor: verifiedDescriptor,
          remoteCredentialRef: remoteCredRef
        });
        if (this.activeHost?.hostId === remembered.hostId && this.activeTransport === "remote-https") {
          if (this.activeToken !== bundle.remoteCredential) {
            this.clearPreparedMedia();
            this.clearManagedBuffer();
          }
          this.activeToken = bundle.remoteCredential;
          this.activeRemoteDescriptor = verifiedDescriptor;
        }
      } else {
        await this.secrets.deleteSecret(remoteCredRef);
        this.connectRepo.saveRememberedHostRemoteAssociation({
          hostId: remembered.hostId,
          descriptor: verifiedDescriptor,
          remoteCredentialRef: null
        });
      }
      if (this.activeHost?.hostId === remembered.hostId) {
        this.activeHost = this.connectRepo.findRememberedHost(remembered.hostId) ?? remembered;
      }
      this.emitSnapshot();
      return this.getSnapshot();
    } catch (err) {
      if (!options?.silent) {
        const code = mapNetworkErrorCode(err);
        this.lastErrorCode = code;
        this.lastError = err instanceof Error ? err.message : String(err);
        this.emitSnapshot();
      }
      try {
        return this.getSnapshot();
      } catch {
        return {
          status: "disconnected",
          smartState: "DISCONNECTED",
          selectedMode: "automatic",
          activeHost: null,
          intendedHostId: null,
          activeTransport: null,
          alternativeTransportAvailable: null,
          activeEndpointDisplay: null,
          summary: null,
          discoveredHosts: [],
          rememberedHosts: [],
          isDiscovering: false,
          lastError: null,
          lastErrorCode: null,
          failureCategory: "none",
          reconnectAttempt: 0,
          connectionGeneration: this.smartManager.getConnectionGeneration(),
          handoverSignal: null,
          enrollment: { status: "idle" }
        };
      }
    }
  }
  async connectToRememberedHost(hostId, overrideAddress, overridePort, explicitMode) {
    await this.smartManager.connect(hostId, {
      overrideAddress,
      overridePort,
      oneShotExplicitTransport: explicitMode,
      preserveActiveForHandover: Boolean(
        this.activeHost && this.activeHost.hostId === hostId.toLowerCase()
      )
    });
    return this.getSnapshot();
  }
  inspectRemoteDescriptorEligibilityInternal(host) {
    if (!host.remoteEndpoint) {
      const hasRemToken = Boolean(
        host.remoteCredentialRef && this.secrets.getSecret(host.remoteCredentialRef)
      );
      if (!hasRemToken) {
        return {
          eligible: false,
          availability: "permission_not_granted",
          errorCode: "REMOTE_ACCESS_NOT_GRANTED",
          category: "authorization",
          message: "Thi\u1EBFt b\u1ECB n\xE0y ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5p quy\u1EC1n Truy c\u1EADp t\u1EEB xa (Remote HTTPS) ho\u1EB7c ch\u01B0a \u0111\u1ED3ng b\u1ED9 Remote token."
        };
      }
      return {
        eligible: false,
        availability: "unavailable",
        errorCode: "REMOTE_ENDPOINT_NOT_CONFIGURED",
        category: "authorization",
        message: 'Ch\u01B0a c\xF3 th\xF4ng tin Remote HTTPS Endpoint \u0111\u01B0\u1EE3c x\xE1c minh cho Host n\xE0y. H\xE3y k\u1EBFt n\u1ED1i m\u1EA1ng LAN t\u1EA1i nh\xE0 v\xE0 b\u1EA5m "\u0110\u1ED3ng b\u1ED9 Remote" tr\u01B0\u1EDBc khi \u0111i xa.'
      };
    }
    const shapeCheck = validateRemoteEndpointDescriptorShape(host.remoteEndpoint, {
      allowExpired: false
    });
    if (!shapeCheck.ok) {
      if (shapeCheck.code === "DESCRIPTOR_EXPIRED") {
        return {
          eligible: false,
          availability: "descriptor_expired",
          errorCode: "REMOTE_ENDPOINT_EXPIRED",
          category: "authorization",
          message: shapeCheck.message
        };
      }
      this.recordSecurityEvent("identity_mismatch", "blocked", shapeCheck.message);
      return {
        eligible: false,
        availability: "security_blocked",
        errorCode: "HOST_IDENTITY_MISMATCH",
        category: "security",
        message: shapeCheck.message
      };
    }
    const verifiedDesc = verifyRemoteEndpointDescriptor(
      host.remoteEndpoint,
      host.hostId,
      host.pinnedFingerprint
    );
    if (!verifiedDesc.ok) {
      if (verifiedDesc.code === "DESCRIPTOR_EXPIRED") {
        return {
          eligible: false,
          availability: "descriptor_expired",
          errorCode: "REMOTE_ENDPOINT_EXPIRED",
          category: "authorization",
          message: verifiedDesc.message
        };
      }
      this.recordSecurityEvent("identity_mismatch", "blocked", verifiedDesc.message);
      return {
        eligible: false,
        availability: "security_blocked",
        errorCode: "HOST_IDENTITY_MISMATCH",
        category: "security",
        message: verifiedDesc.message
      };
    }
    return {
      eligible: true,
      availability: "eligible"
    };
  }
  async prepareLanTransportInternal(remembered, signal, overrideEndpoint) {
    const startedMs = Date.now();
    const address = (overrideEndpoint?.address ?? remembered.lastAddress).trim();
    const port = overrideEndpoint?.port ?? remembered.port;
    if (!isValidLanOrLoopbackTarget(address, port)) {
      return {
        ok: false,
        errorCode: "CONNECTION_FAILED",
        category: "security",
        message: "\u0110\u1ECBa ch\u1EC9 ho\u1EB7c c\u1ED5ng k\u1EBFt n\u1ED1i LAN c\u1EE7a Host kh\xF4ng n\u1EB1m trong d\u1EA3i m\u1EA1ng n\u1ED9i b\u1ED9 h\u1EE3p l\u1EC7.",
        latencyMs: Date.now() - startedMs
      };
    }
    const token = this.secrets.getSecret(remembered.credentialRef);
    if (!token) {
      this.recordSecurityEvent(
        "auth_failed",
        "blocked",
        `Thi\u1EBFu ho\u1EB7c kh\xF4ng gi\u1EA3i m\xE3 \u0111\u01B0\u1EE3c credential cho Host "${remembered.displayName}".`
      );
      return {
        ok: false,
        errorCode: "AUTH_FAILED",
        category: "authorization",
        message: "Kh\xF4ng t\xECm th\u1EA5y th\xF4ng tin x\xE1c th\u1EF1c \u0111\xE3 m\xE3 h\xF3a cho Host n\xE0y. H\xE3y gh\xE9p n\u1ED1i l\u1EA1i.",
        latencyMs: Date.now() - startedMs
      };
    }
    try {
      const caps = await this.pinnedJsonRequest({
        hostId: remembered.hostId,
        address,
        port,
        pinnedFingerprint: remembered.pinnedFingerprint,
        method: "GET",
        apiPath: "/capabilities",
        signal
      });
      if (caps.hostId.toLowerCase() !== remembered.hostId.toLowerCase()) {
        this.destroyScopedAgents({ hostId: remembered.hostId, transport: "lan-direct" });
        this.recordSecurityEvent(
          "identity_mismatch",
          "blocked",
          `Host ID t\u1EA1i ${address}:${port} kh\xF4ng kh\u1EDBp v\u1EDBi Host \u0111\xE3 l\u01B0u.`
        );
        return {
          ok: false,
          errorCode: "HOST_IDENTITY_MISMATCH",
          category: "security",
          message: "Host ID t\u1EA1i \u0111\u1ECBa ch\u1EC9 n\xE0y kh\xF4ng kh\u1EDBp v\u1EDBi Host \u0111\xE3 l\u01B0u.",
          latencyMs: Date.now() - startedMs
        };
      }
      const summary = await this.pinnedJsonRequest({
        hostId: remembered.hostId,
        address,
        port,
        pinnedFingerprint: remembered.pinnedFingerprint,
        method: "GET",
        apiPath: "/library/summary",
        bearerToken: token,
        signal
      });
      this.connectRepo.touchRememberedHostEndpoint(remembered.hostId, address, port);
      const updatedHost = this.connectRepo.findRememberedHost(remembered.hostId) ?? remembered;
      return {
        ok: true,
        session: {
          host: updatedHost,
          transport: "lan-direct",
          token,
          summary,
          remoteDescriptor: null,
          verifiedAddress: address,
          verifiedPort: port,
          latencyMs: Date.now() - startedMs
        }
      };
    } catch (err) {
      this.destroyScopedAgents({ hostId: remembered.hostId, transport: "lan-direct" });
      const code = mapNetworkErrorCode(err);
      const msg = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        errorCode: code,
        category: classifyConnectFailure(code, msg),
        message: msg,
        latencyMs: Date.now() - startedMs
      };
    }
  }
  async prepareRemoteTransportInternal(remembered, signal) {
    const startedMs = Date.now();
    if (!remembered.remoteEndpoint) {
      return {
        ok: false,
        errorCode: "REMOTE_ENDPOINT_NOT_CONFIGURED",
        category: "authorization",
        message: 'Ch\u01B0a c\xF3 th\xF4ng tin Remote HTTPS Endpoint \u0111\u01B0\u1EE3c x\xE1c minh cho Host n\xE0y. H\xE3y k\u1EBFt n\u1ED1i m\u1EA1ng LAN t\u1EA1i nh\xE0 v\xE0 b\u1EA5m "\u0110\u1ED3ng b\u1ED9 Remote" tr\u01B0\u1EDBc khi \u0111i xa.',
        latencyMs: Date.now() - startedMs
      };
    }
    const verifiedDesc = verifyRemoteEndpointDescriptor(
      remembered.remoteEndpoint,
      remembered.hostId,
      remembered.pinnedFingerprint
    );
    if (!verifiedDesc.ok) {
      const isExpired = verifiedDesc.code === "DESCRIPTOR_EXPIRED";
      if (!isExpired) {
        this.recordSecurityEvent("identity_mismatch", "blocked", verifiedDesc.message);
      }
      return {
        ok: false,
        errorCode: isExpired ? "REMOTE_ENDPOINT_EXPIRED" : "HOST_IDENTITY_MISMATCH",
        category: isExpired ? "authorization" : "security",
        message: verifiedDesc.message,
        latencyMs: Date.now() - startedMs
      };
    }
    const remoteToken = remembered.remoteCredentialRef ? this.secrets.getSecret(remembered.remoteCredentialRef) : null;
    if (!remoteToken || !remoteToken.startsWith(`${CONNECT_REMOTE_TOKEN_PREFIX}${remembered.deviceId}.`)) {
      return {
        ok: false,
        errorCode: "REMOTE_ACCESS_NOT_GRANTED",
        category: "authorization",
        message: "Thi\u1EBFt b\u1ECB n\xE0y ch\u01B0a \u0111\u01B0\u1EE3c c\u1EA5p quy\u1EC1n Truy c\u1EADp t\u1EEB xa (Remote HTTPS) ho\u1EB7c ch\u01B0a \u0111\u1ED3ng b\u1ED9 Remote token t\u1EEB Host.",
        latencyMs: Date.now() - startedMs
      };
    }
    try {
      const descriptor = verifiedDesc.descriptor;
      const originInfo = validateRemoteHttpsOrigin(descriptor.publicOrigin, descriptor.providerId);
      if (!originInfo.ok) {
        return {
          ok: false,
          errorCode: "HOST_IDENTITY_MISMATCH",
          category: "security",
          message: originInfo.message,
          latencyMs: Date.now() - startedMs
        };
      }
      const clientNonce = import_node_crypto3.default.randomBytes(24).toString("base64url");
      const rawProof = await this.publicHttpsJsonRequest({
        descriptor,
        method: "POST",
        apiPath: "/remote/verify-host",
        body: {
          protocolVersion: 1,
          clientNonce,
          expectedHostId: remembered.hostId,
          expectedOrigin: descriptor.publicOrigin,
          expectedGeneration: descriptor.endpointGeneration
        },
        signal
      });
      const proofCheck = verifyRemoteHostIdentityProof(rawProof, {
        hostId: remembered.hostId,
        publicOrigin: descriptor.publicOrigin,
        apiBasePath: descriptor.apiBasePath,
        minGeneration: descriptor.endpointGeneration,
        clientNonce,
        pinnedFingerprintSha256: remembered.pinnedFingerprint
      });
      if (!proofCheck.ok) {
        this.destroyScopedAgents({ hostId: remembered.hostId, transport: "remote-https" });
        this.recordSecurityEvent("identity_mismatch", "blocked", proofCheck.message);
        return {
          ok: false,
          errorCode: "HOST_IDENTITY_MISMATCH",
          category: "security",
          message: proofCheck.message,
          latencyMs: Date.now() - startedMs
        };
      }
      const summary = await this.publicHttpsJsonRequest({
        descriptor,
        method: "GET",
        apiPath: "/library/summary",
        bearerToken: remoteToken,
        signal
      });
      this.connectRepo.touchRememberedHostRemoteConnected(remembered.hostId);
      const updatedHost = this.connectRepo.findRememberedHost(remembered.hostId) ?? remembered;
      return {
        ok: true,
        session: {
          host: updatedHost,
          transport: "remote-https",
          token: remoteToken,
          summary,
          remoteDescriptor: descriptor,
          verifiedAddress: originInfo.hostname,
          verifiedPort: originInfo.port,
          latencyMs: Date.now() - startedMs
        }
      };
    } catch (err) {
      this.destroyScopedAgents({ hostId: remembered.hostId, transport: "remote-https" });
      const rawSysCode = err?.code ?? "";
      const isTlsSecurityFailure = rawSysCode === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" || rawSysCode === "DEPTH_ZERO_SELF_SIGNED_CERT" || rawSysCode === "SELF_SIGNED_CERT_IN_CHAIN" || rawSysCode === "CERT_HAS_EXPIRED" || rawSysCode === "ERR_TLS_CERT_ALTNAME_INVALID";
      const code = mapNetworkErrorCode(err);
      const msg = err instanceof Error ? err.message : String(err);
      if (isTlsSecurityFailure) {
        this.recordSecurityEvent("identity_mismatch", "blocked", `Public TLS verification failed: ${msg}`);
      }
      return {
        ok: false,
        errorCode: code,
        category: isTlsSecurityFailure ? "security" : classifyConnectFailure(code, msg),
        message: msg,
        latencyMs: Date.now() - startedMs
      };
    }
  }
  async probeSessionHealthInternal(session, signal) {
    try {
      if (session.transport === "remote-https" && session.remoteDescriptor) {
        await this.publicHttpsJsonRequest({
          descriptor: session.remoteDescriptor,
          method: "GET",
          apiPath: "/library/summary",
          bearerToken: session.token,
          signal
        });
      } else {
        await this.pinnedJsonRequest({
          hostId: session.host.hostId,
          address: session.verifiedAddress,
          port: session.verifiedPort,
          pinnedFingerprint: session.host.pinnedFingerprint,
          method: "GET",
          apiPath: "/library/summary",
          bearerToken: session.token,
          signal
        });
      }
      return { ok: true };
    } catch (err) {
      this.destroyScopedAgents({ hostId: session.host.hostId, transport: session.transport });
      const code = mapNetworkErrorCode(err);
      const msg = err instanceof Error ? err.message : String(err);
      const cat = classifyConnectFailure(code, msg);
      return {
        ok: false,
        errorCode: code,
        category: cat === "none" ? "recoverable_network" : cat,
        message: msg
      };
    }
  }
  commitPreparedSessionInternal(session, meta) {
    const prevHostId = this.activeHost?.hostId ?? null;
    if (prevHostId && prevHostId !== session.host.hostId) {
      this.destroyScopedAgents({ hostId: prevHostId });
    }
    if (meta.isHandover && meta.fromTransport && meta.fromTransport !== session.transport) {
      if (meta.strategy === "make-before-break") {
        const oldHostId = session.host.hostId;
        const oldTransport = meta.fromTransport;
        const drainTimer = setTimeout(() => {
          if (this.activeTransport !== oldTransport) {
            this.destroyScopedAgents({ hostId: oldHostId, transport: oldTransport });
          }
        }, 650);
        drainTimer.unref?.();
      } else {
        this.destroyScopedAgents({ hostId: session.host.hostId, transport: meta.fromTransport });
      }
    }
    const cancelled = this.resetStreamingSessionCaches({
      preserveValidHostCache: meta.isHandover,
      gracefulDrainMs: meta.isHandover && meta.strategy === "make-before-break" ? 600 : 0
    });
    this.activeHost = session.host;
    this.activeTransport = session.transport;
    this.activeRemoteDescriptor = session.remoteDescriptor;
    this.activeToken = session.token;
    this.activeSummary = session.summary;
    this.status = "connected";
    this.lastError = null;
    this.lastErrorCode = null;
    this.reconnectAttempt = 0;
    if (session.transport === "lan-direct" && session.host.remoteEndpoint) {
      const expMs = Date.parse(session.host.remoteEndpoint.expiresAt);
      const needsRefresh = !Number.isFinite(expMs) || expMs - Date.now() < 7 * 864e5;
      if (needsRefresh) {
        void this.backgroundWork.run(async () => {
          await this.syncRemoteAccessOverLan(session.host.hostId, { silent: true });
          if (this.activeHost?.hostId === session.host.hostId) {
            this.activeHost = this.connectRepo.findRememberedHost(session.host.hostId) ?? this.activeHost;
            this.emitSnapshot();
          }
        }).catch(() => {
        });
      }
    }
    return { streamsCancelled: cancelled };
  }
  clearActiveSessionInternal(reason) {
    const isTransientReconnect = reason.smartState === "RECONNECTING" || reason.smartState === "HANDOVER_PENDING" || reason.smartState === "HANDOVER_IN_PROGRESS" || reason.smartState === "CHECKING_NETWORK";
    const cancelled = this.resetStreamingSessionCaches({
      preserveValidHostCache: isTransientReconnect
    });
    this.destroyScopedAgents();
    this.activeToken = null;
    this.activeTransport = null;
    this.activeRemoteDescriptor = null;
    if (reason.smartState === "DISCONNECTED") {
      this.status = "disconnected";
      this.activeHost = null;
      this.activeSummary = null;
      this.lastError = null;
      this.lastErrorCode = null;
      this.reconnectAttempt = 0;
    } else if (isTransientReconnect) {
      this.status = reason.smartState === "CHECKING_NETWORK" ? "connecting" : "reconnecting";
      this.lastErrorCode = reason.errorCode;
      this.lastError = reason.message;
      this.reconnectAttempt = this.smartManager.getRetryCount();
    } else {
      this.status = "error";
      this.lastErrorCode = reason.errorCode;
      this.lastError = reason.message;
      this.reconnectAttempt = this.smartManager.getRetryCount();
      if (reason.category === "security" || reason.category === "authorization") {
        this.activeHost = null;
        this.activeSummary = null;
      }
    }
    return { streamsCancelled: cancelled };
  }
  async disconnect() {
    this.activeEnrollmentAbort?.abort();
    const host = this.activeHost;
    const token = this.activeToken;
    const prevTransport = this.activeTransport;
    const prevRemoteDesc = this.activeRemoteDescriptor;
    this.smartManager.disconnect("User disconnected");
    this.status = "disconnected";
    this.resetStreamingSessionCaches();
    this.activeHost = null;
    this.activeTransport = null;
    this.activeRemoteDescriptor = null;
    this.activeToken = null;
    this.activeSummary = null;
    this.lastError = null;
    this.lastErrorCode = null;
    this.reconnectAttempt = 0;
    this.emitSnapshot();
    if (host && token) {
      if (prevTransport === "remote-https" && prevRemoteDesc) {
        await this.publicHttpsJsonRequest({
          descriptor: prevRemoteDesc,
          method: "POST",
          apiPath: "/auth/disconnect",
          bearerToken: token,
          body: {},
          poolSockets: false
        }).catch(() => {
        });
      } else {
        await this.pinnedJsonRequest({
          address: host.lastAddress,
          port: host.port,
          pinnedFingerprint: host.pinnedFingerprint,
          method: "POST",
          apiPath: "/auth/disconnect",
          bearerToken: token,
          body: {}
        }).catch(() => {
        });
      }
    }
    this.destroyScopedAgents();
    return this.getSnapshot();
  }
  beginShutdown() {
    if (this.shuttingDown) return;
    this.shuttingDown = true;
    this.clearPreparedMedia();
    this.clearManagedBuffer();
    this.backgroundWork.close();
    this.activeEnrollmentAbort?.abort();
    this.abortActiveUpstreamStreams();
    this.smartManager.shutdown();
  }
  async shutdown() {
    this.beginShutdown();
    await this.disconnect().catch(() => {
    });
    await this.backgroundWork.drain();
    this.destroyScopedAgents();
  }
  handleSystemSuspend() {
    this.clearPreparedMedia();
    this.clearManagedBuffer();
    this.abortActiveUpstreamStreams();
    this.destroyScopedAgents();
    this.smartManager.handleSystemSuspend();
  }
  handleSystemResume() {
    this.smartManager.handleSystemResume();
  }
  async removeRememberedHost(hostId) {
    if (this.activeHost?.hostId === hostId) {
      await this.disconnect();
    }
    const removed = this.connectRepo.removeRememberedHost(hostId);
    if (removed) {
      await this.secrets.deleteSecret(removed.credentialRef);
      if (removed.remoteCredentialRef) {
        await this.secrets.deleteSecret(removed.remoteCredentialRef);
      }
    }
    this.emitSnapshot();
    return this.getSnapshot();
  }
  /**
   * Rotates the Bearer credential with the currently connected Host (LAN `POST /auth/rotate-token`
   * or Remote HTTPS `POST /auth/rotate-remote-token`) and atomically updates encrypted storage.
   */
  async rotateActiveHostCredential() {
    if (!this.activeHost || !this.activeToken || this.status !== "connected") {
      throw new ConnectClientRequestError(
        "CONNECTION_FAILED",
        "C\u1EA7n \u0111ang k\u1EBFt n\u1ED1i v\u1EDBi m\xE1y Host \u0111\u1EC3 xoay v\xF2ng (rotate) token x\xE1c th\u1EF1c."
      );
    }
    if (this.rotatingCredential) {
      throw new ConnectClientRequestError(
        "CONNECTION_FAILED",
        "\u0110ang th\u1EF1c hi\u1EC7n xoay v\xF2ng token cho Host hi\u1EC7n t\u1EA1i."
      );
    }
    this.rotatingCredential = true;
    try {
      const host = this.activeHost;
      if (this.activeTransport === "remote-https" && this.activeRemoteDescriptor) {
        const rotated = await this.publicHttpsJsonRequest({
          descriptor: this.activeRemoteDescriptor,
          method: "POST",
          apiPath: "/auth/rotate-remote-token",
          bearerToken: this.activeToken,
          body: {}
        });
        if (typeof rotated.remoteToken !== "string" || !rotated.remoteToken.startsWith(`${CONNECT_REMOTE_TOKEN_PREFIX}${host.deviceId}.`)) {
          throw new ConnectClientRequestError(
            "AUTH_FAILED",
            "Host tr\u1EA3 v\u1EC1 Remote token m\u1EDBi kh\xF4ng h\u1EE3p l\u1EC7."
          );
        }
        const remRef = host.remoteCredentialRef ?? `client.host.${host.hostId}.remoteToken`;
        await this.secrets.setSecret(remRef, rotated.remoteToken);
        this.clearPreparedMedia();
        this.clearManagedBuffer();
        this.activeToken = rotated.remoteToken;
        this.destroyScopedAgents({ hostId: host.hostId, transport: "remote-https" });
      } else {
        const rotated = await this.pinnedJsonRequest({
          hostId: host.hostId,
          address: host.lastAddress,
          port: host.port,
          pinnedFingerprint: host.pinnedFingerprint,
          method: "POST",
          apiPath: "/auth/rotate-token",
          bearerToken: this.activeToken,
          body: {}
        });
        if (typeof rotated.deviceToken !== "string" || !rotated.deviceToken.startsWith(`${host.deviceId}.`)) {
          throw new ConnectClientRequestError(
            "AUTH_FAILED",
            "Host tr\u1EA3 v\u1EC1 token m\u1EDBi kh\xF4ng h\u1EE3p l\u1EC7 trong qu\xE1 tr\xECnh xoay v\xF2ng credential."
          );
        }
        await this.secrets.setSecret(host.credentialRef, rotated.deviceToken);
        this.clearPreparedMedia();
        this.clearManagedBuffer();
        this.activeToken = rotated.deviceToken;
        this.destroyScopedAgents({ hostId: host.hostId, transport: "lan-direct" });
      }
      this.recordSecurityEvent(
        "credential_rotated",
        "success",
        `\u0110\xE3 xoay v\xF2ng token x\xE1c th\u1EF1c an to\xE0n v\u1EDBi Host "${host.displayName}".`,
        200
      );
      this.emitSnapshot();
      return this.getSnapshot();
    } catch (err) {
      if (this.activeHost) {
        this.destroyScopedAgents({ hostId: this.activeHost.hostId });
      }
      const code = mapNetworkErrorCode(err);
      this.lastErrorCode = code;
      this.lastError = err instanceof Error ? err.message : String(err);
      if (code === "ACCESS_REVOKED" || code === "AUTH_FAILED" || code === "REMOTE_ACCESS_NOT_GRANTED") {
        this.resetStreamingSessionCaches();
        this.status = "error";
        this.activeToken = null;
        this.activeTransport = null;
        this.activeRemoteDescriptor = null;
        this.activeHost = null;
      }
      this.recordSecurityEvent("auth_failed", "error", this.lastError);
      this.emitSnapshot();
      throw err;
    } finally {
      this.rotatingCredential = false;
    }
  }
  async listRemoteTracks(options) {
    const params = new URLSearchParams({
      offset: String(clampConnectPageOffset(options?.offset)),
      limit: String(clampConnectPageLimit(options?.limit))
    });
    if (options?.query) params.set("q", options.query.slice(0, 120));
    if (options?.albumKey) params.set("albumKey", options.albumKey.slice(0, 48));
    if (options?.artist) params.set("artist", options.artist.slice(0, 120));
    if (options?.sort) params.set("sort", options.sort);
    if (options?.descending) params.set("desc", "1");
    const hostId = this.activeHost?.hostId;
    const page = await this.requestActiveHostWithRecovery(
      `/library/tracks?${params.toString()}`,
      options?.expectedHostId
    );
    if (hostId && this.activeHost?.hostId === hostId) {
      for (const dto of page.items) {
        this.cacheRemoteTrackDto(hostId, dto);
      }
    }
    return page;
  }
  async listRemoteAlbums(options) {
    const params = new URLSearchParams({
      offset: String(clampConnectPageOffset(options?.offset)),
      limit: String(clampConnectPageLimit(options?.limit))
    });
    if (options?.query) params.set("q", options.query.slice(0, 120));
    return this.requestActiveHostWithRecovery(
      `/library/albums?${params.toString()}`,
      options?.expectedHostId
    );
  }
  async listRemoteArtists(options) {
    const params = new URLSearchParams({
      offset: String(clampConnectPageOffset(options?.offset)),
      limit: String(clampConnectPageLimit(options?.limit))
    });
    if (options?.query) params.set("q", options.query.slice(0, 120));
    return this.requestActiveHostWithRecovery(
      `/library/artists?${params.toString()}`,
      options?.expectedHostId
    );
  }
  async getRemoteLyrics(hostId, trackId) {
    const cleanHostId = hostId.toLowerCase();
    const cleanTrackId = trackId.toLowerCase();
    if (!this.activeHost || this.activeHost.hostId !== cleanHostId) {
      return {
        trackId,
        source: "none",
        format: "none",
        rawContent: "",
        timedLines: [],
        plainLines: [],
        hasCustomLyrics: false,
        sidecarPath: null
      };
    }
    const cacheKey = `${cleanHostId}::${cleanTrackId}`;
    const currentRev = this.remoteTrackMetaCache.get(cacheKey)?.sourceRevision ?? null;
    const cached = this.remoteLyricsCache.get(cacheKey);
    if (cached && cached.sourceRevision === currentRev) {
      this.remoteLyricsCache.delete(cacheKey);
      this.remoteLyricsCache.set(cacheKey, cached);
      return cached.lyrics;
    }
    const pending = this.inflightLyrics.get(cacheKey);
    if (pending) {
      return pending;
    }
    const work = this.requestActiveHostWithRecovery(
      `/library/tracks/${cleanTrackId}/lyrics`
    ).then((lyrics) => {
      if (this.activeHost?.hostId === cleanHostId) {
        if (this.remoteLyricsCache.has(cacheKey)) {
          this.remoteLyricsCache.delete(cacheKey);
        }
        while (this.remoteLyricsCache.size >= MAX_CLIENT_LYRICS_CACHE) {
          const oldest = this.remoteLyricsCache.keys().next().value;
          if (oldest === void 0) break;
          this.remoteLyricsCache.delete(oldest);
        }
        const latestRev = this.remoteTrackMetaCache.get(cacheKey)?.sourceRevision ?? currentRev;
        this.remoteLyricsCache.set(cacheKey, {
          sourceRevision: latestRev,
          lyrics
        });
      }
      return lyrics;
    }).finally(() => {
      this.inflightLyrics.delete(cacheKey);
    });
    this.inflightLyrics.set(cacheKey, work);
    return work;
  }
  clearPreparedMedia() {
    this.mediaSessionAbort.abort();
    this.mediaSessionAbort = new AbortController();
    this.discardPreparedTrack();
    this.inflightArtwork.clear();
    this.inflightAlacValidation.clear();
  }
  drainArtworkQueue() {
    const limit = this.foregroundStartups ? 1 : MAX_CONCURRENT_ARTWORK_REQUESTS;
    for (const grant of this.artworkWaiters) {
      if (this.artworkInflight >= limit) break;
      grant();
    }
  }
  acquireArtworkSlot(signal) {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        this.artworkWaiters.delete(grant);
        reject(signal.reason);
      };
      const grant = () => {
        this.artworkWaiters.delete(grant);
        signal.removeEventListener("abort", onAbort);
        this.artworkInflight++;
        let released = false;
        resolve(() => {
          if (released) return;
          released = true;
          this.artworkInflight--;
          this.drainArtworkQueue();
        });
      };
      signal.addEventListener("abort", onAbort, { once: true });
      this.artworkWaiters.add(grant);
      this.drainArtworkQueue();
    });
  }
  artworkScope(host, token, trackId, size) {
    const revision = this.remoteTrackMetaCache.get(host.hostId + "::" + trackId)?.sourceRevision ?? this.activeSummary?.updatedAt ?? "unrev";
    const tokenScope = import_node_crypto3.default.createHash("sha256").update(token).digest("hex");
    return [host.hostId, this.activeTransport, tokenScope, trackId, size, revision].join("::");
  }
  async getRemoteTrackMeta(host, token, trackId, signal, warmup = false) {
    if (signal?.aborted) return null;
    const cleanTrackId = trackId.toLowerCase();
    const cacheKey = `${host.hostId}::${cleanTrackId}`;
    const cached = this.remoteTrackMetaCache.get(cacheKey);
    if (warmup && !cached && this.remoteTrackMetaCache.size >= MAX_TRACK_META_CACHE) return null;
    if (cached) return cached;
    const generation = this.smartManager.getConnectionGeneration();
    const existing = this.inflightTrackMeta.get(cacheKey);
    if (existing?.generation === generation && !existing.signal?.aborted) {
      const result = await existing.work;
      if (result || !existing.signal?.aborted || signal?.aborted || generation !== this.smartManager.getConnectionGeneration()) return result;
      return this.getRemoteTrackMeta(host, token, trackId, signal, warmup);
    }
    const work = (async () => {
      const release = warmup ? this.remoteBuffer.reserveTemporary(4 * WARMUP_METADATA_BYTES) : null;
      if (warmup && !release) {
        this.warmupStats.warmupMemoryCapViolations++;
        return null;
      }
      try {
        if (warmup) this.warmupStats.warmupRequests++;
        const dto = this.activeTransport === "remote-https" && this.activeRemoteDescriptor ? await this.publicHttpsJsonRequest({
          descriptor: this.activeRemoteDescriptor,
          method: "GET",
          apiPath: "/library/tracks/" + cleanTrackId,
          bearerToken: token,
          signal,
          speculative: warmup
        }) : await this.pinnedJsonRequest({
          hostId: host.hostId,
          address: host.lastAddress,
          port: host.port,
          pinnedFingerprint: host.pinnedFingerprint,
          method: "GET",
          apiPath: "/library/tracks/" + cleanTrackId,
          bearerToken: token,
          signal,
          speculative: warmup
        });
        if (signal?.aborted || generation !== this.smartManager.getConnectionGeneration() || this.activeHost?.hostId !== host.hostId || this.activeToken !== token) return null;
        if (warmup && !this.remoteTrackMetaCache.has(cacheKey) && this.remoteTrackMetaCache.size >= MAX_TRACK_META_CACHE) return null;
        this.cacheRemoteTrackDto(host.hostId, dto);
        return dto;
      } catch (error) {
        const code = mapNetworkErrorCode(error);
        if (warmup && (code === "ACCESS_REVOKED" || code === "AUTH_FAILED" || code === "REMOTE_ACCESS_NOT_GRANTED" || code === "HOST_IDENTITY_MISMATCH")) {
          this.handleTerminalConnectionError(code, "Warmup authorization or Host identity changed.");
        }
        return null;
      } finally {
        release?.();
      }
    })().finally(() => {
      if (this.inflightTrackMeta.get(cacheKey)?.work === work) {
        this.inflightTrackMeta.delete(cacheKey);
      }
    });
    this.inflightTrackMeta.set(cacheKey, { generation, signal, work });
    return work;
  }
  async openPinnedUpstreamWithRetry(params) {
    params.signal?.throwIfAborted();
    if (this.activeHost?.hostId !== params.host.hostId || this.activeToken !== params.token) {
      throw new ConnectClientRequestError("CONNECTION_FAILED", "Playback session changed before the range request.");
    }
    const reqHeaders = {
      Authorization: `Bearer ${params.token}`,
      "X-DoReMi-Correlation": params.correlationId
    };
    if (params.rangeHeader) {
      reqHeaders.Range = params.rangeHeader;
    }
    if (params.recovery) reqHeaders["X-DoReMi-Stream-Intent"] = "recovery";
    if (params.speculative) reqHeaders["X-DoReMi-Stream-Intent"] = "warmup";
    const useRemoteHttps = this.activeTransport === "remote-https" && this.activeRemoteDescriptor !== null;
    const remoteDesc = this.activeRemoteDescriptor;
    const streamAbort = new AbortController();
    this.activeStreamAborts.add(streamAbort);
    const onCallerAbort = () => streamAbort.abort();
    params.signal?.addEventListener("abort", onCallerAbort, { once: true });
    const cleanupAbortTracking = () => {
      this.activeStreamAborts.delete(streamAbort);
      params.signal?.removeEventListener("abort", onCallerAbort);
    };
    const maxRetries = params.speculative ? 0 : STREAM_TRANSIENT_RETRY_DELAYS_MS.length;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      if (streamAbort.signal.aborted || params.signal?.aborted || this.activeHost?.hostId !== params.host.hostId || this.activeToken !== params.token) {
        cleanupAbortTracking();
        throw new ConnectClientRequestError("CONNECTION_FAILED", "Playback range request was cancelled.");
      }
      let upstream;
      try {
        upstream = useRemoteHttps && remoteDesc ? await this.openVerifiedPublicHttpsRequest({
          descriptor: remoteDesc,
          method: params.method,
          apiPath: params.apiSubPath,
          headers: reqHeaders,
          signal: streamAbort.signal,
          disarmTimeoutAfterHeaders: params.disarmTimeoutAfterHeaders
        }) : await this.openPinnedHttpsRequest({
          hostId: params.host.hostId,
          address: params.host.lastAddress,
          port: params.host.port,
          pinnedFingerprint: params.host.pinnedFingerprint,
          method: params.method,
          apiPath: params.apiSubPath,
          headers: reqHeaders,
          signal: streamAbort.signal,
          disarmTimeoutAfterHeaders: params.disarmTimeoutAfterHeaders
        });
      } catch (err) {
        cleanupAbortTracking();
        throw err;
      }
      const status = upstream.statusCode ?? 502;
      if (status < 400) {
        upstream.once("close", cleanupAbortTracking);
        upstream.once("end", cleanupAbortTracking);
        upstream.once("error", cleanupAbortTracking);
        if (!params.speculative) this.smartManager.recordTransportSuccess(useRemoteHttps ? "remote-https" : "lan-direct");
        return { upstream, status, errorBodyText: null, errorApiCode: null };
      }
      let bodyText;
      try {
        bodyText = await readStreamTextLimited(upstream, 16 * 1024);
      } catch (error) {
        cleanupAbortTracking();
        throw error;
      }
      let apiCode = null;
      try {
        const parsed = bodyText ? JSON.parse(bodyText) : null;
        if (parsed && typeof parsed.code === "string") {
          apiCode = parsed.code;
        }
      } catch {
      }
      upstream.destroy();
      if (status === 401 || status === 403) {
        cleanupAbortTracking();
        this.clearManagedBuffer();
        if (apiCode === "ACCESS_REVOKED" || bodyText.includes("ACCESS_REVOKED")) {
          this.handleTerminalConnectionError(
            "ACCESS_REVOKED",
            "Quy\u1EC1n truy c\u1EADp c\u1EE7a thi\u1EBFt b\u1ECB \u0111\xE3 b\u1ECB thu h\u1ED3i tr\xEAn Host."
          );
        } else if (apiCode === "REMOTE_ACCESS_NOT_GRANTED") {
          this.handleTerminalConnectionError(
            "REMOTE_ACCESS_NOT_GRANTED",
            "Quy\u1EC1n truy c\u1EADp t\u1EEB xa (Remote HTTPS) c\u1EE7a thi\u1EBFt b\u1ECB \u0111\xE3 b\u1ECB t\u1EAFt tr\xEAn Host."
          );
        } else if (status === 401) {
          this.handleTerminalConnectionError(
            "AUTH_FAILED",
            "X\xE1c th\u1EF1c thi\u1EBFt b\u1ECB th\u1EA5t b\u1EA1i tr\xEAn Host."
          );
        }
        return { upstream, status, errorBodyText: bodyText, errorApiCode: apiCode };
      }
      const isTransientConcurrency = status === 429 && apiCode !== "CLIENT_LIMIT_REACHED" || status === 503;
      if (isTransientConcurrency && attempt < maxRetries && !streamAbort.signal.aborted) {
        try {
          await delayAbortable(STREAM_TRANSIENT_RETRY_DELAYS_MS[attempt], streamAbort.signal);
        } catch (error) {
          cleanupAbortTracking();
          throw error;
        }
        continue;
      }
      cleanupAbortTracking();
      return { upstream, status, errorBodyText: bodyText, errorApiCode: apiCode };
    }
    throw new ConnectClientRequestError("CONNECTION_FAILED", "Remote Host request retry exhausted.");
  }
  managedRangeKey(host, token, trackId) {
    if (!this.demandCacheEnabled || this.shuttingDown || this.activeHost?.hostId !== host.hostId || this.activeHost.pinnedFingerprint !== host.pinnedFingerprint || this.activeToken !== token) return null;
    const playback = this.playbackContext;
    if (playback && (playback.state === "inactive" || playback.hostId !== host.hostId || playback.trackId !== trackId)) return null;
    return [host.hostId, host.pinnedFingerprint, host.deviceId, trackId].join("::");
  }
  clearManagedBuffer() {
    this.cancelWarmup();
    for (const pending of this.pendingBodyRecoveries) pending.abort();
    this.managedReadAbort.abort();
    this.managedReadAbort = new AbortController();
    this.remoteBuffer.clear();
  }
  setPlaybackContext(context, owner) {
    if (this.shuttingDown || context.hostId !== this.activeHost?.hostId || context.connectionGeneration !== this.smartManager.getConnectionGeneration()) return;
    const previous = this.playbackContext;
    if (previous?.owner === owner && previous.connectionGeneration === context.connectionGeneration) {
      if (context.playbackGeneration < previous.playbackGeneration) return;
      if (context.state === "inactive" && previous.trackId !== context.trackId) return;
    }
    const candidateChanged = previous && (previous.nextTrackId !== context.nextTrackId || previous.queueGeneration !== context.queueGeneration || previous.owner !== owner || previous.playbackGeneration !== context.playbackGeneration || previous.trackId !== context.trackId);
    if (candidateChanged || context.state !== "active" || context.activity !== "playing" || context.remainingSeconds == null || !Number.isFinite(context.remainingSeconds) || context.remainingSeconds < 2 || context.remainingSeconds > 18 || context.intendsToPlay !== true) this.cancelWarmup();
    if (this.preparedTrack && (context.activity === "seeking" || context.activity === "stopped" || context.state === "paused" || candidateChanged && previous.trackId === context.trackId && context.activity !== "ended")) this.discardPreparedTrack();
    this.playbackContext = { ...context, owner };
    if (context.state !== "active" || previous && previous.playbackGeneration !== context.playbackGeneration) {
      for (const pending of this.pendingBodyRecoveries) pending.abort();
    }
    if (context.state === "inactive" || previous && (previous.trackId !== context.trackId || previous.hostId !== context.hostId || previous.owner !== owner)) this.clearManagedBuffer();
    this.maybeWarmNextTrack(context, owner);
  }
  cancelWarmup() {
    this.warmupAbort?.abort();
  }
  discardPreparedTrack(invalidateClaimed = false) {
    const prepared = this.preparedTrack;
    if (!prepared) return;
    this.preparedTrack = null;
    if (prepared.metadata && this.remoteTrackMetaCache.get(prepared.hostId + "::" + prepared.trackId)?.sourceRevision === prepared.revision) {
      this.remoteTrackMetaCache.delete(prepared.hostId + "::" + prepared.trackId);
    }
    if (prepared.claimed && !invalidateClaimed) return;
    if (prepared.codec === "alac") this.remoteAlac.invalidateTrack(prepared.hostId, prepared.trackId);
    if (prepared.codec === "flac") {
      invalidateFlacPlansByPrefix("remote::" + prepared.hostId + "::" + prepared.trackId + "::");
    }
  }
  maybeWarmNextTrack(context, owner) {
    const host = this.activeHost;
    const token = this.activeToken;
    const trackId = context.nextTrackId;
    const remaining = context.remainingSeconds;
    if (!host || !token || this.shuttingDown || this.status !== "connected" || this.activeTransport !== "remote-https" || this.smartManager.getSmartState() !== "CONNECTED_REMOTE" || context.state !== "active" || context.activity !== "playing" || context.intendsToPlay !== true || !trackId || trackId === context.trackId || remaining == null || !Number.isFinite(remaining) || remaining < 2 || remaining > 18 || this.foregroundStartups || this.pendingBodyRecoveries.size || this.warmupAbort) return;
    const key = [owner, context.connectionGeneration, context.playbackGeneration, context.queueGeneration, trackId].join(":");
    if (key === this.attemptedWarmup) return;
    this.attemptedWarmup = key;
    this.discardPreparedTrack();
    const abort = new AbortController();
    this.warmupAbort = abort;
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(Math.min(5e3, Math.floor((remaining - 2) * 1e3)))]);
    void this.warmTrack(host, token, trackId, signal).catch(() => {
    }).finally(() => {
      if (this.warmupAbort === abort) this.warmupAbort = null;
    });
  }
  async warmTrack(host, token, trackId, signal) {
    const metadataKey = host.hostId + "::" + trackId;
    const existing = this.remoteTrackMetaCache.get(metadataKey);
    const meta = await this.getRemoteTrackMeta(host, token, trackId, signal, true);
    signal.throwIfAborted();
    const revision = meta?.sourceRevision;
    if (!meta || !revision || !/^\d{1,16}:\d{1,16}$/.test(revision)) return;
    const prepared = {
      hostId: host.hostId,
      trackId,
      revision,
      expiresAt: Date.now() + 2e4,
      metadata: !existing || existing.flacPlanHint?.normalized !== false && meta.flacPlanHint?.normalized === false,
      codec: null
    };
    const codec = meta.codec?.toLowerCase();
    const isFlac = codec === "flac" || meta.container?.toLowerCase() === "flac";
    const healthyHint = meta.flacPlanHint?.normalized === false && meta.flacPlanHint.sourceRevision === revision;
    if (codec === "alac" || isFlac && !healthyHint) {
      const release = this.remoteBuffer.reserveTemporary(3 * WARMUP_AUDIO_BYTES);
      if (!release) this.warmupStats.warmupMemoryCapViolations++;
      if (release) {
        let remaining = WARMUP_AUDIO_BYTES;
        const fetch = async (start, end, fetchSignal) => {
          signal.throwIfAborted();
          const bytes = end - start + 1;
          if (bytes > remaining || bytes > WARMUP_RANGE_BYTES) {
            this.warmupStats.warmupMemoryCapViolations++;
            throw new Error("Warmup range budget exhausted");
          }
          remaining -= bytes;
          this.warmupStats.warmupRequests++;
          const response = await this.fetchRemoteByteRange({
            host,
            token,
            trackId,
            start,
            end,
            kind: codec === "alac" ? "alac-probe" : "flac-sanitize",
            signal: fetchSignal ? AbortSignal.any([signal, fetchSignal]) : signal,
            exactRevision: revision,
            speculative: true,
            onBytes: (bytes2) => {
              this.warmupStats.warmupBytesDownloaded += bytes2;
            },
            onRevision: (_revision, etag) => {
              if (prepared.etag && prepared.etag !== etag) throw new Error("Warmup source changed");
              prepared.etag = etag;
            }
          });
          return response;
        };
        try {
          if (codec === "alac") {
            const ready = await this.remoteAlac.warmup(metadataKey + "::" + revision, fetch, signal, () => {
              this.warmupStats.warmupMemoryCapViolations++;
            });
            if (ready) prepared.codec = "alac";
          } else if (meta.fileSizeBytes && meta.fileSizeBytes >= 42) {
            const flacKey = "remote::" + metadataKey + "::" + revision;
            const plan = await this.resolveRemoteFlacPlan(meta.fileSizeBytes, flacKey, fetch, signal, true);
            if (prepared.etag && (plan.normalized || plan.verified) && hasCachedFlacStreamPlan(flacKey)) {
              prepared.codec = "flac";
            }
          }
        } catch {
          signal.throwIfAborted();
        } finally {
          release();
        }
      }
    }
    signal.throwIfAborted();
    if (prepared.codec) prepared.metadata = true;
    if (prepared.metadata) this.preparedTrack = prepared;
  }
  validateCachedAlac(host, token, trackId, signal) {
    const key = host.hostId + "::" + trackId;
    let work = this.inflightAlacValidation.get(key);
    if (!work || work.controller.signal.aborted) {
      const validation = new SharedMediaWork(async (sharedSignal) => {
        const result = await this.openPinnedUpstreamWithRetry({
          host,
          token,
          apiSubPath: "/stream/" + trackId,
          method: "HEAD",
          signal: sharedSignal,
          correlationId: this.nextCorrelationId()
        });
        result.upstream.resume();
        return result;
      });
      this.inflightAlacValidation.set(key, validation);
      void validation.promise.finally(() => {
        if (this.inflightAlacValidation.get(key) === validation) this.inflightAlacValidation.delete(key);
      }).catch(() => {
      });
      work = validation;
    }
    return work.wait(signal);
  }
  async tryReadManagedRange(params) {
    const { host, token, trackId, rangeHeader, correlationId, signal, deliver } = params;
    const key = this.managedRangeKey(host, token, trackId);
    if (!key || signal?.aborted || !this.remoteBuffer.mayReuse(key, rangeHeader)) return { hit: null };
    const epoch = this.remoteBuffer.generation;
    const validationSignal = signal ? AbortSignal.any([signal, this.managedReadAbort.signal]) : this.managedReadAbort.signal;
    const startedAt = Date.now();
    const transport = this.activeTransport ?? void 0;
    let fresh;
    try {
      fresh = await this.openPinnedUpstreamWithRetry({
        host,
        token,
        apiSubPath: "/stream/" + trackId,
        method: "HEAD",
        rangeHeader,
        correlationId,
        signal: validationSignal
      });
    } catch (error) {
      if (mapNetworkErrorCode(error) === "HOST_IDENTITY_MISMATCH") throw error;
      return { hit: null };
    }
    fresh.upstream.resume();
    this.recordStreamTrace({
      timestamp: new Date(startedAt).toISOString(),
      correlationId,
      hostId: host.hostId,
      trackId,
      transport,
      kind: "cache-validation",
      method: "HEAD",
      rangeHeader,
      statusCode: fresh.status,
      contentType: null,
      errorCode: null,
      detail: null,
      bytesDelivered: 0,
      durationMs: Date.now() - startedAt
    });
    if (fresh.status === 401 || fresh.status === 403) return { hit: null, denied: fresh };
    if (fresh.status === 404 || fresh.status === 416) this.clearManagedBuffer();
    if (epoch !== this.remoteBuffer.generation || validationSignal.aborted || this.managedRangeKey(host, token, trackId) !== key) return { hit: null };
    const range = validateCacheableAudioRange(fresh.status, fresh.upstream.headers, rangeHeader);
    if (!range || params.expectedRevision && range.revision !== params.expectedRevision) {
      this.clearManagedBuffer();
      return { hit: null };
    }
    const body = this.remoteBuffer.read(key, range, validationSignal);
    return { hit: body ? deliver(body, fresh.upstream.headers) : null };
  }
  async fetchRemoteByteRange(params) {
    const startedAtMs = Date.now();
    const correlationId = this.nextCorrelationId();
    const rangeHeader = `bytes=${params.start}-${params.end}`;
    const opened = await this.openPinnedUpstreamWithRetry({
      host: params.host,
      token: params.token,
      apiSubPath: `/stream/${params.trackId}`,
      method: "GET",
      rangeHeader,
      correlationId,
      signal: params.signal,
      disarmTimeoutAfterHeaders: false,
      speculative: params.speculative
    });
    if (opened.status >= 400) {
      const mappedErr = classifyRemoteHttpFailure(opened.status, opened.errorApiCode);
      this.recordStreamTrace({
        timestamp: new Date(startedAtMs).toISOString(),
        correlationId,
        hostId: params.host.hostId,
        trackId: params.trackId,
        kind: params.kind,
        speculative: params.speculative,
        method: "GET",
        rangeHeader,
        statusCode: opened.status,
        contentType: null,
        errorCode: mappedErr,
        detail: opened.errorBodyText ?? `HTTP ${opened.status}`,
        bytesDelivered: 0,
        durationMs: Date.now() - startedAtMs
      });
      throw new RemoteHttpStatusError(opened.status, mappedErr, opened.errorBodyText ?? `HTTP ${opened.status}`);
    }
    const contentType = typeof opened.upstream.headers["content-type"] === "string" ? opened.upstream.headers["content-type"] : void 0;
    if (!isAudioOrMediaContentType(contentType)) {
      opened.upstream.destroy();
      this.recordStreamTrace({
        timestamp: new Date(startedAtMs).toISOString(),
        correlationId,
        hostId: params.host.hostId,
        trackId: params.trackId,
        kind: params.kind,
        speculative: params.speculative,
        method: "GET",
        rangeHeader,
        statusCode: opened.status,
        contentType: contentType ?? null,
        errorCode: "ERR_REMOTE_RESPONSE_INVALID",
        detail: `Unexpected non-audio Content-Type: ${contentType ?? "missing"}`,
        bytesDelivered: 0,
        durationMs: Date.now() - startedAtMs
      });
      throw new RemoteHttpStatusError(
        502,
        "ERR_REMOTE_RESPONSE_INVALID",
        `Unexpected remote Content-Type: ${contentType ?? "missing"}`
      );
    }
    const totalFromRange = parseTotalSizeFromContentRange(
      typeof opened.upstream.headers["content-range"] === "string" ? opened.upstream.headers["content-range"] : void 0
    );
    const totalFromLength = opened.status === 200 && typeof opened.upstream.headers["content-length"] === "string" ? Number(opened.upstream.headers["content-length"]) : null;
    const span = describeDirectAudioSpan(opened.status, opened.upstream.headers);
    const exact = span && opened.status === 206 && span.start === params.start && span.end === Math.min(span.total - 1, params.end);
    const requireExact = Boolean(params.exactRevision || params.onRevision || params.speculative);
    if (requireExact && (!exact || params.exactRevision && span.revision !== params.exactRevision)) {
      opened.upstream.destroy();
      throw new RemoteHttpStatusError(502, "ERR_REMOTE_RESPONSE_INVALID", "Remote probe response revision or range did not match.");
    }
    try {
      if (exact) params.onRevision?.(span.revision, span.etag);
    } catch (error) {
      opened.upstream.destroy();
      throw error;
    }
    const buffer = await readUpstreamBinary(opened.upstream, params.signal, params.end - params.start + 1, params.onBytes);
    if (exact && buffer.length !== span.end - span.start + 1) {
      throw new RemoteHttpStatusError(502, "ERR_REMOTE_RESPONSE_INVALID", "Remote range response body length did not match.");
    }
    this.recordStreamTrace({
      timestamp: new Date(startedAtMs).toISOString(),
      correlationId,
      hostId: params.host.hostId,
      trackId: params.trackId,
      kind: params.kind,
      speculative: params.speculative,
      method: "GET",
      rangeHeader,
      statusCode: opened.status,
      contentType: contentType ?? null,
      errorCode: null,
      detail: null,
      bytesDelivered: buffer.length,
      durationMs: Date.now() - startedAtMs
    });
    return {
      status: opened.status,
      totalSize: totalFromRange ?? (totalFromLength !== null && Number.isSafeInteger(totalFromLength) ? totalFromLength : null),
      buffer,
      revision: exact ? span.revision : void 0,
      etag: exact ? span.etag : void 0
    };
  }
  /**
   * Restricted internal media source adapter for `lossless-media://remote-track/<hostId>/<trackId>`.
   * Never proxies arbitrary URLs; requires an actively connected, TLS-pinned Host matching `hostId`.
   */
  async resolveRemoteTrackMediaResponse(request) {
    const originHeader = request.headers.get("origin");
    if (!isAllowedMediaCorsOrigin(originHeader)) {
      return new Response("Forbidden: Disallowed CORS origin.", { status: 403 });
    }
    const corsHeaders = buildMediaCorsHeaders(originHeader);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
    }
    const parsed = parseRemoteTrackMediaUrl(request.url);
    if (!parsed) {
      return new Response("Forbidden: Invalid remote track URL.", {
        status: 403,
        headers: corsHeaders
      });
    }
    const host = this.activeHost;
    const token = this.activeToken;
    if (!host || !token || host.hostId !== parsed.hostId) {
      return new Response("Forbidden: Target remote Host is not connected.", {
        status: 403,
        headers: corsHeaders
      });
    }
    this.foregroundStartups++;
    this.cancelWarmup();
    const startupSignal = AbortSignal.any([request.signal, this.mediaSessionAbort.signal]);
    let released = false;
    const started = () => {
      if (released) return;
      released = true;
      startupSignal.removeEventListener("abort", started);
      this.foregroundStartups--;
      this.drainArtworkQueue();
    };
    if (startupSignal.aborted) started();
    else startupSignal.addEventListener("abort", started, { once: true });
    try {
      const response = await this.resolveRemoteAudio(request, host, token, parsed.trackId, corsHeaders);
      if (!response.body || !response.ok) {
        started();
        return response;
      }
      return observeAudioStartup(response, started);
    } catch (error) {
      started();
      throw error;
    }
  }
  async resolveRemoteAudio(request, host, token, trackId, corsHeaders) {
    const generation = this.smartManager.getConnectionGeneration();
    const mediaSignal = AbortSignal.any([request.signal, this.mediaSessionAbort.signal]);
    const meta = await this.getRemoteTrackMeta(host, token, trackId, request.signal);
    if (request.signal.aborted || generation !== this.smartManager.getConnectionGeneration() || this.activeHost?.hostId !== host.hostId || this.activeToken !== token) {
      return new Response(null, { status: 499, headers: corsHeaders });
    }
    const containerLower = meta?.container?.toLowerCase() ?? "";
    const codecLower = meta?.codec?.toLowerCase() ?? "";
    const mayBeAlacOrMp4 = codecLower === "alac" || containerLower === "m4a" || containerLower === "mp4";
    if (mayBeAlacOrMp4) {
      const correlationId = this.nextCorrelationId();
      const startedAtMs = Date.now();
      try {
        const metadataKey = host.hostId + "::" + trackId;
        let alacCacheKey = metadataKey + "::" + (meta?.sourceRevision ?? meta?.fileSizeBytes ?? 0);
        const prepared = this.preparedTrack;
        if (prepared?.hostId === host.hostId && prepared.trackId === trackId && prepared.expiresAt < Date.now()) {
          this.discardPreparedTrack();
        }
        const cached = this.remoteAlac.getCachedAlac(alacCacheKey);
        let live = null;
        if (cached) {
          const opened = await this.validateCachedAlac(host, token, trackId, request.signal);
          live = describeDirectAudioSpan(opened.status, opened.upstream.headers);
          const matches = live && cached.sourceIdentity && live.revision === cached.sourceIdentity.revision && live.etag === cached.sourceIdentity.etag;
          if (!matches) {
            if (this.remoteAlac.getCachedAlac(alacCacheKey) === cached) {
              this.remoteAlac.invalidateTrack(host.hostId, trackId);
              if (this.preparedTrack?.hostId === host.hostId && this.preparedTrack.trackId === trackId) {
                this.discardPreparedTrack(true);
              }
              if (!live && this.remoteTrackMetaCache.get(metadataKey) === meta) {
                this.remoteTrackMetaCache.delete(metadataKey);
              }
            }
          }
          if (opened.status >= 400) {
            return new Response(opened.errorBodyText, { status: opened.status, headers: corsHeaders });
          }
          if (request.signal.aborted || generation !== this.smartManager.getConnectionGeneration() || this.activeHost?.hostId !== host.hostId || this.activeToken !== token) {
            return new Response(null, { status: 499, headers: corsHeaders });
          }
          if (live && !matches) {
            alacCacheKey = metadataKey + "::" + live.revision;
            const currentMeta = this.remoteTrackMetaCache.get(metadataKey);
            if (meta && meta.sourceRevision !== live.revision && (!currentMeta || currentMeta === meta)) {
              this.cacheRemoteTrackDto(host.hostId, { ...meta, sourceRevision: live.revision, fileSizeBytes: live.total });
            }
          }
        }
        const rangeFetcher = (start, end, signal) => this.fetchRemoteByteRange({
          host,
          token,
          trackId,
          start,
          end,
          kind: "alac-probe",
          signal,
          exactRevision: live?.revision,
          onRevision: live ? (_revision, etag) => {
            if (etag !== live?.etag) throw new Error("Remote ALAC source ETag changed");
          } : void 0
        });
        const entry = await this.remoteAlac.resolveEntry(
          alacCacheKey,
          rangeFetcher,
          mediaSignal
        );
        if (entry.codec === "alac") {
          if (live && (entry.sourceIdentity?.revision !== live.revision || entry.sourceIdentity?.etag !== live.etag)) {
            throw new RemoteHttpStatusError(409, "ERR_REMOTE_RESPONSE_INVALID", "Remote ALAC source changed during startup.");
          }
          this.claimPreparedTrack(host.hostId, trackId, entry.sourceIdentity?.revision, request.method);
          return await this.remoteAlac.createWavMediaResponse({
            entry,
            method: request.method,
            rangeHeader: request.headers.get("range"),
            corsHeaders,
            fetcher: (start, end, sig) => this.fetchRemoteByteRange({
              host,
              token,
              trackId,
              start,
              end,
              kind: "alac-decode",
              signal: sig
            }),
            signal: mediaSignal,
            onWarmupConsumed: (bytes) => {
              this.warmupStats.warmupBytesConsumed += bytes;
            },
            onCompleted: (bytesDelivered, errorCode) => {
              const isBenignCancel = errorCode === "CANCELLED" || errorCode === "ABORTED";
              const recordedError = isBenignCancel ? null : errorCode;
              this.recordStreamTrace({
                timestamp: new Date(startedAtMs).toISOString(),
                correlationId,
                hostId: host.hostId,
                trackId,
                kind: "alac-decode",
                method: request.method,
                rangeHeader: request.headers.get("range"),
                statusCode: recordedError ? 500 : request.headers.get("range") ? 206 : 200,
                contentType: "audio/wav",
                errorCode: recordedError,
                detail: recordedError ? "Remote ALAC WAV stream terminated early" : null,
                bytesDelivered,
                durationMs: Date.now() - startedAtMs
              });
            }
          });
        }
      } catch (err) {
        if (err instanceof RemoteHttpStatusError) {
          return new Response(JSON.stringify({ code: err.errorCode, message: err.message }), {
            status: err.status,
            headers: { ...corsHeaders, "Content-Type": "application/json" }
          });
        }
        const netCode = mapNetworkErrorCode(err);
        if (netCode === "HOST_IDENTITY_MISMATCH") {
          this.handleTerminalConnectionError(netCode, "Host identity changed before media cache validation.");
        }
        this.recordStreamTrace({
          timestamp: new Date(startedAtMs).toISOString(),
          correlationId,
          hostId: host.hostId,
          trackId,
          kind: "alac-probe",
          method: request.method,
          rangeHeader: request.headers.get("range"),
          statusCode: null,
          contentType: null,
          errorCode: netCode,
          detail: err instanceof Error ? err.message : String(err),
          bytesDelivered: 0,
          durationMs: Date.now() - startedAtMs
        });
        return new Response(
          JSON.stringify({ code: netCode, message: err instanceof Error ? err.message : "Remote ALAC probe failed" }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }
    this.claimPreparedTrack(host.hostId, trackId, meta?.sourceRevision, request.method);
    const isFlac = codecLower === "flac" || containerLower === "flac";
    const hintedRevision = isFlac && meta?.sourceRevision && meta.flacPlanHint?.normalized === false && meta.flacPlanHint.sourceRevision === meta.sourceRevision ? meta.sourceRevision : null;
    if (isFlac && !hintedRevision && meta?.fileSizeBytes && meta.fileSizeBytes >= 42) {
      const flacResult = await this.tryServeNormalizedRemoteFlac({
        host,
        token,
        trackId,
        fileSizeBytes: meta.fileSizeBytes,
        sourceRevision: meta.sourceRevision ?? null,
        request,
        corsHeaders
      });
      if (flacResult) {
        return flacResult;
      }
    }
    return this.proxyPinnedHostStream({
      host,
      token,
      apiSubPath: `/stream/${trackId}`,
      trackId,
      kind: "stream",
      request,
      corsHeaders,
      flacRevision: isFlac ? this.remoteTrackMetaCache.get(host.hostId + "::" + trackId)?.sourceRevision : null
    });
  }
  claimPreparedTrack(hostId, trackId, revision, method) {
    const prepared = this.preparedTrack;
    if (!prepared || prepared.hostId !== hostId || prepared.trackId !== trackId || prepared.revision !== revision || prepared.expiresAt < Date.now()) return;
    if (method === "GET") prepared.claimed = true;
    if (prepared.metadata) {
      this.warmupStats.warmupMetadataHits++;
      prepared.metadata = false;
    }
  }
  resolveRemoteFlacPlan(fileSizeBytes, cacheKey, fetch, signal, speculative = false) {
    const probeSize = Math.min(fileSizeBytes, 32 * 1024);
    let prefix = null;
    let releaseProbe = null;
    let attempted = false;
    return resolveFlacStreamPlanFromSource(cacheKey, {
      fileSize: fileSizeBytes,
      cacheIfRoom: speculative,
      readAt: async (offset, length, sharedSignal) => {
        const end = Math.min(fileSizeBytes - 1, offset + length - 1);
        if (end < offset) return Buffer.alloc(0);
        if (offset < probeSize && !attempted) {
          attempted = true;
          if (!speculative) releaseProbe = this.remoteBuffer.reserveTemporary(3 * probeSize);
          if (speculative || releaseProbe) prefix = (await fetch(0, probeSize - 1, sharedSignal)).buffer;
        }
        if (prefix && offset < prefix.length) {
          const covered = prefix.subarray(offset, end + 1);
          if (end < prefix.length) return covered;
          const tail = await fetch(prefix.length, end, sharedSignal);
          return Buffer.concat([covered, tail.buffer]);
        }
        return (await fetch(offset, end, sharedSignal)).buffer;
      },
      release: () => {
        prefix = null;
        releaseProbe?.();
      }
    }, signal);
  }
  async tryServeNormalizedRemoteFlac(params) {
    const { host, token, trackId, fileSizeBytes, sourceRevision, request, corsHeaders } = params;
    const cacheKey = `remote::${host.hostId}::${trackId}::${sourceRevision ?? fileSizeBytes}`;
    try {
      let revision = sourceRevision ?? void 0;
      let etag;
      let changed;
      const retryAtRevision = (liveRevision) => {
        if (params.retried || !/^\d{1,16}:\d{1,16}$/.test(liveRevision)) return null;
        const size = Number(liveRevision.split(":")[0]);
        if (!Number.isSafeInteger(size) || size < 42) return null;
        const cached = this.remoteTrackMetaCache.get(host.hostId + "::" + trackId);
        if (cached && cached.sourceRevision === sourceRevision) {
          this.cacheRemoteTrackDto(host.hostId, {
            ...cached,
            fileSizeBytes: size,
            sourceRevision: liveRevision,
            flacPlanHint: void 0
          });
        }
        return this.tryServeNormalizedRemoteFlac({ ...params, fileSizeBytes: size, sourceRevision: liveRevision, retried: true });
      };
      const plan = await this.resolveRemoteFlacPlan(
        fileSizeBytes,
        cacheKey,
        (start2, end2, signal) => this.fetchRemoteByteRange({
          host,
          token,
          trackId,
          start: start2,
          end: end2,
          kind: "flac-sanitize",
          signal,
          onRevision: (observed, currentEtag) => {
            if (revision && revision !== observed) {
              changed = observed;
              throw new Error("Remote FLAC source changed during metadata preparation");
            }
            if (etag && etag !== currentEtag) throw new Error("Remote FLAC ETag changed during metadata preparation");
            revision = observed;
            etag = currentEtag;
          }
        }),
        request.signal
      );
      if (changed) return retryAtRevision(changed);
      if (!plan.normalized) {
        return null;
      }
      const rangeResult = parseByteRangeHeader(request.headers.get("range"), plan.virtualFileSize);
      if (!rangeResult.ok) {
        return new Response(null, {
          status: 416,
          headers: {
            ...corsHeaders,
            "Content-Range": `bytes */${plan.virtualFileSize}`,
            "Accept-Ranges": "bytes"
          }
        });
      }
      const { start, end, isPartial } = rangeResult;
      const contentLength = end - start + 1;
      const outHeaders = {
        ...corsHeaders,
        "Content-Type": "audio/flac",
        "Accept-Ranges": "bytes",
        "Content-Length": String(contentLength),
        "Cache-Control": "no-store",
        "X-DoReMi-Transfer-Mode": "remote-flac-normalized"
      };
      if (isPartial) {
        outHeaders["Content-Range"] = `bytes ${start}-${end}/${plan.virtualFileSize}`;
      }
      const headerLen = plan.headerBuffer.length;
      if (request.method === "HEAD" || end < headerLen) {
        const opened2 = await this.openPinnedUpstreamWithRetry({
          host,
          token,
          apiSubPath: "/stream/" + trackId,
          method: "HEAD",
          correlationId: this.nextCorrelationId(),
          signal: request.signal
        });
        opened2.upstream.resume();
        if (opened2.status >= 400) {
          return new Response(opened2.errorBodyText, { status: opened2.status, headers: corsHeaders });
        }
        const live = describeDirectAudioSpan(opened2.status, opened2.upstream.headers);
        if (live && revision && live.revision !== revision) return retryAtRevision(live.revision);
        if (!live || etag && etag !== live.etag) return null;
        const bytes = request.method === "HEAD" ? null : Uint8Array.from(plan.headerBuffer.subarray(start, end + 1));
        return new Response(bytes, { status: isPartial ? 206 : 200, headers: outHeaders });
      }
      const headerSlice = start < headerLen ? Uint8Array.from(plan.headerBuffer.subarray(start, headerLen)) : null;
      const diskStart = start >= headerLen ? plan.diskAudioOffset + (start - headerLen) : plan.diskAudioOffset;
      const diskEnd = plan.diskAudioOffset + (end - headerLen);
      const correlationId = this.nextCorrelationId();
      const startedAtMs = Date.now();
      const opened = await this.openPinnedUpstreamWithRetry({
        host,
        token,
        apiSubPath: `/stream/${trackId}`,
        method: "GET",
        rangeHeader: `bytes=${diskStart}-${diskEnd}`,
        correlationId,
        signal: request.signal,
        disarmTimeoutAfterHeaders: true
      });
      if (opened.status >= 400) {
        const mapped = classifyRemoteHttpFailure(opened.status, opened.errorApiCode);
        return new Response(
          JSON.stringify({ code: mapped, message: opened.errorBodyText ?? `HTTP ${opened.status}` }),
          { status: opened.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (revision) {
        const span = describeDirectAudioSpan(opened.status, opened.upstream.headers);
        if (!span || span.revision !== revision || etag && span.etag !== etag || span.start !== diskStart || span.end !== diskEnd) {
          opened.upstream.destroy();
          return span && span.revision !== revision ? retryAtRevision(span.revision) : null;
        }
      }
      const body = createUpstreamWebStream({
        upstream: opened.upstream,
        prefixChunk: headerSlice,
        signal: request.signal,
        onComplete: (bytesDelivered, streamErr) => {
          this.recordStreamTrace({
            timestamp: new Date(startedAtMs).toISOString(),
            correlationId,
            hostId: host.hostId,
            trackId,
            kind: "flac-sanitize",
            method: request.method,
            rangeHeader: request.headers.get("range"),
            statusCode: isPartial ? 206 : 200,
            contentType: "audio/flac",
            errorCode: streamErr,
            detail: streamErr,
            bytesDelivered,
            durationMs: Date.now() - startedAtMs
          });
        }
      });
      return new Response(body, { status: isPartial ? 206 : 200, headers: outHeaders });
    } catch {
      return null;
    }
  }
  /**
   * Restricted internal media adapter for `lossless-media://remote-artwork/<hostId>/<trackId>`.
   * Uses a bounded concurrency queue (`<= 4` in-flight) so scrolling large libraries never starves audio streams.
   */
  async resolveRemoteArtworkMediaResponse(request) {
    const originHeader = request.headers.get("origin");
    if (!isAllowedMediaCorsOrigin(originHeader)) {
      return new Response("Forbidden: Disallowed CORS origin.", { status: 403 });
    }
    const corsHeaders = buildMediaCorsHeaders(originHeader);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
    }
    const parsed = parseRemoteArtworkMediaUrl(request.url);
    if (!parsed) {
      return new Response("Forbidden: Invalid remote artwork URL.", {
        status: 403,
        headers: corsHeaders
      });
    }
    if (!this.activeHost || !this.activeToken || this.activeHost.hostId !== parsed.hostId) {
      return new Response("Forbidden: Target remote Host is not connected.", {
        status: 403,
        headers: corsHeaders
      });
    }
    const host = this.activeHost;
    const token = this.activeToken;
    const { trackId, size } = parsed;
    this.artworkStats.artworkRequestsTotal++;
    try {
      if (this.shuttingDown) throw new Error("Client is shutting down");
      if (request.method === "GET" && !request.headers.has("range")) {
        const response = await this.loadArtwork(host, token, trackId, size, corsHeaders, request.signal);
        if (response) return response;
      }
      const signal = AbortSignal.any([request.signal, this.mediaSessionAbort.signal]);
      const release = await this.acquireArtworkSlot(signal);
      try {
        signal.throwIfAborted();
        if (this.activeToken !== token || this.activeHost?.hostId !== host.hostId) throw new Error("Artwork session changed");
        const response = await this.proxyPinnedHostStream({
          host,
          token,
          apiSubPath: "/library/tracks/" + trackId + "/artwork?size=" + size,
          trackId,
          kind: "artwork",
          request: new Request(request, { signal }),
          corsHeaders,
          onBodyDone: release
        });
        if (!response.ok || !response.body) release();
        return response;
      } catch (error) {
        release();
        throw error;
      }
    } catch {
      return new Response("Artwork request aborted.", { status: 499, headers: corsHeaders });
    }
  }
  async loadArtwork(host, token, trackId, size, corsHeaders, signal) {
    signal.throwIfAborted();
    const session = this.mediaSessionAbort.signal;
    const key = this.artworkScope(host, token, trackId, size);
    let group = this.inflightArtwork.get(key);
    if (!group || group.work.controller.signal.aborted) {
      const work = new SharedMediaWork(async (sharedSignal) => {
        const upstreamSignal = AbortSignal.any([session, sharedSignal]);
        const releaseSlot = await this.acquireArtworkSlot(upstreamSignal);
        let unbind = () => {
        };
        let bodyDone = false;
        const finish = () => {
          bodyDone = true;
          unbind();
          releaseSlot();
        };
        try {
          upstreamSignal.throwIfAborted();
          const response = await this.proxyPinnedHostStream({
            host,
            token,
            apiSubPath: "/library/tracks/" + trackId + "/artwork?size=" + size,
            trackId,
            kind: "artwork",
            corsHeaders: {},
            onBodyDone: finish,
            request: new Request("lossless-media://remote-artwork/" + host.hostId + "/" + trackId, {
              signal: upstreamSignal
            })
          });
          if (!response.ok || !response.body) finish();
          const declared = response.headers.get("content-length");
          const length = declared && /^\d+$/.test(declared) ? Number(declared) : 0;
          const releaseBytes = response.status === 200 && response.body && length > 0 && length <= MAX_ARTWORK_ENTRY_BYTES ? this.remoteBuffer.reserveTemporary(2 * length) : null;
          if (!releaseBytes) {
            const result = {
              response,
              claimed: false,
              bindConsumer: (consumer) => {
                if (bodyDone) return;
                const abort = () => work.controller.abort();
                if (consumer.aborted) abort();
                else {
                  consumer.addEventListener("abort", abort, { once: true });
                  unbind = () => consumer.removeEventListener("abort", abort);
                }
              }
            };
            created.dispose = () => {
              if (!result.claimed) void response.body?.cancel().catch(() => {
              });
            };
            return result;
          }
          try {
            const blob = await readBoundedArtwork(response, upstreamSignal, length);
            upstreamSignal.throwIfAborted();
            created.dispose = releaseBytes;
            return { blob, headers: response.headers, delivered: false };
          } catch (error) {
            releaseBytes();
            throw error;
          }
        } catch (error) {
          finish();
          throw error;
        }
      });
      const created = { work, consumers: 0 };
      group = created;
      this.inflightArtwork.set(key, created);
      void work.promise.finally(() => {
        if (this.inflightArtwork.get(key) === created) this.inflightArtwork.delete(key);
        if (!created.consumers) created.dispose?.();
      }).catch(() => {
      });
    }
    const active = group;
    active.consumers++;
    let handedOff = false;
    const done = () => {
      if (--active.consumers === 0) active.dispose?.();
    };
    try {
      const result = await active.work.wait(signal);
      if ("response" in result) {
        if (result.claimed) return null;
        if (result.response.ok) session.throwIfAborted();
        result.claimed = true;
        result.bindConsumer(signal);
        const headers2 = new Headers(result.response.headers);
        for (const [name, value] of Object.entries(corsHeaders)) headers2.set(name, value);
        return new Response(result.response.body, { status: result.response.status, headers: headers2 });
      }
      const consumer = AbortSignal.any([session, signal, active.work.controller.signal]);
      consumer.throwIfAborted();
      const headers = new Headers(result.headers);
      for (const [name, value] of Object.entries(corsHeaders)) headers.set(name, value);
      const response = new Response(streamBufferedArtwork(result.blob, consumer, done), { status: 200, headers });
      handedOff = true;
      if (result.delivered) {
        this.artworkStats.artworkBytesSaved += result.blob.size;
        this.artworkStats.artworkInflightDedupHits++;
      }
      result.delivered = true;
      return response;
    } finally {
      if (!handedOff) done();
    }
  }
  async proxyPinnedHostStream(params) {
    const { host, token, apiSubPath, trackId, kind, request, corsHeaders } = params;
    const range = request.headers.get("range");
    const startedAtMs = Date.now();
    const traceStart = performance.now();
    const transport = this.activeTransport ?? void 0;
    const correlationId = this.nextCorrelationId();
    const key = kind === "stream" && range && request.method === "GET" ? this.managedRangeKey(host, token, trackId) : null;
    const epoch = this.remoteBuffer.generation;
    try {
      const reused = key && range ? await this.tryReadManagedRange({
        host,
        token,
        trackId,
        rangeHeader: range,
        correlationId,
        signal: request.signal,
        expectedRevision: params.flacRevision,
        deliver: (body, headers) => new Response(body, {
          status: 206,
          headers: buildProxyMediaHeaders(corsHeaders, headers, correlationId)
        })
      }) : null;
      if (reused?.hit) return reused.hit;
      const networkStart = performance.now();
      const opened = reused?.denied ?? await this.openPinnedUpstreamWithRetry({
        host,
        token,
        apiSubPath,
        method: request.method,
        rangeHeader: range,
        correlationId,
        signal: request.signal,
        disarmTimeoutAfterHeaders: kind === "stream"
      });
      const { upstream, status, errorBodyText, errorApiCode } = opened;
      const headersMs = Date.now() - startedAtMs;
      const upstreamContentType = typeof upstream.headers["content-type"] === "string" ? upstream.headers["content-type"] : void 0;
      if (status >= 400) {
        const mappedError = classifyRemoteHttpFailure(status, errorApiCode);
        this.recordStreamTrace({
          timestamp: new Date(startedAtMs).toISOString(),
          correlationId,
          hostId: host.hostId,
          trackId,
          kind,
          method: request.method,
          rangeHeader: range,
          statusCode: status,
          contentType: upstreamContentType ?? null,
          errorCode: mappedError,
          detail: errorBodyText ?? `HTTP ${status}`,
          bytesDelivered: 0,
          durationMs: Date.now() - startedAtMs
        });
        return new Response(
          errorBodyText || JSON.stringify({ code: errorApiCode || mappedError, message: `HTTP ${status}` }),
          {
            status,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json; charset=utf-8"
            }
          }
        );
      }
      if (kind === "stream" && !isAudioOrMediaContentType(upstreamContentType)) {
        upstream.destroy();
        this.recordStreamTrace({
          timestamp: new Date(startedAtMs).toISOString(),
          correlationId,
          hostId: host.hostId,
          trackId,
          kind,
          method: request.method,
          rangeHeader: range,
          statusCode: status,
          contentType: upstreamContentType ?? null,
          errorCode: "ERR_REMOTE_RESPONSE_INVALID",
          detail: `Blocked non-audio Content-Type on stream: ${upstreamContentType ?? "missing"}`,
          bytesDelivered: 0,
          durationMs: Date.now() - startedAtMs
        });
        return new Response(
          JSON.stringify({
            code: "ERR_REMOTE_RESPONSE_INVALID",
            message: `Invalid upstream Content-Type for audio stream: ${upstreamContentType ?? "missing"}`
          }),
          {
            status: 502,
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json; charset=utf-8"
            }
          }
        );
      }
      if (params.flacRevision) {
        const live = describeDirectAudioSpan(status, upstream.headers);
        if (live && live.revision !== params.flacRevision) {
          upstream.destroy();
          const cachedMeta = this.remoteTrackMetaCache.get(host.hostId + "::" + trackId);
          if (cachedMeta?.sourceRevision === params.flacRevision) {
            this.cacheRemoteTrackDto(host.hostId, {
              ...cachedMeta,
              fileSizeBytes: live.total,
              sourceRevision: live.revision,
              flacPlanHint: void 0
            });
          }
          const fallback = await this.tryServeNormalizedRemoteFlac({
            host,
            token,
            trackId,
            fileSizeBytes: live.total,
            sourceRevision: live.revision,
            request,
            corsHeaders
          });
          return fallback ?? this.proxyPinnedHostStream({ ...params, flacRevision: null });
        }
      }
      const outHeaders = buildProxyMediaHeaders(corsHeaders, upstream.headers, correlationId);
      if (kind === "artwork") outHeaders.set("Cache-Control", "no-store");
      if (request.method === "HEAD") {
        upstream.resume();
        this.recordStreamTrace({
          timestamp: new Date(startedAtMs).toISOString(),
          correlationId,
          hostId: host.hostId,
          trackId,
          kind,
          method: "HEAD",
          rangeHeader: range,
          statusCode: status,
          contentType: upstreamContentType ?? null,
          errorCode: null,
          detail: null,
          bytesDelivered: 0,
          durationMs: Date.now() - startedAtMs
        });
        return new Response(null, { status, headers: outHeaders });
      }
      const cacheable = range ? validateCacheableAudioRange(status, upstream.headers, range) : null;
      const capture = key && cacheable && this.remoteBuffer.generation === epoch && this.managedRangeKey(host, token, trackId) === key ? this.remoteBuffer.capture(key, cacheable, request.signal) : null;
      const sampleEpoch = this.remoteBuffer.generation;
      let firstByteMs = null;
      const generation = this.smartManager.getConnectionGeneration();
      const span = kind === "stream" && transport === "remote-https" ? describeDirectAudioSpan(status, upstream.headers) : null;
      let recovered = false;
      const webBody = createUpstreamWebStream({
        upstream,
        signal: request.signal,
        measureBackpressure: span !== null,
        expectedBytes: span ? span.end - span.start + 1 : void 0,
        recover: span ? async (delivered, signal) => {
          const start = span.start + delivered;
          const canRecover = () => {
            const context = this.playbackContext;
            return generation === this.smartManager.getConnectionGeneration() && (!context || context.state === "active" && context.trackId === trackId && context.hostId === host.hostId);
          };
          if (start > span.end || !canRecover()) return null;
          const deadline = new AbortController();
          this.pendingBodyRecoveries.add(deadline);
          this.cancelWarmup();
          const timer = setTimeout(() => deadline.abort(), 4e3);
          try {
            const reply = await this.openPinnedUpstreamWithRetry({
              host,
              token,
              apiSubPath,
              method: "GET",
              rangeHeader: `bytes=${start}-${span.end}`,
              correlationId,
              signal: AbortSignal.any([signal, deadline.signal]),
              disarmTimeoutAfterHeaders: true,
              recovery: true
            });
            const next = describeDirectAudioSpan(reply.status, reply.upstream.headers);
            if (reply.status !== 206 || !next || next.start !== start || next.end !== span.end || next.total !== span.total || next.etag !== span.etag || next.revision !== span.revision || reply.upstream.headers["content-type"] !== upstreamContentType || !canRecover() || signal.aborted) {
              reply.upstream.destroy();
              return null;
            }
            recovered = true;
            return reply.upstream;
          } finally {
            clearTimeout(timer);
            this.pendingBodyRecoveries.delete(deadline);
          }
        } : void 0,
        onChunk: (chunk) => {
          firstByteMs ??= performance.now() - networkStart;
          capture?.append(chunk);
        },
        onComplete: (bytesDelivered, streamErrCode, complete, backpressureMs) => {
          params.onBodyDone?.();
          capture?.finish(complete);
          if (span && !recovered && complete && firstByteMs !== null && backpressureMs <= 5 && bytesDelivered === span.end - span.start + 1 && sampleEpoch === this.remoteBuffer.generation) {
            const bitrate = this.remoteTrackMetaCache.get(host.hostId + "::" + trackId)?.bitrateBps ?? null;
            this.remoteBuffer.observeNetwork(bytesDelivered, performance.now() - networkStart, firstByteMs, bitrate);
          }
          this.recordStreamTrace({
            timestamp: new Date(startedAtMs).toISOString(),
            correlationId,
            hostId: host.hostId,
            trackId,
            kind,
            method: request.method,
            rangeHeader: range,
            statusCode: status,
            contentType: upstreamContentType ?? null,
            errorCode: streamErrCode,
            detail: streamErrCode ? "Upstream stream interrupted before completion" : null,
            bytesDelivered,
            durationMs: Date.now() - startedAtMs,
            headersMs,
            firstByteMs: firstByteMs === null ? null : Math.round(networkStart - traceStart + firstByteMs),
            recovered,
            transport
          });
        }
      });
      return new Response(webBody, { status, headers: outHeaders });
    } catch (err) {
      const code = mapNetworkErrorCode(err);
      if (code === "HOST_IDENTITY_MISMATCH") {
        this.destroyScopedAgents({ hostId: host.hostId });
      }
      const isTimeout = err instanceof Error && err.message.toLowerCase().includes("timed out") || err?.code === "ETIMEDOUT";
      const traceErrCode = code === "HOST_IDENTITY_MISMATCH" ? "HOST_IDENTITY_MISMATCH" : isTimeout ? "ERR_REMOTE_NETWORK_TIMEOUT" : "ERR_REMOTE_STREAM_INTERRUPTED";
      this.recordStreamTrace({
        timestamp: new Date(startedAtMs).toISOString(),
        correlationId,
        hostId: host.hostId,
        trackId,
        kind,
        method: request.method,
        rangeHeader: range,
        statusCode: null,
        contentType: null,
        errorCode: traceErrCode,
        detail: err instanceof Error ? err.message : String(err),
        bytesDelivered: 0,
        durationMs: Date.now() - startedAtMs
      });
      if (code === "HOST_IDENTITY_MISMATCH") {
        this.handleTerminalConnectionError(
          "HOST_IDENTITY_MISMATCH",
          "Ch\u1EE9ng ch\u1EC9 Host kh\xF4ng kh\u1EDBp v\u1EDBi v\xE2n tay \u0111\xE3 ghim."
        );
        return new Response("Forbidden: Host identity mismatch.", {
          status: 403,
          headers: corsHeaders
        });
      }
      return new Response(
        JSON.stringify({
          code: traceErrCode,
          message: err instanceof Error ? err.message : "Remote Host stream failed."
        }),
        {
          status: isTimeout ? 504 : 502,
          headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" }
        }
      );
    }
  }
  async requestActiveHostWithRecovery(apiPath, expectedHostId) {
    if (!this.activeHost || !this.activeToken || expectedHostId && this.activeHost.hostId !== expectedHostId) {
      throw new ConnectClientRequestError(
        "HOST_UNAVAILABLE",
        "Ch\u01B0a k\u1EBFt n\u1ED1i t\u1EDBi m\xE1y Host n\xE0o."
      );
    }
    const host = this.activeHost;
    const token = this.activeToken;
    const useRemoteHttps = this.activeTransport === "remote-https" && this.activeRemoteDescriptor !== null;
    const remoteDesc = this.activeRemoteDescriptor;
    const generation = this.smartManager.getConnectionGeneration();
    const stillCurrent = () => this.activeHost?.hostId === host.hostId && this.activeToken === token && this.smartManager.getConnectionGeneration() === generation;
    const usedTransport = useRemoteHttps ? "remote-https" : "lan-direct";
    let attempt = 0;
    while (true) {
      try {
        const result = useRemoteHttps && remoteDesc ? await this.publicHttpsJsonRequest({
          descriptor: remoteDesc,
          method: "GET",
          apiPath,
          bearerToken: token
        }) : await this.pinnedJsonRequest({
          hostId: host.hostId,
          address: host.lastAddress,
          port: host.port,
          pinnedFingerprint: host.pinnedFingerprint,
          method: "GET",
          apiPath,
          bearerToken: token
        });
        if (!stillCurrent()) throw new ConnectClientRequestError("CONNECTION_FAILED", "K\u1EBFt n\u1ED1i \u0111\xE3 thay \u0111\u1ED5i.");
        this.smartManager.recordTransportSuccess(usedTransport);
        if (this.status !== "connected") {
          this.status = "connected";
          this.reconnectAttempt = 0;
          this.lastError = null;
          this.lastErrorCode = null;
          this.emitSnapshot();
        }
        return result;
      } catch (err) {
        if (!stillCurrent()) throw new ConnectClientRequestError("CONNECTION_FAILED", "K\u1EBFt n\u1ED1i \u0111\xE3 thay \u0111\u1ED5i.");
        const code = mapNetworkErrorCode(err);
        if (!isRetryableErrorCode(code) || attempt >= MAX_RECOVERY_ATTEMPTS) {
          const errMsg = err instanceof Error ? err.message : String(err);
          void this.smartManager.reportTransportFailure({
            hostId: host.hostId,
            transport: usedTransport,
            errorCode: code,
            message: errMsg,
            immediate: true
          });
          throw err;
        }
        attempt += 1;
        this.status = "reconnecting";
        this.reconnectAttempt = attempt;
        this.lastErrorCode = code;
        this.lastError = `M\u1EA5t k\u1EBFt n\u1ED1i t\u1EA1m th\u1EDDi, \u0111ang th\u1EED kh\xF4i ph\u1EE5c (${attempt}/${MAX_RECOVERY_ATTEMPTS})...`;
        this.emitSnapshot();
        const backoffMs = 400 * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, backoffMs));
        if (!stillCurrent()) {
          throw new ConnectClientRequestError("CONNECTION_FAILED", "\u0110\xE3 ng\u1EAFt k\u1EBFt n\u1ED1i.");
        }
      }
    }
  }
  handleTerminalConnectionError(code, message) {
    this.clearPreparedMedia();
    this.clearManagedBuffer();
    const hostId = this.activeHost?.hostId ?? this.smartManager.getIntendedHostId();
    const transport = this.activeTransport ?? "lan-direct";
    if (hostId) {
      void this.smartManager.reportTransportFailure({
        hostId,
        transport,
        errorCode: code,
        message,
        immediate: true
      });
      return;
    }
    this.status = "error";
    this.lastErrorCode = code;
    this.lastError = message;
    this.emitSnapshot();
  }
  emitSnapshot() {
    if (this.stateListeners.size === 0) {
      return;
    }
    const snap = this.getSnapshot();
    for (const listener of this.stateListeners) {
      listener(snap);
    }
  }
  inspectTlsPeerFingerprint(address, port) {
    return new Promise((resolve, reject) => {
      const socket = import_node_tls.default.connect({
        host: address,
        port,
        rejectUnauthorized: false,
        // Strictly used ONLY to read leaf certificate SPKI during explicit probe before pinning
        timeout: CLIENT_REQUEST_TIMEOUT_MS
      });
      const cleanup = () => {
        socket.removeAllListeners();
        socket.destroy();
      };
      socket.once("secureConnect", () => {
        const fp = getPeerCertSpkiSha256(socket);
        cleanup();
        if (!fp) {
          reject(new ConnectClientRequestError("CONNECTION_FAILED", "Host did not present a TLS certificate."));
          return;
        }
        resolve(fp);
      });
      socket.once("timeout", () => {
        cleanup();
        reject(new ConnectClientRequestError("HOST_UNAVAILABLE", "TLS probe timed out."));
      });
      socket.once("error", (err) => {
        cleanup();
        reject(err);
      });
    });
  }
  openPinnedHttpsRequest(params) {
    const normalizedPinned = normalizeFullFingerprint(params.pinnedFingerprint);
    if (!normalizedPinned) {
      return Promise.reject(
        new ConnectClientRequestError(
          "HOST_IDENTITY_MISMATCH",
          "Pinned Host TLS certificate fingerprint is invalid."
        )
      );
    }
    const expectedPinnedNorm = normalizedPinned;
    const scopedAgent = params.hostId ? this.getScopedLanAgent(params.hostId, params.address, params.port, expectedPinnedNorm) : false;
    return new Promise((resolve, reject) => {
      let settled = false;
      const doneReject = (err) => {
        if (settled) return;
        settled = true;
        reject(err);
      };
      const req = import_node_https.default.request(
        {
          host: params.address,
          port: params.port,
          path: `${CONNECT_API_PREFIX}${params.apiPath}`,
          method: params.method,
          headers: params.headers,
          rejectUnauthorized: false,
          // Verification is strictly enforced via pinned SPKI SHA-256 on fresh & reused sockets before any bytes are sent
          agent: scopedAgent,
          timeout: CLIENT_REQUEST_TIMEOUT_MS
        },
        (res) => {
          const statusCode = res.statusCode ?? 0;
          if (statusCode >= 300 && statusCode < 400) {
            res.resume();
            req.destroy();
            doneReject(
              new ConnectClientRequestError(
                "CONNECTION_FAILED",
                "Unexpected HTTP redirect rejected by DoReMi TLS pinning security policy."
              )
            );
            return;
          }
          if (params.disarmTimeoutAfterHeaders) {
            req.removeAllListeners("timeout");
            req.setTimeout(0);
          }
          if (settled) return;
          settled = true;
          resolve(res);
        }
      );
      let payloadFlushed = false;
      const verifyAndSend = (tlsSock) => {
        if (payloadFlushed || req.destroyed) return;
        const observed = getPeerCertSpkiSha256(tlsSock);
        const observedNorm = observed ? normalizeFullFingerprint(observed.fingerprintSha256) : null;
        if (!observedNorm || observedNorm !== expectedPinnedNorm) {
          const err = new ConnectClientRequestError(
            "HOST_IDENTITY_MISMATCH",
            "Host TLS certificate fingerprint does not match the pinned Host identity."
          );
          this.recordSecurityEvent(
            "identity_mismatch",
            "blocked",
            `Ph\xE1t hi\u1EC7n ch\u1EE9ng ch\u1EC9 TLS kh\xF4ng kh\u1EDBp v\xE2n tay \u0111\xE3 ghim t\u1EA1i ${params.address}:${params.port}. \u0110\xE3 ng\u1EAFt tr\u01B0\u1EDBc khi g\u1EEDi d\u1EEF li\u1EC7u.`
          );
          req.destroy(err);
          doneReject(err);
          return;
        }
        payloadFlushed = true;
        if (params.bodyBuffer) {
          req.write(params.bodyBuffer);
        }
        req.end();
      };
      req.on("socket", (socket) => {
        const tlsSock = socket;
        if (!tlsSock.connecting && req.reusedSocket) {
          queueMicrotask(() => verifyAndSend(tlsSock));
        } else {
          tlsSock.once("secureConnect", () => verifyAndSend(tlsSock));
        }
      });
      if (params.signal) {
        if (params.signal.aborted) {
          req.destroy(new Error("Aborted"));
          doneReject(new Error("Request aborted"));
          return;
        }
        const onAbort = () => {
          req.destroy(new Error("Aborted"));
        };
        params.signal.addEventListener("abort", onAbort, { once: true });
        req.once("close", () => {
          params.signal?.removeEventListener("abort", onAbort);
        });
      }
      req.once("timeout", () => {
        const err = new ConnectClientRequestError("NETWORK_INTERRUPTED", "Request timed out.");
        req.destroy(err);
        doneReject(err);
      });
      req.once("error", (err) => {
        doneReject(err);
      });
    });
  }
  async pinnedJsonRequest(params) {
    const bodyBuffer = params.body !== void 0 ? Buffer.from(JSON.stringify(params.body), "utf8") : void 0;
    const headers = {
      Accept: "application/json"
    };
    if (params.bearerToken) {
      headers.Authorization = `Bearer ${params.bearerToken}`;
    }
    if (bodyBuffer) {
      headers["Content-Type"] = "application/json; charset=utf-8";
      headers["Content-Length"] = String(bodyBuffer.length);
    }
    if (params.speculative) headers["X-DoReMi-Stream-Intent"] = "warmup";
    const res = await this.openPinnedHttpsRequest({
      hostId: params.hostId,
      address: params.address,
      port: params.port,
      pinnedFingerprint: params.pinnedFingerprint,
      method: params.method,
      apiPath: params.apiPath,
      headers,
      bodyBuffer,
      signal: params.signal
    });
    const text = params.speculative ? await readStreamText(res, WARMUP_METADATA_BYTES, () => {
      this.warmupStats.warmupMemoryCapViolations++;
    }) : await readStreamText(res);
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = null;
    }
    const status = res.statusCode ?? 500;
    if (status >= 400) {
      const apiCode = typeof parsed?.code === "string" ? parsed.code : "";
      const apiMsg = typeof parsed?.message === "string" ? parsed.message : `HTTP ${status}`;
      let mappedCode = "CONNECTION_FAILED";
      if (apiCode === "ACCESS_REVOKED") mappedCode = "ACCESS_REVOKED";
      else if (apiCode === "REMOTE_ACCESS_NOT_GRANTED") mappedCode = "REMOTE_ACCESS_NOT_GRANTED";
      else if (apiCode === "HOST_IDENTITY_MISMATCH") mappedCode = "HOST_IDENTITY_MISMATCH";
      else if (status === 401 || apiCode === "AUTH_FAILED") mappedCode = "AUTH_FAILED";
      else if (status === 429 || apiCode === "RATE_LIMITED") mappedCode = "RATE_LIMITED";
      else if (status === 502 || status === 503 || status === 504 || apiCode === "REMOTE_ACCESS_UNAVAILABLE") {
        mappedCode = "HOST_UNAVAILABLE";
      } else if (apiCode === "ENROLLMENT_EXPIRED") mappedCode = "ENROLLMENT_EXPIRED";
      else if (apiCode === "ENROLLMENT_REJECTED") mappedCode = "ENROLLMENT_REJECTED";
      throw new ConnectClientRequestError(mappedCode, apiMsg, status);
    }
    return parsed ?? {};
  }
  /**
   * Executes a standard Public CA-validated HTTPS request (`rejectUnauthorized: true`,
   * strict hostname & `.ts.net` origin validation, zero redirect following) to a verified Remote Endpoint.
   */
  openVerifiedPublicHttpsRequest(params) {
    const originCheck = validateRemoteHttpsOrigin(
      params.descriptor.publicOrigin,
      params.descriptor.providerId
    );
    if (!originCheck.ok) {
      return Promise.reject(
        new ConnectClientRequestError("CONNECTION_FAILED", originCheck.message)
      );
    }
    if (!params.apiPath.startsWith("/") || params.apiPath.includes("..") || params.apiPath.includes("\\")) {
      return Promise.reject(
        new ConnectClientRequestError("CONNECTION_FAILED", "Invalid Remote API path.")
      );
    }
    const connectPort = this.publicHttpsOptions?.connectOverridePort ?? originCheck.port;
    const hostHeader = originCheck.port === 443 ? originCheck.hostname : `${originCheck.hostname}:${originCheck.port}`;
    const scopedAgent = params.poolSockets === false ? false : this.getScopedRemoteAgent(params.descriptor, originCheck.canonicalOrigin);
    return new Promise((resolve, reject) => {
      let settled = false;
      const doneReject = (err) => {
        if (settled) return;
        settled = true;
        reject(err);
      };
      const req = import_node_https.default.request(
        {
          host: originCheck.hostname,
          port: connectPort,
          servername: originCheck.hostname,
          path: `${params.descriptor.apiBasePath}${params.apiPath}`,
          method: params.method,
          headers: {
            Host: hostHeader,
            ...params.headers ?? {}
          },
          // Public HTTPS MUST NEVER disable standard certificate or hostname verification!
          rejectUnauthorized: true,
          ...this.publicHttpsOptions?.ca ? { ca: this.publicHttpsOptions.ca } : {},
          ...this.publicHttpsOptions?.lookup ? { lookup: this.publicHttpsOptions.lookup } : {},
          agent: scopedAgent,
          timeout: REMOTE_HTTPS_REQUEST_TIMEOUT_MS
        },
        (res) => {
          const statusCode = res.statusCode ?? 0;
          if (statusCode >= 300 && statusCode < 400) {
            res.resume();
            req.destroy();
            doneReject(
              new ConnectClientRequestError(
                "CONNECTION_FAILED",
                "Unexpected HTTP redirect rejected on Remote HTTPS endpoint."
              )
            );
            return;
          }
          if (params.disarmTimeoutAfterHeaders) {
            req.removeAllListeners("timeout");
            req.setTimeout(0);
          }
          if (settled) return;
          settled = true;
          resolve(res);
        }
      );
      if (params.signal) {
        if (params.signal.aborted) {
          req.destroy(new Error("Aborted"));
          doneReject(new Error("Request aborted"));
          return;
        }
        const onAbort = () => {
          req.destroy(new Error("Aborted"));
        };
        params.signal.addEventListener("abort", onAbort, { once: true });
        req.once("close", () => {
          params.signal?.removeEventListener("abort", onAbort);
        });
      }
      req.once("timeout", () => {
        const err = new ConnectClientRequestError(
          "NETWORK_INTERRUPTED",
          "Remote HTTPS request timed out."
        );
        req.destroy(err);
        doneReject(err);
      });
      req.once("error", (err) => {
        doneReject(err);
      });
      if (params.bodyBuffer) {
        req.write(params.bodyBuffer);
      }
      req.end();
    });
  }
  async publicHttpsJsonRequest(params) {
    const bodyBuffer = params.body !== void 0 ? Buffer.from(JSON.stringify(params.body), "utf8") : void 0;
    const headers = {
      Accept: "application/json"
    };
    if (params.bearerToken) {
      headers.Authorization = `Bearer ${params.bearerToken}`;
    }
    if (bodyBuffer) {
      headers["Content-Type"] = "application/json; charset=utf-8";
      headers["Content-Length"] = String(bodyBuffer.length);
    }
    if (params.speculative) headers["X-DoReMi-Stream-Intent"] = "warmup";
    const res = await this.openVerifiedPublicHttpsRequest({
      descriptor: params.descriptor,
      method: params.method,
      apiPath: params.apiPath,
      headers,
      bodyBuffer,
      signal: params.signal,
      poolSockets: params.poolSockets
    });
    const text = params.speculative ? await readStreamText(res, WARMUP_METADATA_BYTES, () => {
      this.warmupStats.warmupMemoryCapViolations++;
    }) : await readStreamText(res);
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = null;
    }
    const status = res.statusCode ?? 500;
    if (status >= 400) {
      const apiCode = typeof parsed?.code === "string" ? parsed.code : "";
      const apiMsg = typeof parsed?.message === "string" ? parsed.message : `HTTP ${status}`;
      let mappedCode = "CONNECTION_FAILED";
      if (apiCode === "ACCESS_REVOKED") mappedCode = "ACCESS_REVOKED";
      else if (apiCode === "REMOTE_ACCESS_NOT_GRANTED") mappedCode = "REMOTE_ACCESS_NOT_GRANTED";
      else if (apiCode === "HOST_IDENTITY_MISMATCH") mappedCode = "HOST_IDENTITY_MISMATCH";
      else if (status === 401 || apiCode === "AUTH_FAILED") mappedCode = "AUTH_FAILED";
      else if (status === 429 || apiCode === "RATE_LIMITED") mappedCode = "RATE_LIMITED";
      else if (status === 502 || status === 503 || status === 504 || apiCode === "REMOTE_ACCESS_UNAVAILABLE") {
        mappedCode = "HOST_UNAVAILABLE";
      }
      throw new ConnectClientRequestError(mappedCode, apiMsg, status);
    }
    return parsed ?? {};
  }
};
var RemoteHttpStatusError = class extends Error {
  status;
  errorCode;
  constructor(status, errorCode, message) {
    super(message);
    this.status = status;
    this.errorCode = errorCode;
  }
};
function classifyRemoteHttpFailure(status, apiCode) {
  if (apiCode === "ACCESS_REVOKED") return "ERR_REMOTE_ACCESS_REVOKED";
  if (status === 401 || status === 403 || apiCode === "AUTH_FAILED") return "ERR_REMOTE_AUTH_FAILED";
  if (status === 404 || apiCode === "TRACK_NOT_FOUND" || apiCode === "FILE_MISSING") {
    return "ERR_REMOTE_TRACK_NOT_FOUND";
  }
  if (status === 429 || apiCode === "CLIENT_LIMIT_REACHED" || apiCode === "CONCURRENCY_LIMIT") {
    return "ERR_REMOTE_RESOURCE_LIMIT";
  }
  if (status >= 500) return "ERR_REMOTE_RESPONSE_INVALID";
  return "ERR_REMOTE_STREAM_INTERRUPTED";
}
function delayAbortable(ms, signal) {
  if (ms <= 0 || signal?.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
async function readStreamTextLimited(stream, maxBytes) {
  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of stream) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      const take = Math.min(buf.length, maxBytes - total);
      if (take > 0) {
        chunks.push(buf.subarray(0, take));
        total += take;
      }
      if (total >= maxBytes) {
        stream.destroy();
        break;
      }
    }
  } catch {
  }
  return Buffer.concat(chunks).toString("utf8");
}
async function readBoundedArtwork(response, signal, length) {
  const reader = response.body.getReader();
  const bytes = new Uint8Array(length);
  let offset = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > length) throw new Error("Artwork exceeded its declared size");
      bytes.set(value, offset);
      offset += value.length;
    }
    if (offset !== length) throw new Error("Incomplete artwork response");
    return new Blob([bytes]);
  } finally {
    await reader.cancel().catch(() => {
    });
    reader.releaseLock();
  }
}
function streamBufferedArtwork(blob, signal, release) {
  const reader = blob.stream().getReader();
  let abort;
  const finish = () => {
    signal.removeEventListener("abort", abort);
    release();
  };
  return new ReadableStream({
    start(controller) {
      abort = () => {
        controller.error(signal.reason);
        void reader.cancel().catch(() => {
        });
        finish();
      };
      signal.addEventListener("abort", abort, { once: true });
    },
    async pull(controller) {
      try {
        const { value, done } = await reader.read();
        if (signal.aborted) return;
        if (done) {
          controller.close();
          finish();
        } else {
          controller.enqueue(value);
        }
      } catch (error) {
        if (signal.aborted) return;
        controller.error(error);
        finish();
      }
    },
    async cancel() {
      finish();
      await reader.cancel();
    }
  }, { highWaterMark: 0 });
}
function observeAudioStartup(response, started) {
  const reader = response.body.getReader();
  const header = response.headers.get("X-DoReMi-Transfer-Mode") === "remote-alac-range-wasm" ? 44 : 0;
  const rangeStart = /^bytes (\d+)-/.exec(response.headers.get("content-range") ?? "");
  let startupBytes = Math.max(0, header - Number(rangeStart?.[1] ?? 0));
  const body = new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          started();
          reader.releaseLock();
          controller.close();
          return;
        }
        startupBytes -= value.length;
        if (startupBytes < 0) started();
        controller.enqueue(value);
      } catch (error) {
        started();
        reader.releaseLock();
        controller.error(error);
      }
    },
    async cancel(reason) {
      started();
      try {
        await reader.cancel(reason);
      } finally {
        reader.releaseLock();
      }
    }
  }, { highWaterMark: 0 });
  return new Response(body, { status: response.status, headers: response.headers });
}
async function readUpstreamBinary(stream, signal, maxBytes = 20 * 1024 * 1024, onBytes) {
  const onAbort = () => stream.destroy();
  if (signal?.aborted) {
    onAbort();
    signal.throwIfAborted();
  }
  signal?.addEventListener("abort", onAbort, { once: true });
  const chunks = [];
  let total = 0;
  try {
    for await (const chunk of stream) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      onBytes?.(buf.length);
      if (total > Math.min(maxBytes, 20 * 1024 * 1024)) {
        stream.destroy();
        throw new Error("Remote range response exceeded its byte limit");
      }
      chunks.push(buf);
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
  return Buffer.concat(chunks);
}
function buildProxyMediaHeaders(cors, upstream, correlationId) {
  const headers = new Headers(cors);
  for (const name of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "cache-control",
    "etag",
    "x-doremi-source-revision",
    "x-doremi-transfer-mode"
  ]) {
    const value = upstream[name];
    if (typeof value === "string") headers.set(name, value);
  }
  headers.set("X-DoReMi-Correlation", correlationId);
  return headers;
}
function describeDirectAudioSpan(status, headers) {
  const etag = headers.etag;
  const revision = headers["x-doremi-source-revision"];
  if (headers["x-doremi-transfer-mode"] !== "direct-original" || typeof revision !== "string" || typeof etag !== "string" || !etag.startsWith('"') || !etag.endsWith('"') || headers["content-encoding"] && headers["content-encoding"] !== "identity") return null;
  const length = Number(headers["content-length"]);
  if (!Number.isSafeInteger(length) || length <= 0) return null;
  if (status === 200 && !headers["content-range"]) return { start: 0, end: length - 1, total: length, etag, revision };
  const range = typeof headers["content-range"] === "string" ? /^bytes (\d+)-(\d+)\/(\d+)$/.exec(headers["content-range"]) : null;
  if (status !== 206 || !range) return null;
  const [start, end, total] = range.slice(1).map(Number);
  if (![start, end, total].every(Number.isSafeInteger) || end >= total || end - start + 1 !== length) return null;
  return { start, end, total, etag, revision };
}
function createUpstreamWebStream(params) {
  const { prefixChunk, signal, onComplete } = params;
  let upstream = params.upstream;
  const lifetime = new AbortController();
  let bytesDelivered = 0;
  let completed = false;
  let recoveryAttempted = false;
  let cleanup = () => {
  };
  let prefixPending = prefixChunk ?? null;
  let pauseStartedAt = null;
  let backpressureMs = 0;
  const finish = (errCode, complete = false) => {
    if (completed) return;
    completed = true;
    const pausedFor = pauseStartedAt === null ? 0 : performance.now() - pauseStartedAt;
    onComplete(bytesDelivered, errCode, complete, backpressureMs + pausedFor);
  };
  return new ReadableStream({
    start(controller) {
      if (prefixPending && prefixPending.byteLength > 0) {
        bytesDelivered += prefixPending.byteLength;
        controller.enqueue(prefixPending);
        prefixPending = null;
      }
      const detachUpstream = () => {
        upstream.removeListener("data", onData);
        upstream.removeListener("end", onEnd);
        upstream.removeListener("error", onError);
        upstream.removeListener("close", onClose);
      };
      cleanup = () => {
        signal?.removeEventListener("abort", onSignalAbort);
        detachUpstream();
      };
      const attachUpstream = () => {
        upstream.once("error", onError);
        upstream.once("close", onClose);
        upstream.once("end", onEnd);
        upstream.on("data", onData);
        if ((controller.desiredSize ?? 0) <= 0) upstream.pause();
      };
      const onSignalAbort = () => {
        cleanup();
        lifetime.abort();
        upstream.destroy();
        finish(null);
        try {
          controller.close();
        } catch {
        }
      };
      const onData = (chunk) => {
        if (completed) return;
        if (params.expectedBytes !== void 0 && bytesDelivered + chunk.length > params.expectedBytes) {
          fail(new Error("Audio body exceeded the declared range"));
          return;
        }
        const out = chunk.buffer.byteLength > chunk.byteLength * 2 ? Uint8Array.from(chunk) : new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
        bytesDelivered += out.byteLength;
        try {
          controller.enqueue(out);
          params.onChunk?.(out);
          if ((controller.desiredSize ?? 0) <= 0) {
            if (params.measureBackpressure) pauseStartedAt ??= performance.now();
            upstream.pause();
          }
        } catch {
          fail(new Error("The media response could not accept another audio chunk"));
        }
      };
      const onEnd = () => {
        if (!upstream.complete || params.expectedBytes !== void 0 && bytesDelivered !== params.expectedBytes) {
          onError(new Error("Incomplete audio body"));
          return;
        }
        cleanup();
        finish(null, upstream.complete);
        try {
          controller.close();
        } catch {
        }
      };
      const fail = (err) => {
        cleanup();
        lifetime.abort();
        upstream.destroy();
        finish("ERR_REMOTE_STREAM_INTERRUPTED");
        try {
          controller.error(err);
        } catch {
        }
      };
      const onError = (err) => {
        if (completed) return;
        if (!params.recover || recoveryAttempted || signal?.aborted || bytesDelivered === params.expectedBytes) {
          fail(err);
          return;
        }
        recoveryAttempted = true;
        detachUpstream();
        upstream.destroy();
        void params.recover(bytesDelivered, lifetime.signal).then((replacement) => {
          if (completed) {
            replacement?.destroy();
          } else if (replacement) {
            upstream = replacement;
            attachUpstream();
          } else {
            fail(err);
          }
        }).catch(() => {
          if (!completed) fail(err);
        });
      };
      const onClose = () => onError(new Error("Upstream socket closed unexpectedly"));
      if (signal?.aborted) {
        onSignalAbort();
        return;
      }
      signal?.addEventListener("abort", onSignalAbort, { once: true });
      attachUpstream();
    },
    pull() {
      if (!completed) {
        if (pauseStartedAt !== null) {
          backpressureMs += performance.now() - pauseStartedAt;
          pauseStartedAt = null;
        }
        upstream.resume();
      }
    },
    cancel() {
      cleanup();
      lifetime.abort();
      finish(null);
      upstream.destroy();
    }
  });
}
async function readStreamText(stream, maxBytes = 2 * 1024 * 1024, onLimit) {
  const chunks = [];
  let total = 0;
  for await (const chunk of stream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      onLimit?.();
      stream.destroy();
      throw new Error("Response payload exceeded safety limit.");
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

// src/main/services/connect/connect-repository.ts
var import_node_crypto4 = __toESM(require("node:crypto"), 1);

// src/shared/utils/library-search.ts
var LATIN_SEGMENT_REGEX = /[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]+/g;
var NORMALIZE_CACHE_MAX = 65536;
var normalizeTextCache = /* @__PURE__ */ new Map();
function normalizeVietnameseText(input) {
  if (!input) {
    return "";
  }
  const cached = normalizeTextCache.get(input);
  if (cached !== void 0) {
    return cached;
  }
  const nfc = input.normalize("NFC");
  const folded = nfc.replace(
    LATIN_SEGMENT_REGEX,
    (segment) => segment.replace(/đ/g, "d").replace(/Đ/g, "D").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  );
  const result = folded.toLowerCase().replace(/\s+/g, " ").trim();
  if (input.length <= 240) {
    if (normalizeTextCache.size >= NORMALIZE_CACHE_MAX) {
      normalizeTextCache.clear();
    }
    normalizeTextCache.set(input, result);
  }
  return result;
}
function matchesNormalizedVietnameseQuery(target, normalizedQuery) {
  if (!normalizedQuery) {
    return true;
  }
  if (!target) {
    return false;
  }
  return normalizeVietnameseText(target).includes(normalizedQuery);
}
function searchLibraryTracks(tracks, query, fields) {
  const normalized = normalizeVietnameseText(query);
  if (!normalized) return [...tracks];
  const matches = [];
  for (const track of tracks) {
    const { id, title, artist, album, extra } = fields(track);
    const name = normalizeVietnameseText(title);
    const credit = normalizeVietnameseText(artist ?? "");
    let rank;
    if (name === normalized) rank = 0;
    else if (name.startsWith(normalized)) rank = 1;
    else if (`${name} ${credit}`.includes(normalized) || `${credit} ${name}`.includes(normalized)) {
      rank = name.includes(normalized) ? 3 : credit.includes(normalized) ? 4 : 2;
    } else if (matchesNormalizedVietnameseQuery(album, normalized)) rank = 5;
    else if (matchesNormalizedVietnameseQuery(extra, normalized)) rank = 6;
    else continue;
    matches.push({ track, id, rank });
  }
  return matches.sort((a, b) => a.rank - b.rank || (a.id < b.id ? -1 : Number(a.id > b.id))).map(({ track }) => track);
}

// src/shared/utils/library-album-identity.ts
var EDITION = /\b(deluxe|expanded|anniversary|remaster(?:ed)?|reissue|original|special edition|bonus edition)\b/;
var DISC_FOLDER = /^(?:cd|disc|disk|vol(?:ume)?)[\s._-]*\d+$/;
function albumGrouping(track) {
  const title = track.album?.trim() || "Kh\xF4ng r\xF5 Album";
  const artist = track.album_artist?.trim() || track.artist?.trim() || "Unknown Artist";
  const parts = track.original_path.split(/[\\/]/);
  parts.pop();
  while (parts.length && DISC_FOLDER.test(normalizeVietnameseText(parts.at(-1)))) parts.pop();
  if (!track.album?.trim()) {
    const folder2 = parts.join("/").normalize("NFC").toLowerCase();
    return { title, artist, variant: `untagged:${folder2 || track.id}` };
  }
  const folder = normalizeVietnameseText(parts.at(-1) ?? "");
  const normalizedTitle = normalizeVietnameseText(title);
  const parent = normalizeVietnameseText(parts.at(-2) ?? "");
  const marker = !EDITION.test(normalizedTitle) && (folder.startsWith(normalizedTitle) || parent === normalizedTitle) ? EDITION.exec(folder)?.[0] : void 0;
  const year = marker ? /\b(?:19|20)\d{2}\b/.exec(folder)?.[0] : void 0;
  const edition = marker ? [marker[0].toUpperCase() + marker.slice(1), year].filter(Boolean).join(" ") : void 0;
  return { title, artist, variant: marker ? folder : "", edition };
}

// src/main/services/connect/connect-repository.ts
var import_node_os3 = __toESM(require("node:os"), 1);
function defaultHostDisplayName() {
  try {
    const name = import_node_os3.default.hostname().trim();
    if (name) {
      return `DoReMi (${name})`.slice(0, 48);
    }
  } catch {
  }
  return "DoReMi Personal Host";
}
function buildAlbumKey(title, artist) {
  const raw = `${title.normalize("NFC").toLowerCase()}::${artist.normalize("NFC").toLowerCase()}`;
  return import_node_crypto4.default.createHash("sha1").update(raw).digest("hex").slice(0, 16);
}
var HOST_POWER_POLICY_PREF_KEY = "connect.host.power_policy";
function normalizePowerPolicy(raw) {
  if (raw === "keep-awake-streaming" || raw === "keep-awake-host-on") {
    return raw;
  }
  return "follow-system";
}
var ConnectRepository = class {
  constructor(db) {
    this.db = db;
  }
  db;
  getHostPowerPolicy() {
    try {
      const row = this.db.prepare("SELECT value_json FROM app_preferences WHERE key = ?").get(HOST_POWER_POLICY_PREF_KEY);
      if (!row?.value_json) {
        return "follow-system";
      }
      const parsed = JSON.parse(row.value_json);
      return normalizePowerPolicy(parsed);
    } catch {
      return "follow-system";
    }
  }
  setHostPowerPolicy(policy) {
    const clean = normalizePowerPolicy(policy);
    const current = this.getHostPowerPolicy();
    if (current === clean) {
      return clean;
    }
    this.db.prepare(
      `INSERT INTO app_preferences (key, value_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`
    ).run(HOST_POWER_POLICY_PREF_KEY, JSON.stringify(clean), (/* @__PURE__ */ new Date()).toISOString());
    return clean;
  }
  getLibraryStateToken() {
    try {
      const row = this.db.prepare(
        `SELECT
             (SELECT COUNT(*) FROM tracks) AS tc,
             (SELECT COALESCE(MAX(updated_at), '') FROM tracks) AS tu,
             (SELECT COALESCE(MAX(updated_at), '') FROM track_artwork) AS au,
             (SELECT COALESCE(MAX(updated_at), '') FROM track_lyrics) AS lu,
             (SELECT COUNT(*) FROM connect_shared_sources WHERE enabled = 1) AS sc`
      ).get();
      if (!row) return "0::::0";
      return `${row.tc}:${row.tu}:${row.au}:${row.lu}:${row.sc}`;
    } catch {
      return "0::::0";
    }
  }
  getHostConfig() {
    const powerPolicy = this.getHostPowerPolicy();
    const row = this.db.prepare("SELECT * FROM connect_host_config WHERE id = 1").get();
    if (!row) {
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const displayName = defaultHostDisplayName();
      this.db.prepare(
        `INSERT OR IGNORE INTO connect_host_config
           (id, enabled, auto_start, display_name, port, bind_address, max_active_clients, max_requests_per_device, max_global_requests, updated_at)
           VALUES (1, 0, 0, ?, ?, 'auto-private', ?, ?, ?, ?)`
      ).run(
        displayName,
        CONNECT_DEFAULT_PORT,
        CONNECT_DEFAULT_MAX_CLIENTS,
        CONNECT_DEFAULT_MAX_REQUESTS_PER_DEVICE,
        CONNECT_DEFAULT_MAX_GLOBAL_REQUESTS,
        now
      );
      return {
        enabled: false,
        autoStart: false,
        displayName,
        port: CONNECT_DEFAULT_PORT,
        bindAddress: "auto-private",
        resourceLimits: {
          maxActiveClients: CONNECT_DEFAULT_MAX_CLIENTS,
          maxRequestsPerDevice: CONNECT_DEFAULT_MAX_REQUESTS_PER_DEVICE,
          maxGlobalRequests: CONNECT_DEFAULT_MAX_GLOBAL_REQUESTS
        },
        powerPolicy,
        remoteProvider: "tailscale-funnel",
        remotePublicPort: 443,
        remoteMountPath: CONNECT_REMOTE_DEFAULT_MOUNT_PATH,
        remoteEndpointGeneration: 1,
        remoteUserAcknowledged: false,
        updatedAt: now
      };
    }
    const remotePort = isAllowedFunnelPublicPort(row.remote_public_port) ? row.remote_public_port : 443;
    const remoteMount = normalizeRemoteMountPath(row.remote_mount_path) ?? CONNECT_REMOTE_DEFAULT_MOUNT_PATH;
    return {
      enabled: row.enabled === 1,
      autoStart: row.auto_start === 1,
      displayName: row.display_name || defaultHostDisplayName(),
      port: row.port,
      bindAddress: row.bind_address || "auto-private",
      resourceLimits: {
        maxActiveClients: Math.max(1, Math.min(10, row.max_active_clients)),
        maxRequestsPerDevice: Math.max(
          CONNECT_DEFAULT_MAX_REQUESTS_PER_DEVICE,
          Math.min(32, row.max_requests_per_device)
        ),
        maxGlobalRequests: Math.max(
          CONNECT_DEFAULT_MAX_GLOBAL_REQUESTS,
          Math.min(96, row.max_global_requests)
        )
      },
      powerPolicy,
      remoteProvider: "tailscale-funnel",
      remotePublicPort: remotePort,
      remoteMountPath: remoteMount,
      remoteEndpointGeneration: Math.max(1, row.remote_endpoint_generation ?? 1),
      remoteUserAcknowledged: row.remote_user_acknowledged === 1,
      updatedAt: row.updated_at
    };
  }
  updateHostConfig(patch) {
    const current = this.getHostConfig();
    if (patch.powerPolicy !== void 0) {
      this.setHostPowerPolicy(patch.powerPolicy);
    }
    const nextEnabled = patch.enabled !== void 0 ? patch.enabled : current.enabled;
    const nextAutoStart = patch.autoStart !== void 0 ? patch.autoStart : current.autoStart;
    const nextName = typeof patch.displayName === "string" && patch.displayName.trim().length > 0 ? patch.displayName.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 48) : current.displayName;
    const nextPort = typeof patch.port === "number" && Number.isInteger(patch.port) && (patch.port === 0 || patch.port >= 1024 && patch.port <= 65535) ? patch.port : current.port;
    const nextBind = typeof patch.bindAddress === "string" && patch.bindAddress.trim().length > 0 ? patch.bindAddress.trim().slice(0, 64) : current.bindAddress;
    const nextMaxClients = typeof patch.maxActiveClients === "number" && Number.isInteger(patch.maxActiveClients) ? Math.max(1, Math.min(10, patch.maxActiveClients)) : current.resourceLimits.maxActiveClients;
    const nextRemotePort = isAllowedFunnelPublicPort(patch.remotePublicPort) ? patch.remotePublicPort : current.remotePublicPort ?? 443;
    const nextRemoteAck = patch.remoteUserAcknowledged !== void 0 ? patch.remoteUserAcknowledged : Boolean(current.remoteUserAcknowledged);
    const rowChanged = nextEnabled !== current.enabled || nextAutoStart !== current.autoStart || nextName !== current.displayName || nextPort !== current.port || nextBind !== current.bindAddress || nextMaxClients !== current.resourceLimits.maxActiveClients || nextRemotePort !== (current.remotePublicPort ?? 443) || nextRemoteAck !== Boolean(current.remoteUserAcknowledged);
    if (rowChanged) {
      const now = (/* @__PURE__ */ new Date()).toISOString();
      this.db.prepare(
        `UPDATE connect_host_config
           SET enabled = ?, auto_start = ?, display_name = ?, port = ?, bind_address = ?, max_active_clients = ?,
               remote_public_port = ?, remote_user_acknowledged = ?, updated_at = ?
           WHERE id = 1`
      ).run(
        nextEnabled ? 1 : 0,
        nextAutoStart ? 1 : 0,
        nextName,
        nextPort,
        nextBind,
        nextMaxClients,
        nextRemotePort,
        nextRemoteAck ? 1 : 0,
        now
      );
    }
    return this.getHostConfig();
  }
  getOwnedRemoteRoute() {
    this.getHostConfig();
    const row = this.db.prepare("SELECT remote_owned_route_json FROM connect_host_config WHERE id = 1").get();
    if (!row?.remote_owned_route_json) {
      return null;
    }
    try {
      const parsed = JSON.parse(row.remote_owned_route_json);
      if (parsed && parsed.providerId === "tailscale-funnel" && typeof parsed.publicOrigin === "string" && isAllowedFunnelPublicPort(parsed.publicPort) && typeof parsed.mountPath === "string" && typeof parsed.localTarget === "string" && typeof parsed.createdAt === "string") {
        return parsed;
      }
    } catch {
    }
    return null;
  }
  setOwnedRemoteRoute(route) {
    this.getHostConfig();
    this.db.prepare("UPDATE connect_host_config SET remote_owned_route_json = ?, updated_at = ? WHERE id = 1").run(route ? JSON.stringify(route) : null, (/* @__PURE__ */ new Date()).toISOString());
  }
  bumpRemoteEndpointGeneration() {
    const current = this.getHostConfig();
    const nextGen = (current.remoteEndpointGeneration ?? 1) + 1;
    this.db.prepare("UPDATE connect_host_config SET remote_endpoint_generation = ?, updated_at = ? WHERE id = 1").run(nextGen, (/* @__PURE__ */ new Date()).toISOString());
    return nextGen;
  }
  // ---------------------------------------------------------------------------
  // Explicit Shared Sources
  // ---------------------------------------------------------------------------
  listSharedSourceRoots() {
    const rows = this.db.prepare(
      `SELECT
           s.id,
           s.root_id,
           s.enabled AS source_enabled,
           s.added_at,
           r.original_path,
           r.normalized_path,
           r.status,
           r.enabled AS root_enabled
         FROM connect_shared_sources s
         INNER JOIN library_roots r ON r.id = s.root_id
         ORDER BY s.added_at ASC`
    ).all();
    const allTracks = this.db.prepare("SELECT normalized_path, status FROM tracks").all();
    return rows.map((row) => {
      const enabled = row.source_enabled === 1 && row.root_enabled !== 0;
      const available = row.status === "available";
      const count = allTracks.reduce(
        (acc, t) => acc + (isNormalizedPathWithinRoot(t.normalized_path, row.normalized_path) ? 1 : 0),
        0
      );
      const parts = row.original_path.replace(/[\\/]+$/, "").split(/[\\/]/);
      const folderName = parts[parts.length - 1] || row.original_path;
      return {
        id: row.id,
        rootId: row.root_id,
        folderName,
        originalPath: row.original_path,
        normalizedPath: row.normalized_path,
        enabled,
        available,
        trackCount: count,
        addedAt: row.added_at
      };
    });
  }
  addSharedSource(rootId) {
    const root = this.db.prepare("SELECT * FROM library_roots WHERE id = ?").get(rootId);
    if (!root) {
      throw new Error("Th\u01B0 m\u1EE5c ngu\u1ED3n kh\xF4ng t\u1ED3n t\u1EA1i trong th\u01B0 vi\u1EC7n DoReMi.");
    }
    const existing = this.db.prepare("SELECT id FROM connect_shared_sources WHERE root_id = ?").get(rootId);
    if (existing) {
      this.db.prepare("UPDATE connect_shared_sources SET enabled = 1 WHERE id = ?").run(existing.id);
      return root;
    }
    this.db.prepare(
      "INSERT INTO connect_shared_sources (id, root_id, enabled, added_at) VALUES (?, ?, 1, ?)"
    ).run(import_node_crypto4.default.randomUUID(), rootId, (/* @__PURE__ */ new Date()).toISOString());
    return root;
  }
  removeSharedSource(rootId) {
    const res = this.db.prepare("DELETE FROM connect_shared_sources WHERE root_id = ?").run(rootId);
    return res.changes > 0;
  }
  getActiveSharedNormalizedRoots() {
    const rows = this.db.prepare(
      `SELECT r.id AS rootId, r.original_path AS originalPath, r.normalized_path AS normalizedPath
         FROM connect_shared_sources s
         INNER JOIN library_roots r ON r.id = s.root_id
         WHERE s.enabled = 1 AND COALESCE(r.enabled, 1) = 1 AND r.status = 'available'`
    ).all();
    return rows;
  }
  /**
   * Returns all shared TrackRecords filtered strictly to active shared library roots,
   * using existing SQLite metadata & overrides without exposing paths to clients.
   */
  getSharedTracksRaw(allTrackRepoFindAll) {
    const activeRoots = this.getActiveSharedNormalizedRoots();
    if (activeRoots.length === 0) {
      return [];
    }
    const allTracks = allTrackRepoFindAll();
    const matched = [];
    for (const track of allTracks) {
      if (track.status === "missing") {
        continue;
      }
      const root = activeRoots.find(
        (r) => isNormalizedPathWithinRoot(track.normalized_path, r.normalizedPath)
      );
      if (root) {
        matched.push({ track, matchedRoot: root });
      }
    }
    return matched;
  }
  findSharedTrackForStream(track) {
    const activeRoots = this.getActiveSharedNormalizedRoots();
    let best = null;
    for (const root of activeRoots) {
      if (isNormalizedPathWithinRoot(track.normalized_path, root.normalizedPath)) {
        if (!best || root.normalizedPath.length > best.normalizedPath.length) {
          best = root;
        }
      }
    }
    return best;
  }
  buildRemoteLibraryView(hostId, hostDisplayName, allTracks, artworkMap, lyricsIds) {
    const activeRoots = this.getActiveSharedNormalizedRoots();
    const tracks = [];
    const albumMap = /* @__PURE__ */ new Map();
    const albumByTrackId = /* @__PURE__ */ new Map();
    const artistMap = /* @__PURE__ */ new Map();
    if (activeRoots.length > 0) {
      for (const t of allTracks) {
        if (t.status === "missing") {
          continue;
        }
        const inside = activeRoots.some(
          (r) => isNormalizedPathWithinRoot(t.normalized_path, r.normalizedPath)
        );
        if (!inside) {
          continue;
        }
        const artRow = artworkMap.get(t.id);
        const artHash = artRow?.custom_hash ?? artRow?.embedded_hash ?? artRow?.folder_hash ?? null;
        const hasArtwork = Boolean(artHash);
        const hasLyrics = lyricsIds.has(t.id);
        const dto = {
          trackId: t.id,
          title: t.title,
          artist: t.artist || "Unknown Artist",
          album: t.album,
          albumArtist: t.album_artist ?? null,
          genre: t.genre ?? null,
          year: t.year ?? null,
          trackNumber: t.track_number ?? null,
          trackTotal: t.track_total ?? null,
          discNumber: t.disc_number ?? null,
          discTotal: t.disc_total ?? null,
          durationMs: t.duration_ms,
          codec: t.codec,
          container: t.container,
          sampleRateHz: t.sample_rate_hz,
          bitDepth: t.bit_depth,
          bitrateBps: t.bitrate_bps,
          channels: t.channels ?? null,
          fileSizeBytes: t.file_size_bytes,
          sourceRevision: `${t.file_size_bytes ?? 0}:${Math.trunc(t.modified_at_ms ?? 0)}`,
          availabilityState: t.availability_state ?? (t.status === "error" ? "access_error" : "available"),
          hasArtwork,
          artworkHash: artHash,
          hasLyrics
        };
        tracks.push(dto);
        const { title: albumTitle, artist: albumArtist, variant, edition } = albumGrouping(t);
        const albumKey = buildAlbumKey(albumTitle, variant ? `${albumArtist}\0${variant}` : albumArtist);
        albumByTrackId.set(dto.trackId, albumKey);
        dto.albumKey = albumKey;
        const existingAlbum = albumMap.get(albumKey);
        if (!existingAlbum) {
          albumMap.set(albumKey, {
            albumKey,
            edition,
            title: albumTitle,
            artist: albumArtist,
            year: dto.year,
            trackCount: 1,
            totalDurationMs: dto.durationMs ?? 0,
            coverTrackId: hasArtwork ? dto.trackId : null,
            coverHash: artHash
          });
        } else {
          existingAlbum.trackCount += 1;
          existingAlbum.totalDurationMs += dto.durationMs ?? 0;
          if (!existingAlbum.coverTrackId && hasArtwork) {
            existingAlbum.coverTrackId = dto.trackId;
            existingAlbum.coverHash = artHash;
          }
          if (!existingAlbum.year && dto.year) {
            existingAlbum.year = dto.year;
          }
        }
        const artistName = dto.artist || "Unknown Artist";
        const artistKey = artistName.normalize("NFC").toLowerCase();
        const existingArtist = artistMap.get(artistKey);
        if (!existingArtist) {
          artistMap.set(artistKey, {
            name: artistName,
            trackCount: 1,
            albums: /* @__PURE__ */ new Set([albumKey])
          });
        } else {
          existingArtist.trackCount += 1;
          existingArtist.albums.add(albumKey);
        }
      }
    }
    const albums = Array.from(albumMap.values()).sort(
      (a, b) => a.title.localeCompare(b.title, "vi")
    );
    const artists = Array.from(artistMap.values()).map((a) => ({
      name: a.name,
      trackCount: a.trackCount,
      albumCount: a.albums.size
    })).sort((a, b) => a.name.localeCompare(b.name, "vi"));
    return {
      summary: {
        hostId,
        hostDisplayName,
        totalSharedTracks: tracks.length,
        totalAlbums: albums.length,
        totalArtists: artists.length,
        sharedSourceCount: activeRoots.length,
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      },
      tracks,
      albums,
      albumByTrackId,
      artists
    };
  }
  // ---------------------------------------------------------------------------
  // Authorized Devices
  // ---------------------------------------------------------------------------
  listAuthorizedDevices() {
    const rows = this.db.prepare("SELECT * FROM connect_authorized_devices ORDER BY enrolled_at DESC").all();
    return rows.map((row) => this.mapDeviceRow(row));
  }
  findDeviceById(deviceId) {
    const row = this.db.prepare("SELECT * FROM connect_authorized_devices WHERE device_id = ?").get(deviceId);
    if (!row) {
      return null;
    }
    return this.mapDeviceRow(row);
  }
  mapDeviceRow(row) {
    return {
      deviceId: row.device_id,
      displayName: row.display_name,
      platform: row.platform,
      authState: row.auth_state,
      tokenHash: row.token_hash,
      tokenSalt: row.token_salt,
      enrolledAt: row.enrolled_at,
      lastActivityAt: row.last_activity_at,
      lastIp: row.last_ip,
      revokedAt: row.revoked_at,
      remoteAccessEnabled: row.remote_access_enabled === 1,
      remoteTokenHash: row.remote_token_hash ?? "",
      remoteTokenSalt: row.remote_token_salt ?? "",
      remoteGrantedAt: row.remote_granted_at ?? null
    };
  }
  insertAuthorizedDevice(device) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `INSERT INTO connect_authorized_devices
         (device_id, display_name, platform, auth_state, token_hash, token_salt, enrolled_at, last_activity_at, last_ip, revoked_at)
         VALUES (?, ?, ?, 'authorized', ?, ?, ?, ?, ?, NULL)`
    ).run(
      device.deviceId,
      device.displayName,
      device.platform,
      device.tokenHash,
      device.tokenSalt,
      now,
      now,
      device.lastIp
    );
    return this.findDeviceById(device.deviceId);
  }
  renameDevice(deviceId, displayName) {
    const cleaned = displayName.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 48);
    if (!cleaned) {
      return false;
    }
    const res = this.db.prepare("UPDATE connect_authorized_devices SET display_name = ? WHERE device_id = ?").run(cleaned, deviceId);
    return res.changes > 0;
  }
  touchDeviceActivity(deviceId, ip) {
    this.db.prepare(
      "UPDATE connect_authorized_devices SET last_activity_at = ?, last_ip = COALESCE(?, last_ip) WHERE device_id = ?"
    ).run((/* @__PURE__ */ new Date()).toISOString(), ip, deviceId);
  }
  updateDeviceTokenHash(deviceId, tokenHash, tokenSalt) {
    const res = this.db.prepare(
      `UPDATE connect_authorized_devices
         SET token_hash = ?, token_salt = ?, last_activity_at = ?
         WHERE device_id = ? AND auth_state = 'authorized'`
    ).run(tokenHash, tokenSalt, (/* @__PURE__ */ new Date()).toISOString(), deviceId);
    return res.changes > 0;
  }
  setDeviceRemoteAccess(deviceId, enabled) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (enabled) {
      const res2 = this.db.prepare(
        `UPDATE connect_authorized_devices
           SET remote_access_enabled = 1, remote_granted_at = COALESCE(remote_granted_at, ?)
           WHERE device_id = ? AND auth_state = 'authorized'`
      ).run(now, deviceId);
      return res2.changes > 0;
    }
    const res = this.db.prepare(
      `UPDATE connect_authorized_devices
         SET remote_access_enabled = 0, remote_token_hash = '', remote_token_salt = '', remote_granted_at = NULL
         WHERE device_id = ?`
    ).run(deviceId);
    return res.changes > 0;
  }
  updateDeviceRemoteTokenHash(deviceId, remoteTokenHash, remoteTokenSalt) {
    const res = this.db.prepare(
      `UPDATE connect_authorized_devices
         SET remote_token_hash = ?, remote_token_salt = ?, last_activity_at = ?
         WHERE device_id = ? AND auth_state = 'authorized' AND remote_access_enabled = 1`
    ).run(remoteTokenHash, remoteTokenSalt, (/* @__PURE__ */ new Date()).toISOString(), deviceId);
    return res.changes > 0;
  }
  revokeDevice(deviceId) {
    const res = this.db.prepare(
      `UPDATE connect_authorized_devices
         SET auth_state = 'revoked', token_hash = '', token_salt = '',
             remote_access_enabled = 0, remote_token_hash = '', remote_token_salt = '', remote_granted_at = NULL,
             revoked_at = ?
         WHERE device_id = ?`
    ).run((/* @__PURE__ */ new Date()).toISOString(), deviceId);
    return res.changes > 0;
  }
  removeDevice(deviceId) {
    const res = this.db.prepare("DELETE FROM connect_authorized_devices WHERE device_id = ?").run(deviceId);
    return res.changes > 0;
  }
  // ---------------------------------------------------------------------------
  // Remembered Hosts (Connect Client)
  // ---------------------------------------------------------------------------
  mapRememberedHostRow(row) {
    let remoteEndpoint = null;
    if (row.remote_descriptor_json) {
      try {
        const parsed = JSON.parse(row.remote_descriptor_json);
        const check = validateRemoteEndpointDescriptorShape(parsed, { allowExpired: true });
        if (check.ok) {
          remoteEndpoint = check.descriptor;
        }
      } catch {
        remoteEndpoint = null;
      }
    }
    let connectionMode = "lan-only";
    let pref = "lan-direct";
    if (row.preferred_transport === "automatic") {
      connectionMode = "automatic";
      pref = "lan-direct";
    } else if (row.preferred_transport === "remote-only" || row.preferred_transport === "remote-https") {
      connectionMode = "remote-only";
      pref = "remote-https";
    }
    return {
      hostId: row.host_id,
      displayName: row.display_name,
      lastAddress: row.last_address,
      port: row.port,
      pinnedFingerprint: row.pinned_fingerprint,
      shortFingerprint: row.short_fingerprint,
      deviceId: row.device_id,
      apiVersion: row.api_version,
      credentialRef: row.credential_ref,
      connectionMode,
      preferredTransport: pref,
      remoteEndpoint,
      remoteCredentialRef: row.remote_credential_ref ?? null,
      hasRemoteCredential: Boolean(row.remote_credential_ref),
      lastRemoteConnectedAt: row.last_remote_connected_at ?? null,
      lastConnectedAt: row.last_connected_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
  listRememberedHosts() {
    const rows = this.db.prepare("SELECT * FROM connect_remembered_hosts ORDER BY COALESCE(last_connected_at, updated_at) DESC").all();
    return rows.map((row) => this.mapRememberedHostRow(row));
  }
  findRememberedHost(hostId) {
    const row = this.db.prepare("SELECT * FROM connect_remembered_hosts WHERE host_id = ?").get(hostId);
    if (!row) {
      return null;
    }
    return this.mapRememberedHostRow(row);
  }
  upsertRememberedHost(host) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const initialMode = host.connectionMode ?? "automatic";
    this.db.prepare(
      `INSERT INTO connect_remembered_hosts
         (host_id, display_name, last_address, port, pinned_fingerprint, short_fingerprint, device_id, api_version, credential_ref, preferred_transport, last_connected_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(host_id) DO UPDATE SET
           display_name = excluded.display_name,
           last_address = excluded.last_address,
           port = excluded.port,
           pinned_fingerprint = excluded.pinned_fingerprint,
           short_fingerprint = excluded.short_fingerprint,
           device_id = excluded.device_id,
           api_version = excluded.api_version,
           credentialRef_noop: NULL,
           credential_ref = excluded.credential_ref,
           last_connected_at = COALESCE(excluded.last_connected_at, connect_remembered_hosts.last_connected_at),
           updated_at = excluded.updated_at`.replace("credentialRef_noop: NULL,\n           ", "")
    ).run(
      host.hostId,
      host.displayName,
      host.lastAddress,
      host.port,
      host.pinnedFingerprint,
      host.shortFingerprint,
      host.deviceId,
      host.apiVersion,
      host.credentialRef,
      initialMode,
      host.lastConnectedAt ?? now,
      now,
      now
    );
    return this.findRememberedHost(host.hostId);
  }
  touchRememberedHostEndpoint(hostId, address, port) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `UPDATE connect_remembered_hosts
         SET last_address = ?, port = ?, last_connected_at = ?, updated_at = ?
         WHERE host_id = ?`
    ).run(address, port, now, now, hostId);
  }
  touchRememberedHostRemoteConnected(hostId) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.db.prepare(
      `UPDATE connect_remembered_hosts
         SET last_remote_connected_at = ?, last_connected_at = ?, updated_at = ?
         WHERE host_id = ?`
    ).run(now, now, now, hostId);
  }
  setRememberedHostConnectionMode(hostId, mode) {
    const validMode = mode === "automatic" || mode === "remote-only" ? mode : "lan-only";
    const res = this.db.prepare(
      `UPDATE connect_remembered_hosts
         SET preferred_transport = ?, updated_at = ?
         WHERE host_id = ?`
    ).run(validMode, (/* @__PURE__ */ new Date()).toISOString(), hostId);
    return res.changes > 0;
  }
  setRememberedHostPreferredTransport(hostId, mode) {
    return this.setRememberedHostConnectionMode(
      hostId,
      mode === "remote-https" ? "remote-only" : "lan-only"
    );
  }
  saveRememberedHostRemoteAssociation(params) {
    const res = this.db.prepare(
      `UPDATE connect_remembered_hosts
         SET remote_descriptor_json = ?, remote_credential_ref = ?, updated_at = ?
         WHERE host_id = ?`
    ).run(
      params.descriptor ? JSON.stringify(params.descriptor) : null,
      params.remoteCredentialRef,
      (/* @__PURE__ */ new Date()).toISOString(),
      params.hostId
    );
    return res.changes > 0;
  }
  removeRememberedHost(hostId) {
    const existing = this.findRememberedHost(hostId);
    if (!existing) {
      return null;
    }
    this.db.prepare("DELETE FROM connect_remembered_hosts WHERE host_id = ?").run(hostId);
    return existing;
  }
};
function paginateItems(items, rawOffset, rawLimit) {
  const offset = clampConnectPageOffset(rawOffset);
  const limit = clampConnectPageLimit(rawLimit);
  const sliced = items.slice(offset, offset + limit);
  return {
    items: sliced,
    total: items.length,
    offset,
    limit,
    hasMore: offset + sliced.length < items.length
  };
}
function toPublicAuthorizedDevice(row, runtime) {
  return {
    deviceId: row.deviceId,
    displayName: row.displayName,
    platform: row.platform,
    authState: row.authState,
    enrolledAt: row.enrolledAt,
    lastActivityAt: row.lastActivityAt,
    lastIp: row.lastIp,
    revokedAt: row.revokedAt,
    remoteAccessEnabled: row.remoteAccessEnabled,
    remoteGrantedAt: row.remoteGrantedAt,
    isConnected: runtime.isConnected,
    activeSessionCount: runtime.activeSessionCount
  };
}

// src/main/services/connect/host-service.ts
var import_node_fs4 = require("node:fs");
var import_promises4 = __toESM(require("node:fs/promises"), 1);
var import_node_util = require("node:util");
var import_node_http2 = __toESM(require("node:http"), 1);

// src/shared/utils/natural-sort.ts
var NATURAL_COLLATOR = new Intl.Collator("vi", {
  numeric: true,
  sensitivity: "base"
});
function naturalCompare(a, b) {
  const left = (a ?? "").normalize("NFC");
  const right = (b ?? "").normalize("NFC");
  if (left === right) {
    return 0;
  }
  const cmp = NATURAL_COLLATOR.compare(left, right);
  if (cmp !== 0) {
    return cmp;
  }
  return left.localeCompare(right, "vi", { numeric: true });
}
function extractFileNameFromPath(filePath) {
  if (!filePath) {
    return "";
  }
  const normalized = filePath.replace(/\//g, "\\");
  const lastSep = normalized.lastIndexOf("\\");
  return lastSep >= 0 ? normalized.slice(lastSep + 1) : normalized;
}

// src/shared/utils/album-sort.ts
var ORDINAL_TAG_PATTERN = /^\s*0*(\d+)(?:\s*(?:\/|of)\s*\d+)?\s*$/i;
function parseAlbumOrdinal(value) {
  if (typeof value === "number") {
    if (Number.isFinite(value) && value >= 1) {
      return Math.trunc(value);
    }
    return null;
  }
  if (typeof value === "string") {
    const match = ORDINAL_TAG_PATTERN.exec(value);
    if (!match) {
      return null;
    }
    const parsed = Number.parseInt(match[1], 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : null;
  }
  return null;
}
function getEffectiveTrackFileName(track) {
  const explicit = (track.fileName ?? track.file_name ?? "").trim();
  if (explicit) {
    return explicit;
  }
  const pathStr = (track.original_path ?? track.filePathDisplay ?? "").trim();
  if (pathStr) {
    const extracted = extractFileNameFromPath(pathStr);
    if (extracted) {
      return extracted;
    }
  }
  return (track.title ?? "").trim();
}
function getEffectiveStableId(track) {
  return track.id ?? track.trackId ?? "";
}
function compareAlbumTracksCanonical(a, b) {
  const discA = parseAlbumOrdinal(a.discNumber ?? a.disc_number) ?? 1;
  const discB = parseAlbumOrdinal(b.discNumber ?? b.disc_number) ?? 1;
  if (discA !== discB) {
    return discA - discB;
  }
  const trackA = parseAlbumOrdinal(a.trackNumber ?? a.track_number);
  const trackB = parseAlbumOrdinal(b.trackNumber ?? b.track_number);
  const effectiveA = trackA ?? Number.MAX_SAFE_INTEGER;
  const effectiveB = trackB ?? Number.MAX_SAFE_INTEGER;
  if (effectiveA !== effectiveB) {
    return effectiveA - effectiveB;
  }
  const fileCmp = naturalCompare(getEffectiveTrackFileName(a), getEffectiveTrackFileName(b));
  if (fileCmp !== 0) {
    return fileCmp;
  }
  const titleCmp = naturalCompare(a.title ?? "", b.title ?? "");
  if (titleCmp !== 0) {
    return titleCmp;
  }
  return getEffectiveStableId(a).localeCompare(getEffectiveStableId(b));
}

// src/main/services/connect/audio-streaming-service.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_stream = require("node:stream");
var import_promises = require("node:stream/promises");
var MAX_HOST_STREAM_TRACES = 64;
var ConnectAudioStreamingService = class {
  fsGuard;
  budget;
  recentTraces = [];
  constructor(options) {
    this.fsGuard = options.fsGuard;
    this.budget = options.budget;
  }
  getRecentTraces() {
    return [...this.recentTraces];
  }
  clearTraces() {
    this.recentTraces.length = 0;
  }
  recordTrace(entry) {
    this.recentTraces.unshift(entry);
    if (this.recentTraces.length > MAX_HOST_STREAM_TRACES) {
      this.recentTraces.length = MAX_HOST_STREAM_TRACES;
    }
  }
  async handleStreamRequest(params) {
    const { req, res, trackId, deviceId, deviceName, transport } = params;
    const startedAtMs = Date.now();
    const started = performance.now();
    const method = (req.method || "GET").toUpperCase();
    const rawRangeHeader = typeof req.headers.range === "string" ? req.headers.range : null;
    const rawCorrelation = req.headers["x-doremi-correlation"];
    const correlationId = typeof rawCorrelation === "string" && rawCorrelation.trim().length > 0 ? rawCorrelation.trim().slice(0, 64) : null;
    const traceBase = {
      timestamp: new Date(startedAtMs).toISOString(),
      correlationId,
      deviceId,
      trackId,
      method,
      rangeHeader: rawRangeHeader
    };
    if (method !== "GET" && method !== "HEAD") {
      res.writeHead(405, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: "METHOD_NOT_ALLOWED", message: "Use GET or HEAD." }));
      this.recordTrace({
        ...traceBase,
        statusCode: 405,
        errorCode: "METHOD_NOT_ALLOWED",
        bytesSent: 0,
        durationMs: Date.now() - startedAtMs
      });
      return;
    }
    const hint = req.headers["x-doremi-stream-intent"];
    let intent = "playback";
    switch (hint) {
      case void 0:
        break;
      case "playback":
      case "seek":
      case "recovery":
      case "read-ahead":
      case "warmup":
        intent = hint;
        break;
      default:
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ code: "INVALID_STREAM_INTENT" }));
        return;
    }
    if ((intent === "read-ahead" || intent === "warmup") && (method !== "GET" || !/^bytes=\d+-\d+$/.test(rawRangeHeader ?? ""))) {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: "INVALID_STREAM_INTENT" }));
      return;
    }
    const clientCheck = this.budget.canStartPlaybackStream(deviceId);
    if (!clientCheck.ok) {
      res.writeHead(429, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: "CLIENT_LIMIT_REACHED", message: clientCheck.reason }));
      this.recordTrace({
        ...traceBase,
        statusCode: 429,
        errorCode: "CLIENT_LIMIT_REACHED",
        bytesSent: 0,
        durationMs: Date.now() - startedAtMs
      });
      return;
    }
    const resolved = await this.fsGuard.resolveAuthorizedAudioFile(trackId);
    if (res.destroyed || req.socket.destroyed) {
      if (resolved.ok) await resolved.handle.close().catch(() => {
      });
      this.recordTrace({
        ...traceBase,
        statusCode: 499,
        errorCode: "CLIENT_DISCONNECTED",
        bytesSent: 0,
        durationMs: Date.now() - startedAtMs
      });
      return;
    }
    if (!resolved.ok) {
      res.writeHead(resolved.status, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: resolved.code, message: resolved.message }));
      this.recordTrace({
        ...traceBase,
        statusCode: resolved.status,
        errorCode: resolved.code,
        bytesSent: 0,
        durationMs: Date.now() - startedAtMs
      });
      return;
    }
    const { size: fileSize, handle, rootId, realPath } = resolved;
    if (params.isStillAuthorized && !params.isStillAuthorized()) {
      await handle.close().catch(() => {
      });
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: "ACCESS_REVOKED" }));
      return;
    }
    const ext = extractFileExtension(realPath);
    const contentType = getMimeTypeForExtension(ext);
    const rangeHeader = rawRangeHeader;
    if (rangeHeader && rangeHeader.includes(",")) {
      await handle.close().catch(() => {
      });
      res.writeHead(416, {
        "Content-Range": `bytes */${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Type": "application/json"
      });
      res.end(
        JSON.stringify({
          code: "MULTI_RANGE_UNSUPPORTED",
          message: "Multi-part byte ranges are not supported; issue a single byte range."
        })
      );
      this.recordTrace({
        ...traceBase,
        statusCode: 416,
        errorCode: "MULTI_RANGE_UNSUPPORTED",
        bytesSent: 0,
        durationMs: Date.now() - startedAtMs
      });
      return;
    }
    const rangeResult = parseByteRangeHeader(rangeHeader, fileSize);
    if (!rangeResult.ok) {
      await handle.close().catch(() => {
      });
      res.writeHead(416, {
        "Content-Range": `bytes */${fileSize}`,
        "Accept-Ranges": "bytes"
      });
      res.end();
      this.recordTrace({
        ...traceBase,
        statusCode: 416,
        errorCode: "INVALID_RANGE",
        bytesSent: 0,
        durationMs: Date.now() - startedAtMs
      });
      return;
    }
    const { start, end, isPartial } = rangeResult;
    const contentLength = end - start + 1;
    if ((intent === "read-ahead" || intent === "warmup") && contentLength > 256 * 1024) {
      await handle.close().catch(() => {
      });
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: "INVALID_STREAM_INTENT" }));
      return;
    }
    const roundedMtimeMs = Math.round(resolved.mtimeMs);
    const sourceRev = `${fileSize}:${roundedMtimeMs}`;
    const responseHeaders = {
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
      "Content-Length": String(contentLength),
      "Cache-Control": "no-store",
      "ETag": `"doremi-${resolved.track.id}-${fileSize}-${roundedMtimeMs}"`,
      "X-DoReMi-Source-Revision": sourceRev,
      "X-DoReMi-Transfer-Mode": "direct-original",
      "X-DoReMi-Stream-Admission": "v1"
    };
    if (correlationId) {
      responseHeaders["X-DoReMi-Correlation"] = correlationId;
    }
    if (isPartial) {
      responseHeaders["Content-Range"] = `bytes ${start}-${end}/${fileSize}`;
    }
    if (method === "HEAD") {
      await handle.close().catch(() => {
      });
      res.writeHead(isPartial ? 206 : 200, responseHeaders);
      res.end();
      this.recordTrace({
        ...traceBase,
        statusCode: isPartial ? 206 : 200,
        errorCode: null,
        bytesSent: 0,
        durationMs: Date.now() - startedAtMs
      });
      return;
    }
    const session = this.budget.registerStreamSession({
      deviceId,
      deviceName,
      trackId: resolved.track.id,
      rootId,
      isPartial,
      transport: transport ?? "lan-direct",
      intent
    });
    if (!session.accepted) {
      await handle.close().catch(() => {
      });
      res.writeHead(429, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: session.code }));
      this.recordTrace({
        ...traceBase,
        statusCode: 429,
        errorCode: session.code,
        bytesSent: 0,
        durationMs: performance.now() - started,
        intent,
        admission: "denied",
        transport
      });
      return;
    }
    const readStream = import_node_fs.default.createReadStream(realPath, {
      fd: handle.fd,
      autoClose: false,
      start,
      end,
      highWaterMark: CONNECT_STREAM_HIGH_WATER_MARK
    });
    let bytesSentInStream = 0;
    let firstByteMs = null;
    const meter = new import_node_stream.Transform({
      transform(chunk, _enc, callback) {
        firstByteMs ??= performance.now() - started;
        session.recordBytesRead(chunk.length);
        session.recordBytesSent(chunk.length);
        bytesSentInStream += chunk.length;
        callback(null, chunk);
      }
    });
    const statusCode = isPartial ? 206 : 200;
    let streamErrorCode = null;
    try {
      res.writeHead(statusCode, responseHeaders);
      await (0, import_promises.pipeline)(readStream, meter, res, { signal: session.signal });
    } catch (err) {
      streamErrorCode = session.signal.aborted ? "SESSION_ABORTED" : "CLIENT_DISCONNECTED";
      void err;
    } finally {
      readStream.destroy();
      meter.destroy();
      await handle.close().catch(() => {
      });
      session.finish();
      this.recordTrace({
        ...traceBase,
        statusCode,
        errorCode: streamErrorCode,
        bytesSent: bytesSentInStream,
        durationMs: performance.now() - started,
        intent,
        admission: "accepted",
        transport,
        firstByteMs
      });
    }
  }
};

// src/main/services/connect/device-auth-service.ts
var import_node_crypto5 = __toESM(require("node:crypto"), 1);
var import_qrcode = __toESM(require("qrcode"), 1);
var INVITE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
var ROTATION_GRACE_MS = 6e4;
var MAX_FAILED_ENROLL_ATTEMPTS = 5;
var ENROLL_LOCKOUT_MS = 6e4;
var ENROLL_WINDOW_MS = 12e4;
var MAX_FAILED_POLL_ATTEMPTS = 8;
var POLL_LOCKOUT_MS = 6e4;
var POLL_WINDOW_MS = 12e4;
var MAX_FAILED_AUTH_ATTEMPTS = 10;
var AUTH_LOCKOUT_MS = 6e4;
var AUTH_WINDOW_MS = 6e4;
var MAX_RATE_LIMIT_BUCKETS = 512;
var MAX_PENDING_REQUESTS = 16;
var REPLAY_NONCE_TTL_MS = 10 * 60 * 1e3;
var MAX_SECURITY_EVENTS = 64;
var DEVICE_AUTH_CACHE_TTL_MS = 1e4;
var ACTIVITY_WRITE_THROTTLE_MS = 3e4;
function generateRandomInviteCode() {
  const bytes = import_node_crypto5.default.randomBytes(12);
  let raw = "";
  for (let i = 0; i < 12; i += 1) {
    raw += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}
function hashWithSalt(value, salt) {
  return import_node_crypto5.default.createHash("sha256").update(`${salt}::${value}`).digest("hex");
}
function constantTimeHexEqual(aHex, bHex) {
  if (aHex.length !== bHex.length || aHex.length === 0) {
    return false;
  }
  const aBuf = Buffer.from(aHex, "hex");
  const bBuf = Buffer.from(bHex, "hex");
  if (aBuf.length !== bBuf.length) {
    return false;
  }
  return import_node_crypto5.default.timingSafeEqual(aBuf, bBuf);
}
function normalizeInviteCodeInput(raw) {
  return raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}
function sanitizeClientField(raw, fallback, maxLen) {
  if (typeof raw !== "string") {
    return fallback;
  }
  const clean = raw.normalize("NFC").replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, maxLen);
  return clean || fallback;
}
function generateQrSvgDataUrl(payload) {
  try {
    let svgOutput = null;
    import_qrcode.default.toString(
      payload,
      {
        type: "svg",
        errorCorrectionLevel: "M",
        margin: 2
      },
      (err, svg) => {
        if (!err && typeof svg === "string" && svg.includes("<svg")) {
          svgOutput = svg;
        }
      }
    );
    if (!svgOutput) {
      return null;
    }
    return `data:image/svg+xml;base64,${Buffer.from(svgOutput, "utf8").toString("base64")}`;
  } catch {
    return null;
  }
}
var DeviceAuthorizationService = class {
  connectRepo;
  onDeviceRevoked;
  onDeviceRemoteRevoked;
  activeInvitation = null;
  lastInvitationState = null;
  pendingRequests = /* @__PURE__ */ new Map();
  usedNonces = /* @__PURE__ */ new Map();
  ipRateLimits = /* @__PURE__ */ new Map();
  pollRateLimits = /* @__PURE__ */ new Map();
  authRateLimits = /* @__PURE__ */ new Map();
  revokedDeviceIds = /* @__PURE__ */ new Set();
  lanRotationGrace = /* @__PURE__ */ new Map();
  remoteRotationGrace = /* @__PURE__ */ new Map();
  deviceAuthCache = /* @__PURE__ */ new Map();
  activityThrottle = /* @__PURE__ */ new Map();
  securityEvents = [];
  constructor(options) {
    this.connectRepo = options.connectRepo;
    this.onDeviceRevoked = options.onDeviceRevoked;
    this.onDeviceRemoteRevoked = options.onDeviceRemoteRevoked;
    this.syncRevokedCacheFromRepo();
  }
  syncRevokedCacheFromRepo() {
    try {
      for (const dev of this.connectRepo.listAuthorizedDevices()) {
        if (dev.authState === "revoked") {
          this.revokedDeviceIds.add(dev.deviceId);
        }
      }
    } catch {
    }
  }
  recordSecurityEvent(event) {
    this.securityEvents.push({
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      category: event.category,
      correlationId: event.correlationId ?? null,
      deviceId: event.deviceId ?? null,
      statusCode: event.statusCode ?? null,
      outcome: event.outcome,
      detail: event.detail.replace(/[\u0000-\u001F\u007F]/g, "").slice(0, 240)
    });
    if (this.securityEvents.length > MAX_SECURITY_EVENTS) {
      this.securityEvents.splice(0, this.securityEvents.length - MAX_SECURITY_EVENTS);
    }
  }
  getRecentSecurityEvents() {
    return [...this.securityEvents];
  }
  getLastInvitationState() {
    this.pruneExpiredState();
    return this.activeInvitation ? this.activeInvitation.lifecycleState : this.lastInvitationState;
  }
  hasOpenEnrollment() {
    this.pruneExpiredState();
    return Boolean(this.activeInvitation && !this.activeInvitation.used);
  }
  createInvitation(params) {
    this.pruneExpiredState();
    if (this.activeInvitation) {
      this.invalidatePendingRequestsForInvitation(this.activeInvitation.invitationId, "expired");
    } else {
      this.invalidateAllPendingRequests("expired");
    }
    const now = Date.now();
    const ttl = Math.max(1e4, Math.min(30 * 6e4, params.ttlMs ?? CONNECT_INVITATION_TTL_MS));
    const rawCode = generateRandomInviteCode();
    const normalizedForHash = normalizeInviteCodeInput(rawCode);
    const salt = import_node_crypto5.default.randomBytes(16).toString("hex");
    const invitationId = import_node_crypto5.default.randomUUID();
    const createdAtIso = new Date(now).toISOString();
    const expiresAtIso = new Date(now + ttl).toISOString();
    const normalizedFullFp = normalizeFullFingerprint(params.fullFingerprint) ?? "";
    const validAddresses = params.listenAddresses.filter((addr) => isValidLanPairingAddress(addr));
    const endpoints = (validAddresses.length > 0 ? validAddresses : ["127.0.0.1"]).slice(0, 8).map((address) => ({
      transport: "lan-https",
      address,
      port: params.port
    }));
    let pairingPayload = "";
    if (normalizedFullFp) {
      try {
        pairingPayload = serializePairingPayload({
          protocol: PAIRING_PAYLOAD_PROTOCOL,
          version: PAIRING_PAYLOAD_VERSION,
          hostId: params.hostId.toLowerCase(),
          hostName: sanitizeHostDisplayNameForPairing(params.hostDisplayName) ?? "DoReMi Host",
          endpoints,
          identityAlgorithm: "spki-sha256",
          identityFingerprint: normalizedFullFp,
          invitation: rawCode,
          expiresAt: expiresAtIso
        });
      } catch {
        pairingPayload = serializePairingPayload({
          protocol: PAIRING_PAYLOAD_PROTOCOL,
          version: PAIRING_PAYLOAD_VERSION,
          hostId: params.hostId.toLowerCase(),
          hostName: sanitizeHostDisplayNameForPairing(params.hostDisplayName) ?? "DoReMi Host",
          endpoints: endpoints.slice(0, 2),
          identityAlgorithm: "spki-sha256",
          identityFingerprint: normalizedFullFp,
          invitation: rawCode,
          expiresAt: expiresAtIso
        });
      }
    }
    const qrDataUrl = pairingPayload ? generateQrSvgDataUrl(pairingPayload) : null;
    this.activeInvitation = {
      invitationId,
      inviteCodeHash: hashWithSalt(normalizedForHash, salt),
      inviteCodeSalt: salt,
      rawInviteCode: rawCode,
      pairingPayload,
      qrDataUrl,
      createdAtMs: now,
      expiresAtMs: now + ttl,
      autoApproveSingleUse: Boolean(params.autoApproveSingleUse),
      used: false,
      lifecycleState: "ACTIVE"
    };
    this.lastInvitationState = "ACTIVE";
    this.recordSecurityEvent({
      category: "invitation_created",
      outcome: "success",
      detail: "T\u1EA1o m\xE3 gh\xE9p n\u1ED1i \u0111\u01A1n d\u1EE5ng m\u1EDBi (h\u1EBFt h\u1EA1n t\u1EF1 \u0111\u1ED9ng sau 5 ph\xFAt)."
    });
    return {
      invitationId,
      inviteCode: rawCode,
      shortFingerprint: params.shortFingerprint,
      fullFingerprint: normalizedFullFp || params.shortFingerprint,
      hostId: params.hostId,
      hostDisplayName: params.hostDisplayName,
      listenAddresses: params.listenAddresses,
      port: params.port,
      createdAt: createdAtIso,
      expiresAt: expiresAtIso,
      autoApproveSingleUse: Boolean(params.autoApproveSingleUse),
      used: false,
      lifecycleState: "ACTIVE",
      pairingPayload,
      qrDataUrl
    };
  }
  getActiveInvitationSummary(params) {
    this.pruneExpiredState();
    const inv = this.activeInvitation;
    if (!inv || inv.used) {
      return null;
    }
    const normalizedFullFp = normalizeFullFingerprint(params.fullFingerprint) ?? "";
    return {
      invitationId: inv.invitationId,
      inviteCode: inv.rawInviteCode,
      shortFingerprint: params.shortFingerprint,
      fullFingerprint: normalizedFullFp || params.shortFingerprint,
      hostId: params.hostId,
      hostDisplayName: params.hostDisplayName,
      listenAddresses: params.listenAddresses,
      port: params.port,
      createdAt: new Date(inv.createdAtMs).toISOString(),
      expiresAt: new Date(inv.expiresAtMs).toISOString(),
      autoApproveSingleUse: inv.autoApproveSingleUse,
      used: inv.used,
      lifecycleState: inv.lifecycleState,
      pairingPayload: inv.pairingPayload,
      qrDataUrl: inv.qrDataUrl
    };
  }
  revokeActiveInvitation() {
    const prevId = this.activeInvitation?.invitationId ?? null;
    this.activeInvitation = null;
    this.lastInvitationState = "CANCELED";
    if (prevId) {
      this.invalidatePendingRequestsForInvitation(prevId, "expired");
    } else {
      this.invalidateAllPendingRequests("expired");
    }
    this.recordSecurityEvent({
      category: "invitation_canceled",
      outcome: "success",
      detail: "\u0110\xE3 h\u1EE7y m\xE3 gh\xE9p n\u1ED1i hi\u1EC7n t\u1EA1i v\xE0 v\xF4 hi\u1EC7u h\xF3a c\xE1c y\xEAu c\u1EA7u ch\u1EDD t\u01B0\u01A1ng \u1EE9ng."
    });
  }
  listPendingRequests() {
    this.pruneExpiredState();
    const list = [];
    for (const req of this.pendingRequests.values()) {
      if (req.status === "pending") {
        list.push({
          requestId: req.requestId,
          invitationId: req.invitationId,
          deviceName: req.deviceName,
          platform: req.platform,
          remoteAddress: req.remoteAddress,
          requestedAt: new Date(req.requestedAtMs).toISOString(),
          expiresAt: new Date(req.expiresAtMs).toISOString(),
          status: req.status
        });
      }
    }
    return list;
  }
  submitEnrollmentRequest(input) {
    this.pruneExpiredState();
    const now = Date.now();
    const bucket = this.ipRateLimits.get(input.remoteAddress);
    if (bucket && bucket.lockedUntilMs > now) {
      this.recordSecurityEvent({
        category: "auth_rate_limited",
        outcome: "blocked",
        statusCode: 429,
        detail: `Ch\u1EB7n t\u1EA1m th\u1EDDi y\xEAu c\u1EA7u gh\xE9p n\u1ED1i t\u1EEB ${input.remoteAddress} do nh\u1EADp sai qu\xE1 s\u1ED1 l\u1EA7n quy \u0111\u1ECBnh.`
      });
      return {
        ok: false,
        httpStatus: 429,
        code: "RATE_LIMITED",
        message: "Too many invalid enrollment attempts. Please wait before retrying."
      };
    }
    const nonce = typeof input.clientNonce === "string" && input.clientNonce.trim().length >= 8 ? input.clientNonce.trim().slice(0, 128) : null;
    if (!nonce) {
      return {
        ok: false,
        httpStatus: 400,
        code: "INVALID_NONCE",
        message: "Missing or invalid clientNonce."
      };
    }
    if (this.usedNonces.has(nonce)) {
      this.recordSecurityEvent({
        category: "enrollment_replay_blocked",
        outcome: "blocked",
        statusCode: 409,
        detail: `Ph\xE1t hi\u1EC7n clientNonce b\u1ECB g\u1EEDi l\u1EA1i t\u1EEB ${input.remoteAddress}.`
      });
      return {
        ok: false,
        httpStatus: 409,
        code: "REPLAY_DETECTED",
        message: "Enrollment nonce has already been used."
      };
    }
    const inv = this.activeInvitation;
    if (!inv || inv.used || inv.expiresAtMs <= now) {
      this.recordRateLimitedFailure(
        this.ipRateLimits,
        input.remoteAddress,
        now,
        ENROLL_WINDOW_MS,
        MAX_FAILED_ENROLL_ATTEMPTS,
        ENROLL_LOCKOUT_MS
      );
      this.recordSecurityEvent({
        category: "enrollment_expired",
        outcome: "blocked",
        statusCode: 403,
        detail: `T\u1EEB ch\u1ED1i gh\xE9p n\u1ED1i t\u1EEB ${input.remoteAddress} v\xEC m\xE3 gh\xE9p n\u1ED1i kh\xF4ng t\u1ED3n t\u1EA1i, \u0111\xE3 d\xF9ng ho\u1EB7c h\u1EBFt h\u1EA1n.`
      });
      return {
        ok: false,
        httpStatus: 403,
        code: "ENROLLMENT_EXPIRED",
        message: "No active single-use enrollment invitation is open on this Host."
      };
    }
    const normalizedCandidate = normalizeInviteCodeInput(
      typeof input.inviteCode === "string" ? input.inviteCode : ""
    );
    if (normalizedCandidate.length < 8) {
      this.recordRateLimitedFailure(
        this.ipRateLimits,
        input.remoteAddress,
        now,
        ENROLL_WINDOW_MS,
        MAX_FAILED_ENROLL_ATTEMPTS,
        ENROLL_LOCKOUT_MS
      );
      return {
        ok: false,
        httpStatus: 401,
        code: "INVALID_INVITE",
        message: "Invalid invitation code."
      };
    }
    const candidateHash = hashWithSalt(normalizedCandidate, inv.inviteCodeSalt);
    if (!constantTimeHexEqual(candidateHash, inv.inviteCodeHash)) {
      this.recordRateLimitedFailure(
        this.ipRateLimits,
        input.remoteAddress,
        now,
        ENROLL_WINDOW_MS,
        MAX_FAILED_ENROLL_ATTEMPTS,
        ENROLL_LOCKOUT_MS
      );
      this.recordSecurityEvent({
        category: "auth_failed",
        outcome: "blocked",
        statusCode: 401,
        detail: `T\u1EEB ch\u1ED1i gh\xE9p n\u1ED1i t\u1EEB ${input.remoteAddress} do sai m\xE3 m\u1EDDi.`
      });
      return {
        ok: false,
        httpStatus: 401,
        code: "INVALID_INVITE",
        message: "Invalid invitation code."
      };
    }
    inv.used = true;
    inv.lifecycleState = inv.autoApproveSingleUse ? "CONSUMED" : "PENDING_APPROVAL";
    this.lastInvitationState = inv.lifecycleState;
    this.usedNonces.set(nonce, now + REPLAY_NONCE_TTL_MS);
    this.ipRateLimits.delete(input.remoteAddress);
    const requestId = import_node_crypto5.default.randomUUID();
    const pollToken = import_node_crypto5.default.randomBytes(24).toString("base64url");
    const pollTokenHash = hashWithSalt(pollToken, requestId);
    const deviceName = sanitizeClientField(input.deviceName, "DoReMi Client", 48);
    const platform = sanitizeClientField(input.platform, "windows", 24);
    if (inv.autoApproveSingleUse) {
      const issued = this.issueDeviceCredentials(deviceName, platform, input.remoteAddress);
      this.recordSecurityEvent({
        category: "enrollment_approved",
        outcome: "success",
        statusCode: 200,
        deviceId: issued.deviceId,
        detail: `Gh\xE9p n\u1ED1i \u0111\u01A1n d\u1EE5ng th\xE0nh c\xF4ng cho thi\u1EBFt b\u1ECB "${deviceName}".`
      });
      return {
        ok: true,
        status: "approved",
        requestId,
        pollToken,
        deviceId: issued.deviceId,
        deviceToken: issued.deviceToken
      };
    }
    if (this.pendingRequests.size >= MAX_PENDING_REQUESTS) {
      const oldestKey = this.pendingRequests.keys().next().value;
      if (oldestKey) {
        this.pendingRequests.delete(oldestKey);
      }
    }
    this.pendingRequests.set(requestId, {
      requestId,
      invitationId: inv.invitationId,
      deviceName,
      platform,
      remoteAddress: input.remoteAddress,
      clientNonce: nonce,
      pollTokenHash,
      requestedAtMs: now,
      expiresAtMs: Math.min(inv.expiresAtMs + 6e4, now + CONNECT_INVITATION_TTL_MS),
      status: "pending",
      issuedCredentials: null
    });
    this.recordSecurityEvent({
      category: "enrollment_submitted",
      outcome: "success",
      statusCode: 202,
      detail: `Nh\u1EADn y\xEAu c\u1EA7u gh\xE9p n\u1ED1i ch\u1EDD ph\xEA duy\u1EC7t t\u1EEB "${deviceName}".`
    });
    return {
      ok: true,
      status: "pending",
      requestId,
      pollToken
    };
  }
  approveEnrollmentRequest(requestId) {
    this.pruneExpiredState();
    const req = this.pendingRequests.get(requestId);
    if (!req || req.status !== "pending") {
      return false;
    }
    const issued = this.issueDeviceCredentials(req.deviceName, req.platform, req.remoteAddress);
    req.status = "approved";
    req.issuedCredentials = issued;
    if (this.activeInvitation && this.activeInvitation.invitationId === req.invitationId) {
      this.activeInvitation.lifecycleState = "CONSUMED";
    }
    this.lastInvitationState = "CONSUMED";
    this.recordSecurityEvent({
      category: "enrollment_approved",
      outcome: "success",
      statusCode: 200,
      deviceId: issued.deviceId,
      detail: `Ng\u01B0\u1EDDi d\xF9ng \u0111\xE3 ph\xEA duy\u1EC7t thi\u1EBFt b\u1ECB "${req.deviceName}".`
    });
    return true;
  }
  rejectEnrollmentRequest(requestId) {
    this.pruneExpiredState();
    const req = this.pendingRequests.get(requestId);
    if (!req || req.status !== "pending") {
      return false;
    }
    req.status = "rejected";
    req.issuedCredentials = null;
    if (this.activeInvitation && this.activeInvitation.invitationId === req.invitationId) {
      this.activeInvitation.lifecycleState = "REJECTED";
    }
    this.lastInvitationState = "REJECTED";
    this.recordSecurityEvent({
      category: "enrollment_rejected",
      outcome: "blocked",
      statusCode: 403,
      detail: `Ng\u01B0\u1EDDi d\xF9ng \u0111\xE3 t\u1EEB ch\u1ED1i y\xEAu c\u1EA7u gh\xE9p n\u1ED1i t\u1EEB "${req.deviceName}".`
    });
    return true;
  }
  pollEnrollmentRequest(requestId, pollToken, remoteIp = "unknown") {
    this.pruneExpiredState();
    const now = Date.now();
    const pollKey = `${remoteIp}::${requestId}`;
    const pollBucket = this.pollRateLimits.get(pollKey);
    if (pollBucket && pollBucket.lockedUntilMs > now) {
      return {
        ok: false,
        httpStatus: 429,
        code: "RATE_LIMITED",
        message: "Too many invalid enrollment poll attempts."
      };
    }
    const req = this.pendingRequests.get(requestId);
    if (!req) {
      this.recordRateLimitedFailure(
        this.pollRateLimits,
        pollKey,
        now,
        POLL_WINDOW_MS,
        MAX_FAILED_POLL_ATTEMPTS,
        POLL_LOCKOUT_MS
      );
      return {
        ok: false,
        httpStatus: 404,
        code: "ENROLLMENT_NOT_FOUND",
        message: "Enrollment request not found or expired."
      };
    }
    const candidateHash = hashWithSalt(pollToken || "", req.requestId);
    if (!constantTimeHexEqual(candidateHash, req.pollTokenHash)) {
      this.recordRateLimitedFailure(
        this.pollRateLimits,
        pollKey,
        now,
        POLL_WINDOW_MS,
        MAX_FAILED_POLL_ATTEMPTS,
        POLL_LOCKOUT_MS
      );
      this.recordSecurityEvent({
        category: "auth_failed",
        outcome: "blocked",
        statusCode: 403,
        detail: `T\u1EEB ch\u1ED1i poll y\xEAu c\u1EA7u gh\xE9p n\u1ED1i t\u1EEB ${remoteIp} do pollToken kh\xF4ng h\u1EE3p l\u1EC7.`
      });
      return {
        ok: false,
        httpStatus: 403,
        code: "FORBIDDEN",
        message: "Invalid poll token."
      };
    }
    this.pollRateLimits.delete(pollKey);
    if (req.status === "approved" && req.issuedCredentials) {
      const creds = req.issuedCredentials;
      req.issuedCredentials = null;
      this.pendingRequests.delete(requestId);
      return {
        ok: true,
        status: "approved",
        deviceId: creds.deviceId,
        deviceToken: creds.deviceToken
      };
    }
    if (req.status === "rejected" || req.status === "expired") {
      const status = req.status;
      this.pendingRequests.delete(requestId);
      return { ok: true, status };
    }
    return { ok: true, status: "pending" };
  }
  verifyBearerToken(authHeader, remoteIp) {
    this.pruneExpiredState();
    const now = Date.now();
    const rateKey = remoteIp || "unknown";
    const authBucket = this.authRateLimits.get(rateKey);
    if (authBucket && authBucket.lockedUntilMs > now) {
      return {
        ok: false,
        httpStatus: 429,
        code: "RATE_LIMITED",
        message: "Too many authentication failures. Please wait before retrying."
      };
    }
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      this.recordRateLimitedFailure(
        this.authRateLimits,
        rateKey,
        now,
        AUTH_WINDOW_MS,
        MAX_FAILED_AUTH_ATTEMPTS,
        AUTH_LOCKOUT_MS
      );
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_FAILED",
        message: "Missing Bearer authentication token."
      };
    }
    const rawToken = authHeader.slice("Bearer ".length).trim();
    if (rawToken.startsWith(CONNECT_REMOTE_TOKEN_PREFIX)) {
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_FAILED",
        message: "Scoped Remote token cannot be used on LAN Direct endpoint."
      };
    }
    const dotIdx = rawToken.indexOf(".");
    if (dotIdx <= 0 || dotIdx === rawToken.length - 1) {
      this.recordRateLimitedFailure(
        this.authRateLimits,
        rateKey,
        now,
        AUTH_WINDOW_MS,
        MAX_FAILED_AUTH_ATTEMPTS,
        AUTH_LOCKOUT_MS
      );
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_FAILED",
        message: "Malformed device token."
      };
    }
    const deviceId = rawToken.slice(0, dotIdx);
    const secret = rawToken.slice(dotIdx + 1);
    if (this.revokedDeviceIds.has(deviceId)) {
      return {
        ok: false,
        httpStatus: 403,
        code: "ACCESS_REVOKED",
        message: "Device access has been revoked by the Host."
      };
    }
    const device = this.getDeviceAuthFast(deviceId, now);
    if (!device) {
      this.recordRateLimitedFailure(
        this.authRateLimits,
        rateKey,
        now,
        AUTH_WINDOW_MS,
        MAX_FAILED_AUTH_ATTEMPTS,
        AUTH_LOCKOUT_MS
      );
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_FAILED",
        message: "Unknown device credential."
      };
    }
    if (device.authState === "revoked") {
      this.revokedDeviceIds.add(device.deviceId);
      return {
        ok: false,
        httpStatus: 403,
        code: "ACCESS_REVOKED",
        message: "Device access has been revoked by the Host."
      };
    }
    const expectedHash = hashWithSalt(secret, device.tokenSalt);
    if (!constantTimeHexEqual(expectedHash, device.tokenHash)) {
      const grace = this.lanRotationGrace.get(device.deviceId);
      const matchesGrace = grace && grace.expiresAtMs > now && constantTimeHexEqual(hashWithSalt(secret, grace.prevSalt), grace.prevHash);
      if (!matchesGrace) {
        this.recordRateLimitedFailure(
          this.authRateLimits,
          rateKey,
          now,
          AUTH_WINDOW_MS,
          MAX_FAILED_AUTH_ATTEMPTS,
          AUTH_LOCKOUT_MS
        );
        this.recordSecurityEvent({
          category: "auth_failed",
          outcome: "blocked",
          statusCode: 401,
          deviceId: device.deviceId,
          detail: `X\xE1c th\u1EF1c thi\u1EBFt b\u1ECB t\u1EEB ${rateKey} th\u1EA5t b\u1EA1i do token kh\xF4ng kh\u1EDBp.`
        });
        return {
          ok: false,
          httpStatus: 401,
          code: "AUTH_FAILED",
          message: "Invalid device authentication token."
        };
      }
    } else {
      this.lanRotationGrace.delete(device.deviceId);
    }
    this.authRateLimits.delete(rateKey);
    this.touchDeviceActivityThrottled(device.deviceId, remoteIp, now);
    return { ok: true, device };
  }
  /**
   * Verifies a scoped Remote HTTPS Bearer credential (`Bearer r1.<deviceId>.<secret>`).
   * Rejects LAN tokens, revoked devices, and devices without explicit `remoteAccessEnabled`.
   */
  verifyRemoteBearerToken(authHeader, rateLimitBucketKey = "remote-gateway") {
    this.pruneExpiredState();
    const now = Date.now();
    const authBucket = this.authRateLimits.get(rateLimitBucketKey);
    if (authBucket && authBucket.lockedUntilMs > now) {
      return {
        ok: false,
        httpStatus: 429,
        code: "RATE_LIMITED",
        message: "Too many authentication failures on Remote Gateway."
      };
    }
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      this.recordRateLimitedFailure(
        this.authRateLimits,
        rateLimitBucketKey,
        now,
        AUTH_WINDOW_MS,
        MAX_FAILED_AUTH_ATTEMPTS,
        AUTH_LOCKOUT_MS
      );
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_FAILED",
        message: "Missing Remote Bearer authentication token."
      };
    }
    const rawToken = authHeader.slice("Bearer ".length).trim();
    if (!rawToken.startsWith(CONNECT_REMOTE_TOKEN_PREFIX)) {
      this.recordRateLimitedFailure(
        this.authRateLimits,
        rateLimitBucketKey,
        now,
        AUTH_WINDOW_MS,
        MAX_FAILED_AUTH_ATTEMPTS,
        AUTH_LOCKOUT_MS
      );
      this.recordSecurityEvent({
        category: "auth_failed",
        outcome: "blocked",
        statusCode: 403,
        detail: "T\u1EEB ch\u1ED1i y\xEAu c\u1EA7u Remote HTTPS do s\u1EED d\u1EE5ng token LAN ho\u1EB7c sai \u0111\u1ECBnh d\u1EA1ng Remote token."
      });
      return {
        ok: false,
        httpStatus: 403,
        code: "REMOTE_ACCESS_NOT_GRANTED",
        message: "Remote HTTPS requires a scoped Remote Access credential."
      };
    }
    const withoutPrefix = rawToken.slice(CONNECT_REMOTE_TOKEN_PREFIX.length);
    const dotIdx = withoutPrefix.indexOf(".");
    if (dotIdx <= 0 || dotIdx === withoutPrefix.length - 1) {
      this.recordRateLimitedFailure(
        this.authRateLimits,
        rateLimitBucketKey,
        now,
        AUTH_WINDOW_MS,
        MAX_FAILED_AUTH_ATTEMPTS,
        AUTH_LOCKOUT_MS
      );
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_FAILED",
        message: "Malformed Remote credential."
      };
    }
    const deviceId = withoutPrefix.slice(0, dotIdx);
    const secret = withoutPrefix.slice(dotIdx + 1);
    if (this.revokedDeviceIds.has(deviceId)) {
      return {
        ok: false,
        httpStatus: 403,
        code: "ACCESS_REVOKED",
        message: "Device access has been revoked by the Host."
      };
    }
    const device = this.getDeviceAuthFast(deviceId, now);
    if (!device) {
      this.recordRateLimitedFailure(
        this.authRateLimits,
        rateLimitBucketKey,
        now,
        AUTH_WINDOW_MS,
        MAX_FAILED_AUTH_ATTEMPTS,
        AUTH_LOCKOUT_MS
      );
      return {
        ok: false,
        httpStatus: 401,
        code: "AUTH_FAILED",
        message: "Unknown device credential."
      };
    }
    if (device.authState === "revoked") {
      this.revokedDeviceIds.add(device.deviceId);
      return {
        ok: false,
        httpStatus: 403,
        code: "ACCESS_REVOKED",
        message: "Device access has been revoked by the Host."
      };
    }
    if (!device.remoteAccessEnabled || !device.remoteTokenHash || !device.remoteTokenSalt) {
      return {
        ok: false,
        httpStatus: 403,
        code: "REMOTE_ACCESS_NOT_GRANTED",
        message: "Remote Access permission is not enabled for this device."
      };
    }
    const expectedHash = hashWithSalt(secret, device.remoteTokenSalt);
    if (!constantTimeHexEqual(expectedHash, device.remoteTokenHash)) {
      const grace = this.remoteRotationGrace.get(device.deviceId);
      const matchesGrace = grace && grace.expiresAtMs > now && constantTimeHexEqual(hashWithSalt(secret, grace.prevSalt), grace.prevHash);
      if (!matchesGrace) {
        this.recordRateLimitedFailure(
          this.authRateLimits,
          rateLimitBucketKey,
          now,
          AUTH_WINDOW_MS,
          MAX_FAILED_AUTH_ATTEMPTS,
          AUTH_LOCKOUT_MS
        );
        this.recordSecurityEvent({
          category: "auth_failed",
          outcome: "blocked",
          statusCode: 401,
          deviceId: device.deviceId,
          detail: "X\xE1c th\u1EF1c Remote HTTPS th\u1EA5t b\u1EA1i do Remote token kh\xF4ng kh\u1EDBp."
        });
        return {
          ok: false,
          httpStatus: 401,
          code: "AUTH_FAILED",
          message: "Invalid Remote authentication token."
        };
      }
    } else {
      this.remoteRotationGrace.delete(device.deviceId);
    }
    this.authRateLimits.delete(rateLimitBucketKey);
    this.touchDeviceActivityThrottled(device.deviceId, null, now);
    return { ok: true, device };
  }
  getDeviceAuthFast(deviceId, now = Date.now()) {
    if (this.revokedDeviceIds.has(deviceId)) {
      return null;
    }
    const cached = this.deviceAuthCache.get(deviceId);
    if (cached && now - cached.cachedAtMs < DEVICE_AUTH_CACHE_TTL_MS) {
      return cached.row;
    }
    const fresh = this.connectRepo.findDeviceById(deviceId);
    if (!fresh) {
      this.deviceAuthCache.delete(deviceId);
      return null;
    }
    if (fresh.authState === "revoked") {
      this.revokedDeviceIds.add(deviceId);
      this.deviceAuthCache.delete(deviceId);
      return fresh;
    }
    if (this.deviceAuthCache.size >= 64) {
      const oldest = this.deviceAuthCache.keys().next().value;
      if (oldest !== void 0) {
        this.deviceAuthCache.delete(oldest);
      }
    }
    this.deviceAuthCache.set(deviceId, { row: fresh, cachedAtMs: now });
    return fresh;
  }
  invalidateDeviceCache(deviceId) {
    if (deviceId) {
      this.deviceAuthCache.delete(deviceId);
    } else {
      this.deviceAuthCache.clear();
    }
  }
  touchDeviceActivityThrottled(deviceId, remoteIp, now = Date.now()) {
    const state = this.activityThrottle.get(deviceId);
    const ipChanged = Boolean(remoteIp && state && remoteIp !== state.lastFlushedIp);
    if (!state || ipChanged || now - state.lastFlushedAtMs >= ACTIVITY_WRITE_THROTTLE_MS) {
      this.connectRepo.touchDeviceActivity(deviceId, remoteIp);
      this.activityThrottle.set(deviceId, {
        lastFlushedAtMs: now,
        lastFlushedIp: remoteIp ?? state?.lastFlushedIp ?? null,
        pendingTouchAtMs: null,
        pendingIp: null
      });
      return;
    }
    state.pendingTouchAtMs = now;
    if (remoteIp) {
      state.pendingIp = remoteIp;
    }
  }
  flushPendingDeviceActivity(deviceId) {
    if (deviceId) {
      const st = this.activityThrottle.get(deviceId);
      if (st && st.pendingTouchAtMs !== null && !this.revokedDeviceIds.has(deviceId)) {
        try {
          this.connectRepo.touchDeviceActivity(deviceId, st.pendingIp ?? st.lastFlushedIp);
        } catch {
        }
        st.lastFlushedAtMs = st.pendingTouchAtMs;
        st.pendingTouchAtMs = null;
      }
      return;
    }
    for (const [id, st] of this.activityThrottle.entries()) {
      if (st.pendingTouchAtMs !== null && !this.revokedDeviceIds.has(id)) {
        try {
          this.connectRepo.touchDeviceActivity(id, st.pendingIp ?? st.lastFlushedIp);
        } catch {
        }
        st.lastFlushedAtMs = st.pendingTouchAtMs;
        st.pendingTouchAtMs = null;
      }
    }
  }
  rotateDeviceToken(deviceId, options) {
    if (this.revokedDeviceIds.has(deviceId)) {
      return null;
    }
    const existing = this.connectRepo.findDeviceById(deviceId);
    if (!existing || existing.authState !== "authorized") {
      return null;
    }
    if (options?.allowInterruptedRecoveryGrace && existing.tokenHash && existing.tokenSalt) {
      this.lanRotationGrace.set(deviceId, {
        prevHash: existing.tokenHash,
        prevSalt: existing.tokenSalt,
        expiresAtMs: Date.now() + ROTATION_GRACE_MS
      });
    } else {
      this.lanRotationGrace.delete(deviceId);
    }
    const secret = import_node_crypto5.default.randomBytes(32).toString("base64url");
    const tokenSalt = import_node_crypto5.default.randomBytes(16).toString("hex");
    const tokenHash = hashWithSalt(secret, tokenSalt);
    const updated = this.connectRepo.updateDeviceTokenHash(deviceId, tokenHash, tokenSalt);
    if (!updated) {
      return null;
    }
    this.invalidateDeviceCache(deviceId);
    this.recordSecurityEvent({
      category: "credential_rotated",
      outcome: "success",
      statusCode: 200,
      deviceId,
      detail: `\u0110\xE3 xoay v\xF2ng (rotate) token x\xE1c th\u1EF1c cho thi\u1EBFt b\u1ECB "${existing.displayName}".`
    });
    return {
      deviceId,
      deviceToken: `${deviceId}.${secret}`,
      rotatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  setDeviceRemoteAccess(deviceId, enabled) {
    if (this.revokedDeviceIds.has(deviceId)) {
      return false;
    }
    const existing = this.connectRepo.findDeviceById(deviceId);
    if (!existing || enabled && existing.authState !== "authorized") {
      return false;
    }
    this.remoteRotationGrace.delete(deviceId);
    const ok = this.connectRepo.setDeviceRemoteAccess(deviceId, enabled);
    this.invalidateDeviceCache(deviceId);
    if (!enabled) {
      this.onDeviceRemoteRevoked?.(deviceId);
    }
    if (ok) {
      this.recordSecurityEvent({
        category: "remote_permission_changed",
        outcome: "success",
        deviceId,
        detail: enabled ? `\u0110\xE3 b\u1EADt quy\u1EC1n truy c\u1EADp t\u1EEB xa (Remote HTTPS) cho thi\u1EBFt b\u1ECB "${existing.displayName}".` : `\u0110\xE3 thu h\u1ED3i quy\u1EC1n truy c\u1EADp t\u1EEB xa (Remote HTTPS) c\u1EE7a thi\u1EBFt b\u1ECB "${existing.displayName}" (gi\u1EEF nguy\xEAn quy\u1EC1n LAN).`
      });
    }
    return ok;
  }
  issueOrRotateRemoteToken(deviceId, options) {
    if (this.revokedDeviceIds.has(deviceId)) {
      return null;
    }
    const existing = this.connectRepo.findDeviceById(deviceId);
    if (!existing || existing.authState !== "authorized" || !existing.remoteAccessEnabled) {
      return null;
    }
    if (options?.allowInterruptedRecoveryGrace && existing.remoteTokenHash && existing.remoteTokenSalt) {
      this.remoteRotationGrace.set(deviceId, {
        prevHash: existing.remoteTokenHash,
        prevSalt: existing.remoteTokenSalt,
        expiresAtMs: Date.now() + ROTATION_GRACE_MS
      });
    } else {
      this.remoteRotationGrace.delete(deviceId);
    }
    const secret = import_node_crypto5.default.randomBytes(32).toString("base64url");
    const salt = import_node_crypto5.default.randomBytes(16).toString("hex");
    const hash = hashWithSalt(secret, salt);
    const ok = this.connectRepo.updateDeviceRemoteTokenHash(deviceId, hash, salt);
    if (!ok) {
      return null;
    }
    this.invalidateDeviceCache(deviceId);
    this.recordSecurityEvent({
      category: "credential_rotated",
      outcome: "success",
      statusCode: 200,
      deviceId,
      detail: `\u0110\xE3 c\u1EA5p/xoay v\xF2ng Remote HTTPS token cho thi\u1EBFt b\u1ECB "${existing.displayName}".`
    });
    return {
      deviceId,
      remoteToken: `${CONNECT_REMOTE_TOKEN_PREFIX}${deviceId}.${secret}`,
      issuedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  }
  revokeDevice(deviceId) {
    const existing = this.connectRepo.findDeviceById(deviceId);
    this.revokedDeviceIds.add(deviceId);
    this.invalidateDeviceCache(deviceId);
    this.activityThrottle.delete(deviceId);
    this.lanRotationGrace.delete(deviceId);
    this.remoteRotationGrace.delete(deviceId);
    const ok = this.connectRepo.revokeDevice(deviceId);
    this.onDeviceRevoked?.(deviceId);
    if (ok) {
      this.recordSecurityEvent({
        category: "device_revoked",
        outcome: "success",
        statusCode: 403,
        deviceId,
        detail: `\u0110\xE3 thu h\u1ED3i quy\u1EC1n truy c\u1EADp thi\u1EBFt b\u1ECB "${existing?.displayName ?? deviceId}".`
      });
    }
    return ok;
  }
  removeDevice(deviceId) {
    const existing = this.connectRepo.findDeviceById(deviceId);
    this.revokedDeviceIds.add(deviceId);
    this.invalidateDeviceCache(deviceId);
    this.activityThrottle.delete(deviceId);
    this.lanRotationGrace.delete(deviceId);
    this.remoteRotationGrace.delete(deviceId);
    this.onDeviceRevoked?.(deviceId);
    const ok = this.connectRepo.removeDevice(deviceId);
    if (ok) {
      this.recordSecurityEvent({
        category: "device_removed",
        outcome: "success",
        deviceId,
        detail: `\u0110\xE3 x\xF3a thi\u1EBFt b\u1ECB "${existing?.displayName ?? deviceId}" kh\u1ECFi danh s\xE1ch \u1EE7y quy\u1EC1n.`
      });
    }
    return ok;
  }
  clearVolatileState() {
    this.flushPendingDeviceActivity();
    this.activityThrottle.clear();
    this.deviceAuthCache.clear();
    this.activeInvitation = null;
    this.pendingRequests.clear();
    this.usedNonces.clear();
    this.ipRateLimits.clear();
    this.pollRateLimits.clear();
    this.authRateLimits.clear();
    this.syncRevokedCacheFromRepo();
  }
  invalidatePendingRequestsForInvitation(invitationId, nextStatus) {
    for (const req of this.pendingRequests.values()) {
      if (req.invitationId === invitationId && req.status === "pending") {
        req.status = nextStatus;
        req.issuedCredentials = null;
      }
    }
  }
  invalidateAllPendingRequests(nextStatus) {
    for (const req of this.pendingRequests.values()) {
      if (req.status === "pending") {
        req.status = nextStatus;
        req.issuedCredentials = null;
      }
    }
  }
  issueDeviceCredentials(displayName, platform, remoteAddress) {
    const deviceId = import_node_crypto5.default.randomUUID();
    const secret = import_node_crypto5.default.randomBytes(32).toString("base64url");
    const tokenSalt = import_node_crypto5.default.randomBytes(16).toString("hex");
    const tokenHash = hashWithSalt(secret, tokenSalt);
    this.revokedDeviceIds.delete(deviceId);
    this.invalidateDeviceCache(deviceId);
    this.connectRepo.insertAuthorizedDevice({
      deviceId,
      displayName,
      platform,
      tokenHash,
      tokenSalt,
      lastIp: remoteAddress
    });
    return {
      deviceId,
      deviceToken: `${deviceId}.${secret}`
    };
  }
  recordRateLimitedFailure(map, key, now, windowMs, maxAttempts, lockoutMs) {
    const prev = map.get(key);
    if (!prev || now - prev.windowStartMs > windowMs) {
      if (map.size >= MAX_RATE_LIMIT_BUCKETS) {
        const oldestKey = map.keys().next().value;
        if (oldestKey) {
          map.delete(oldestKey);
        }
      }
      map.set(key, {
        failedAttempts: 1,
        windowStartMs: now,
        lockedUntilMs: 0
      });
      return;
    }
    prev.failedAttempts += 1;
    if (prev.failedAttempts >= maxAttempts) {
      prev.lockedUntilMs = now + lockoutMs;
    }
  }
  pruneExpiredState() {
    const now = Date.now();
    if (this.activeInvitation && this.activeInvitation.expiresAtMs <= now) {
      const expiredId = this.activeInvitation.invitationId;
      this.lastInvitationState = "EXPIRED";
      this.activeInvitation = null;
      this.invalidatePendingRequestsForInvitation(expiredId, "expired");
    }
    for (const [id, req] of this.pendingRequests.entries()) {
      if (req.status === "pending" && req.expiresAtMs <= now) {
        req.status = "expired";
      }
      if (req.status !== "pending" && now - req.requestedAtMs > 10 * 6e4) {
        this.pendingRequests.delete(id);
      }
    }
    for (const [nonce, exp] of this.usedNonces.entries()) {
      if (exp <= now) {
        this.usedNonces.delete(nonce);
      }
    }
    for (const [ip, bucket] of this.ipRateLimits.entries()) {
      if (bucket.lockedUntilMs <= now && now - bucket.windowStartMs > ENROLL_WINDOW_MS) {
        this.ipRateLimits.delete(ip);
      }
    }
    for (const [key, bucket] of this.pollRateLimits.entries()) {
      if (bucket.lockedUntilMs <= now && now - bucket.windowStartMs > POLL_WINDOW_MS) {
        this.pollRateLimits.delete(key);
      }
    }
    for (const [key, bucket] of this.authRateLimits.entries()) {
      if (bucket.lockedUntilMs <= now && now - bucket.windowStartMs > AUTH_WINDOW_MS) {
        this.authRateLimits.delete(key);
      }
    }
    for (const [devId, g] of this.lanRotationGrace.entries()) {
      if (g.expiresAtMs <= now) {
        this.lanRotationGrace.delete(devId);
      }
    }
    for (const [devId, g] of this.remoteRotationGrace.entries()) {
      if (g.expiresAtMs <= now) {
        this.remoteRotationGrace.delete(devId);
      }
    }
  }
};

// src/main/services/connect/filesystem-guard.ts
var import_promises2 = __toESM(require("node:fs/promises"), 1);
var import_node_path2 = __toESM(require("node:path"), 1);
var WINDOWS_UNC_RE = /^\\\\[^\\]/;
var defaultGuardedFsOps = {
  realpath: (p) => import_promises2.default.realpath(p),
  lstat: (p) => import_promises2.default.lstat(p).catch(() => null),
  async openRead(p) {
    const handle = await import_promises2.default.open(p, "r");
    return {
      fd: handle.fd,
      stat: () => handle.stat(),
      close: () => handle.close()
    };
  }
};
var SharedFilesystemGuard = class {
  connectRepo;
  trackRepo;
  fsOps;
  platform;
  constructor(options) {
    this.connectRepo = options.connectRepo;
    this.trackRepo = options.trackRepo;
    this.fsOps = options.fsOps ?? defaultGuardedFsOps;
    this.platform = options.platform ?? process.platform;
  }
  async resolveAuthorizedAudioFile(rawTrackId) {
    if (!isValidTrackUuid(rawTrackId)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_TRACK_ID",
        message: "Track identifier must be a valid UUID."
      };
    }
    const track = this.trackRepo.findById(rawTrackId.toLowerCase());
    if (!track) {
      return {
        ok: false,
        status: 404,
        code: "TRACK_NOT_FOUND",
        message: "Track does not exist."
      };
    }
    if (track.status === "missing") {
      return {
        ok: false,
        status: 404,
        code: "FILE_MISSING",
        message: "Source audio file is currently marked unavailable."
      };
    }
    const matchedRoot = this.connectRepo.findSharedTrackForStream(track);
    if (!matchedRoot) {
      return {
        ok: false,
        status: 403,
        code: "NOT_SHARED",
        message: "Track is not inside an enabled shared music source."
      };
    }
    const fileCheck = await this.validateAndOpenPathWithinRoot(
      track.original_path,
      matchedRoot.originalPath
    );
    if (!fileCheck.ok) {
      return fileCheck;
    }
    return {
      ok: true,
      track,
      rootId: matchedRoot.rootId,
      realPath: fileCheck.realPath,
      size: fileCheck.size,
      mtimeMs: fileCheck.mtimeMs,
      handle: fileCheck.handle
    };
  }
  async resolveAuthorizedSideFile(rawTrackId, candidatePath) {
    if (!isValidTrackUuid(rawTrackId)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_TRACK_ID",
        message: "Invalid track ID."
      };
    }
    const track = this.trackRepo.findById(rawTrackId.toLowerCase());
    if (!track) {
      return {
        ok: false,
        status: 404,
        code: "TRACK_NOT_FOUND",
        message: "Track not found."
      };
    }
    const matchedRoot = this.connectRepo.findSharedTrackForStream(track);
    if (!matchedRoot) {
      return {
        ok: false,
        status: 403,
        code: "NOT_SHARED",
        message: "Track is not shared."
      };
    }
    return this.validateAndOpenPathWithinRoot(candidatePath, matchedRoot.originalPath);
  }
  async validateAndOpenPathWithinRoot(candidatePath, authorizedRootPath) {
    if (!candidatePath || candidatePath.includes("\0")) {
      return {
        ok: false,
        status: 403,
        code: "INVALID_PATH",
        message: "Path rejected by filesystem security policy."
      };
    }
    if (WINDOWS_UNC_RE.test(candidatePath) && !WINDOWS_UNC_RE.test(authorizedRootPath)) {
      return {
        ok: false,
        status: 403,
        code: "UNC_REJECTED",
        message: "Unauthorized UNC path rejected."
      };
    }
    let realRoot;
    let realTarget;
    try {
      realRoot = await this.fsOps.realpath(authorizedRootPath);
      realTarget = await this.fsOps.realpath(candidatePath);
    } catch {
      return {
        ok: false,
        status: 404,
        code: "FILE_MISSING",
        message: "Target file or shared root could not be resolved on disk."
      };
    }
    const normRoot = normalizeTrackPath(realRoot, this.platform);
    const normTarget = normalizeTrackPath(realTarget, this.platform);
    if (!isNormalizedPathWithinRoot(normTarget, normRoot)) {
      return {
        ok: false,
        status: 403,
        code: "PATH_ESCAPE_DENIED",
        message: "Resolved target path escapes the authorized shared root."
      };
    }
    const linkInfo = await this.fsOps.lstat(candidatePath);
    if (linkInfo && linkInfo.isSymbolicLink()) {
      const rel = import_node_path2.default.relative(realRoot, realTarget);
      if (rel.startsWith("..") || import_node_path2.default.isAbsolute(rel)) {
        return {
          ok: false,
          status: 403,
          code: "SYMLINK_ESCAPE_DENIED",
          message: "Symbolic link target escapes authorized shared root."
        };
      }
    }
    let handle = null;
    try {
      handle = await this.fsOps.openRead(realTarget);
      const fdStat = await handle.stat();
      if (!fdStat.isFile()) {
        await handle.close().catch(() => {
        });
        return {
          ok: false,
          status: 403,
          code: "NOT_REGULAR_FILE",
          message: "Target path is not a regular file."
        };
      }
      const postOpenReal = await this.fsOps.realpath(candidatePath);
      if (normalizeTrackPath(postOpenReal, this.platform) !== normTarget) {
        await handle.close().catch(() => {
        });
        return {
          ok: false,
          status: 403,
          code: "TOCTOU_CONFLICT",
          message: "Target file changed concurrently during security validation."
        };
      }
      return {
        ok: true,
        realPath: realTarget,
        size: fdStat.size,
        mtimeMs: fdStat.mtimeMs,
        handle: {
          fd: handle.fd,
          close: () => handle.close()
        }
      };
    } catch {
      if (handle) {
        await handle.close().catch(() => {
        });
      }
      return {
        ok: false,
        status: 404,
        code: "FILE_UNREADABLE",
        message: "Source file could not be opened for reading."
      };
    }
  }
};

// src/main/services/connect/host-identity-service.ts
var import_node_crypto6 = __toESM(require("node:crypto"), 1);
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_promises3 = __toESM(require("node:fs/promises"), 1);
var import_node_path3 = __toESM(require("node:path"), 1);
var HOST_PRIVATE_KEY_SECRET = "host.tls.privateKeyPem";
var HostIdentityService = class {
  certPath;
  secrets;
  cached = null;
  cachedPublicInfo = null;
  checkedMissing = false;
  constructor(options) {
    this.certPath = import_node_path3.default.join(options.userDataDir, "connect", "host-cert.json");
    this.secrets = options.secrets;
  }
  async ensureIdentity(displayName = "DoReMi Host") {
    if (this.cached) {
      return this.cached;
    }
    const existing = this.tryLoadExisting();
    if (existing) {
      this.cached = existing;
      this.cachedPublicInfo = {
        hostId: existing.hostId,
        fingerprintSha256: existing.fingerprintSha256,
        shortFingerprint: existing.shortFingerprint,
        createdAt: existing.createdAt,
        storageBackend: existing.storageBackend
      };
      this.checkedMissing = false;
      return existing;
    }
    return this.rotateIdentity(displayName);
  }
  /**
   * Releases the decrypted private key PEM from in-memory cache when Host is STOPPED,
   * while retaining the non-sensitive public fingerprint summary so repeated STOPPED snapshots
   * perform zero filesystem or DPAPI decryption work.
   */
  releasePrivateKeyFromMemory() {
    if (this.cached) {
      this.cachedPublicInfo = {
        hostId: this.cached.hostId,
        fingerprintSha256: this.cached.fingerprintSha256,
        shortFingerprint: this.cached.shortFingerprint,
        createdAt: this.cached.createdAt,
        storageBackend: this.cached.storageBackend
      };
      this.cached = null;
    }
  }
  getPublicInfo() {
    if (this.cachedPublicInfo) {
      return { ...this.cachedPublicInfo };
    }
    if (this.cached) {
      this.cachedPublicInfo = {
        hostId: this.cached.hostId,
        fingerprintSha256: this.cached.fingerprintSha256,
        shortFingerprint: this.cached.shortFingerprint,
        createdAt: this.cached.createdAt,
        storageBackend: this.cached.storageBackend
      };
      return { ...this.cachedPublicInfo };
    }
    if (this.checkedMissing) {
      return null;
    }
    const loaded = this.tryLoadExisting();
    if (!loaded) {
      this.checkedMissing = true;
      return null;
    }
    this.cachedPublicInfo = {
      hostId: loaded.hostId,
      fingerprintSha256: loaded.fingerprintSha256,
      shortFingerprint: loaded.shortFingerprint,
      createdAt: loaded.createdAt,
      storageBackend: loaded.storageBackend
    };
    return { ...this.cachedPublicInfo };
  }
  async rotateIdentity(displayName = "DoReMi Host") {
    const generated = generateSelfSignedHostCertificate(displayName);
    await this.secrets.setSecret(HOST_PRIVATE_KEY_SECRET, generated.privateKeyPem);
    const dir = import_node_path3.default.dirname(this.certPath);
    await import_promises3.default.mkdir(dir, { recursive: true });
    const record = {
      version: 1,
      certificatePem: generated.certificatePem,
      createdAt: generated.createdAt
    };
    const tmp = `${this.certPath}.tmp-${process.pid}`;
    await import_promises3.default.writeFile(tmp, JSON.stringify(record, null, 2), "utf8");
    await import_promises3.default.rename(tmp, this.certPath);
    const created = {
      hostId: generated.hostId,
      certificatePem: generated.certificatePem,
      privateKeyPem: generated.privateKeyPem,
      fingerprintSha256: generated.spkiFingerprintSha256,
      shortFingerprint: generated.shortFingerprint,
      createdAt: generated.createdAt,
      storageBackend: this.secrets.getStorageBackend()
    };
    this.cached = created;
    this.cachedPublicInfo = {
      hostId: created.hostId,
      fingerprintSha256: created.fingerprintSha256,
      shortFingerprint: created.shortFingerprint,
      createdAt: created.createdAt,
      storageBackend: created.storageBackend
    };
    this.checkedMissing = false;
    return created;
  }
  tryLoadExisting() {
    try {
      if (!import_node_fs2.default.existsSync(this.certPath)) {
        return null;
      }
      const raw = import_node_fs2.default.readFileSync(this.certPath, "utf8");
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || typeof parsed.certificatePem !== "string") {
        return null;
      }
      const privateKeyPem = this.secrets.getSecret(HOST_PRIVATE_KEY_SECRET);
      if (!privateKeyPem) {
        return null;
      }
      const cert = new import_node_crypto6.default.X509Certificate(parsed.certificatePem);
      const privObj = import_node_crypto6.default.createPrivateKey(privateKeyPem);
      if (!cert.checkPrivateKey(privObj)) {
        return null;
      }
      const expiresMs = Date.parse(cert.validTo);
      if (!Number.isFinite(expiresMs) || expiresMs <= Date.now() + 24 * 60 * 60 * 1e3) {
        return null;
      }
      const fp = computeCertSpkiFingerprint(parsed.certificatePem);
      return {
        hostId: fp.hostId,
        certificatePem: parsed.certificatePem,
        privateKeyPem,
        fingerprintSha256: fp.fingerprintSha256,
        shortFingerprint: fp.shortFingerprint,
        createdAt: typeof parsed.createdAt === "string" ? parsed.createdAt : (/* @__PURE__ */ new Date()).toISOString(),
        storageBackend: this.secrets.getStorageBackend()
      };
    } catch {
      return null;
    }
  }
};

// src/main/services/connect/host-power-manager.ts
var electronModule = __toESM(require_electron_stub(), 1);
function createElectronPowerPlatformAdapter() {
  const mod = electronModule;
  let fallbackNextId = 1e4;
  const fallbackActiveIds = /* @__PURE__ */ new Set();
  return {
    startBlocker(type) {
      if (mod.powerSaveBlocker && typeof mod.powerSaveBlocker.start === "function") {
        return mod.powerSaveBlocker.start(type);
      }
      fallbackNextId += 1;
      fallbackActiveIds.add(fallbackNextId);
      return fallbackNextId;
    },
    stopBlocker(id) {
      if (mod.powerSaveBlocker && typeof mod.powerSaveBlocker.stop === "function") {
        if (mod.powerSaveBlocker.isStarted(id)) {
          mod.powerSaveBlocker.stop(id);
        }
        return;
      }
      fallbackActiveIds.delete(id);
    },
    isBlockerStarted(id) {
      if (mod.powerSaveBlocker && typeof mod.powerSaveBlocker.isStarted === "function") {
        return mod.powerSaveBlocker.isStarted(id);
      }
      return fallbackActiveIds.has(id);
    },
    isOnBatteryPower() {
      try {
        if (mod.powerMonitor && typeof mod.powerMonitor.isOnBatteryPower === "function") {
          return Boolean(mod.powerMonitor.isOnBatteryPower());
        }
      } catch {
      }
      return null;
    },
    subscribePowerEvents(handlers) {
      const pm = mod.powerMonitor;
      if (!pm || typeof pm.on !== "function" || typeof pm.removeListener !== "function") {
        return () => {
        };
      }
      const onSuspend = () => handlers.onSuspend();
      const onResume = () => handlers.onResume();
      const onAc = () => handlers.onAc();
      const onBattery = () => handlers.onBattery();
      try {
        pm.on("suspend", onSuspend);
        pm.on("resume", onResume);
        pm.on("on-ac", onAc);
        pm.on("on-battery", onBattery);
      } catch {
        return () => {
        };
      }
      return () => {
        try {
          pm.removeListener?.("suspend", onSuspend);
          pm.removeListener?.("resume", onResume);
          pm.removeListener?.("on-ac", onAc);
          pm.removeListener?.("on-battery", onBattery);
        } catch {
        }
      };
    }
  };
}
var DEFAULT_STREAMING_INACTIVITY_GRACE_MS = 45e3;
var DEFAULT_SESSION_LEASE_TTL_MS = 6e4;
var HostPowerManager = class {
  adapter;
  inactivityGraceMs;
  sessionLeaseTtlMs;
  nowMs;
  getActiveStreamDeviceIds;
  isDeviceAuthorized;
  onStateChanged;
  onSystemSuspendCallback;
  onSystemResumeCallback;
  unsubscribePlatformEvents;
  policy;
  hostState = "STOPPED";
  blockerId = null;
  blockerReason = null;
  graceTimer = null;
  graceExpiresAtMs = null;
  lastKnownActiveDevices = /* @__PURE__ */ new Set();
  playbackLeases = /* @__PURE__ */ new Map();
  powerSource = "unknown";
  systemSuspended = false;
  disposed = false;
  lastSuspendAt = null;
  lastResumeAt = null;
  constructor(options) {
    this.adapter = options?.adapter ?? createElectronPowerPlatformAdapter();
    this.policy = this.normalizePolicy(options?.initialPolicy);
    this.inactivityGraceMs = Math.max(250, options?.inactivityGraceMs ?? DEFAULT_STREAMING_INACTIVITY_GRACE_MS);
    this.sessionLeaseTtlMs = Math.max(1e3, options?.sessionLeaseTtlMs ?? DEFAULT_SESSION_LEASE_TTL_MS);
    this.nowMs = options?.nowMs ?? (() => Date.now());
    this.getActiveStreamDeviceIds = options?.getActiveStreamDeviceIds ?? (() => []);
    this.isDeviceAuthorized = options?.isDeviceAuthorized ?? (() => true);
    this.onStateChanged = options?.onStateChanged;
    this.onSystemSuspendCallback = options?.onSystemSuspend;
    this.onSystemResumeCallback = options?.onSystemResume;
    this.refreshBatteryState();
    this.unsubscribePlatformEvents = this.adapter.subscribePowerEvents({
      onSuspend: () => this.handlePlatformSuspend(),
      onResume: () => this.handlePlatformResume(),
      onAc: () => {
        if (this.powerSource !== "ac") {
          this.powerSource = "ac";
          this.onStateChanged?.();
        }
      },
      onBattery: () => {
        if (this.powerSource !== "battery") {
          this.powerSource = "battery";
          this.onStateChanged?.();
        }
      }
    });
  }
  normalizePolicy(raw) {
    if (raw === "keep-awake-streaming" || raw === "keep-awake-host-on") {
      return raw;
    }
    return "follow-system";
  }
  refreshBatteryState() {
    const onBattery = this.adapter.isOnBatteryPower();
    if (onBattery === true) {
      this.powerSource = "battery";
    } else if (onBattery === false) {
      this.powerSource = "ac";
    } else {
      this.powerSource = "unknown";
    }
  }
  getPolicy() {
    return this.policy;
  }
  isBlockerActive() {
    if (this.blockerId === null) {
      return false;
    }
    return this.adapter.isBlockerStarted(this.blockerId);
  }
  getOwnedBlockerId() {
    return this.blockerId;
  }
  setPolicy(nextPolicy) {
    const normalized = this.normalizePolicy(nextPolicy);
    const changed = normalized !== this.policy;
    this.policy = normalized;
    if (normalized === "follow-system") {
      this.clearGraceTimer();
      this.releaseBlocker();
    } else {
      this.reconcile();
    }
    if (changed) {
      this.onStateChanged?.();
    }
    return changed;
  }
  setHostState(nextState) {
    const prev = this.hostState;
    this.hostState = nextState;
    if (nextState !== "STANDBY" && nextState !== "ACTIVE") {
      this.clearGraceTimer();
      this.playbackLeases.clear();
      this.lastKnownActiveDevices.clear();
      this.releaseBlocker();
    } else {
      this.reconcile();
    }
    if (prev !== nextState) {
      this.onStateChanged?.();
    }
  }
  /**
   * Records authenticated playback session lease evidence (`playing` vs `paused` / `stopped`).
   * Rejects unauthenticated, revoked, or malformed device signals so unauthorized requests
   * can never keep the Host awake.
   */
  recordAuthenticatedPlaybackSignal(params) {
    if (this.disposed || this.hostState !== "STANDBY" && this.hostState !== "ACTIVE" || !params.deviceId || !params.sessionToken || !this.isDeviceAuthorized(params.deviceId)) {
      return false;
    }
    const now = this.nowMs();
    if (params.state === "playing") {
      if (this.playbackLeases.size >= 16 && !this.playbackLeases.has(params.deviceId)) {
        const oldestKey = this.playbackLeases.keys().next().value;
        if (oldestKey !== void 0) {
          this.playbackLeases.delete(oldestKey);
        }
      }
      this.playbackLeases.set(params.deviceId, {
        deviceId: params.deviceId,
        sessionToken: params.sessionToken.slice(0, 64),
        updatedAtMs: now,
        expiresAtMs: now + this.sessionLeaseTtlMs
      });
      this.reconcile();
      return true;
    }
    const existing = this.playbackLeases.get(params.deviceId);
    if (existing && existing.sessionToken !== params.sessionToken.slice(0, 64)) {
      return false;
    }
    this.playbackLeases.delete(params.deviceId);
    this.reconcile();
    return true;
  }
  /**
   * Immediately purges a revoked or explicitly disconnected device from active power leases.
   * If no other authorized device is streaming, releases streaming inhibition immediately on revocation.
   */
  notifyDeviceTerminated(deviceId, options) {
    this.playbackLeases.delete(deviceId);
    this.lastKnownActiveDevices.delete(deviceId);
    const activeIds = this.collectValidActiveDeviceIds(this.nowMs());
    if (activeIds.length === 0 && options?.immediateReleaseIfLast) {
      this.clearGraceTimer();
      if (this.policy === "keep-awake-streaming") {
        this.releaseBlocker();
      }
    } else {
      this.reconcile();
    }
  }
  notifyStreamActivityChanged() {
    this.reconcile();
  }
  collectValidActiveDeviceIds(now) {
    const valid = /* @__PURE__ */ new Set();
    for (const devId of this.getActiveStreamDeviceIds(now)) {
      if (this.isDeviceAuthorized(devId)) {
        valid.add(devId);
      }
    }
    for (const [devId, lease] of this.playbackLeases.entries()) {
      if (lease.expiresAtMs <= now || !this.isDeviceAuthorized(devId)) {
        this.playbackLeases.delete(devId);
      } else {
        valid.add(devId);
      }
    }
    return Array.from(valid);
  }
  reconcile() {
    if (this.disposed) {
      this.clearGraceTimer();
      this.releaseBlocker();
      return;
    }
    const hostRunning = this.hostState === "STANDBY" || this.hostState === "ACTIVE";
    if (!hostRunning || this.systemSuspended) {
      this.clearGraceTimer();
      this.releaseBlocker();
      return;
    }
    if (this.policy === "follow-system") {
      this.clearGraceTimer();
      this.releaseBlocker();
      return;
    }
    if (this.policy === "keep-awake-host-on") {
      this.clearGraceTimer();
      this.acquireBlocker("Gi\u1EEF m\xE1y Host th\u1EE9c khi \u0111ang b\u1EADt Server (M\xE0n h\xECnh v\u1EABn t\u1EF1 t\u1EAFt b\xECnh th\u01B0\u1EDDng)");
      return;
    }
    const now = this.nowMs();
    const activeDeviceIds = this.collectValidActiveDeviceIds(now);
    if (activeDeviceIds.length > 0) {
      for (const id of activeDeviceIds) {
        this.lastKnownActiveDevices.add(id);
      }
      this.clearGraceTimer();
      this.acquireBlocker(
        `Gi\u1EEF m\xE1y Host th\u1EE9c cho ${activeDeviceIds.length} phi\xEAn ph\xE1t nh\u1EA1c h\u1EE3p l\u1EC7 (M\xE0n h\xECnh v\u1EABn t\u1EF1 t\u1EAFt)`
      );
      return;
    }
    if (this.isBlockerActive()) {
      if (!this.graceTimer) {
        this.graceExpiresAtMs = now + this.inactivityGraceMs;
        this.graceTimer = setTimeout(() => {
          this.graceTimer = null;
          this.graceExpiresAtMs = null;
          this.lastKnownActiveDevices.clear();
          const recheck = this.collectValidActiveDeviceIds(this.nowMs());
          if (this.policy === "keep-awake-streaming" && (this.hostState === "STANDBY" || this.hostState === "ACTIVE") && !this.systemSuspended && recheck.length === 0) {
            this.releaseBlocker();
            this.onStateChanged?.();
          }
        }, this.inactivityGraceMs);
        this.graceTimer.unref?.();
      }
      return;
    }
    this.clearGraceTimer();
    this.releaseBlocker();
  }
  acquireBlocker(reason) {
    const wasActive = this.isBlockerActive();
    if (wasActive && this.blockerId !== null) {
      this.blockerReason = reason;
      return;
    }
    const id = this.adapter.startBlocker("prevent-app-suspension");
    this.blockerId = id;
    this.blockerReason = reason;
    if (!wasActive) {
      this.onStateChanged?.();
    }
  }
  releaseBlocker() {
    const prevId = this.blockerId;
    this.blockerId = null;
    this.blockerReason = null;
    if (prevId !== null) {
      try {
        this.adapter.stopBlocker(prevId);
      } catch {
      }
      this.onStateChanged?.();
    }
  }
  clearGraceTimer() {
    if (this.graceTimer) {
      clearTimeout(this.graceTimer);
      this.graceTimer = null;
    }
    this.graceExpiresAtMs = null;
  }
  handlePlatformSuspend() {
    if (this.disposed) return;
    this.systemSuspended = true;
    this.lastSuspendAt = new Date(this.nowMs()).toISOString();
    this.clearGraceTimer();
    this.releaseBlocker();
    this.onSystemSuspendCallback?.();
    this.onStateChanged?.();
  }
  handlePlatformResume() {
    if (this.disposed) return;
    this.systemSuspended = false;
    this.lastResumeAt = new Date(this.nowMs()).toISOString();
    this.refreshBatteryState();
    this.reconcile();
    this.onSystemResumeCallback?.();
    this.onStateChanged?.();
  }
  getSnapshot() {
    const now = this.nowMs();
    const activeDevices = this.hostState === "STANDBY" || this.hostState === "ACTIVE" ? this.collectValidActiveDeviceIds(now) : [];
    const active = this.isBlockerActive();
    let policyWarning = null;
    if (this.policy === "follow-system") {
      policyWarning = "M\xE1y t\xEDnh s\u1EBD t\u1EF1 \u0111\u1ED9ng Sleep theo c\xE0i \u0111\u1EB7t c\u1EE7a Windows. Khi m\xE1y Host ng\u1EE7, k\u1EBFt n\u1ED1i LAN v\xE0 Remote HTTPS s\u1EBD t\u1EA1m ng\u1EEBng.";
    } else if (this.policy === "keep-awake-host-on") {
      policyWarning = "Ch\u1EBF \u0111\u1ED9 n\xE0y ng\u0103n Windows t\u1EF1 \u0111\u1ED9ng Sleep trong su\u1ED1t th\u1EDDi gian b\u1EADt Host Server v\xE0 c\xF3 th\u1EC3 l\xE0m t\u0103ng m\u1EE9c ti\xEAu th\u1EE5 \u0111i\u1EC7n n\u0103ng (m\xE0n h\xECnh v\u1EABn t\u1EF1 t\u1EAFt b\xECnh th\u01B0\u1EDDng).";
    } else {
      policyWarning = "Ch\u1EC9 ch\u1EB7n Windows t\u1EF1 \u0111\u1ED9ng Sleep khi c\xF3 thi\u1EBFt b\u1ECB h\u1EE3p l\u1EC7 \u0111ang ph\xE1t nh\u1EA1c; t\u1EF1 \u0111\u1ED9ng tr\u1EA3 l\u1EA1i ch\u1EBF \u0111\u1ED9 ng\u1EE7 sau khi ng\u1EEBng ph\xE1t.";
    }
    const batteryWarning = this.powerSource === "battery" && (this.policy === "keep-awake-streaming" || this.policy === "keep-awake-host-on") ? active ? "Laptop \u0111ang d\xF9ng Pin v\xE0 DoReMi \u0111ang gi\u1EEF m\xE1y th\u1EE9c theo ch\xEDnh s\xE1ch b\u1EA1n ch\u1ECDn \u2014 m\u1EE9c hao pin s\u1EBD t\u0103ng nhanh h\u01A1n b\xECnh th\u01B0\u1EDDng." : "Laptop \u0111ang d\xF9ng Pin. Ch\xEDnh s\xE1ch gi\u1EEF m\xE1y th\u1EE9c hi\u1EC7n ch\u1ECDn c\xF3 th\u1EC3 l\xE0m hao pin nhanh h\u01A1n khi Host ph\u1EE5c v\u1EE5 nh\u1EA1c." : null;
    return {
      policy: this.policy,
      blockerActive: active,
      blockerMode: active ? "prevent-app-suspension" : null,
      blockerReason: active ? this.blockerReason : null,
      activeStreamDeviceCount: activeDevices.length,
      inactivityGraceActive: this.graceTimer !== null,
      inactivityGraceExpiresAt: this.graceExpiresAtMs !== null ? new Date(this.graceExpiresAtMs).toISOString() : null,
      powerSource: this.powerSource,
      systemSuspended: this.systemSuspended,
      lastSuspendAt: this.lastSuspendAt,
      lastResumeAt: this.lastResumeAt,
      batteryWarning,
      policyWarning
    };
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribePlatformEvents();
    this.clearGraceTimer();
    this.playbackLeases.clear();
    this.lastKnownActiveDevices.clear();
    this.releaseBlocker();
  }
};

// src/main/services/connect/lan-direct-provider.ts
var import_node_https2 = __toESM(require("node:https"), 1);
var LanDirectProvider = class {
  mode = "lan-direct";
  server = null;
  activeSockets = /* @__PURE__ */ new Set();
  listeningPort = null;
  listenAddresses = [];
  isRunning() {
    return Boolean(this.server && this.server.listening);
  }
  getListeningPort() {
    return this.listeningPort;
  }
  getListenAddresses() {
    return [...this.listenAddresses];
  }
  async start(options) {
    if (this.server) {
      await this.stop();
    }
    const { listenHost, advertisedAddresses } = resolveBindHostForConfig(options.bindAddress);
    const server = import_node_https2.default.createServer(
      {
        cert: options.certificatePem,
        key: options.privateKeyPem,
        minVersion: "TLSv1.2"
      },
      (req, res) => {
        void Promise.resolve(options.requestHandler(req, res)).catch(() => {
          if (!res.headersSent) {
            res.writeHead(500, { "Content-Type": "application/json" });
          }
          if (!res.destroyed) {
            res.end(JSON.stringify({ code: "INTERNAL_ERROR", message: "Unexpected server error." }));
          }
        });
      }
    );
    server.headersTimeout = 15e3;
    server.requestTimeout = 0;
    server.keepAliveTimeout = 1e4;
    server.maxHeadersCount = 48;
    server.on("connection", (socket) => {
      const remoteOk = isEligibleLanSocketAddress(socket.remoteAddress);
      const localOk = !socket.localAddress || isEligibleLanSocketAddress(socket.localAddress);
      if (!remoteOk || !localOk) {
        socket.destroy();
        return;
      }
      socket.setKeepAlive(true, 15e3);
      this.activeSockets.add(socket);
      socket.once("close", () => {
        this.activeSockets.delete(socket);
      });
    });
    await new Promise((resolve, reject) => {
      const onError = (err) => {
        server.removeListener("listening", onListening);
        reject(err);
      };
      const onListening = () => {
        server.removeListener("error", onError);
        resolve();
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(options.port, listenHost);
    });
    const addr = server.address();
    this.server = server;
    this.listeningPort = addr?.port ?? options.port;
    this.listenAddresses = advertisedAddresses;
    return {
      port: this.listeningPort,
      listenAddresses: [...this.listenAddresses]
    };
  }
  async stop() {
    const server = this.server;
    this.server = null;
    this.listeningPort = null;
    this.listenAddresses = [];
    if (!server) {
      return;
    }
    for (const socket of this.activeSockets) {
      try {
        socket.destroy();
      } catch {
      }
    }
    this.activeSockets.clear();
    await new Promise((resolve) => {
      server.close(() => resolve());
    });
  }
};

// src/main/services/connect/remote-gateway-service.ts
var import_node_http = __toESM(require("node:http"), 1);
var MAX_GATEWAY_SOCKETS = 32;
var MAX_URL_LENGTH = 1024;
var ENCODED_BYPASS_RE = /%(?:2e|2f|5c|00)|%25(?:2e|2f|5c|00)/i;
var CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
var RemoteGatewayService = class {
  server = null;
  listeningPort = null;
  mountPath = CONNECT_REMOTE_DEFAULT_MOUNT_PATH;
  upstreamMountBehavior = "strip-prefix";
  activeSockets = /* @__PURE__ */ new Set();
  // Separate bounded rate-limit window for unauthenticated Internet traffic so public probes
  // cannot exhaust legitimate authenticated streaming capacity.
  unauthWindowStartMs = 0;
  unauthRequestCount = 0;
  challengeWindowStartMs = 0;
  challengeRequestCount = 0;
  isRunning() {
    return Boolean(this.server && this.listeningPort !== null);
  }
  getListeningPort() {
    return this.listeningPort;
  }
  getMountPath() {
    return this.mountPath;
  }
  getUpstreamMountBehavior() {
    return this.upstreamMountBehavior;
  }
  getExpectedApiPrefix() {
    return this.upstreamMountBehavior === "preserve-prefix" ? `${this.mountPath}${CONNECT_API_PREFIX}` : CONNECT_API_PREFIX;
  }
  async start(options) {
    await this.stop();
    const normalizedMount = normalizeRemoteMountPath(options.mountPath ?? CONNECT_REMOTE_DEFAULT_MOUNT_PATH) ?? CONNECT_REMOTE_DEFAULT_MOUNT_PATH;
    this.mountPath = normalizedMount;
    this.upstreamMountBehavior = options.upstreamMountBehavior ?? "strip-prefix";
    const server = import_node_http.default.createServer((req, res) => {
      void this.dispatch(req, res, options.onAllowlistedRequest).catch(() => {
        if (!res.headersSent) {
          this.sendJson(res, 500, {
            code: "INTERNAL_ERROR",
            message: "Unexpected Remote Gateway error."
          });
        } else if (!res.destroyed) {
          res.destroy();
        }
      });
    });
    server.headersTimeout = 1e4;
    server.requestTimeout = 0;
    server.keepAliveTimeout = 8e3;
    server.maxHeadersCount = 32;
    server.on("connection", (socket) => {
      if (!isLoopbackIp(socket.remoteAddress) || this.activeSockets.size >= MAX_GATEWAY_SOCKETS) {
        socket.destroy();
        return;
      }
      socket.setKeepAlive(true, 15e3);
      this.activeSockets.add(socket);
      socket.once("close", () => {
        this.activeSockets.delete(socket);
      });
    });
    const targetPort = options.port ?? 0;
    await new Promise((resolve, reject) => {
      const onError = (err) => {
        server.removeListener("listening", onListening);
        reject(err);
      };
      const onListening = () => {
        server.removeListener("error", onError);
        resolve();
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(targetPort, "127.0.0.1");
    });
    const addr = server.address();
    if (!addr || typeof addr.port !== "number") {
      server.close();
      throw new Error("Failed to bind Remote Gateway loopback port.");
    }
    this.server = server;
    this.listeningPort = addr.port;
    return {
      port: addr.port,
      mountPath: this.mountPath,
      expectedApiPrefix: this.getExpectedApiPrefix()
    };
  }
  async stop() {
    const server = this.server;
    this.server = null;
    this.listeningPort = null;
    if (!server) {
      return;
    }
    for (const socket of this.activeSockets) {
      try {
        socket.destroy();
      } catch {
      }
    }
    this.activeSockets.clear();
    await new Promise((resolve) => {
      server.close(() => resolve());
    });
  }
  checkUnauthenticatedBudget(kind) {
    const now = Date.now();
    if (kind === "challenge") {
      if (now - this.challengeWindowStartMs > 1e4) {
        this.challengeWindowStartMs = now;
        this.challengeRequestCount = 1;
        return true;
      }
      this.challengeRequestCount += 1;
      return this.challengeRequestCount <= 20;
    }
    if (now - this.unauthWindowStartMs > 1e4) {
      this.unauthWindowStartMs = now;
      this.unauthRequestCount = 1;
      return true;
    }
    this.unauthRequestCount += 1;
    return this.unauthRequestCount <= 40;
  }
  sendJson(res, status, payload) {
    const body = Buffer.from(JSON.stringify(payload), "utf8");
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": String(body.length),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    res.end(body);
  }
  async dispatch(req, res, onAllowlistedRequest) {
    if (!isLoopbackIp(req.socket.remoteAddress)) {
      req.socket.destroy();
      return;
    }
    delete req.headers["x-forwarded-for"];
    delete req.headers["x-real-ip"];
    delete req.headers["tailscale-user-login"];
    delete req.headers["tailscale-user-name"];
    delete req.headers["tailscale-user-profile-pic"];
    delete req.headers["tailscale-headers-info"];
    const rawUrl = req.url || "";
    if (!rawUrl || !rawUrl.startsWith("/") || rawUrl.length > MAX_URL_LENGTH || rawUrl.includes("\\") || rawUrl.includes("#") || CONTROL_CHAR_RE.test(rawUrl) || /%00/i.test(rawUrl)) {
      this.sendJson(res, 400, {
        code: "INVALID_URL",
        message: "Rejected malformed or non-origin-form Remote request URL."
      });
      return;
    }
    const qIdx = rawUrl.indexOf("?");
    const rawPathname = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
    if (ENCODED_BYPASS_RE.test(rawPathname) || rawPathname.includes("//")) {
      this.sendJson(res, 400, {
        code: "INVALID_URL",
        message: "Rejected encoded-traversal or duplicate-slash Remote request path."
      });
      return;
    }
    let decodedPathname;
    try {
      decodedPathname = decodeURIComponent(rawPathname);
    } catch {
      this.sendJson(res, 400, {
        code: "INVALID_URL",
        message: "Malformed percent-encoding in Remote request path."
      });
      return;
    }
    if (decodedPathname.includes("\\") || decodedPathname.includes("//") || CONTROL_CHAR_RE.test(decodedPathname)) {
      this.sendJson(res, 400, {
        code: "INVALID_URL",
        message: "Path normalization rejected."
      });
      return;
    }
    const rawSegments = rawPathname.split("/");
    for (let i = 1; i < rawSegments.length; i += 1) {
      const seg = rawSegments[i];
      if (seg === "." || seg === "..") {
        this.sendJson(res, 400, {
          code: "INVALID_URL",
          message: "Dot-segment path traversal rejected."
        });
        return;
      }
    }
    let url;
    try {
      url = new URL(rawUrl, "http://127.0.0.1");
    } catch {
      this.sendJson(res, 400, { code: "INVALID_URL", message: "Malformed request URL." });
      return;
    }
    const pathname = url.pathname;
    if (pathname !== rawPathname || pathname.includes("..") || pathname.includes("//")) {
      this.sendJson(res, 400, { code: "INVALID_URL", message: "Path normalization rejected." });
      return;
    }
    const expectedPrefix = this.getExpectedApiPrefix();
    if (pathname !== expectedPrefix && !pathname.startsWith(`${expectedPrefix}/`)) {
      this.sendJson(res, 404, { code: "NOT_FOUND", message: "Endpoint not found." });
      return;
    }
    const subPath = pathname.slice(expectedPrefix.length) || "/";
    const method = (req.method || "GET").toUpperCase();
    if (subPath.startsWith("/enrollment") || subPath.startsWith("/remote/provision") || subPath.startsWith("/admin") || subPath.startsWith("/diagnostics") || subPath === "/auth/rotate-token") {
      this.sendJson(res, 403, {
        code: "PUBLIC_ROUTE_FORBIDDEN",
        message: "Enrollment and administrative routes are disabled on Remote HTTPS."
      });
      return;
    }
    const isCapabilities = subPath === "/capabilities";
    const isVerifyHost = subPath === "/remote/verify-host";
    const isDisconnect = subPath === "/auth/disconnect";
    const isRotateRemoteToken = subPath === "/auth/rotate-remote-token";
    const isSummary = subPath === "/library/summary";
    const isTracksList = subPath === "/library/tracks";
    const isAlbumsList = subPath === "/library/albums";
    const isArtistsList = subPath === "/library/artists";
    const isTrackSubroute = subPath.startsWith("/library/tracks/");
    const isStreamRoute = subPath.startsWith("/stream/");
    if (!isCapabilities && !isVerifyHost && !isDisconnect && !isRotateRemoteToken && !isSummary && !isTracksList && !isAlbumsList && !isArtistsList && !isTrackSubroute && !isStreamRoute) {
      this.sendJson(res, 404, { code: "NOT_FOUND", message: "Remote endpoint is not allowlisted." });
      return;
    }
    if (isVerifyHost || isDisconnect || isRotateRemoteToken) {
      if (method !== "POST") {
        this.sendJson(res, 405, { code: "METHOD_NOT_ALLOWED", message: "Method not allowed." });
        return;
      }
    } else if (isStreamRoute) {
      if (method !== "GET" && method !== "HEAD") {
        this.sendJson(res, 405, { code: "METHOD_NOT_ALLOWED", message: "Use GET or HEAD." });
        return;
      }
    } else if (method !== "GET") {
      this.sendJson(res, 405, { code: "METHOD_NOT_ALLOWED", message: "Method not allowed." });
      return;
    }
    if (isCapabilities) {
      if (!this.checkUnauthenticatedBudget("general")) {
        this.sendJson(res, 429, {
          code: "RATE_LIMITED",
          message: "Too many unauthenticated Remote requests."
        });
        return;
      }
    } else if (isVerifyHost) {
      if (!this.checkUnauthenticatedBudget("challenge")) {
        this.sendJson(res, 429, {
          code: "RATE_LIMITED",
          message: "Too many Host identity challenge requests."
        });
        return;
      }
    }
    if (isStreamRoute) {
      req.setTimeout(0);
    } else {
      req.setTimeout(12e3, () => {
        if (!res.headersSent && !res.writableEnded) {
          this.sendJson(res, 408, { code: "REQUEST_TIMEOUT", message: "Remote request timed out." });
        }
        req.destroy();
      });
    }
    await onAllowlistedRequest({ req, res, subPath, url });
  }
};

// src/main/services/connect/resource-budget.ts
var import_node_crypto7 = __toESM(require("node:crypto"), 1);
var import_node_os4 = __toESM(require("node:os"), 1);
var MAX_CONCURRENT_STREAMS_PER_DEVICE = 4;
var isSpeculative = (intent) => intent === "read-ahead" || intent === "warmup";
var CONNECTED_DEVICE_IDLE_MS = 45e3;
var THROUGHPUT_WINDOW_MS = 5e3;
var ACTIVE_PLAYBACK_EVIDENCE_IDLE_MS = 45e3;
var ResourceBudgetManager = class {
  limits;
  activeHttpRequests = 0;
  warmupRequest = null;
  perDeviceHttpRequests = /* @__PURE__ */ new Map();
  activeArtworkRequests = 0;
  perDeviceArtworkRequests = /* @__PURE__ */ new Map();
  activeStreams = /* @__PURE__ */ new Map();
  connectedDeviceLastSeen = /* @__PURE__ */ new Map();
  totalBytesRead = 0;
  totalBytesSent = 0;
  totalLanBytesSent = 0;
  totalRemoteBytesSent = 0;
  throughputSamples = [];
  metadataCacheEntries = 0;
  artworkCacheEntries = 0;
  lyricsCacheEntries = 0;
  lastCpuUsage = null;
  lastCpuSampleMs = null;
  lastCpuPercent = null;
  hostStartedAtMs = null;
  onActivityStateChanged;
  constructor(limits, onActivityStateChanged) {
    this.limits = { ...limits };
    this.onActivityStateChanged = onActivityStateChanged;
  }
  setLimits(limits) {
    this.limits = { ...limits };
  }
  getLimits() {
    return { ...this.limits };
  }
  markHostStarted() {
    this.hostStartedAtMs = Date.now();
    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuSampleMs = Date.now();
    this.lastCpuPercent = null;
  }
  markHostStopped() {
    this.warmupRequest?.abort.abort();
    this.warmupRequest = null;
    this.abortAllStreams("Host stopped");
    this.activeHttpRequests = 0;
    this.perDeviceHttpRequests.clear();
    this.activeArtworkRequests = 0;
    this.perDeviceArtworkRequests.clear();
    this.connectedDeviceLastSeen.clear();
    this.throughputSamples = [];
    this.metadataCacheEntries = 0;
    this.artworkCacheEntries = 0;
    this.lyricsCacheEntries = 0;
    this.hostStartedAtMs = null;
    this.lastCpuUsage = null;
    this.lastCpuSampleMs = null;
    this.lastCpuPercent = null;
  }
  markDeviceSeen(deviceId) {
    this.connectedDeviceLastSeen.set(deviceId, Date.now());
  }
  markDeviceDisconnected(deviceId) {
    if (this.warmupRequest?.deviceId === deviceId) this.warmupRequest.abort.abort();
    this.connectedDeviceLastSeen.delete(deviceId);
    this.abortStreamsForDevice(deviceId, "Device disconnected");
  }
  tryEnterHttpRequest(deviceId, lane = "default", warmup = false) {
    const isArtwork = lane === "artwork";
    if (warmup) {
      if (!deviceId || isArtwork || this.warmupRequest || this.activeHttpRequests || this.activeStreams.size || this.limits.maxGlobalRequests < 2 || this.limits.maxRequestsPerDevice < 2) {
        return { ok: false, reason: "Foreground capacity is unavailable for warmup." };
      }
      const request = { deviceId, abort: new AbortController() };
      this.warmupRequest = request;
      return {
        ok: true,
        signal: request.abort.signal,
        release: () => {
          if (this.warmupRequest === request) this.warmupRequest = null;
        }
      };
    }
    if (!isArtwork) this.warmupRequest?.abort.abort();
    const maxGlobal = isArtwork ? Math.max(48, this.limits.maxGlobalRequests) : this.limits.maxGlobalRequests;
    const maxPerDevice = isArtwork ? Math.max(16, this.limits.maxRequestsPerDevice) : this.limits.maxRequestsPerDevice;
    const activeGlobal = isArtwork ? this.activeArtworkRequests : this.activeHttpRequests;
    if (activeGlobal >= maxGlobal) {
      return { ok: false, reason: "Host global concurrent request limit reached." };
    }
    const perDeviceMap = isArtwork ? this.perDeviceArtworkRequests : this.perDeviceHttpRequests;
    if (deviceId) {
      const current = perDeviceMap.get(deviceId) ?? 0;
      if (current >= maxPerDevice) {
        return { ok: false, reason: "Per-device concurrent request limit reached." };
      }
      perDeviceMap.set(deviceId, current + 1);
    }
    if (isArtwork) {
      this.activeArtworkRequests += 1;
    } else {
      this.activeHttpRequests += 1;
    }
    let released = false;
    return {
      ok: true,
      release: () => {
        if (released) return;
        released = true;
        if (isArtwork) {
          this.activeArtworkRequests = Math.max(0, this.activeArtworkRequests - 1);
        } else {
          this.activeHttpRequests = Math.max(0, this.activeHttpRequests - 1);
        }
        if (deviceId) {
          const cur = perDeviceMap.get(deviceId) ?? 0;
          if (cur <= 1) {
            perDeviceMap.delete(deviceId);
          } else {
            perDeviceMap.set(deviceId, cur - 1);
          }
        }
      }
    };
  }
  /**
   * Checks active-playback-client budget. A single client may issue multiple Range requests
   * legitimately without counting as multiple distinct clients.
   */
  canStartPlaybackStream(deviceId) {
    const activeClientIds = /* @__PURE__ */ new Set();
    for (const stream of this.activeStreams.values()) {
      if (stream.intent !== "warmup") activeClientIds.add(stream.deviceId);
    }
    if (!activeClientIds.has(deviceId) && activeClientIds.size >= this.limits.maxActiveClients) {
      return {
        ok: false,
        reason: `Maximum simultaneous playback clients (${this.limits.maxActiveClients}) reached.`
      };
    }
    return { ok: true };
  }
  registerStreamSession(params) {
    if (!this.canStartPlaybackStream(params.deviceId).ok) {
      return { accepted: false, code: "CLIENT_LIMIT_REACHED" };
    }
    const intent = params.intent ?? "playback";
    const deviceStreams = [];
    for (const s of this.activeStreams.values()) {
      if (s.deviceId === params.deviceId) {
        deviceStreams.push(s);
      }
    }
    const speculative = deviceStreams.find((stream) => isSpeculative(stream.intent));
    if (intent === "warmup" && (this.warmupRequest?.deviceId !== params.deviceId || this.warmupRequest.abort.signal.aborted || this.activeStreams.size)) {
      return { accepted: false, code: "CONCURRENCY_LIMIT" };
    }
    if (intent === "read-ahead" && (speculative || deviceStreams.length === 0 || deviceStreams.every((stream) => stream.abortController.signal.aborted) || deviceStreams.length >= MAX_CONCURRENT_STREAMS_PER_DEVICE - 1 || this.activeStreams.size !== deviceStreams.length)) {
      return { accepted: false, code: "CONCURRENCY_LIMIT" };
    }
    if (deviceStreams.length >= MAX_CONCURRENT_STREAMS_PER_DEVICE) {
      speculative?.abortController.abort(new Error("Foreground demand requires the stream slot"));
      return { accepted: false, code: "CONCURRENCY_LIMIT" };
    }
    if (!isSpeculative(intent)) this.warmupRequest?.abort.abort();
    if (!isSpeculative(intent) && this.activeStreams.size !== deviceStreams.length) {
      for (const stream of this.activeStreams.values()) {
        if (stream.deviceId !== params.deviceId && isSpeculative(stream.intent)) {
          stream.abortController.abort(new Error("Foreground demand from another Client"));
        }
      }
    }
    const nowMs = Date.now();
    const sessionId = import_node_crypto7.default.randomUUID();
    const abortController = (intent === "warmup" ? this.warmupRequest?.abort : void 0) ?? new AbortController();
    const entry = {
      sessionId,
      deviceId: params.deviceId,
      deviceName: params.deviceName,
      trackId: params.trackId,
      rootId: params.rootId,
      transport: params.transport ?? "lan-direct",
      startedAtMs: nowMs,
      lastChunkAtMs: nowMs,
      bytesRead: 0,
      bytesSent: 0,
      isPartial: params.isPartial,
      abortController,
      intent
    };
    const wasEmpty = this.activeStreams.size === 0;
    this.activeStreams.set(sessionId, entry);
    this.markDeviceSeen(params.deviceId);
    if (wasEmpty) {
      this.onActivityStateChanged?.();
    }
    let finished = false;
    return {
      accepted: true,
      sessionId,
      signal: abortController.signal,
      recordBytesRead: (n) => {
        if (n > 0) {
          entry.bytesRead += n;
          entry.lastChunkAtMs = Date.now();
          this.totalBytesRead += n;
        }
      },
      recordBytesSent: (n) => {
        if (n > 0) {
          const now = Date.now();
          entry.bytesSent += n;
          entry.lastChunkAtMs = now;
          this.totalBytesSent += n;
          if (entry.transport === "remote-https") {
            this.totalRemoteBytesSent += n;
          } else {
            this.totalLanBytesSent += n;
          }
          this.throughputSamples.push({ timestampMs: now, bytesSent: n, transport: entry.transport });
          this.pruneThroughputSamples(now);
        }
      },
      finish: () => {
        if (finished) return;
        finished = true;
        this.activeStreams.delete(sessionId);
        if (this.activeStreams.size === 0) {
          this.onActivityStateChanged?.();
        }
      }
    };
  }
  abortRemoteStreamsForDevice(deviceId, reason = "Remote access permission revoked") {
    if (this.warmupRequest?.deviceId === deviceId) this.warmupRequest.abort.abort();
    let count = 0;
    for (const stream of this.activeStreams.values()) {
      if (stream.deviceId === deviceId && stream.transport === "remote-https" && !stream.abortController.signal.aborted) {
        stream.abortController.abort(new Error(reason));
        count += 1;
      }
    }
    if (count > 0 && this.activeStreams.size === 0) {
      this.onActivityStateChanged?.();
    }
    return count;
  }
  abortAllRemoteStreams(reason = "Remote Access disabled") {
    this.warmupRequest?.abort.abort();
    let count = 0;
    for (const stream of this.activeStreams.values()) {
      if (stream.transport === "remote-https" && !stream.abortController.signal.aborted) {
        stream.abortController.abort(new Error(reason));
        count += 1;
      }
    }
    if (count > 0 && this.activeStreams.size === 0) {
      this.onActivityStateChanged?.();
    }
    return count;
  }
  sweepAbandonedRemoteStreams(maxIdleMs) {
    return this.sweepAbandonedStreams(maxIdleMs, "remote-https");
  }
  sweepAbandonedStreams(maxIdleMs, transportFilter) {
    const now = Date.now();
    let count = 0;
    for (const stream of this.activeStreams.values()) {
      if (transportFilter && stream.transport !== transportFilter) {
        continue;
      }
      if (!stream.abortController.signal.aborted && now - stream.lastChunkAtMs > maxIdleMs) {
        stream.abortController.abort(new Error("Abandoned stream idle limit exceeded"));
        count += 1;
      }
    }
    if (count > 0 && this.activeStreams.size === 0) {
      this.onActivityStateChanged?.();
    }
    return count;
  }
  /**
   * Returns distinct authorized deviceIds with non-abandoned active playback stream sessions.
   */
  getActivePlaybackDeviceIds(maxEvidenceIdleMs = ACTIVE_PLAYBACK_EVIDENCE_IDLE_MS, now = Date.now()) {
    const ids = /* @__PURE__ */ new Set();
    for (const stream of this.activeStreams.values()) {
      if (!isSpeculative(stream.intent) && !stream.abortController.signal.aborted && now - stream.lastChunkAtMs <= maxEvidenceIdleMs) {
        ids.add(stream.deviceId);
      }
    }
    return Array.from(ids);
  }
  getTransportTotals() {
    return {
      totalLanBytesSent: this.totalLanBytesSent,
      totalRemoteBytesSent: this.totalRemoteBytesSent
    };
  }
  abortStreamsForDevice(deviceId, reason = "Device access revoked") {
    if (this.warmupRequest?.deviceId === deviceId) this.warmupRequest.abort.abort();
    let count = 0;
    for (const stream of this.activeStreams.values()) {
      if (stream.deviceId === deviceId && !stream.abortController.signal.aborted) {
        stream.abortController.abort(new Error(reason));
        count += 1;
      }
    }
    this.connectedDeviceLastSeen.delete(deviceId);
    if (count > 0 && this.activeStreams.size === 0) {
      this.onActivityStateChanged?.();
    }
    return count;
  }
  abortStreamsForRoot(rootId, reason = "Shared source removed") {
    let count = 0;
    for (const stream of this.activeStreams.values()) {
      if (stream.rootId === rootId && !stream.abortController.signal.aborted) {
        stream.abortController.abort(new Error(reason));
        count += 1;
      }
    }
    if (count > 0 && this.activeStreams.size === 0) {
      this.onActivityStateChanged?.();
    }
    return count;
  }
  abortAllStreams(reason = "Host stopping") {
    let count = 0;
    for (const stream of this.activeStreams.values()) {
      if (stream.abortController.signal.aborted) continue;
      stream.abortController.abort(new Error(reason));
      count += 1;
    }
    return count;
  }
  hasActiveStreams() {
    return this.activeStreams.size > 0;
  }
  getActiveStreamInfos() {
    return Array.from(this.activeStreams.values()).map((s) => ({
      sessionId: s.sessionId,
      deviceId: s.deviceId,
      deviceName: s.deviceName,
      trackId: s.trackId,
      startedAt: new Date(s.startedAtMs).toISOString(),
      bytesRead: s.bytesRead,
      bytesSent: s.bytesSent,
      isPartial: s.isPartial,
      transport: s.transport
    }));
  }
  isDeviceConnected(deviceId) {
    for (const stream of this.activeStreams.values()) {
      if (stream.deviceId === deviceId) {
        return true;
      }
    }
    const seenAt = this.connectedDeviceLastSeen.get(deviceId);
    if (!seenAt) {
      return false;
    }
    if (Date.now() - seenAt > CONNECTED_DEVICE_IDLE_MS) {
      this.connectedDeviceLastSeen.delete(deviceId);
      return false;
    }
    return true;
  }
  getDeviceActiveSessionCount(deviceId) {
    let count = 0;
    for (const stream of this.activeStreams.values()) {
      if (stream.deviceId === deviceId) {
        count += 1;
      }
    }
    return count;
  }
  updateCacheSizes(metadataEntries, artworkEntries, lyricsEntries = 0) {
    this.metadataCacheEntries = metadataEntries;
    this.artworkCacheEntries = artworkEntries;
    this.lyricsCacheEntries = lyricsEntries;
  }
  sampleMetrics(params) {
    const now = Date.now();
    this.pruneThroughputSamples(now);
    const logicalCpuCount = Math.max(1, import_node_os4.default.cpus().length || 1);
    if (params.state !== "STOPPED") {
      if (this.lastCpuUsage && this.lastCpuSampleMs !== null) {
        const elapsedMs = now - this.lastCpuSampleMs;
        if (elapsedMs >= 250) {
          const delta = process.cpuUsage(this.lastCpuUsage);
          const totalCpuMicros = delta.user + delta.system;
          const capacityMicros = elapsedMs * 1e3 * logicalCpuCount;
          this.lastCpuPercent = Math.min(
            100,
            Math.max(0, Math.round(totalCpuMicros / capacityMicros * 1e3) / 10)
          );
          this.lastCpuUsage = process.cpuUsage();
          this.lastCpuSampleMs = now;
        }
      } else {
        this.lastCpuUsage = process.cpuUsage();
        this.lastCpuSampleMs = now;
      }
    }
    const mem = process.memoryUsage();
    let recentLanBytes = 0;
    let recentRemoteBytes = 0;
    for (const s of this.throughputSamples) {
      if (s.transport === "remote-https") {
        recentRemoteBytes += s.bytesSent;
      } else {
        recentLanBytes += s.bytesSent;
      }
    }
    const recentBytes = recentLanBytes + recentRemoteBytes;
    const windowSec = THROUGHPUT_WINDOW_MS / 1e3;
    let connectedDeviceCount = 0;
    for (const [deviceId, ts] of this.connectedDeviceLastSeen.entries()) {
      if (now - ts <= CONNECTED_DEVICE_IDLE_MS || this.getDeviceActiveSessionCount(deviceId) > 0) {
        connectedDeviceCount += 1;
      } else {
        this.connectedDeviceLastSeen.delete(deviceId);
      }
    }
    const activeClientIds = this.getActivePlaybackDeviceIds(ACTIVE_PLAYBACK_EVIDENCE_IDLE_MS, now);
    return {
      sampledAt: new Date(now).toISOString(),
      hostMetrics: {
        state: params.state,
        uptimeMs: params.state !== "STOPPED" && this.hostStartedAtMs !== null ? Math.max(0, now - this.hostStartedAtMs) : 0,
        sharedTrackCount: params.sharedTrackCount,
        authorizedDeviceCount: params.authorizedDeviceCount,
        connectedDeviceCount,
        activePlaybackClients: activeClientIds.length,
        activePlaybackSessions: this.activeStreams.size,
        activeHttpRequests: this.activeHttpRequests + Number(this.warmupRequest !== null),
        totalBytesReadByStreamer: this.totalBytesRead,
        totalBytesTransmitted: this.totalBytesSent,
        currentThroughputBytesPerSec: params.state !== "STOPPED" ? Math.round(recentBytes / windowSec) : 0,
        lanThroughputBytesPerSec: params.state !== "STOPPED" ? Math.round(recentLanBytes / windowSec) : 0,
        remoteThroughputBytesPerSec: params.state !== "STOPPED" ? Math.round(recentRemoteBytes / windowSec) : 0,
        metadataCacheEntries: this.metadataCacheEntries,
        artworkCacheEntries: this.artworkCacheEntries,
        lyricsCacheEntries: this.lyricsCacheEntries
      },
      appProcessMetrics: {
        processCpuPercent: params.state !== "STOPPED" ? this.lastCpuPercent : null,
        rssBytes: mem.rss,
        heapUsedBytes: mem.heapUsed,
        heapTotalBytes: mem.heapTotal,
        externalBytes: mem.external,
        arrayBuffersBytes: mem.arrayBuffers
      },
      systemMetrics: {
        totalMemoryBytes: import_node_os4.default.totalmem(),
        freeMemoryBytes: import_node_os4.default.freemem(),
        logicalCpuCount,
        loadAverageAvailable: process.platform !== "win32"
      }
    };
  }
  pruneThroughputSamples(now) {
    const cutoff = now - THROUGHPUT_WINDOW_MS;
    while (this.throughputSamples.length > 0 && this.throughputSamples[0].timestampMs < cutoff) {
      this.throughputSamples.shift();
    }
  }
};

// src/main/services/connect/resource-sampler.ts
var import_node_child_process = require("node:child_process");
var import_node_os5 = __toESM(require("node:os"), 1);
var electronModule2 = __toESM(require_electron_stub(), 1);
var TAILSCALE_PROCESS_SAMPLE_TTL_MS = 15e3;
var HostResourceSampler = class {
  lastCpuUsage = null;
  lastCpuAtMs = null;
  lastOneCorePct = null;
  lastNormalizedPct = null;
  tailscaleCache = null;
  inflightTailscale = null;
  async sampleBreakdown(params) {
    const now = Date.now();
    const logicalCpuCount = Math.max(1, import_node_os5.default.cpus().length || 1);
    if (this.lastCpuUsage && this.lastCpuAtMs !== null) {
      const elapsedMs = now - this.lastCpuAtMs;
      if (elapsedMs >= 200) {
        const delta = process.cpuUsage(this.lastCpuUsage);
        const oneCore = (delta.user + delta.system) / (elapsedMs * 1e3) * 100;
        const norm = oneCore / logicalCpuCount;
        this.lastOneCorePct = Math.round(Math.max(0, oneCore) * 100) / 100;
        this.lastNormalizedPct = Math.round(Math.min(100, Math.max(0, norm)) * 100) / 100;
        this.lastCpuUsage = process.cpuUsage();
        this.lastCpuAtMs = now;
      }
    } else {
      this.lastCpuUsage = process.cpuUsage();
      this.lastCpuAtMs = now;
    }
    const mem = process.memoryUsage();
    const appTree = this.readElectronProcessTree(logicalCpuCount, mem.rss);
    let tsSection = {
      sampled: false,
      running: false,
      processCount: 0,
      workingSetSumBytes: 0,
      privateBytesSum: 0,
      note: "Ch\u01B0a l\u1EA5y m\u1EABu ti\u1EBFn tr\xECnh Tailscale \u0111\u1ED9c l\u1EADp (ch\u1EC9 \u0111o theo y\xEAu c\u1EA7u \u0111\u1EC3 tr\xE1nh t\u1EA1o ti\u1EBFn tr\xECnh ph\u1EE5)."
    };
    if (params.includeTailscaleProcesses) {
      const ts = await this.sampleTailscaleProcessesBounded(now);
      tsSection = {
        sampled: true,
        running: ts.running,
        processCount: ts.processCount,
        workingSetSumBytes: ts.workingSetSumBytes,
        privateBytesSum: ts.privateBytesSum,
        note: "\u0110o ri\xEAng c\xE1c ti\u1EBFn tr\xECnh Tailscale c\u1EE7a h\u1EC7 \u0111i\u1EC1u h\xE0nh (tailscaled / tailscale-ipn); kh\xF4ng g\u1ED9p chung v\xE0o RAM c\u1EE7a DoReMi."
      };
    }
    return {
      sampledAt: new Date(now).toISOString(),
      hostState: params.hostState,
      powerPolicy: params.powerPolicy,
      powerBlockerActive: params.powerBlockerActive,
      mainProcess: {
        cpuOneCorePercent: this.lastOneCorePct,
        cpuNormalizedPercent: this.lastNormalizedPct,
        rssBytes: mem.rss,
        heapUsedBytes: mem.heapUsed,
        heapTotalBytes: mem.heapTotal,
        externalBytes: mem.external,
        arrayBuffersBytes: mem.arrayBuffers
      },
      appProcessTree: appTree,
      serverCounters: {
        activePlaybackClients: params.metrics.hostMetrics.activePlaybackClients ?? 0,
        connectedDevices: params.metrics.hostMetrics.connectedDeviceCount,
        authorizedDevices: params.metrics.hostMetrics.authorizedDeviceCount,
        activeStreams: params.metrics.hostMetrics.activePlaybackSessions,
        activeHttpRequests: params.metrics.hostMetrics.activeHttpRequests,
        lanThroughputBytesPerSec: params.metrics.hostMetrics.lanThroughputBytesPerSec ?? 0,
        remoteThroughputBytesPerSec: params.metrics.hostMetrics.remoteThroughputBytesPerSec ?? 0,
        totalThroughputBytesPerSec: params.metrics.hostMetrics.currentThroughputBytesPerSec,
        totalLanBytesSent: params.totalLanBytesSent,
        totalRemoteBytesSent: params.totalRemoteBytesSent,
        metadataCacheEntries: params.metrics.hostMetrics.metadataCacheEntries,
        artworkCacheEntries: params.metrics.hostMetrics.artworkCacheEntries,
        lyricsCacheEntries: params.metrics.hostMetrics.lyricsCacheEntries ?? 0
      },
      tailscaleProcesses: tsSection,
      systemResources: {
        logicalCpuCount,
        totalMemoryBytes: import_node_os5.default.totalmem(),
        freeMemoryBytes: import_node_os5.default.freemem()
      }
    };
  }
  readElectronProcessTree(logicalCpuCount, fallbackRssBytes) {
    try {
      const appObj = electronModule2.app;
      if (appObj && typeof appObj.getAppMetrics === "function") {
        const metrics = appObj.getAppMetrics();
        let wsKb = 0;
        let privKb = 0;
        let hasPriv = false;
        let cpuPctSum = 0;
        for (const item of metrics) {
          wsKb += item.memory?.workingSetSize ?? 0;
          if (typeof item.memory?.privateBytes === "number") {
            privKb += item.memory.privateBytes;
            hasPriv = true;
          }
          cpuPctSum += item.cpu?.percentCPUUsage ?? 0;
        }
        return {
          available: true,
          processCount: metrics.length,
          workingSetSumBytes: wsKb * 1024,
          privateBytesSum: hasPriv ? privKb * 1024 : null,
          cpuNormalizedPercentSum: Math.round(Math.min(100, Math.max(0, cpuPctSum / logicalCpuCount)) * 100) / 100,
          note: "T\u1ED5ng Working Set c\u1EE7a c\xE2y ti\u1EBFn tr\xECnh DoReMi (Main + Renderer + GPU + Utility; c\xF3 th\u1EC3 ch\u1EE9a trang b\u1ED9 nh\u1EDB d\xF9ng chung c\u1EE7a Chromium)."
        };
      }
    } catch {
    }
    return {
      available: false,
      processCount: 1,
      workingSetSumBytes: fallbackRssBytes,
      privateBytesSum: null,
      cpuNormalizedPercentSum: this.lastNormalizedPct,
      note: "Ch\u1EC9 s\u1ED1 ti\u1EBFn tr\xECnh Node/Electron hi\u1EC7n t\u1EA1i (ch\u1EBF \u0111\u1ED9 kh\xF4ng c\xF3 Browser process tree)."
    };
  }
  async sampleTailscaleProcessesBounded(now) {
    if (this.tailscaleCache && now - this.tailscaleCache.sampledAtMs < TAILSCALE_PROCESS_SAMPLE_TTL_MS) {
      return this.tailscaleCache;
    }
    if (this.inflightTailscale) {
      return this.inflightTailscale;
    }
    if (process.platform !== "win32") {
      const empty = {
        sampledAtMs: now,
        running: false,
        processCount: 0,
        workingSetSumBytes: 0,
        privateBytesSum: 0
      };
      this.tailscaleCache = empty;
      return empty;
    }
    const work = new Promise((resolve) => {
      const psCmd = "Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'tailscale*' } | Select-Object WorkingSet64,PrivateMemorySize64 | ConvertTo-Json -Compress";
      (0, import_node_child_process.execFile)(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", psCmd],
        { timeout: 4e3, windowsHide: true, maxBuffer: 256 * 1024 },
        (err, stdout) => {
          const trimmed = (stdout ?? "").trim();
          if (err || !trimmed) {
            const empty = {
              sampledAtMs: Date.now(),
              running: false,
              processCount: 0,
              workingSetSumBytes: 0,
              privateBytesSum: 0
            };
            this.tailscaleCache = empty;
            resolve(empty);
            return;
          }
          try {
            const parsed = JSON.parse(trimmed);
            const list = Array.isArray(parsed) ? parsed : [parsed];
            let ws = 0;
            let priv = 0;
            for (const row of list) {
              ws += Number(row.WorkingSet64 ?? 0);
              priv += Number(row.PrivateMemorySize64 ?? 0);
            }
            const snap = {
              sampledAtMs: Date.now(),
              running: list.length > 0,
              processCount: list.length,
              workingSetSumBytes: ws,
              privateBytesSum: priv
            };
            this.tailscaleCache = snap;
            resolve(snap);
          } catch {
            const empty = {
              sampledAtMs: Date.now(),
              running: false,
              processCount: 0,
              workingSetSumBytes: 0,
              privateBytesSum: 0
            };
            this.tailscaleCache = empty;
            resolve(empty);
          }
        }
      );
    }).finally(() => {
      this.inflightTailscale = null;
    });
    this.inflightTailscale = work;
    return work;
  }
};

// src/main/services/connect/tailscale-funnel-provider.ts
var import_node_dns = __toESM(require("node:dns"), 1);
var import_node_https3 = __toESM(require("node:https"), 1);
var import_node_net = __toESM(require("node:net"), 1);
var import_node_tls2 = __toESM(require("node:tls"), 1);

// src/main/services/connect/tailscale-cli.ts
var import_node_child_process2 = require("node:child_process");
var import_node_fs3 = __toESM(require("node:fs"), 1);
var import_node_path4 = __toESM(require("node:path"), 1);
var MIN_TAILSCALE_MAJOR = 1;
var MIN_TAILSCALE_MINOR = 52;
var DEFAULT_CLI_TIMEOUT_MS = 8e3;
var MAX_CLI_OUTPUT_BYTES = 256 * 1024;
function findOfficialWindowsTailscaleExecutable(customCheckExists = (p) => import_node_fs3.default.existsSync(p)) {
  const candidates = [];
  const programFiles = process.env.ProgramFiles || "C:\\Program Files";
  const programFilesX86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const localAppData = process.env.LOCALAPPDATA;
  candidates.push(import_node_path4.default.join(programFiles, "Tailscale", "tailscale.exe"));
  candidates.push(import_node_path4.default.join(programFilesX86, "Tailscale", "tailscale.exe"));
  if (localAppData) {
    candidates.push(import_node_path4.default.join(localAppData, "Tailscale", "tailscale.exe"));
  }
  for (const candidate of candidates) {
    try {
      const normalized = import_node_path4.default.resolve(candidate);
      if (import_node_path4.default.basename(normalized).toLowerCase() !== "tailscale.exe") {
        continue;
      }
      if (customCheckExists(normalized)) {
        return normalized;
      }
    } catch {
    }
  }
  return null;
}
function sanitizeTailscaleText(raw) {
  if (!raw) return "";
  return raw.replace(/https?:\/\/[^\s"'<>]+/gi, "[redacted-url]").replace(/(?:tskey-[A-Za-z0-9_-]+|authkey=[^\s&]+)/gi, "[redacted-secret]").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, 400);
}
function parseTailscaleSemver(rawOutput) {
  if (!rawOutput) return null;
  try {
    const asJson = JSON.parse(rawOutput);
    const candidate = asJson.majorMinorPatch || asJson.short;
    if (typeof candidate === "string") {
      const m = candidate.trim().match(/^v?(\d+)\.(\d+)\.(\d+)/);
      if (m) {
        return {
          version: `${m[1]}.${m[2]}.${m[3]}`,
          major: Number(m[1]),
          minor: Number(m[2]),
          patch: Number(m[3])
        };
      }
    }
  } catch {
  }
  const firstLine = rawOutput.split(/\r?\n/)[0]?.trim() ?? "";
  const match = firstLine.match(/^v?(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return {
    version: `${match[1]}.${match[2]}.${match[3]}`,
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3])
  };
}
function isSupportedTailscaleVersion(parsed) {
  if (!parsed) return false;
  if (parsed.major > MIN_TAILSCALE_MAJOR) return true;
  if (parsed.major < MIN_TAILSCALE_MAJOR) return false;
  return parsed.minor >= MIN_TAILSCALE_MINOR;
}
function parseTailscaleStatusJson(rawStdout) {
  try {
    const obj = JSON.parse(rawStdout);
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
      return null;
    }
    const backendState = typeof obj.BackendState === "string" ? obj.BackendState : "Unknown";
    const selfObj = obj.Self && typeof obj.Self === "object" ? obj.Self : null;
    const rawDns = typeof selfObj?.DNSName === "string" ? selfObj.DNSName.trim() : "";
    const dnsName = rawDns ? rawDns.replace(/\.$/, "").toLowerCase() : null;
    const tailnetObj = obj.CurrentTailnet && typeof obj.CurrentTailnet === "object" ? obj.CurrentTailnet : null;
    const magicDnsSuffix = typeof tailnetObj?.MagicDNSSuffix === "string" ? tailnetObj.MagicDNSSuffix.replace(/\.$/, "").toLowerCase() : typeof obj.MagicDNSSuffix === "string" ? obj.MagicDNSSuffix.replace(/\.$/, "").toLowerCase() : null;
    const magicDnsEnabled = typeof tailnetObj?.MagicDNSEnabled === "boolean" ? tailnetObj.MagicDNSEnabled : Boolean(dnsName && dnsName.endsWith(".ts.net"));
    const certDomains = Array.isArray(obj.CertDomains) ? obj.CertDomains.filter((d) => typeof d === "string").map(
      (d) => d.replace(/\.$/, "").toLowerCase()
    ) : [];
    const httpsCertEnabled = certDomains.length > 0;
    let funnelCapPresent = false;
    const capMap = selfObj?.CapMap;
    if (capMap && typeof capMap === "object" && !Array.isArray(capMap)) {
      for (const key of Object.keys(capMap)) {
        if (key === "funnel" || key.endsWith("/cap/funnel")) {
          funnelCapPresent = true;
          break;
        }
      }
    }
    const capArr = selfObj?.Capabilities;
    if (!funnelCapPresent && Array.isArray(capArr)) {
      for (const item of capArr) {
        if (typeof item === "string" && (item === "funnel" || item.endsWith("/cap/funnel"))) {
          funnelCapPresent = true;
          break;
        }
      }
    }
    return {
      backendState,
      dnsName,
      magicDnsSuffix,
      magicDnsEnabled,
      certDomains,
      httpsCertEnabled,
      funnelCapPresent
    };
  } catch {
    return null;
  }
}
function isJsonObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function hasDuplicateJsonKeys(json) {
  const objects = [];
  for (const [token, key] of json.matchAll(/("(?:[^"\\]|\\.)*")\s*:|"(?:[^"\\]|\\.)*"|[{}]/gs)) {
    if (token === "{") {
      objects.push(/* @__PURE__ */ new Set());
    } else if (token === "}") {
      objects.pop();
    } else if (key !== void 0) {
      const keys = objects[objects.length - 1];
      const name = JSON.parse(key);
      if (keys.has(name)) return true;
      keys.add(name);
    }
  }
  return false;
}
function emptyServePort(port) {
  return {
    port,
    hasAnyConfig: false,
    allowFunnel: false,
    hasRawTcpNonHttp: false,
    hasForegroundConfig: false,
    handlers: /* @__PURE__ */ Object.create(null)
  };
}
function parseServeConfigPortsStrict(rawJson, dnsName) {
  let parsed;
  try {
    parsed = JSON.parse(rawJson);
    if (hasDuplicateJsonKeys(rawJson)) {
      return { ok: false, reason: "Duplicate key in Tailscale status JSON." };
    }
  } catch {
    return { ok: false, reason: "Malformed Tailscale serve/funnel status JSON." };
  }
  if (parsed !== null && !isJsonObject(parsed)) {
    return { ok: false, reason: "Tailscale serve/funnel status JSON is not an object." };
  }
  return inspectServeConfig(parsed ?? {}, dnsName.replace(/\.$/, "").toLowerCase(), true);
}
function inspectServeConfig(parsed, cleanDns, acceptForeground) {
  const baseResult = { 443: emptyServePort(443), 8443: emptyServePort(8443), 1e4: emptyServePort(1e4) };
  const { TCP: tcpMap = {}, Web: webMap = {}, AllowFunnel: allowFunnelMap = {}, Foreground = {} } = parsed;
  if (!isJsonObject(tcpMap) || !isJsonObject(webMap) || !isJsonObject(allowFunnelMap) || !isJsonObject(Foreground) || !acceptForeground && Object.keys(Foreground).length > 0 || parsed.Services !== void 0 && !isJsonObject(parsed.Services)) {
    return { ok: false, reason: "Unsupported Serve/Funnel configuration shape." };
  }
  const isCanonicalPort = (port) => /^[1-9]\d{0,4}$/.test(port) && Number(port) <= 65535;
  for (const [port, tcp] of Object.entries(tcpMap)) {
    if (!isCanonicalPort(port) || !isJsonObject(tcp) || ["HTTPS", "HTTP"].some((key) => tcp[key] !== void 0 && typeof tcp[key] !== "boolean") || tcp.TCPForward !== void 0 && typeof tcp.TCPForward !== "string") {
      return { ok: false, reason: "Invalid TCP handler in Tailscale status JSON." };
    }
  }
  const normalizeHostPort = (key) => key.replace(/\.:/, ":").toLowerCase();
  for (const map of [webMap, allowFunnelMap]) {
    const hosts = Object.keys(map).map(normalizeHostPort);
    if (new Set(hosts).size !== hosts.length || hosts.some((key) => {
      const match = /^[^\s:]+:(\d+)$/.exec(key);
      return !match || !isCanonicalPort(match[1]);
    })) {
      return { ok: false, reason: "Invalid or ambiguous host and port in Tailscale status JSON." };
    }
  }
  if (Object.values(allowFunnelMap).some((value) => typeof value !== "boolean")) {
    return { ok: false, reason: "Invalid AllowFunnel value in Tailscale status JSON." };
  }
  const handlerTypes = ["Proxy", "Path", "Text", "Redirect"];
  for (const web of Object.values(webMap)) {
    if (!isJsonObject(web) || !isJsonObject(web.Handlers)) {
      return { ok: false, reason: "Invalid Web handlers in Tailscale status JSON." };
    }
    for (const [mount, handler] of Object.entries(web.Handlers)) {
      if (!mount.startsWith("/") || !isJsonObject(handler) || handlerTypes.some((key) => handler[key] !== void 0 && (typeof handler[key] !== "string" || !handler[key])) || handlerTypes.filter((key) => handler[key] !== void 0).length !== 1) {
        return { ok: false, reason: "Invalid Web handler in Tailscale status JSON." };
      }
    }
  }
  for (const port of [443, 8443, 1e4]) {
    const entry = baseResult[port];
    const portStr = String(port);
    const hostPortKey = `${cleanDns}:${port}`;
    const tcpCfg = tcpMap[portStr];
    if (tcpCfg && typeof tcpCfg === "object") {
      entry.hasAnyConfig = true;
      const tcpObj = tcpCfg;
      if (tcpObj.TCPForward || tcpObj.HTTPS !== true && tcpObj.HTTP !== true) {
        entry.hasRawTcpNonHttp = true;
      }
    }
    for (const [k, val] of Object.entries(allowFunnelMap)) {
      const normK = normalizeHostPort(k);
      if (normK.endsWith(":" + port)) {
        entry.hasAnyConfig = true;
        if (normK === hostPortKey && val === true) entry.allowFunnel = true;
      }
    }
    for (const [k, val] of Object.entries(webMap)) {
      const normK = normalizeHostPort(k);
      if (normK !== hostPortKey && normK.endsWith(`:${port}`)) {
        entry.hasRawTcpNonHttp = true;
      }
      if (normK === hostPortKey && val && typeof val === "object") {
        entry.hasAnyConfig = true;
        const handlersObj = val.Handlers;
        if (handlersObj && typeof handlersObj === "object") {
          for (const [mount, hVal] of Object.entries(handlersObj)) {
            if (hVal && typeof hVal === "object") {
              const hRec = hVal;
              if (typeof hRec.Proxy === "string") {
                entry.handlers[mount] = { proxy: hRec.Proxy };
              } else {
                entry.handlers[mount] = { otherType: true };
              }
            }
          }
        }
      }
    }
  }
  for (const session of Object.values(Foreground)) {
    if (!isJsonObject(session)) {
      return { ok: false, reason: "Invalid foreground session in Tailscale status JSON." };
    }
    const inspected = inspectServeConfig(session, cleanDns, false);
    if (!inspected.ok) return inspected;
    for (const port of [443, 8443, 1e4]) {
      const entry = inspected.ports[port];
      baseResult[port].hasForegroundConfig ||= entry.hasAnyConfig || entry.hasRawTcpNonHttp;
    }
  }
  return { ok: true, ports: baseResult };
}
var SafeTailscaleCliExecutor = class {
  customFinder;
  constructor(options) {
    this.customFinder = options?.findExecutable;
  }
  findExecutable() {
    if (this.customFinder) {
      return this.customFinder();
    }
    return findOfficialWindowsTailscaleExecutable();
  }
  async exec(args, options) {
    if (options?.signal?.aborted) {
      return { ok: false, exitCode: null, stdout: "", stderr: "", timedOut: false, aborted: true, errorCode: "ABORTED" };
    }
    const exePath = this.findExecutable();
    if (!exePath) {
      return {
        ok: false,
        exitCode: null,
        stdout: "",
        stderr: "Tailscale executable not found.",
        timedOut: false,
        aborted: false,
        errorCode: "NOT_INSTALLED"
      };
    }
    for (const arg of args) {
      if (typeof arg !== "string" || /[\u0000\r\n]/.test(arg)) {
        return {
          ok: false,
          exitCode: null,
          stdout: "",
          stderr: "Rejected unsafe CLI argument.",
          timedOut: false,
          aborted: false,
          errorCode: "INVALID_ARGS"
        };
      }
    }
    const timeoutMs = Math.max(500, Math.min(3e4, options?.timeoutMs ?? DEFAULT_CLI_TIMEOUT_MS));
    return new Promise((resolve) => {
      let settled = false;
      let timedOut = false;
      let aborted = false;
      const stdoutChunks = [];
      const stderrChunks = [];
      let stdoutLen = 0;
      let stderrLen = 0;
      let outputTruncated = false;
      const child = (0, import_node_child_process2.spawn)(exePath, [...args], {
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      });
      const finish = (exitCode, errorCode = outputTruncated ? "OUTPUT_LIMIT" : void 0) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (options?.signal) {
          options.signal.removeEventListener("abort", onAbort);
        }
        resolve({
          ok: !timedOut && !aborted && !errorCode && exitCode === 0,
          exitCode,
          stdout: Buffer.concat(stdoutChunks).toString("utf8"),
          stderr: Buffer.concat(stderrChunks).toString("utf8"),
          timedOut,
          aborted,
          errorCode
        });
      };
      const killChild = () => {
        try {
          child.kill("SIGTERM");
        } catch {
        }
      };
      const onAbort = () => {
        aborted = true;
        killChild();
      };
      const timer = setTimeout(() => {
        timedOut = true;
        killChild();
      }, timeoutMs);
      options?.signal?.addEventListener("abort", onAbort, { once: true });
      child.stdout?.on("data", (chunk) => {
        if (stdoutLen + chunk.length > MAX_CLI_OUTPUT_BYTES) outputTruncated = true;
        if (stdoutLen < MAX_CLI_OUTPUT_BYTES) {
          const slice = chunk.subarray(0, MAX_CLI_OUTPUT_BYTES - stdoutLen);
          stdoutChunks.push(slice);
          stdoutLen += slice.length;
        }
      });
      child.stderr?.on("data", (chunk) => {
        if (stderrLen + chunk.length > MAX_CLI_OUTPUT_BYTES) outputTruncated = true;
        if (stderrLen < MAX_CLI_OUTPUT_BYTES) {
          const slice = chunk.subarray(0, MAX_CLI_OUTPUT_BYTES - stderrLen);
          stderrChunks.push(slice);
          stderrLen += slice.length;
        }
      });
      child.once("error", (err) => {
        finish(null, err.code || "SPAWN_ERROR");
      });
      child.once("close", (code) => {
        finish(code, timedOut ? "TIMEOUT" : aborted ? "ABORTED" : void 0);
      });
    });
  }
};

// src/main/services/connect/tailscale-funnel-provider.ts
function isLoopbackHttpTarget(proxyUrl) {
  if (!proxyUrl) return false;
  return /^http:\/\/127\.0\.0\.1:\d{2,5}\/?$/i.test(proxyUrl.trim());
}
function isStrictlyPublicGlobalIp(rawIp) {
  const clean = rawIp.trim();
  const family = import_node_net.default.isIP(clean);
  if (family === 4) {
    const parts = clean.split(".").map((p) => Number(p));
    const [a, b, c] = parts;
    if (a === 0 || a === 10 || a === 127) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
    if (a === 192 && b === 168) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a === 198 && b === 51 && c === 100) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    if (a >= 224) return false;
    return true;
  }
  if (family !== 6 || clean.includes("%")) return false;
  const normalized = new URL(`http://[${clean}]/`).hostname.slice(1, -1);
  return /^[23]/.test(normalized) && !/^2001:db8:|^3fff:/.test(normalized);
}
function createDefaultPublicDnsResolver() {
  const [primary, fallback] = ["1.1.1.1", "8.8.8.8"].map((server) => {
    const resolver = new import_node_dns.default.promises.Resolver({ timeout: 1e3, tries: 1 });
    resolver.setServers([server]);
    return resolver;
  });
  const resolve = async (hostname, family) => {
    const addresses = await primary[family](hostname).catch(() => []);
    return addresses.some(isStrictlyPublicGlobalIp) ? addresses : fallback[family](hostname);
  };
  return {
    resolve4: (hostname) => resolve(hostname, "resolve4"),
    resolve6: (hostname) => resolve(hostname, "resolve6")
  };
}
function createVettedPublicProbeLookup(customResolver) {
  return (hostname, options, cb) => {
    const opts = typeof options === "function" ? void 0 : options;
    const callback = typeof options === "function" ? options : cb;
    const wantAll = Boolean(opts && opts.all);
    const resolver = customResolver ?? createDefaultPublicDnsResolver();
    void Promise.allSettled([resolver.resolve4(hostname), resolver.resolve6(hostname)]).then(
      ([v4Res, v6Res]) => {
        const rawCandidates = [];
        if (v4Res.status === "fulfilled" && Array.isArray(v4Res.value)) {
          for (const ip of v4Res.value) {
            rawCandidates.push({ address: ip, family: 4 });
          }
        }
        if (v6Res.status === "fulfilled" && Array.isArray(v6Res.value)) {
          for (const ip of v6Res.value) {
            rawCandidates.push({ address: ip, family: 6 });
          }
        }
        if (rawCandidates.length === 0) {
          const firstReason = (v4Res.status === "rejected" ? v4Res.reason : null) ?? (v6Res.status === "rejected" ? v6Res.reason : null);
          const errCode = (firstReason?.code ?? "").toUpperCase() || "ENOTFOUND";
          const dnsErr = Object.assign(
            new Error(`Public DNS lookup returned no Funnel ingress records for ${hostname} (${errCode}).`),
            { code: errCode === "ETIMEOUT" ? "EAI_AGAIN" : errCode }
          );
          callback(
            dnsErr,
            wantAll ? [] : ""
          );
          return;
        }
        const safe = rawCandidates.filter((entry) => isStrictlyPublicGlobalIp(entry.address));
        if (safe.length === 0) {
          const unsafeErr = Object.assign(
            new Error(
              `Resolved IP for ${hostname} is private/tailnet (${rawCandidates[0]?.address ?? "unknown"}) rather than a public Tailscale Funnel ingress address.`
            ),
            { code: "UNSAFE_RESOLVED_IP" }
          );
          callback(
            unsafeErr,
            wantAll ? [] : ""
          );
          return;
        }
        if (wantAll) {
          callback(
            null,
            safe
          );
        } else {
          callback(
            null,
            safe[0].address,
            safe[0].family
          );
        }
      }
    );
  };
}
var PROVIDER_STATUS_CACHE_TTL_MS = 5e3;
var DEFAULT_PUBLIC_PROBE_TIMEOUT_MS = 6e3;
var DEFAULT_PUBLIC_PROBE_RETRY_DELAYS_MS = [400, 1e3, 2e3];
var MAX_PUBLIC_PROBE_BODY_BYTES = 16 * 1024;
function sleepAbortable(ms, signal) {
  if (ms <= 0 || signal?.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    timer.unref?.();
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
var TailscaleFunnelProvider = class {
  providerId = "tailscale-funnel";
  upstreamMountBehavior = "strip-prefix";
  requiresPublicReadinessProbe;
  cli;
  statusCacheTtlMs;
  publicProbeOptions;
  cachedStatus = null;
  inflightDetect = null;
  constructor(options) {
    this.cli = options?.cli ?? new SafeTailscaleCliExecutor();
    this.statusCacheTtlMs = Math.max(0, options?.statusCacheTtlMs ?? PROVIDER_STATUS_CACHE_TTL_MS);
    if (options?.publicProbe === false) {
      this.publicProbeOptions = null;
      this.requiresPublicReadinessProbe = false;
    } else if (options?.publicProbe && typeof options.publicProbe === "object") {
      this.publicProbeOptions = options.publicProbe;
      this.requiresPublicReadinessProbe = true;
    } else if (options?.publicProbe === true || !options?.cli) {
      this.publicProbeOptions = {};
      this.requiresPublicReadinessProbe = true;
    } else {
      this.publicProbeOptions = null;
      this.requiresPublicReadinessProbe = false;
    }
  }
  invalidateStatusCache() {
    this.cachedStatus = null;
  }
  async detectStatus(options) {
    const mountPath = normalizeRemoteMountPath(options?.mountPath ?? CONNECT_REMOTE_DEFAULT_MOUNT_PATH) ?? CONNECT_REMOTE_DEFAULT_MOUNT_PATH;
    if (options?.signal) {
      return this.detectStatusUncached({ ...options, mountPath });
    }
    const cacheKey = `${options?.preferredPort ?? "any"}::${mountPath}::${options?.ownedLocalTarget ?? ""}`;
    const now = Date.now();
    if (!options?.forceRefresh && this.statusCacheTtlMs > 0 && this.cachedStatus && this.cachedStatus.key === cacheKey && now - this.cachedStatus.atMs < this.statusCacheTtlMs) {
      return {
        ...this.cachedStatus.snapshot,
        availablePublicPorts: [...this.cachedStatus.snapshot.availablePublicPorts],
        conflictingRoutes: [...this.cachedStatus.snapshot.conflictingRoutes]
      };
    }
    if (!options?.forceRefresh && this.inflightDetect && this.inflightDetect.key === cacheKey) {
      return this.inflightDetect.promise;
    }
    const work = this.detectStatusUncached({
      preferredPort: options?.preferredPort,
      mountPath,
      ownedLocalTarget: options?.ownedLocalTarget,
      signal: options?.signal
    }).then((snap) => {
      if (this.statusCacheTtlMs > 0 && snap.detectionStatus === "ready") {
        this.cachedStatus = {
          key: cacheKey,
          atMs: Date.now(),
          snapshot: snap
        };
      } else {
        this.cachedStatus = null;
      }
      return snap;
    }).finally(() => {
      if (this.inflightDetect?.key === cacheKey) {
        this.inflightDetect = null;
      }
    });
    this.inflightDetect = { key: cacheKey, promise: work };
    return work;
  }
  async detectStatusUncached(options) {
    const mountPath = options.mountPath;
    const baseEmpty = (detectionStatus, message, extra) => ({
      providerId: "tailscale-funnel",
      detectionStatus,
      executableDetected: false,
      cliVersion: null,
      backendState: null,
      dnsName: null,
      magicDnsEnabled: false,
      httpsCertEnabled: false,
      funnelAllowed: false,
      availablePublicPorts: [],
      conflictingRoutes: [],
      downloadUrl: TAILSCALE_WINDOWS_DOWNLOAD_URL,
      message,
      ...extra
    });
    const exe = this.cli.findExecutable();
    if (!exe) {
      return baseEmpty(
        "not_installed",
        "Ch\u01B0a c\xE0i \u0111\u1EB7t \u1EE9ng d\u1EE5ng Tailscale ch\xEDnh th\u1EE9c tr\xEAn m\xE1y Host Windows."
      );
    }
    const verRes = await this.cli.exec(["version", "--json"], { signal: options?.signal });
    const parsedVer = parseTailscaleSemver(verRes.stdout || verRes.stderr);
    if (!verRes.ok && verRes.timedOut) {
      return baseEmpty(
        "service_unavailable",
        "L\u1EC7nh ki\u1EC3m tra phi\xEAn b\u1EA3n Tailscale b\u1ECB qu\xE1 th\u1EDDi gian ch\u1EDD.",
        { executableDetected: true }
      );
    }
    if (!isSupportedTailscaleVersion(parsedVer)) {
      return baseEmpty(
        "unsupported_version",
        `Phi\xEAn b\u1EA3n Tailscale CLI (${parsedVer?.version ?? "kh\xF4ng x\xE1c \u0111\u1ECBnh"}) qu\xE1 c\u0169. C\u1EA7n Tailscale >= 1.52.0 h\u1ED7 tr\u1EE3 Funnel.`,
        { executableDetected: true, cliVersion: parsedVer?.version ?? null }
      );
    }
    const statusRes = await this.cli.exec(["status", "--json"], { signal: options?.signal });
    if (!statusRes.ok) {
      const errClean = sanitizeTailscaleText(statusRes.stderr || statusRes.stdout);
      const isStopped = /stopped|service.*not running|failed to connect/i.test(
        statusRes.stderr + statusRes.stdout
      );
      return baseEmpty(
        isStopped ? "stopped" : "service_unavailable",
        isStopped ? "D\u1ECBch v\u1EE5 n\u1EC1n Tailscale \u0111ang d\u1EEBng. H\xE3y m\u1EDF \u1EE9ng d\u1EE5ng Tailscale tr\xEAn Windows." : `Kh\xF4ng th\u1EC3 \u0111\u1ECDc tr\u1EA1ng th\xE1i d\u1ECBch v\u1EE5 Tailscale (${errClean || "service unavailable"}).`,
        { executableDetected: true, cliVersion: parsedVer.version }
      );
    }
    const nodeStatus = parseTailscaleStatusJson(statusRes.stdout);
    if (!nodeStatus) {
      return baseEmpty(
        "service_unavailable",
        "D\u1EEF li\u1EC7u tr\u1EA1ng th\xE1i JSON t\u1EEB Tailscale CLI kh\xF4ng \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng.",
        { executableDetected: true, cliVersion: parsedVer.version }
      );
    }
    if (nodeStatus.backendState === "NeedsLogin" || nodeStatus.backendState === "NoState" || nodeStatus.backendState === "NeedsMachineAuth") {
      return baseEmpty(
        "login_required",
        "Tailscale tr\xEAn m\xE1y Host ch\u01B0a \u0111\u0103ng nh\u1EADp t\xE0i kho\u1EA3n. H\xE3y \u0111\u0103ng nh\u1EADp trong \u1EE9ng d\u1EE5ng Tailscale.",
        {
          executableDetected: true,
          cliVersion: parsedVer.version,
          backendState: nodeStatus.backendState
        }
      );
    }
    if (nodeStatus.backendState === "Stopped") {
      return baseEmpty(
        "stopped",
        "Tailscale hi\u1EC7n \u0111ang \u1EDF tr\u1EA1ng th\xE1i \u0110\xE3 t\u1EAFt (Disconnected). H\xE3y b\u1EADt k\u1EBFt n\u1ED1i Tailscale tr\xEAn m\xE1y Host.",
        {
          executableDetected: true,
          cliVersion: parsedVer.version,
          backendState: nodeStatus.backendState
        }
      );
    }
    if (nodeStatus.backendState !== "Running") {
      return baseEmpty(
        "service_unavailable",
        `Tailscale ch\u01B0a s\u1EB5n s\xE0ng (Tr\u1EA1ng th\xE1i: ${nodeStatus.backendState}).`,
        {
          executableDetected: true,
          cliVersion: parsedVer.version,
          backendState: nodeStatus.backendState
        }
      );
    }
    if (!nodeStatus.dnsName || !isValidTailscaleFunnelHostname(nodeStatus.dnsName) || !nodeStatus.magicDnsEnabled || !nodeStatus.httpsCertEnabled) {
      return baseEmpty(
        "magicdns_or_https_missing",
        "Tailnet ch\u01B0a b\u1EADt \u0111\u1EA7y \u0111\u1EE7 MagicDNS v\xE0 HTTPS Certificates trong trang qu\u1EA3n tr\u1ECB Tailscale DNS.",
        {
          executableDetected: true,
          cliVersion: parsedVer.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: nodeStatus.magicDnsEnabled,
          httpsCertEnabled: nodeStatus.httpsCertEnabled
        }
      );
    }
    if (!nodeStatus.funnelCapPresent) {
      return baseEmpty(
        "funnel_permission_denied",
        "T\xE0i kho\u1EA3n/thi\u1EBFt b\u1ECB Tailscale ch\u01B0a c\xF3 quy\u1EC1n Funnel trong ch\xEDnh s\xE1ch ACL (nodeAttrs: funnel).",
        {
          executableDetected: true,
          cliVersion: parsedVer.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: true,
          httpsCertEnabled: true,
          funnelAllowed: false
        }
      );
    }
    const serveRes = await this.cli.exec(["funnel", "status", "--json"], {
      signal: options?.signal
    });
    const combinedServeOut = `${serveRes.stderr}
${serveRes.stdout}`.trim();
    if (!serveRes.ok && /denied|not allowed|permission/i.test(combinedServeOut)) {
      return baseEmpty(
        "funnel_permission_denied",
        "Tailscale t\u1EEB ch\u1ED1i quy\u1EC1n truy c\u1EADp Funnel tr\xEAn thi\u1EBFt b\u1ECB n\xE0y.",
        {
          executableDetected: true,
          cliVersion: parsedVer.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: true,
          httpsCertEnabled: true,
          funnelAllowed: false
        }
      );
    }
    if (!serveRes.ok) {
      return baseEmpty(
        "service_unavailable",
        "Kh\xF4ng th\u1EC3 \u0111\u1ECDc c\u1EA5u h\xECnh Tailscale Serve/Funnel hi\u1EC7n t\u1EA1i m\u1ED9t c\xE1ch an to\xE0n; t\u1EA1m ch\u1EB7n k\xEDch ho\u1EA1t \u0111\u1EC3 b\u1EA3o v\u1EC7 tuy\u1EBFn hi\u1EC7n c\xF3.",
        {
          executableDetected: true,
          cliVersion: parsedVer.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: true,
          httpsCertEnabled: true,
          funnelAllowed: true
        }
      );
    }
    const parsedPorts = parseServeConfigPortsStrict(
      serveRes.stdout,
      nodeStatus.dnsName
    );
    if (!parsedPorts.ok) {
      return baseEmpty(
        "service_unavailable",
        "D\u1EEF li\u1EC7u tr\u1EA1ng th\xE1i Tailscale Serve/Funnel JSON kh\xF4ng h\u1EE3p l\u1EC7; t\u1EEB ch\u1ED1i s\u1EEDa \u0111\u1ED5i c\u1ED5ng \u0111\u1EC3 b\u1EA3o v\u1EC7 c\u1EA5u h\xECnh hi\u1EC7n c\xF3.",
        {
          executableDetected: true,
          cliVersion: parsedVer.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: true,
          httpsCertEnabled: true,
          funnelAllowed: true
        }
      );
    }
    const portsMap = parsedPorts.ports;
    const availablePorts = [];
    const conflicts = [];
    for (const p of CONNECT_REMOTE_ALLOWED_PORTS) {
      const info = portsMap[p];
      if (info.hasForegroundConfig) {
        conflicts.push(":" + p + " \u0111ang c\xF3 phi\xEAn Tailscale Serve foreground");
        continue;
      }
      if (info.hasRawTcpNonHttp) {
        conflicts.push(`:${p} \u0111ang ch\u1EA1y TCP forwarder kh\xE1c`);
        continue;
      }
      if (info.hasAnyConfig && !info.allowFunnel) {
        conflicts.push(`:${p} \u0111ang c\xF3 d\u1ECBch v\u1EE5 Tailscale Serve n\u1ED9i b\u1ED9 ri\xEAng t\u01B0`);
        continue;
      }
      const existingMount = info.handlers[mountPath];
      if (existingMount) {
        const ownedNorm = options?.ownedLocalTarget ? options.ownedLocalTarget.trim().replace(/\/$/, "") : null;
        const existingNorm = (existingMount.proxy ?? "").trim().replace(/\/$/, "");
        const matchesOwned = Boolean(ownedNorm && existingNorm === ownedNorm);
        if (!matchesOwned) {
          conflicts.push(`:${p}${mountPath} \u0111ang \u0111\u01B0\u1EE3c d\xF9ng b\u1EDFi d\u1ECBch v\u1EE5 kh\xE1c`);
          continue;
        }
      }
      availablePorts.push(p);
    }
    const pref = options?.preferredPort;
    if (availablePorts.length === 0 || pref && !availablePorts.includes(pref)) {
      return baseEmpty(
        "route_conflict",
        pref && !availablePorts.includes(pref) ? `C\u1ED5ng Funnel HTTPS :${pref} \u0111ang b\u1EADn b\u1EDFi c\u1EA5u h\xECnh Tailscale kh\xE1c (${conflicts.join("; ")}). DoReMi t\u1EEB ch\u1ED1i ghi \u0111\xE8 d\u1ECBch v\u1EE5 kh\xF4ng thu\u1ED9c quy\u1EC1n s\u1EDF h\u1EEFu.` : `T\u1EA5t c\u1EA3 c\u1ED5ng Funnel (443, 8443, 10000) \u0111\u1EC1u \u0111ang b\u1EADn b\u1EDFi d\u1ECBch v\u1EE5 kh\xE1c (${conflicts.join("; ")}).`,
        {
          executableDetected: true,
          cliVersion: parsedVer.version,
          backendState: nodeStatus.backendState,
          dnsName: nodeStatus.dnsName,
          magicDnsEnabled: true,
          httpsCertEnabled: true,
          funnelAllowed: true,
          availablePublicPorts: availablePorts,
          conflictingRoutes: conflicts
        }
      );
    }
    return {
      providerId: "tailscale-funnel",
      detectionStatus: "ready",
      executableDetected: true,
      cliVersion: parsedVer.version,
      backendState: nodeStatus.backendState,
      dnsName: nodeStatus.dnsName,
      magicDnsEnabled: true,
      httpsCertEnabled: true,
      funnelAllowed: true,
      availablePublicPorts: availablePorts,
      conflictingRoutes: conflicts,
      downloadUrl: TAILSCALE_WINDOWS_DOWNLOAD_URL,
      message: `Tailscale v${parsedVer.version} s\u1EB5n s\xE0ng cho Funnel (${nodeStatus.dnsName}).`
    };
  }
  async activateRoute(params) {
    const mountPath = normalizeRemoteMountPath(params.mountPath);
    if (!mountPath || !isAllowedFunnelPublicPort(params.preferredPublicPort)) {
      const snap = await this.detectStatus({ signal: params.signal });
      return {
        ok: false,
        code: "INVALID_FUNNEL_CONFIG",
        message: "C\u1EA5u h\xECnh c\u1ED5ng ho\u1EB7c \u0111\u01B0\u1EDDng d\u1EABn Funnel kh\xF4ng h\u1EE3p l\u1EC7.",
        providerStatus: snap
      };
    }
    if (!Number.isInteger(params.localGatewayPort) || params.localGatewayPort < 1024 || params.localGatewayPort > 65535) {
      const snap = await this.detectStatus({ signal: params.signal });
      return {
        ok: false,
        code: "INVALID_GATEWAY_PORT",
        message: "C\u1ED5ng Remote Gateway c\u1EE5c b\u1ED9 kh\xF4ng h\u1EE3p l\u1EC7.",
        providerStatus: snap
      };
    }
    const localTarget = `http://127.0.0.1:${params.localGatewayPort}`;
    const preStatus = await this.detectStatus({
      preferredPort: params.preferredPublicPort,
      mountPath,
      forceRefresh: true,
      signal: params.signal
    });
    if (preStatus.detectionStatus !== "ready" || !preStatus.dnsName) {
      return {
        ok: false,
        code: preStatus.detectionStatus.toUpperCase(),
        message: preStatus.message,
        providerStatus: preStatus
      };
    }
    const publicPort = params.preferredPublicPort;
    const rawOrigin = publicPort === 443 ? `https://${preStatus.dnsName}` : `https://${preStatus.dnsName}:${publicPort}`;
    const validatedOrigin = validateRemoteHttpsOrigin(rawOrigin, "tailscale-funnel");
    if (!validatedOrigin.ok) {
      return {
        ok: false,
        code: validatedOrigin.code,
        message: validatedOrigin.message,
        providerStatus: preStatus
      };
    }
    const candidateOwnedRoute = {
      providerId: "tailscale-funnel",
      publicOrigin: validatedOrigin.canonicalOrigin,
      publicPort,
      mountPath,
      localTarget,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    if (params.signal?.aborted) {
      return { ok: false, code: "ABORTED", message: "\u0110\xE3 h\u1EE7y k\xEDch ho\u1EA1t Funnel.", providerStatus: preStatus };
    }
    const pendingRoute = { ...candidateOwnedRoute, activationPending: true };
    params.persistCandidate(pendingRoute);
    const enableRes = await this.cli.exec(
      [
        "funnel",
        "--bg",
        `--https=${publicPort}`,
        `--set-path=${mountPath}`,
        localTarget
      ],
      { timeoutMs: 12e3, signal: params.signal }
    );
    if (!enableRes.ok) {
      const errDetail = sanitizeTailscaleText(enableRes.stderr || enableRes.stdout);
      const deact = await this.deactivateOwnedRoute(pendingRoute, params.cleanupSignal).catch(() => ({
        ok: false,
        staleRouteWarning: "L\u1EC7nh b\u1EADt Tailscale Funnel g\u1EB7p l\u1ED7i v\xE0 ch\u01B0a th\u1EC3 x\xE1c nh\u1EADn \u0111\xE3 d\u1ECDn s\u1EA1ch tuy\u1EBFn tr\xEAn c\u1ED5ng c\xF4ng khai."
      }));
      return {
        ok: false,
        code: "FUNNEL_ENABLE_FAILED",
        message: `Kh\xF4ng th\u1EC3 k\xEDch ho\u1EA1t tuy\u1EBFn Tailscale Funnel (${errDetail || "CLI error"}).`,
        providerStatus: preStatus,
        unconfirmedOwnedRoute: deact.ok ? null : pendingRoute,
        staleRouteWarning: deact.ok ? null : deact.staleRouteWarning
      };
    }
    params.persistCandidate(candidateOwnedRoute);
    const verify = await this.verifyOwnedRouteActive(candidateOwnedRoute, params.signal);
    if (!verify.active) {
      const deact = await this.deactivateOwnedRoute(candidateOwnedRoute, params.cleanupSignal).catch(() => ({
        ok: false,
        staleRouteWarning: "X\xE1c minh tuy\u1EBFn Tailscale Funnel th\u1EA5t b\u1EA1i v\xE0 ch\u01B0a th\u1EC3 x\xE1c nh\u1EADn \u0111\xE3 g\u1EE1 tuy\u1EBFn v\u1EEBa t\u1EA1o."
      }));
      return {
        ok: false,
        code: "FUNNEL_VERIFICATION_FAILED",
        message: verify.detail || "Tailscale CLI b\xE1o th\xE0nh c\xF4ng nh\u01B0ng kh\xF4ng x\xE1c nh\u1EADn \u0111\u01B0\u1EE3c tuy\u1EBFn Funnel ho\u1EA1t \u0111\u1ED9ng th\u1EF1c t\u1EBF.",
        providerStatus: preStatus,
        unconfirmedOwnedRoute: deact.ok ? null : candidateOwnedRoute,
        staleRouteWarning: deact.ok ? null : deact.staleRouteWarning
      };
    }
    this.invalidateStatusCache();
    return {
      ok: true,
      ownedRoute: candidateOwnedRoute,
      publicEndpointUrl: `${validatedOrigin.canonicalOrigin}${mountPath}`
    };
  }
  async verifyOwnedRouteActive(ownedRoute, signal) {
    const originInfo = validateRemoteHttpsOrigin(ownedRoute.publicOrigin, "tailscale-funnel");
    if (!originInfo.ok) {
      return { active: false, detail: originInfo.message };
    }
    const statusRes = await this.cli.exec(["funnel", "status", "--json"], { signal });
    if (!statusRes.ok) {
      return {
        active: false,
        detail: "Kh\xF4ng th\u1EC3 truy v\u1EA5n `tailscale funnel status --json` \u0111\u1EC3 x\xE1c nh\u1EADn tuy\u1EBFn."
      };
    }
    const parsed = parseServeConfigPortsStrict(statusRes.stdout, originInfo.hostname);
    if (!parsed.ok) {
      return {
        active: false,
        detail: "D\u1EEF li\u1EC7u `tailscale funnel status --json` kh\xF4ng h\u1EE3p l\u1EC7 khi x\xE1c nh\u1EADn tuy\u1EBFn."
      };
    }
    const portEntry = parsed.ports[ownedRoute.publicPort];
    const handler = portEntry?.handlers[ownedRoute.mountPath];
    if (!portEntry || portEntry.hasForegroundConfig || !portEntry.allowFunnel || !handler) {
      return {
        active: false,
        detail: "Tuy\u1EBFn Funnel c\u1EE7a DoReMi ch\u01B0a xu\u1EA5t hi\u1EC7n ho\u1EB7c ch\u01B0a b\u1EADt AllowFunnel."
      };
    }
    const normalizedProxy = (handler.proxy ?? "").replace(/\/$/, "");
    const normalizedExpected = ownedRoute.localTarget.replace(/\/$/, "");
    if (normalizedProxy !== normalizedExpected) {
      return {
        active: false,
        detail: `Target proxy c\u1EE7a tuy\u1EBFn kh\xF4ng kh\u1EDBp v\u1EDBi c\u1ED5ng Gateway DoReMi hi\u1EC7n t\u1EA1i.`
      };
    }
    return { active: true };
  }
  async verifyPublicEndpointReadiness(params) {
    const originInfo = validateRemoteHttpsOrigin(params.ownedRoute.publicOrigin, "tailscale-funnel");
    if (!originInfo.ok) {
      return {
        ok: false,
        stage: "funnel_route_configured",
        failureKind: "http_routing",
        code: originInfo.code,
        message: originInfo.message,
        attempts: 0
      };
    }
    const mountPath = normalizeRemoteMountPath(params.ownedRoute.mountPath);
    if (!mountPath) {
      return {
        ok: false,
        stage: "funnel_route_configured",
        failureKind: "http_routing",
        code: "INVALID_MOUNT_PATH",
        message: "\u0110\u01B0\u1EDDng d\u1EABn mount Remote HTTPS kh\xF4ng h\u1EE3p l\u1EC7.",
        attempts: 0
      };
    }
    const probeCfg = this.publicProbeOptions ?? {};
    const attemptTimeoutMs = Math.max(250, Math.min(15e3, probeCfg.attemptTimeoutMs ?? DEFAULT_PUBLIC_PROBE_TIMEOUT_MS));
    const retryDelays = probeCfg.retryDelaysMs ?? DEFAULT_PUBLIC_PROBE_RETRY_DELAYS_MS;
    const expectedHostNorm = params.expectedHostId.trim().toLowerCase();
    const expectedFpNorm = normalizeFullFingerprint(params.expectedFingerprintSha256);
    const requestPath = `${mountPath}${CONNECT_API_PREFIX}/capabilities`;
    let lastFailure = {
      ok: false,
      stage: "funnel_route_configured",
      failureKind: "network",
      code: "REMOTE_PROBE_FAILED",
      message: "Kh\xF4ng th\u1EC3 x\xE1c minh k\u1EBFt n\u1ED1i \u1EE9ng d\u1EE5ng qua Tailscale Funnel.",
      attempts: 0
    };
    for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
      if (params.signal?.aborted) {
        return {
          ok: false,
          stage: "funnel_route_configured",
          failureKind: "network",
          code: "ABORTED",
          message: "\u0110\xE3 h\u1EE7y ki\u1EC3m tra k\u1EBFt n\u1ED1i Remote HTTPS.",
          attempts: attempt
        };
      }
      if (attempt > 0) {
        await sleepAbortable(retryDelays[attempt - 1] ?? 500, params.signal);
        if (params.signal?.aborted) {
          return {
            ok: false,
            stage: "funnel_route_configured",
            failureKind: "network",
            code: "ABORTED",
            message: "\u0110\xE3 h\u1EE7y ki\u1EC3m tra k\u1EBFt n\u1ED1i Remote HTTPS.",
            attempts: attempt
          };
        }
      }
      const single = await this.probePublicCapabilitiesOnce({
        hostname: originInfo.hostname,
        port: probeCfg.connectOverridePort ?? originInfo.port,
        requestPath,
        expectedHostNorm,
        expectedFpNorm,
        attemptTimeoutMs,
        probeCfg,
        signal: params.signal,
        attemptNumber: attempt + 1
      });
      if (single.ok) {
        return single.result;
      }
      lastFailure = single.result;
      if (!single.retryable) {
        return lastFailure;
      }
    }
    return lastFailure;
  }
  probePublicCapabilitiesOnce(params) {
    return new Promise((resolve) => {
      let settled = false;
      let timedOut = false;
      const finish = (outcome) => {
        if (settled) return;
        settled = true;
        clearTimeout(deadlineTimer);
        params.signal?.removeEventListener("abort", onAbort);
        resolve(outcome);
      };
      const req = import_node_https3.default.request(
        {
          host: params.hostname,
          port: params.port,
          servername: params.hostname,
          path: params.requestPath,
          method: "GET",
          headers: {
            Accept: "application/json",
            "Cache-Control": "no-cache"
          },
          rejectUnauthorized: true,
          minVersion: "TLSv1.2",
          checkServerIdentity: (host, cert) => import_node_tls2.default.checkServerIdentity(host, cert),
          agent: false,
          ...params.probeCfg.ca ? { ca: params.probeCfg.ca } : {},
          lookup: params.probeCfg.lookup ?? createVettedPublicProbeLookup(params.probeCfg.publicDnsResolver)
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (status >= 300 && status < 400) {
            res.destroy();
            finish({
              ok: false,
              retryable: false,
              result: {
                ok: false,
                stage: "public_endpoint_reachable",
                failureKind: "http_routing",
                code: "REMOTE_REDIRECT_REJECTED",
                message: `Public Remote HTTPS endpoint tr\u1EA3 v\u1EC1 chuy\u1EC3n h\u01B0\u1EDBng HTTP ${status} kh\xF4ng \u0111\u01B0\u1EE3c ph\xE9p.`,
                httpStatus: status,
                attempts: params.attemptNumber
              }
            });
            return;
          }
          const chunks = [];
          let totalBytes = 0;
          res.on("data", (chunk) => {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            totalBytes += buf.length;
            if (totalBytes > MAX_PUBLIC_PROBE_BODY_BYTES) {
              res.destroy();
              finish({
                ok: false,
                retryable: false,
                result: {
                  ok: false,
                  stage: "public_endpoint_reachable",
                  failureKind: "http_routing",
                  code: "REMOTE_RESPONSE_TOO_LARGE",
                  message: "Ph\u1EA3n h\u1ED3i ki\u1EC3m tra Remote HTTPS v\u01B0\u1EE3t qu\xE1 gi\u1EDBi h\u1EA1n an to\xE0n.",
                  httpStatus: status,
                  attempts: params.attemptNumber
                }
              });
              return;
            }
            chunks.push(buf);
          });
          res.on("error", (err) => {
            finish(this.classifyProbeSocketError(err, timedOut, params.attemptNumber));
          });
          res.on("end", () => {
            const rawText = Buffer.concat(chunks).toString("utf8");
            if (status !== 200) {
              const isPropagationCandidate = status === 404 || status === 502 || status === 503 || status === 504;
              finish({
                ok: false,
                retryable: isPropagationCandidate,
                result: {
                  ok: false,
                  stage: "public_endpoint_reachable",
                  failureKind: "http_routing",
                  code: "REMOTE_HTTP_ROUTING_FAILED",
                  message: `Endpoint c\xF4ng khai qua Tailscale Funnel tr\u1EA3 v\u1EC1 HTTP ${status} thay v\xEC API DoReMi h\u1EE3p l\u1EC7.`,
                  httpStatus: status,
                  attempts: params.attemptNumber
                }
              });
              return;
            }
            let parsed;
            try {
              const json = JSON.parse(rawText);
              if (!json || typeof json !== "object" || Array.isArray(json)) {
                throw new Error("NOT_OBJECT");
              }
              parsed = json;
            } catch {
              finish({
                ok: false,
                retryable: false,
                result: {
                  ok: false,
                  stage: "public_endpoint_reachable",
                  failureKind: "http_routing",
                  code: "REMOTE_INVALID_CAPABILITIES",
                  message: "Endpoint c\xF4ng khai tr\u1EA3 HTTP 200 nh\u01B0ng kh\xF4ng ph\u1EA3i d\u1EEF li\u1EC7u JSON c\u1EE7a DoReMi Host.",
                  httpStatus: 200,
                  attempts: params.attemptNumber
                }
              });
              return;
            }
            const observedHostId = typeof parsed.hostId === "string" ? parsed.hostId.trim().toLowerCase() : "";
            const observedFp = normalizeFullFingerprint(parsed.hostFingerprintSha256);
            const supportsRemote = Array.isArray(parsed.supportedTransports) && parsed.supportedTransports.includes("remote-https");
            if (parsed.appName !== "DoReMi" || !observedHostId || observedHostId !== params.expectedHostNorm || !observedFp || !params.expectedFpNorm || observedFp !== params.expectedFpNorm || !supportsRemote) {
              finish({
                ok: false,
                retryable: false,
                result: {
                  ok: false,
                  stage: "public_endpoint_reachable",
                  failureKind: "identity_mismatch",
                  code: "REMOTE_IDENTITY_MISMATCH",
                  message: "Ph\u1EA3n h\u1ED3i t\u1EEB \u0111\u1ECBa ch\u1EC9 Funnel c\xF4ng khai kh\xF4ng kh\u1EDBp danh t\xEDnh m\u1EADt m\xE3 c\u1EE7a m\xE1y Host DoReMi hi\u1EC7n t\u1EA1i (Fail-closed).",
                  httpStatus: 200,
                  attempts: params.attemptNumber
                }
              });
              return;
            }
            finish({
              ok: true,
              result: {
                ok: true,
                stage: "application_endpoint_verified",
                capabilities: parsed,
                attempts: params.attemptNumber
              }
            });
          });
        }
      );
      const onAbort = () => {
        req.destroy();
        finish({
          ok: false,
          retryable: false,
          result: {
            ok: false,
            stage: "funnel_route_configured",
            failureKind: "network",
            code: "ABORTED",
            message: "\u0110\xE3 h\u1EE7y ki\u1EC3m tra k\u1EBFt n\u1ED1i Remote HTTPS.",
            attempts: params.attemptNumber
          }
        });
      };
      const deadlineTimer = setTimeout(() => {
        timedOut = true;
        req.destroy();
        finish({
          ok: false,
          retryable: true,
          result: {
            ok: false,
            stage: "funnel_route_configured",
            failureKind: "timeout",
            code: "REMOTE_PROBE_TIMEOUT",
            message: "Qu\xE1 th\u1EDDi gian ch\u1EDD khi x\xE1c minh k\u1EBFt n\u1ED1i HTTPS c\xF4ng khai qua Tailscale Funnel.",
            attempts: params.attemptNumber
          }
        });
      }, params.attemptTimeoutMs);
      deadlineTimer.unref?.();
      if (params.signal) {
        if (params.signal.aborted) {
          onAbort();
          return;
        }
        params.signal.addEventListener("abort", onAbort, { once: true });
      }
      req.on("error", (err) => {
        finish(this.classifyProbeSocketError(err, timedOut, params.attemptNumber));
      });
      req.end();
    });
  }
  classifyProbeSocketError(err, timedOut, attemptNumber) {
    if (timedOut) {
      return {
        ok: false,
        retryable: true,
        result: {
          ok: false,
          stage: "funnel_route_configured",
          failureKind: "timeout",
          code: "REMOTE_PROBE_TIMEOUT",
          message: "Qu\xE1 th\u1EDDi gian ch\u1EDD khi x\xE1c minh k\u1EBFt n\u1ED1i HTTPS c\xF4ng khai qua Tailscale Funnel.",
          attempts: attemptNumber
        }
      };
    }
    const sysCode = (err?.code ?? "").toUpperCase();
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (sysCode === "UNSAFE_RESOLVED_IP") {
      return {
        ok: false,
        retryable: false,
        result: {
          ok: false,
          stage: "funnel_route_configured",
          failureKind: "dns",
          code: "REMOTE_DNS_UNSAFE_ADDRESS",
          message: "T\xEAn mi\u1EC1n Funnel ph\xE2n gi\u1EA3i v\u1EC1 \u0111\u1ECBa ch\u1EC9 IP n\u1ED9i b\u1ED9 kh\xF4ng h\u1EE3p l\u1EC7 (\u0111\xE3 ch\u1EB7n Fail-closed).",
          attempts: attemptNumber
        }
      };
    }
    if (sysCode === "ENOTFOUND" || sysCode === "EAI_AGAIN" || sysCode === "EAI_FAIL" || sysCode === "ENODATA") {
      return {
        ok: false,
        retryable: true,
        result: {
          ok: false,
          stage: "funnel_route_configured",
          failureKind: "dns",
          code: "REMOTE_DNS_FAILED",
          message: `Kh\xF4ng th\u1EC3 ph\xE2n gi\u1EA3i DNS cho t\xEAn mi\u1EC1n Tailscale Funnel (${sysCode || "DNS error"}). C\xF3 th\u1EC3 DNS \u0111ang \u0111\u1ED3ng b\u1ED9.`,
          attempts: attemptNumber
        }
      };
    }
    if (sysCode === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" || sysCode === "DEPTH_ZERO_SELF_SIGNED_CERT" || sysCode === "SELF_SIGNED_CERT_IN_CHAIN" || sysCode === "CERT_HAS_EXPIRED" || sysCode === "CERT_NOT_YET_VALID" || sysCode === "ERR_TLS_CERT_ALTNAME_INVALID" || sysCode === "EPROTO" || sysCode.startsWith("ERR_SSL_") || sysCode.startsWith("ERR_TLS_")) {
      return {
        ok: false,
        retryable: false,
        result: {
          ok: false,
          stage: "funnel_route_configured",
          failureKind: "tls",
          code: "REMOTE_TLS_FAILED",
          message: `X\xE1c minh ch\u1EE9ng ch\u1EC9 TLS c\xF4ng c\u1ED9ng c\u1EE7a Tailscale Funnel th\u1EA5t b\u1EA1i (${sysCode || sanitizeTailscaleText(rawMsg)}).`,
          attempts: attemptNumber
        }
      };
    }
    if (sysCode === "ETIMEDOUT") {
      return {
        ok: false,
        retryable: true,
        result: {
          ok: false,
          stage: "funnel_route_configured",
          failureKind: "timeout",
          code: "REMOTE_PROBE_TIMEOUT",
          message: "K\u1EBFt n\u1ED1i x\xE1c minh Tailscale Funnel b\u1ECB qu\xE1 th\u1EDDi gian ch\u1EDD m\u1EA1ng (ETIMEDOUT).",
          attempts: attemptNumber
        }
      };
    }
    return {
      ok: false,
      retryable: true,
      result: {
        ok: false,
        stage: "funnel_route_configured",
        failureKind: "network",
        code: "REMOTE_NETWORK_UNREACHABLE",
        message: `Kh\xF4ng th\u1EC3 k\u1EBFt n\u1ED1i m\u1EA1ng t\u1EDBi endpoint c\xF4ng khai Tailscale Funnel (${sysCode || sanitizeTailscaleText(rawMsg) || "network error"}).`,
        attempts: attemptNumber
      }
    };
  }
  async deactivateOwnedRoute(ownedRoute, signal) {
    this.invalidateStatusCache();
    const exe = this.cli.findExecutable();
    if (!exe) {
      return { ok: false, staleRouteWarning: "Kh\xF4ng t\xECm th\u1EA5y Tailscale CLI \u0111\u1EC3 x\xE1c nh\u1EADn tuy\u1EBFn Funnel \u0111\xE3 \u0111\u01B0\u1EE3c g\u1EE1." };
    }
    const originInfo = validateRemoteHttpsOrigin(ownedRoute.publicOrigin, "tailscale-funnel");
    if (!originInfo.ok) {
      return { ok: false, staleRouteWarning: "Th\xF4ng tin tuy\u1EBFn s\u1EDF h\u1EEFu kh\xF4ng h\u1EE3p l\u1EC7 khi d\u1ECDn d\u1EB9p." };
    }
    const statusRes = await this.cli.exec(["funnel", "status", "--json"], { signal });
    if (!statusRes.ok) {
      return {
        ok: false,
        staleRouteWarning: "Gateway c\u1EE5c b\u1ED9 c\u1EE7a DoReMi \u0111\xE3 \u0110\xD3NG an to\xE0n, nh\u01B0ng kh\xF4ng th\u1EC3 \u0111\u1ECDc tr\u1EA1ng th\xE1i Tailscale \u0111\u1EC3 g\u1EE1 tuy\u1EBFn Funnel c\u0169."
      };
    }
    const parsedPre = parseServeConfigPortsStrict(
      statusRes.stdout,
      originInfo.hostname
    );
    if (!parsedPre.ok) {
      return {
        ok: false,
        staleRouteWarning: "Gateway c\u1EE5c b\u1ED9 c\u1EE7a DoReMi \u0111\xE3 \u0110\xD3NG an to\xE0n, nh\u01B0ng d\u1EEF li\u1EC7u tr\u1EA1ng th\xE1i Tailscale Funnel kh\xF4ng h\u1EE3p l\u1EC7 n\xEAn ch\u01B0a th\u1EC3 x\xE1c nh\u1EADn g\u1EE1 tuy\u1EBFn."
      };
    }
    const portEntry = parsedPre.ports[ownedRoute.publicPort];
    const handler = portEntry?.handlers[ownedRoute.mountPath];
    if (!handler) {
      if (ownedRoute.activationPending) {
        return {
          ok: false,
          staleRouteWarning: "Ch\u01B0a th\u1EA5y tuy\u1EBFn Funnel, nh\u01B0ng Tailscale ch\u01B0a x\xE1c nh\u1EADn k\u1EBFt th\xFAc l\u1EC7nh b\u1EADt. DoReMi gi\u1EEF b\u1EA3n ghi \u0111\u1EC3 \u0111\u1ED1i so\xE1t l\u1EA1i."
        };
      }
      return { ok: true, staleRouteWarning: null };
    }
    const actualProxyNorm = (handler.proxy ?? "").trim().replace(/\/$/, "");
    const expectedProxyNorm = ownedRoute.localTarget.trim().replace(/\/$/, "");
    if (!isLoopbackHttpTarget(handler.proxy)) {
      return {
        ok: false,
        staleRouteWarning: "Tuy\u1EBFn hi\u1EC7n t\u1EA1i kh\xF4ng tr\u1ECF v\u1EC1 loopback c\u1EE7a DoReMi; \u0111\xE3 \u0111\xF3ng Gateway c\u1EE5c b\u1ED9 m\xE0 kh\xF4ng s\u1EEDa c\u1EA5u h\xECnh Tailscale."
      };
    }
    if (actualProxyNorm !== expectedProxyNorm) {
      return {
        ok: false,
        staleRouteWarning: "Ph\xE1t hi\u1EC7n tuy\u1EBFn Funnel \u0111ang tr\u1ECF v\u1EC1 c\u1ED5ng loopback kh\xE1c kh\xF4ng thu\u1ED9c phi\xEAn s\u1EDF h\u1EEFu c\u1EE7a DoReMi; \u0111\xE3 \u0111\xF3ng Gateway c\u1EE5c b\u1ED9 v\xE0 gi\u1EEF nguy\xEAn c\u1EA5u h\xECnh Tailscale."
      };
    }
    const nodeStatus = await this.cli.exec(["status", "--json"], { signal });
    if (!nodeStatus.ok || parseTailscaleStatusJson(nodeStatus.stdout)?.dnsName !== originInfo.hostname) {
      return {
        ok: false,
        staleRouteWarning: "Kh\xF4ng x\xE1c nh\u1EADn \u0111\u01B0\u1EE3c t\xEAn m\xE1y Tailscale kh\u1EDBp v\u1EDBi tuy\u1EBFn Funnel \u0111\xE3 l\u01B0u."
      };
    }
    const offRes = await this.cli.exec(
      [
        "funnel",
        `--https=${ownedRoute.publicPort}`,
        `--set-path=${ownedRoute.mountPath}`,
        "off"
      ],
      { timeoutMs: 1e4, signal }
    );
    if (!offRes.ok) {
      return {
        ok: false,
        staleRouteWarning: "Gateway c\u1EE5c b\u1ED9 c\u1EE7a DoReMi \u0111\xE3 \u0111\xF3ng ho\xE0n to\xE0n (kh\xF4ng th\u1EC3 truy c\u1EADp nh\u1EA1c), nh\u01B0ng l\u1EC7nh g\u1EE1 tuy\u1EBFn Tailscale Funnel ch\u01B0a ho\xE0n t\u1EA5t."
      };
    }
    const postRes = await this.cli.exec(["funnel", "status", "--json"], { signal });
    if (!postRes.ok) {
      return {
        ok: false,
        staleRouteWarning: "Gateway c\u1EE5c b\u1ED9 \u0111\xE3 \u0111\xF3ng an to\xE0n, nh\u01B0ng ch\u01B0a th\u1EC3 ki\u1EC3m tra l\u1EA1i tr\u1EA1ng th\xE1i sau khi t\u1EAFt tuy\u1EBFn Tailscale Funnel."
      };
    }
    const parsedPost = parseServeConfigPortsStrict(
      postRes.stdout,
      originInfo.hostname
    );
    if (!parsedPost.ok || parsedPost.ports[ownedRoute.publicPort]?.handlers[ownedRoute.mountPath]) {
      return {
        ok: false,
        staleRouteWarning: "Gateway c\u1EE5c b\u1ED9 \u0111\xE3 \u0111\xF3ng an to\xE0n, nh\u01B0ng tuy\u1EBFn Tailscale Funnel v\u1EABn c\xF2n t\u1ED3n t\u1EA1i ho\u1EB7c ch\u01B0a x\xE1c nh\u1EADn x\xF3a s\u1EA1ch."
      };
    }
    return { ok: true, staleRouteWarning: null };
  }
  async reconcileStaleOwnedRoute(persistedRoute, signal) {
    if (!persistedRoute) {
      return { ok: true, staleRouteWarning: null };
    }
    return this.deactivateOwnedRoute(persistedRoute, signal);
  }
};

// src/main/services/connect/host-service.ts
var MAX_RECENT_HOST_ERRORS = 20;
var statAudioDescriptor = (0, import_node_util.promisify)(import_node_fs4.fstat);
var readAudioDescriptor = (0, import_node_util.promisify)(import_node_fs4.read);
var MAX_CACHED_FLAC_HINTS = 1e3;
var MAX_CATALOG_FLAC_INSPECTIONS = 4;
var MAX_CACHED_ARTWORK_ITEMS = 48;
var MAX_CACHED_ARTWORK_BYTES = 16 * 1024 * 1024;
var MAX_CACHED_LYRICS_ITEMS = 32;
var MAX_CACHED_LYRICS_BYTES = 1024 * 1024;
var LIBRARY_STATE_TOKEN_RECHECK_MS = 2500;
var NETWORK_AVAILABILITY_CACHE_MS = 5e3;
var REMOTE_STREAM_IDLE_SWEEP_INTERVAL_MS = 6e4;
var REMOTE_STREAM_MAX_ABANDONED_IDLE_MS = 15 * 6e4;
function sendJson(res, status, body) {
  const payload = Buffer.from(JSON.stringify(body), "utf8");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": String(payload.length),
    "Cache-Control": "no-store"
  });
  res.end(payload);
}
async function readBoundedJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > CONNECT_MAX_JSON_BODY_BYTES) {
      throw new Error("PAYLOAD_TOO_LARGE");
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) {
    return {};
  }
  const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("INVALID_JSON");
  }
  return parsed;
}
var ConnectHostService = class {
  appVersion;
  connectRepo;
  trackRepo;
  artworkService;
  lyricsService;
  identityService;
  authService;
  fsGuard;
  budget;
  streamingService;
  transport;
  discovery;
  enableMdns;
  secrets;
  remoteGateway;
  remoteProvider;
  powerManager;
  resourceSampler = new HostResourceSampler();
  state = "STOPPED";
  lastError = null;
  activeIdentity = null;
  transitionQueue = Promise.resolve();
  recentErrors = [];
  // Phase 6.3 Remote Access state machine (independent of LAN Direct lifecycle)
  remoteState = "DISABLED";
  remoteReadinessStage = "disabled";
  remoteLastError = null;
  remoteLastProbeFailureKind = "none";
  remoteLastShutdownReason = null;
  remoteLastShutdownAt = null;
  activeOwnedRoute = null;
  activeRemoteDescriptor = null;
  staleRouteWarning = null;
  securityGatePassed = false;
  securityGateIssues = [];
  lastProviderStatus = {
    providerId: "tailscale-funnel",
    detectionStatus: "not_installed",
    executableDetected: false,
    cliVersion: null,
    backendState: null,
    dnsName: null,
    magicDnsEnabled: false,
    httpsCertEnabled: false,
    funnelAllowed: false,
    availablePublicPorts: [],
    conflictingRoutes: [],
    downloadUrl: TAILSCALE_WINDOWS_DOWNLOAD_URL,
    message: "Ch\u01B0a ki\u1EC3m tra tr\u1EA1ng th\xE1i Tailscale."
  };
  remoteSweepTimer = null;
  remoteWorkAbort = new AbortController();
  remoteCleanupAbort = new AbortController();
  disposal = null;
  shuttingDown = false;
  remoteCleanupTimer;
  httpWork = new ConnectWorkBarrier();
  reconciledStaleStartup = false;
  libraryViewCache = null;
  flacPlanHints = /* @__PURE__ */ new Map();
  activeCatalogFlacInspections = 0;
  artworkCache = /* @__PURE__ */ new Map();
  artworkCacheTotalBytes = 0;
  inflightArtwork = /* @__PURE__ */ new Map();
  lyricsCache = /* @__PURE__ */ new Map();
  lyricsCacheTotalBytes = 0;
  cachedConfig = null;
  cachedSharedSources = null;
  cachedDevicesRaw = null;
  cachedNetworkAvailable = null;
  rotatingDevices = /* @__PURE__ */ new Set();
  stateListeners = /* @__PURE__ */ new Set();
  constructor(options) {
    this.appVersion = options.appVersion;
    this.connectRepo = options.connectRepo;
    this.trackRepo = options.trackRepo;
    this.artworkService = options.artworkService;
    this.lyricsService = options.lyricsService;
    this.secrets = options.secrets;
    this.enableMdns = options.enableMdns !== false;
    const initialCfg = this.connectRepo.getHostConfig();
    this.cachedConfig = initialCfg;
    this.identityService = new HostIdentityService({
      userDataDir: options.userDataDir,
      secrets: options.secrets
    });
    this.budget = new ResourceBudgetManager(initialCfg.resourceLimits, () => {
      this.syncStandbyOrActiveState();
      this.syncStreamSweepTimer();
      this.powerManager?.notifyStreamActivityChanged();
    });
    this.authService = new DeviceAuthorizationService({
      connectRepo: this.connectRepo,
      onDeviceRevoked: (deviceId) => {
        this.cachedDevicesRaw = null;
        this.budget.abortStreamsForDevice(deviceId, "Device revoked");
        this.powerManager?.notifyDeviceTerminated(deviceId, { immediateReleaseIfLast: true });
        this.emitSnapshot();
      },
      onDeviceRemoteRevoked: (deviceId) => {
        this.cachedDevicesRaw = null;
        this.budget.abortRemoteStreamsForDevice(deviceId, "Remote access permission revoked");
        this.powerManager?.notifyStreamActivityChanged();
        this.emitSnapshot();
      }
    });
    this.powerManager = new HostPowerManager({
      initialPolicy: initialCfg.powerPolicy ?? "follow-system",
      inactivityGraceMs: options.powerInactivityGraceMs,
      adapter: options.powerAdapter,
      nowMs: options.powerNowMs,
      getActiveStreamDeviceIds: (nowMs) => this.budget.getActivePlaybackDeviceIds(45e3, nowMs),
      isDeviceAuthorized: (deviceId) => {
        const dev = this.connectRepo.findDeviceById(deviceId);
        return Boolean(dev && dev.authState === "authorized");
      },
      onStateChanged: () => this.emitSnapshot(),
      onSystemSuspend: () => {
        void this.reconcileOnSystemSuspendInternal();
      },
      onSystemResume: () => {
        void this.reconcileOnSystemResumeInternal();
      }
    });
    this.fsGuard = new SharedFilesystemGuard({
      connectRepo: this.connectRepo,
      trackRepo: this.trackRepo,
      fsOps: options.fsOps
    });
    this.streamingService = new ConnectAudioStreamingService({
      fsGuard: this.fsGuard,
      budget: this.budget
    });
    this.transport = options.transport ?? new LanDirectProvider();
    this.discovery = options.discovery ?? new LanDiscoveryService();
    this.remoteGateway = options.remoteGateway ?? new RemoteGatewayService();
    this.remoteProvider = options.remoteProvider ?? new TailscaleFunnelProvider();
  }
  subscribe(listener) {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }
  getState() {
    return this.state;
  }
  getConfigFast() {
    if (!this.cachedConfig) {
      this.cachedConfig = this.connectRepo.getHostConfig();
    }
    return this.cachedConfig;
  }
  getSharedSourcesFast() {
    if (!this.cachedSharedSources) {
      this.cachedSharedSources = this.connectRepo.listSharedSourceRoots();
    }
    return this.cachedSharedSources;
  }
  getAuthorizedDevicesFast() {
    const now = Date.now();
    const ttl = this.state === "STOPPED" ? 3e4 : 2e3;
    if (this.cachedDevicesRaw && now - this.cachedDevicesRaw.atMs < ttl) {
      return this.cachedDevicesRaw.rows;
    }
    const rows = this.connectRepo.listAuthorizedDevices();
    this.cachedDevicesRaw = { rows, atMs: now };
    return rows;
  }
  isNetworkAvailableCached() {
    const now = Date.now();
    const ttl = this.state === "STOPPED" ? 3e4 : NETWORK_AVAILABILITY_CACHE_MS;
    if (this.cachedNetworkAvailable && now - this.cachedNetworkAvailable.atMs < ttl) {
      return this.cachedNetworkAvailable.value;
    }
    const available = listEligibleLanInterfaces().length > 0;
    this.cachedNetworkAvailable = { value: available, atMs: now };
    return available;
  }
  getSnapshot() {
    const config = this.getConfigFast();
    const sharedSources = this.getSharedSourcesFast();
    const sharedTrackCount = sharedSources.filter((s) => s.enabled && s.available).reduce((acc, s) => acc + s.trackCount, 0);
    const devicesRaw = this.getAuthorizedDevicesFast();
    const authorizedDevices = devicesRaw.map(
      (d) => toPublicAuthorizedDevice(d, {
        isConnected: this.state !== "STOPPED" && this.budget.isDeviceConnected(d.deviceId),
        activeSessionCount: this.state !== "STOPPED" ? this.budget.getDeviceActiveSessionCount(d.deviceId) : 0
      })
    );
    const identity = this.activeIdentity ? {
      hostId: this.activeIdentity.hostId,
      fingerprintSha256: this.activeIdentity.fingerprintSha256,
      shortFingerprint: this.activeIdentity.shortFingerprint,
      createdAt: this.activeIdentity.createdAt,
      storageBackend: this.activeIdentity.storageBackend
    } : this.identityService.getPublicInfo();
    const listenAddresses = this.transport.isRunning() ? this.transport.getListenAddresses() : [];
    const listeningPort = this.transport.isRunning() ? this.transport.getListeningPort() : null;
    const activeInvitation = this.state !== "STOPPED" && identity && listeningPort !== null ? this.authService.getActiveInvitationSummary({
      hostId: identity.hostId,
      hostDisplayName: config.displayName,
      shortFingerprint: identity.shortFingerprint,
      fullFingerprint: identity.fingerprintSha256,
      listenAddresses,
      port: listeningPort
    }) : null;
    const metrics = this.budget.sampleMetrics({
      state: this.state,
      sharedTrackCount,
      authorizedDeviceCount: authorizedDevices.filter((d) => d.authState === "authorized").length
    });
    const discState = this.discovery.getState();
    const publicEndpointUrl = this.activeOwnedRoute ? `${this.activeOwnedRoute.publicOrigin}${this.activeOwnedRoute.mountPath}` : this.activeRemoteDescriptor ? `${this.activeRemoteDescriptor.publicOrigin}${this.activeRemoteDescriptor.mountPath}` : null;
    const remoteAccess = {
      state: this.remoteState,
      readinessStage: this.remoteReadinessStage,
      userAcknowledgedExposure: Boolean(config.remoteUserAcknowledged),
      preferredPublicPort: config.remotePublicPort ?? 443,
      mountPath: config.remoteMountPath ?? CONNECT_REMOTE_DEFAULT_MOUNT_PATH,
      endpointGeneration: config.remoteEndpointGeneration ?? 1,
      gatewayListeningPort: this.remoteGateway.getListeningPort(),
      publicEndpointUrl,
      activeDescriptor: this.activeRemoteDescriptor,
      providerStatus: { ...this.lastProviderStatus },
      staleRouteWarning: this.staleRouteWarning,
      securityGatePassed: this.securityGatePassed,
      securityGateIssues: [...this.securityGateIssues],
      lastError: this.remoteLastError,
      lastProbeFailureKind: this.remoteLastProbeFailureKind,
      lastShutdownReason: this.remoteLastShutdownReason,
      lastShutdownAt: this.remoteLastShutdownAt,
      externalUatVerified: false
    };
    const diagnostics = {
      hostState: this.state,
      lastError: this.lastError,
      discoveryActive: discState.state === "advertising",
      discoveryState: discState.state,
      networkAvailable: this.isNetworkAvailableCached(),
      listenAddresses,
      listeningPort,
      remoteState: this.remoteState,
      remoteReadinessStage: this.remoteReadinessStage,
      remoteProvider: "tailscale-funnel",
      remotePublicUrl: publicEndpointUrl,
      remoteLastError: this.remoteLastError,
      remoteLastProbeFailureKind: this.remoteLastProbeFailureKind,
      remoteLastShutdownReason: this.remoteLastShutdownReason,
      remoteLastShutdownAt: this.remoteLastShutdownAt,
      apiVersion: CONNECT_API_VERSION,
      recentErrors: [...this.recentErrors],
      recentStreamTraces: this.streamingService.getRecentTraces(),
      recentSecurityEvents: this.authService.getRecentSecurityEvents(),
      lastInvitationState: this.authService.getLastInvitationState(),
      firewallNote: "N\u1EBFu thi\u1EBFt b\u1ECB kh\xE1c trong m\u1EA1ng Wi-Fi kh\xF4ng t\xECm th\u1EA5y m\xE1y Host, h\xE3y ki\u1EC3m tra c\u1EA5u h\xECnh m\u1EA1ng Windows \u0111ang \u1EDF Private Profile v\xE0 cho ph\xE9p c\u1ED5ng l\u1EAFng nghe trong Windows Defender Firewall (ph\u1EA1m vi Private)."
    };
    return {
      config,
      state: this.state,
      lastError: this.lastError,
      identity,
      listenAddresses,
      listeningPort,
      sharedSources: sharedSources.map(({ normalizedPath: _n, ...rest }) => rest),
      sharedTrackCount,
      authorizedDevices,
      activeSessions: this.state !== "STOPPED" ? this.budget.getActiveStreamInfos() : [],
      activeInvitation,
      pendingEnrollments: this.state !== "STOPPED" ? this.authService.listPendingRequests() : [],
      remoteAccess,
      power: this.powerManager.getSnapshot(),
      metrics,
      diagnostics
    };
  }
  async start() {
    await this.enqueueTransition(async () => {
      if (this.shuttingDown) return;
      if (this.state === "STANDBY" || this.state === "ACTIVE") {
        return;
      }
      this.state = "STARTING";
      this.lastError = null;
      this.cachedNetworkAvailable = null;
      this.powerManager.setHostState("STARTING");
      this.emitSnapshot();
      try {
        const config = this.connectRepo.getHostConfig();
        this.cachedConfig = config;
        this.budget.setLimits(config.resourceLimits);
        this.powerManager.setPolicy(config.powerPolicy ?? "follow-system");
        const identity = await this.identityService.ensureIdentity(config.displayName);
        this.activeIdentity = identity;
        const started = await this.transport.start({
          bindAddress: config.bindAddress,
          port: config.port,
          certificatePem: identity.certificatePem,
          privateKeyPem: identity.privateKeyPem,
          requestHandler: (req, res) => this.runHttpWork(res, () => this.handleHttpRequest(req, res))
        });
        if (this.enableMdns) {
          const primaryAddr = started.listenAddresses[0] ?? "127.0.0.1";
          await this.discovery.startAdvertising({
            hostId: identity.hostId,
            displayName: config.displayName,
            address: primaryAddr,
            port: started.port,
            apiVersion: CONNECT_API_VERSION,
            mode: "lan-direct",
            fingerprintPrefix: identity.shortFingerprint
          });
        }
        this.cachedConfig = this.connectRepo.updateHostConfig({ enabled: true });
        this.budget.markHostStarted();
        this.state = this.budget.hasActiveStreams() ? "ACTIVE" : "STANDBY";
        this.powerManager.setHostState(this.state);
        this.remoteState = "DISABLED";
        this.remoteReadinessStage = "disabled";
        this.remoteLastError = null;
        this.remoteLastProbeFailureKind = "none";
        await this.reconcileStaleRemoteRouteIfNeeded();
        this.emitSnapshot();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.recordError("HOST_START_FAILED", msg);
        await this.cleanupAfterFailure();
        this.state = "ERROR";
        this.lastError = msg;
        this.powerManager.setHostState("ERROR");
        this.emitSnapshot();
      }
    });
    return this.getSnapshot();
  }
  cancelPendingRemoteWork() {
    this.remoteWorkAbort.abort();
    this.remoteWorkAbort = new AbortController();
  }
  async stop(remoteShutdownReason = "host_stop") {
    this.cancelPendingRemoteWork();
    await this.enqueueTransition(async () => {
      if (this.state === "STOPPED") {
        this.cachedConfig = this.connectRepo.updateHostConfig({ enabled: false });
        this.powerManager.setHostState("STOPPED");
        return;
      }
      this.state = "STOPPING";
      this.powerManager.setHostState("STOPPING");
      this.emitSnapshot();
      try {
        await this.shutdownRemoteAccessInternal(remoteShutdownReason);
        this.stopRemoteStreamSweepTimer();
        this.budget.markHostStopped();
        this.authService.clearVolatileState();
        await this.discovery.stopAdvertising();
        await this.transport.stop();
        this.activeIdentity = null;
        this.identityService.releasePrivateKeyFromMemory();
        this.clearCaches();
        this.cachedConfig = this.connectRepo.updateHostConfig({ enabled: false });
        this.state = "STOPPED";
        this.lastError = null;
        this.powerManager.setHostState("STOPPED");
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.recordError("HOST_STOP_FAILED", msg);
        this.state = "ERROR";
        this.lastError = msg;
        this.powerManager.setHostState("ERROR");
      }
      this.emitSnapshot();
    });
    return this.getSnapshot();
  }
  beginShutdown() {
    if (this.shuttingDown) return;
    this.shuttingDown = true;
    this.httpWork.close();
    this.cancelPendingRemoteWork();
    this.remoteCleanupTimer = setTimeout(() => this.remoteCleanupAbort.abort(), 5e3);
  }
  dispose() {
    this.beginShutdown();
    if (!this.disposal) {
      this.disposal = this.stop("app_dispose").then(() => this.httpWork.drain()).finally(() => {
        clearTimeout(this.remoteCleanupTimer);
        this.powerManager.dispose();
      });
    }
    return this.disposal;
  }
  setPowerPolicy(policy) {
    const saved = this.connectRepo.setHostPowerPolicy(policy);
    this.cachedConfig = this.connectRepo.getHostConfig();
    const changed = this.powerManager.setPolicy(saved);
    if (changed) {
      this.authService.recordSecurityEvent({
        category: "power_policy_changed",
        outcome: "success",
        detail: `\u0110\xE3 c\u1EADp nh\u1EADt ch\u1EBF \u0111\u1ED9 ngu\u1ED3n \u0111i\u1EC7n Host sang "${saved}".`
      });
    }
    this.emitSnapshot();
    return this.getSnapshot();
  }
  async getResourceBreakdown(options) {
    const snap = this.getSnapshot();
    const totals = this.budget.getTransportTotals();
    return this.resourceSampler.sampleBreakdown({
      hostState: this.state,
      powerPolicy: this.powerManager.getPolicy(),
      powerBlockerActive: this.powerManager.isBlockerActive(),
      metrics: snap.metrics,
      totalLanBytesSent: totals.totalLanBytesSent,
      totalRemoteBytesSent: totals.totalRemoteBytesSent,
      includeTailscaleProcesses: options?.includeTailscaleProcesses
    });
  }
  async handleSystemSuspend() {
    this.powerManager.handlePlatformSuspend();
  }
  async handleSystemResume() {
    this.powerManager.handlePlatformResume();
    await this.transitionQueue;
  }
  async reconcileOnSystemSuspendInternal() {
    this.authService.flushPendingDeviceActivity();
    this.stopRemoteStreamSweepTimer();
    this.authService.recordSecurityEvent({
      category: "power_suspend",
      outcome: "success",
      detail: "Windows chuy\u1EC3n sang tr\u1EA1ng th\xE1i Suspend; t\u1EA1m d\u1EEBng c\xE1c t\xE1c v\u1EE5 n\u1EC1n c\u1EE7a Host an to\xE0n."
    });
  }
  async reconcileOnSystemResumeInternal() {
    const signal = this.remoteWorkAbort.signal;
    await this.enqueueTransition(async () => {
      if (this.shuttingDown || signal.aborted) return;
      this.cachedNetworkAvailable = null;
      this.authService.recordSecurityEvent({
        category: "power_resume",
        outcome: "success",
        detail: "Windows th\u1EE9c d\u1EADy sau Suspend; \u0111ang ki\u1EC3m tra l\u1EA1i c\u1ED5ng l\u1EAFng nghe v\xE0 tuy\u1EBFn k\u1EBFt n\u1ED1i."
      });
      if (this.state !== "STANDBY" && this.state !== "ACTIVE") {
        this.powerManager.reconcile();
        this.emitSnapshot();
        return;
      }
      const cfg = this.getConfigFast();
      if (!this.transport.isRunning() && this.activeIdentity) {
        try {
          await this.transport.start({
            bindAddress: cfg.bindAddress,
            port: cfg.port,
            certificatePem: this.activeIdentity.certificatePem,
            privateKeyPem: this.activeIdentity.privateKeyPem,
            requestHandler: (req, res) => this.runHttpWork(res, () => this.handleHttpRequest(req, res))
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          this.recordError("HOST_RESUME_LISTENER_FAILED", msg);
        }
      }
      if (this.enableMdns && this.activeIdentity && this.transport.isRunning()) {
        const addrs = this.transport.getListenAddresses();
        const port = this.transport.getListeningPort() ?? cfg.port;
        this.discovery.refreshAdvertisement({
          hostId: this.activeIdentity.hostId,
          displayName: cfg.displayName,
          address: addrs[0] ?? "127.0.0.1",
          port,
          apiVersion: CONNECT_API_VERSION,
          mode: "lan-direct",
          fingerprintPrefix: this.activeIdentity.shortFingerprint
        });
      }
      if (signal.aborted) return;
      if (this.remoteState === "READY") {
        const owned = this.activeOwnedRoute;
        const gwRunning = this.remoteGateway.isRunning();
        const gwPort = this.remoteGateway.getListeningPort();
        const failClosedResume = async (errCode, errMsg, probeFailureKind = "none") => {
          this.budget.abortAllRemoteStreams("Remote route invalid after system resume");
          await this.remoteGateway.stop().catch(() => {
          });
          this.activeOwnedRoute = null;
          this.activeRemoteDescriptor = null;
          if (owned) {
            const deact = await this.remoteProvider.deactivateOwnedRoute(owned, this.remoteCleanupAbort.signal).catch(() => ({
              ok: false,
              staleRouteWarning: "Gateway c\u1EE5c b\u1ED9 \u0111\xE3 \u0111\xF3ng an to\xE0n sau khi th\u1EE9c d\u1EADy, nh\u01B0ng ch\u01B0a th\u1EC3 x\xE1c nh\u1EADn g\u1EE1 tuy\u1EBFn Funnel c\u0169."
            }));
            if (deact.ok) {
              this.connectRepo.setOwnedRemoteRoute(null);
              this.staleRouteWarning = null;
            } else {
              this.staleRouteWarning = deact.staleRouteWarning;
            }
          }
          this.remoteState = "ERROR";
          this.remoteReadinessStage = "failed";
          this.remoteLastProbeFailureKind = probeFailureKind;
          this.remoteLastShutdownReason = "suspend_reconciliation";
          this.remoteLastShutdownAt = (/* @__PURE__ */ new Date()).toISOString();
          this.remoteLastError = errMsg;
          this.recordError(errCode, errMsg);
          this.authService.recordSecurityEvent({
            category: "remote_route_blocked",
            outcome: "blocked",
            detail: `[reason=suspend_reconciliation] ${errMsg}`
          });
        };
        if (!owned || !gwRunning || !gwPort || !this.activeIdentity) {
          await failClosedResume(
            "REMOTE_RESUME_GATEWAY_DOWN",
            "C\u1ED5ng Remote Gateway kh\xF4ng c\xF2n ho\u1EA1t \u0111\u1ED9ng sau khi m\xE1y th\u1EE9c d\u1EADy. \u0110\xE3 \u0111\xF3ng k\u1EBFt n\u1ED1i t\u1EEB xa an to\xE0n; h\xE3y b\u1EADt l\u1EA1i n\u1EBFu c\u1EA7n."
          );
        } else {
          const [providerCheck, routeCheck] = await Promise.all([
            this.remoteProvider.detectStatus({
              preferredPort: owned.publicPort,
              mountPath: owned.mountPath,
              ownedLocalTarget: owned.localTarget,
              forceRefresh: true,
              signal
            }),
            this.remoteProvider.verifyOwnedRouteActive(owned, signal)
          ]);
          if (signal.aborted) return;
          this.lastProviderStatus = providerCheck;
          if (providerCheck.detectionStatus !== "ready" || !routeCheck.active) {
            await failClosedResume(
              "REMOTE_RESUME_ROUTE_INVALID",
              routeCheck.detail || providerCheck.message || "Tuy\u1EBFn Tailscale Funnel kh\xF4ng c\xF2n h\u1EE3p l\u1EC7 sau khi m\xE1y th\u1EE9c d\u1EADy (Fail-closed)."
            );
          } else {
            const expectedPrefix = (this.remoteProvider.upstreamMountBehavior ?? "strip-prefix") === "preserve-prefix" ? `${owned.mountPath}${CONNECT_API_PREFIX}` : CONNECT_API_PREFIX;
            const localProbe = await this.probeLoopbackGatewayCapabilities({
              port: gwPort,
              expectedApiPrefix: expectedPrefix,
              expectedHostId: this.activeIdentity.hostId,
              expectedFingerprintSha256: this.activeIdentity.fingerprintSha256,
              signal
            });
            if (signal.aborted) return;
            if (!localProbe.ok) {
              await failClosedResume(localProbe.code, localProbe.message, "http_routing");
            } else if (this.remoteProvider.requiresPublicReadinessProbe && typeof this.remoteProvider.verifyPublicEndpointReadiness === "function") {
              const pubProbe = await this.remoteProvider.verifyPublicEndpointReadiness({
                ownedRoute: owned,
                expectedHostId: this.activeIdentity.hostId,
                expectedFingerprintSha256: this.activeIdentity.fingerprintSha256,
                signal
              });
              if (signal.aborted) return;
              if (!pubProbe.ok) {
                await failClosedResume(pubProbe.code, pubProbe.message, pubProbe.failureKind);
              }
            }
          }
        }
      }
      this.syncStreamSweepTimer();
      this.powerManager.reconcile();
      this.emitSnapshot();
    });
  }
  async updateConfig(patch) {
    const prev = this.getConfigFast();
    const updated = this.connectRepo.updateHostConfig(patch);
    this.cachedConfig = updated;
    this.budget.setLimits(updated.resourceLimits);
    if (patch.powerPolicy !== void 0) {
      this.powerManager.setPolicy(updated.powerPolicy ?? "follow-system");
    }
    this.libraryViewCache = null;
    const needsRestart = (this.state === "STANDBY" || this.state === "ACTIVE") && (updated.port !== prev.port || updated.bindAddress !== prev.bindAddress);
    if (needsRestart) {
      await this.stop("config_restart");
      await this.start();
      return this.getSnapshot();
    }
    if ((this.state === "STANDBY" || this.state === "ACTIVE") && this.activeIdentity && this.enableMdns) {
      const addrs = this.transport.getListenAddresses();
      const port = this.transport.getListeningPort() ?? updated.port;
      this.discovery.refreshAdvertisement({
        hostId: this.activeIdentity.hostId,
        displayName: updated.displayName,
        address: addrs[0] ?? "127.0.0.1",
        port,
        apiVersion: CONNECT_API_VERSION,
        mode: "lan-direct",
        fingerprintPrefix: this.activeIdentity.shortFingerprint
      });
    }
    this.emitSnapshot();
    return this.getSnapshot();
  }
  addSharedSource(rootId) {
    this.connectRepo.addSharedSource(rootId);
    this.cachedSharedSources = null;
    this.libraryViewCache = null;
    this.emitSnapshot();
    return this.getSnapshot();
  }
  removeSharedSource(rootId) {
    this.connectRepo.removeSharedSource(rootId);
    this.cachedSharedSources = null;
    this.budget.abortStreamsForRoot(rootId, "Shared source removed");
    this.libraryViewCache = null;
    this.clearArtworkCache();
    this.clearLyricsCache();
    this.emitSnapshot();
    return this.getSnapshot();
  }
  invalidateLibraryCache() {
    this.cachedSharedSources = null;
    this.libraryViewCache = null;
    this.clearArtworkCache();
    this.clearLyricsCache();
  }
  createInvitation(options) {
    if (this.state !== "STANDBY" && this.state !== "ACTIVE") {
      throw new Error("C\u1EA7n b\u1EADt Host Server tr\u01B0\u1EDBc khi t\u1EA1o m\xE3 gh\xE9p n\u1ED1i thi\u1EBFt b\u1ECB.");
    }
    if (!this.activeIdentity || !this.transport.isRunning()) {
      throw new Error("Host identity or network listener is not ready.");
    }
    const config = this.connectRepo.getHostConfig();
    const summary = this.authService.createInvitation({
      hostId: this.activeIdentity.hostId,
      hostDisplayName: config.displayName,
      shortFingerprint: this.activeIdentity.shortFingerprint,
      fullFingerprint: this.activeIdentity.fingerprintSha256,
      listenAddresses: this.transport.getListenAddresses(),
      port: this.transport.getListeningPort() ?? config.port,
      autoApproveSingleUse: options?.autoApproveSingleUse,
      ttlMs: options?.ttlMs
    });
    this.emitSnapshot();
    return summary;
  }
  revokeInvitation() {
    this.authService.revokeActiveInvitation();
    this.emitSnapshot();
    return this.getSnapshot();
  }
  approveEnrollment(requestId) {
    this.authService.approveEnrollmentRequest(requestId);
    this.cachedDevicesRaw = null;
    this.emitSnapshot();
    return this.getSnapshot();
  }
  rejectEnrollment(requestId) {
    this.authService.rejectEnrollmentRequest(requestId);
    this.emitSnapshot();
    return this.getSnapshot();
  }
  renameDevice(deviceId, displayName) {
    this.connectRepo.renameDevice(deviceId, displayName);
    this.cachedDevicesRaw = null;
    this.authService.invalidateDeviceCache(deviceId);
    this.emitSnapshot();
    return this.getSnapshot();
  }
  disconnectDevice(deviceId) {
    this.budget.markDeviceDisconnected(deviceId);
    this.powerManager.notifyDeviceTerminated(deviceId);
    this.emitSnapshot();
    return this.getSnapshot();
  }
  revokeDevice(deviceId) {
    this.authService.revokeDevice(deviceId);
    this.cachedDevicesRaw = null;
    this.emitSnapshot();
    return this.getSnapshot();
  }
  removeDevice(deviceId) {
    this.authService.removeDevice(deviceId);
    this.cachedDevicesRaw = null;
    this.emitSnapshot();
    return this.getSnapshot();
  }
  setDeviceRemoteAccess(deviceId, enabled) {
    this.authService.setDeviceRemoteAccess(deviceId, enabled);
    this.cachedDevicesRaw = null;
    this.emitSnapshot();
    return this.getSnapshot();
  }
  async checkRemoteProvider() {
    const cfg = this.connectRepo.getHostConfig();
    const gate = this.evaluatePreExposureSecurityGate(Boolean(cfg.remoteUserAcknowledged));
    this.securityGatePassed = gate.passed;
    this.securityGateIssues = gate.issues;
    const ownedLocalTarget = this.activeOwnedRoute?.localTarget ?? this.connectRepo.getOwnedRemoteRoute()?.localTarget ?? null;
    const status = await this.remoteProvider.detectStatus({
      preferredPort: cfg.remotePublicPort ?? 443,
      mountPath: cfg.remoteMountPath ?? CONNECT_REMOTE_DEFAULT_MOUNT_PATH,
      ownedLocalTarget
    });
    this.lastProviderStatus = status;
    this.emitSnapshot();
    return this.getSnapshot();
  }
  probeLoopbackGatewayCapabilities(params) {
    const expectedHostNorm = params.expectedHostId.trim().toLowerCase();
    const expectedFpNorm = normalizeFullFingerprint(params.expectedFingerprintSha256);
    const reqPath = `${params.expectedApiPrefix}/capabilities`;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(res);
      };
      const req = import_node_http2.default.request(
        {
          host: "127.0.0.1",
          port: params.port,
          path: reqPath,
          method: "GET",
          headers: { Accept: "application/json" },
          agent: false,
          signal: params.signal
        },
        (res) => {
          const status = res.statusCode ?? 0;
          const chunks = [];
          let total = 0;
          res.on("data", (c) => {
            const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
            total += buf.length;
            if (total > 16 * 1024) {
              res.destroy();
              finish({
                ok: false,
                code: "REMOTE_GATEWAY_VERIFY_FAILED",
                message: "Ph\u1EA3n h\u1ED3i t\u1EF1 ki\u1EC3m tra Remote Gateway v\u01B0\u1EE3t qu\xE1 gi\u1EDBi h\u1EA1n an to\xE0n."
              });
              return;
            }
            chunks.push(buf);
          });
          res.on("error", (err) => {
            finish({
              ok: false,
              code: "REMOTE_GATEWAY_VERIFY_FAILED",
              message: `L\u1ED7i \u0111\u1ECDc ph\u1EA3n h\u1ED3i t\u1EF1 ki\u1EC3m tra Remote Gateway: ${err.message}`
            });
          });
          res.on("end", () => {
            if (status !== 200) {
              finish({
                ok: false,
                code: "REMOTE_GATEWAY_HTTP_ERROR",
                message: `Remote Gateway n\u1ED9i b\u1ED9 tr\u1EA3 HTTP ${status} tr\xEAn \u0111\u01B0\u1EDDng d\u1EABn upstream chu\u1EA9n (${reqPath}).`
              });
              return;
            }
            try {
              const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
              const obsHost = typeof parsed.hostId === "string" ? parsed.hostId.trim().toLowerCase() : "";
              const obsFp = normalizeFullFingerprint(parsed.hostFingerprintSha256);
              const supportsRemote = Array.isArray(parsed.supportedTransports) && parsed.supportedTransports.includes("remote-https");
              if (parsed.appName !== "DoReMi" || obsHost !== expectedHostNorm || !obsFp || obsFp !== expectedFpNorm || !supportsRemote) {
                finish({
                  ok: false,
                  code: "REMOTE_GATEWAY_IDENTITY_MISMATCH",
                  message: "Ph\u1EA3n h\u1ED3i t\u1EF1 ki\u1EC3m tra Remote Gateway kh\xF4ng kh\u1EDBp danh t\xEDnh c\u1EE7a DoReMi Host."
                });
                return;
              }
              finish({ ok: true });
            } catch {
              finish({
                ok: false,
                code: "REMOTE_GATEWAY_INVALID_JSON",
                message: "Ph\u1EA3n h\u1ED3i t\u1EF1 ki\u1EC3m tra Remote Gateway kh\xF4ng \u0111\xFAng \u0111\u1ECBnh d\u1EA1ng JSON."
              });
            }
          });
        }
      );
      const timer = setTimeout(() => {
        req.destroy();
        finish({
          ok: false,
          code: "REMOTE_GATEWAY_TIMEOUT",
          message: "Qu\xE1 th\u1EDDi gian ch\u1EDD khi t\u1EF1 ki\u1EC3m tra c\u1ED5ng Loopback Remote Gateway."
        });
      }, 2500);
      timer.unref?.();
      req.on("error", (err) => {
        finish({
          ok: false,
          code: "REMOTE_GATEWAY_UNREACHABLE",
          message: `Kh\xF4ng th\u1EC3 k\u1EBFt n\u1ED1i c\u1ED5ng Loopback Remote Gateway (${err.message}).`
        });
      });
      req.end();
    });
  }
  async enableRemoteAccess(options) {
    const activationSignal = this.remoteWorkAbort.signal;
    await this.enqueueTransition(async () => {
      if (this.shuttingDown || activationSignal.aborted) return;
      if (this.state !== "STANDBY" && this.state !== "ACTIVE") {
        this.remoteState = "ERROR";
        this.remoteReadinessStage = "failed";
        this.remoteLastError = "C\u1EA7n b\u1EADt Host Server tr\u01B0\u1EDBc khi k\xEDch ho\u1EA1t truy c\u1EADp t\u1EEB xa (Remote HTTPS).";
        this.emitSnapshot();
        return;
      }
      const initialCfg = this.getConfigFast();
      const targetPort = isAllowedFunnelPublicPort(options?.preferredPublicPort) ? options.preferredPublicPort : initialCfg.remotePublicPort ?? 443;
      const targetMountPath = normalizeRemoteMountPath(initialCfg.remoteMountPath) ?? CONNECT_REMOTE_DEFAULT_MOUNT_PATH;
      if (this.remoteState === "READY" && this.activeOwnedRoute && this.activeRemoteDescriptor && this.remoteGateway.isRunning() && this.activeOwnedRoute.publicPort === targetPort && this.activeOwnedRoute.mountPath === targetMountPath) {
        const stillActive = await this.remoteProvider.verifyOwnedRouteActive(this.activeOwnedRoute, activationSignal);
        if (activationSignal.aborted) return;
        if (stillActive.active) {
          if (options?.confirmPublicExposure === true && !initialCfg.remoteUserAcknowledged) {
            this.cachedConfig = this.connectRepo.updateHostConfig({ remoteUserAcknowledged: true });
          }
          this.remoteReadinessStage = "application_endpoint_verified";
          this.remoteLastError = null;
          this.emitSnapshot();
          return;
        }
      }
      if (options?.confirmPublicExposure === true || isAllowedFunnelPublicPort(options?.preferredPublicPort)) {
        this.cachedConfig = this.connectRepo.updateHostConfig({
          ...options?.confirmPublicExposure === true ? { remoteUserAcknowledged: true } : {},
          ...isAllowedFunnelPublicPort(options?.preferredPublicPort) ? { remotePublicPort: options.preferredPublicPort } : {}
        });
      }
      const cfg = this.getConfigFast();
      const gate = this.evaluatePreExposureSecurityGate(Boolean(cfg.remoteUserAcknowledged));
      this.securityGatePassed = gate.passed;
      this.securityGateIssues = gate.issues;
      if (!gate.passed) {
        this.remoteState = "SECURITY_BLOCKED";
        this.remoteReadinessStage = "failed";
        this.remoteLastError = gate.issues[0] ?? "Ch\u01B0a \u0111\u1EA1t \u0111i\u1EC1u ki\u1EC7n ki\u1EC3m tra b\u1EA3o m\u1EADt tr\u01B0\u1EDBc khi m\u1EDF k\u1EBFt n\u1ED1i c\xF4ng khai.";
        this.authService.recordSecurityEvent({
          category: "remote_route_blocked",
          outcome: "blocked",
          detail: this.remoteLastError
        });
        this.emitSnapshot();
        return;
      }
      this.remoteState = "CHECKING_PROVIDER";
      this.remoteLastError = null;
      this.remoteLastProbeFailureKind = "none";
      this.emitSnapshot();
      let pendingOwnedRoute = null;
      try {
        const preferredPort = cfg.remotePublicPort ?? 443;
        const mountPath = normalizeRemoteMountPath(cfg.remoteMountPath) ?? CONNECT_REMOTE_DEFAULT_MOUNT_PATH;
        if (!this.activeOwnedRoute) {
          const persistedStaleRoute = this.connectRepo.getOwnedRemoteRoute();
          if (persistedStaleRoute) {
            const staleCleanup = await this.remoteProvider.reconcileStaleOwnedRoute(persistedStaleRoute, activationSignal).catch(() => ({
              ok: false,
              staleRouteWarning: "Ch\u01B0a th\u1EC3 x\xE1c nh\u1EADn g\u1EE1 tuy\u1EBFn Funnel c\u0169 t\u1EEB l\u1EA7n l\u1ED7i tr\u01B0\u1EDBc; t\u1EA1m ch\u1EB7n k\xEDch ho\u1EA1t c\u1ED5ng m\u1EDBi \u0111\u1EC3 tr\xE1nh b\u1ECF s\xF3t c\u1ED5ng c\xF4ng khai."
            }));
            if (staleCleanup.ok) {
              this.connectRepo.setOwnedRemoteRoute(null);
              this.staleRouteWarning = null;
            } else {
              this.staleRouteWarning = staleCleanup.staleRouteWarning;
              this.remoteState = "ERROR";
              this.remoteReadinessStage = "failed";
              this.remoteLastError = staleCleanup.staleRouteWarning ?? "Ch\u01B0a th\u1EC3 x\xE1c nh\u1EADn g\u1EE1 tuy\u1EBFn Tailscale Funnel c\u0169; t\u1EA1m ho\xE3n k\xEDch ho\u1EA1t tuy\u1EBFn m\u1EDBi \u0111\u1EC3 b\u1EA3o \u0111\u1EA3m an to\xE0n.";
              this.recordError("REMOTE_STALE_ROUTE_UNCONFIRMED", this.remoteLastError);
              this.emitSnapshot();
              return;
            }
          }
        }
        if (activationSignal.aborted) {
          this.remoteState = "DISABLED";
          this.remoteReadinessStage = "disabled";
          this.emitSnapshot();
          return;
        }
        const ownedLocalTarget = this.activeOwnedRoute?.localTarget ?? this.connectRepo.getOwnedRemoteRoute()?.localTarget ?? null;
        const providerCheck = await this.remoteProvider.detectStatus({
          preferredPort,
          mountPath,
          ownedLocalTarget,
          signal: activationSignal
        });
        if (activationSignal.aborted) return;
        this.lastProviderStatus = providerCheck;
        if (providerCheck.detectionStatus !== "ready") {
          switch (providerCheck.detectionStatus) {
            case "not_installed":
              this.remoteState = "PROVIDER_NOT_INSTALLED";
              break;
            case "login_required":
              this.remoteState = "LOGIN_REQUIRED";
              break;
            case "service_unavailable":
              this.remoteState = "ERROR";
              break;
            default:
              this.remoteState = "CONFIGURATION_REQUIRED";
              break;
          }
          this.remoteReadinessStage = "failed";
          this.remoteLastError = providerCheck.message;
          this.emitSnapshot();
          return;
        }
        this.remoteReadinessStage = "provider_configured";
        const prevOrigin = this.activeRemoteDescriptor?.publicOrigin ?? null;
        if (this.activeOwnedRoute !== null || this.remoteGateway.isRunning()) {
          await this.shutdownRemoteAccessInternal("config_restart");
          if (activationSignal.aborted) return;
          const lingeringAfterRestart = this.connectRepo.getOwnedRemoteRoute();
          if (lingeringAfterRestart) {
            this.remoteState = "ERROR";
            this.remoteReadinessStage = "failed";
            this.remoteLastError = this.staleRouteWarning ?? "Ch\u01B0a th\u1EC3 x\xE1c nh\u1EADn g\u1EE1 tuy\u1EBFn Funnel c\u0169 tr\u01B0\u1EDBc khi \u0111\u1ED5i c\u1ED5ng; \u0111\xE3 t\u1EA1m d\u1EEBng k\xEDch ho\u1EA1t an to\xE0n.";
            this.recordError("REMOTE_RESTART_CLEANUP_UNCONFIRMED", this.remoteLastError);
            this.emitSnapshot();
            return;
          }
        }
        this.activeOwnedRoute = null;
        this.activeRemoteDescriptor = null;
        this.remoteState = "STARTING_GATEWAY";
        this.emitSnapshot();
        const gw = await this.remoteGateway.start({
          port: 0,
          mountPath,
          upstreamMountBehavior: this.remoteProvider.upstreamMountBehavior ?? "strip-prefix",
          onAllowlistedRequest: (ctx) => this.runHttpWork(ctx.res, () => this.handleRemoteGatewayRequest(ctx))
        });
        this.startRemoteStreamSweepTimer();
        const id = this.activeIdentity;
        const localProbe = await this.probeLoopbackGatewayCapabilities({
          port: gw.port,
          expectedApiPrefix: gw.expectedApiPrefix,
          expectedHostId: id.hostId,
          expectedFingerprintSha256: id.fingerprintSha256,
          signal: activationSignal
        });
        if (activationSignal.aborted) {
          await this.remoteGateway.stop().catch(() => {
          });
          this.syncStreamSweepTimer();
          return;
        }
        if (!localProbe.ok) {
          await this.remoteGateway.stop().catch(() => {
          });
          this.syncStreamSweepTimer();
          this.remoteState = "ERROR";
          this.remoteReadinessStage = "failed";
          this.remoteLastProbeFailureKind = "http_routing";
          this.remoteLastShutdownReason = "activation_verification_failed";
          this.remoteLastShutdownAt = (/* @__PURE__ */ new Date()).toISOString();
          this.remoteLastError = localProbe.message;
          this.recordError(localProbe.code, localProbe.message);
          this.authService.recordSecurityEvent({
            category: "remote_route_blocked",
            outcome: "blocked",
            detail: `[reason=activation_verification_failed] ${localProbe.message}`
          });
          this.emitSnapshot();
          return;
        }
        this.remoteReadinessStage = "gateway_listening";
        this.remoteState = "STARTING_TUNNEL";
        this.emitSnapshot();
        const activated = await this.remoteProvider.activateRoute({
          localGatewayPort: gw.port,
          preferredPublicPort: preferredPort,
          mountPath: gw.mountPath,
          signal: activationSignal,
          cleanupSignal: this.remoteCleanupAbort.signal,
          persistCandidate: (route) => {
            this.connectRepo.setOwnedRemoteRoute(route);
            pendingOwnedRoute = route;
          }
        });
        if (!activated.ok) {
          this.lastProviderStatus = activated.providerStatus;
          await this.remoteGateway.stop().catch(() => {
          });
          this.syncStreamSweepTimer();
          if (activated.unconfirmedOwnedRoute) {
            this.staleRouteWarning = activated.staleRouteWarning ?? "Ch\u01B0a th\u1EC3 x\xE1c nh\u1EADn \u0111\xE3 d\u1ECDn s\u1EA1ch tuy\u1EBFn Tailscale Funnel sau khi k\xEDch ho\u1EA1t th\u1EA5t b\u1EA1i.";
          } else if (pendingOwnedRoute && activated.unconfirmedOwnedRoute === null) {
            this.connectRepo.setOwnedRemoteRoute(null);
            this.staleRouteWarning = null;
          }
          this.remoteState = activated.code === "ROUTE_CONFLICT" ? "CONFIGURATION_REQUIRED" : "ERROR";
          this.remoteReadinessStage = "failed";
          this.remoteLastShutdownReason = "activation_verification_failed";
          this.remoteLastShutdownAt = (/* @__PURE__ */ new Date()).toISOString();
          this.remoteLastError = activated.message;
          this.emitSnapshot();
          return;
        }
        pendingOwnedRoute = activated.ownedRoute;
        this.remoteReadinessStage = "funnel_route_configured";
        this.remoteState = "VERIFYING_ENDPOINT";
        this.emitSnapshot();
        if (this.remoteProvider.requiresPublicReadinessProbe && typeof this.remoteProvider.verifyPublicEndpointReadiness === "function") {
          const publicProbe = await this.remoteProvider.verifyPublicEndpointReadiness({
            ownedRoute: pendingOwnedRoute,
            expectedHostId: id.hostId,
            expectedFingerprintSha256: id.fingerprintSha256,
            signal: activationSignal
          });
          if (!publicProbe.ok) {
            await this.remoteGateway.stop().catch(() => {
            });
            this.syncStreamSweepTimer();
            const deact = await this.remoteProvider.deactivateOwnedRoute(pendingOwnedRoute, this.remoteCleanupAbort.signal).catch(() => ({
              ok: false,
              staleRouteWarning: "Gateway c\u1EE5c b\u1ED9 \u0111\xE3 \u0111\xF3ng an to\xE0n sau khi x\xE1c minh endpoint th\u1EA5t b\u1EA1i, nh\u01B0ng g\u1EE1 tuy\u1EBFn Tailscale Funnel g\u1EB7p l\u1ED7i."
            }));
            if (deact.ok) {
              this.connectRepo.setOwnedRemoteRoute(null);
              this.staleRouteWarning = null;
            } else {
              this.staleRouteWarning = deact.staleRouteWarning;
            }
            pendingOwnedRoute = null;
            if (publicProbe.code === "ABORTED" && activationSignal.aborted) {
              this.remoteState = "DISABLED";
              this.remoteReadinessStage = "disabled";
              this.emitSnapshot();
              return;
            }
            this.remoteState = "ERROR";
            this.remoteReadinessStage = "failed";
            this.remoteLastProbeFailureKind = publicProbe.failureKind;
            this.remoteLastShutdownReason = "activation_verification_failed";
            this.remoteLastShutdownAt = (/* @__PURE__ */ new Date()).toISOString();
            this.remoteLastError = publicProbe.message;
            this.recordError(publicProbe.code, publicProbe.message);
            this.authService.recordSecurityEvent({
              category: publicProbe.failureKind === "identity_mismatch" ? "identity_mismatch" : "remote_route_blocked",
              outcome: "blocked",
              detail: `[reason=activation_verification_failed, kind=${publicProbe.failureKind}] ${publicProbe.message}`
            });
            this.emitSnapshot();
            return;
          }
        }
        if (activationSignal.aborted) {
          await this.remoteGateway.stop().catch(() => {
          });
          this.syncStreamSweepTimer();
          const deact = await this.remoteProvider.deactivateOwnedRoute(pendingOwnedRoute, this.remoteCleanupAbort.signal).catch(() => ({
            ok: false,
            staleRouteWarning: "Gateway c\u1EE5c b\u1ED9 \u0111\xE3 \u0111\xF3ng an to\xE0n khi h\u1EE7y k\xEDch ho\u1EA1t, nh\u01B0ng ch\u01B0a th\u1EC3 x\xE1c nh\u1EADn g\u1EE1 tuy\u1EBFn Funnel."
          }));
          if (deact.ok) {
            this.connectRepo.setOwnedRemoteRoute(null);
            this.staleRouteWarning = null;
          } else {
            this.staleRouteWarning = deact.staleRouteWarning;
          }
          pendingOwnedRoute = null;
          this.remoteState = "DISABLED";
          this.remoteReadinessStage = "disabled";
          this.emitSnapshot();
          return;
        }
        let endpointGen = cfg.remoteEndpointGeneration ?? 1;
        if (prevOrigin && prevOrigin !== pendingOwnedRoute.publicOrigin) {
          endpointGen = this.connectRepo.bumpRemoteEndpointGeneration();
          this.cachedConfig = null;
        }
        const descriptor = signRemoteEndpointDescriptor({
          hostId: id.hostId,
          hostDisplayName: cfg.displayName,
          providerId: "tailscale-funnel",
          publicOrigin: pendingOwnedRoute.publicOrigin,
          mountPath: pendingOwnedRoute.mountPath,
          endpointGeneration: endpointGen,
          certificatePem: id.certificatePem,
          privateKeyPem: id.privateKeyPem,
          hostFingerprintSha256: id.fingerprintSha256
        });
        this.activeOwnedRoute = pendingOwnedRoute;
        this.activeRemoteDescriptor = descriptor;
        this.staleRouteWarning = null;
        this.remoteReadinessStage = "application_endpoint_verified";
        this.remoteLastProbeFailureKind = "none";
        this.remoteState = "READY";
        this.remoteLastError = null;
        this.authService.recordSecurityEvent({
          category: "remote_access_enabled",
          outcome: "success",
          detail: `\u0110\xE3 b\u1EADt v\xE0 x\xE1c minh \u1EE9ng d\u1EE5ng Remote HTTPS qua Tailscale Funnel (${activated.publicEndpointUrl}).`
        });
        this.emitSnapshot();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await this.remoteGateway.stop().catch(() => {
        });
        this.syncStreamSweepTimer();
        const routeToCleanup = pendingOwnedRoute ?? this.activeOwnedRoute;
        this.activeOwnedRoute = null;
        this.activeRemoteDescriptor = null;
        if (routeToCleanup) {
          const deact = await this.remoteProvider.deactivateOwnedRoute(routeToCleanup, this.remoteCleanupAbort.signal).catch(() => ({
            ok: false,
            staleRouteWarning: "Gateway c\u1EE5c b\u1ED9 \u0111\xE3 \u0111\xF3ng an to\xE0n sau l\u1ED7i k\xEDch ho\u1EA1t, nh\u01B0ng g\u1EE1 tuy\u1EBFn Tailscale Funnel g\u1EB7p l\u1ED7i."
          }));
          if (deact.ok) {
            this.connectRepo.setOwnedRemoteRoute(null);
            this.staleRouteWarning = null;
          } else {
            this.staleRouteWarning = deact.staleRouteWarning;
          }
        }
        this.remoteState = "ERROR";
        this.remoteReadinessStage = "failed";
        this.remoteLastShutdownReason = "activation_verification_failed";
        this.remoteLastShutdownAt = (/* @__PURE__ */ new Date()).toISOString();
        this.remoteLastError = msg;
        this.recordError("REMOTE_ENABLE_FAILED", msg);
        this.emitSnapshot();
      }
    });
    return this.getSnapshot();
  }
  async disableRemoteAccess() {
    this.cancelPendingRemoteWork();
    await this.enqueueTransition(async () => {
      if (this.shuttingDown) return;
      await this.shutdownRemoteAccessInternal("user_action");
      this.emitSnapshot();
    });
    return this.getSnapshot();
  }
  evaluatePreExposureSecurityGate(userConfirmed) {
    const issues = [];
    if (this.state !== "STANDBY" && this.state !== "ACTIVE") {
      issues.push("Host Server ch\u01B0a \u0111\u01B0\u1EE3c b\u1EADt.");
    }
    if (!this.activeIdentity) {
      issues.push("Ch\u01B0a kh\u1EDFi t\u1EA1o kh\xF3a \u0111\u1ECBnh danh m\u1EADt m\xE3 ECDSA P-256 c\u1EE7a Host.");
    }
    if (this.secrets.getStorageBackend() === "unavailable") {
      issues.push("H\u1EC7 th\u1ED1ng m\xE3 h\xF3a b\u1EA3o m\u1EADt OS safeStorage kh\xF4ng kh\u1EA3 d\u1EE5ng.");
    }
    if (!userConfirmed) {
      issues.push(
        "C\u1EA7n ng\u01B0\u1EDDi d\xF9ng x\xE1c nh\u1EADn r\xF5 r\xE0ng tr\u01B0\u1EDBc khi m\u1EDF c\u1ED5ng HTTPS c\xF4ng c\u1ED9ng qua Tailscale Funnel."
      );
    }
    return {
      passed: issues.length === 0,
      issues
    };
  }
  syncStreamSweepTimer() {
    if ((this.state === "STANDBY" || this.state === "ACTIVE") && this.budget.hasActiveStreams()) {
      if (!this.remoteSweepTimer) {
        this.remoteSweepTimer = setInterval(() => {
          this.budget.sweepAbandonedStreams(REMOTE_STREAM_MAX_ABANDONED_IDLE_MS);
          if (!this.budget.hasActiveStreams()) {
            this.stopRemoteStreamSweepTimer();
          }
        }, REMOTE_STREAM_IDLE_SWEEP_INTERVAL_MS);
        this.remoteSweepTimer.unref?.();
      }
    } else {
      this.stopRemoteStreamSweepTimer();
    }
  }
  startRemoteStreamSweepTimer() {
    this.syncStreamSweepTimer();
  }
  stopRemoteStreamSweepTimer() {
    if (this.remoteSweepTimer) {
      clearInterval(this.remoteSweepTimer);
      this.remoteSweepTimer = null;
    }
  }
  async reconcileStaleRemoteRouteIfNeeded() {
    if (this.reconciledStaleStartup) {
      return;
    }
    this.reconciledStaleStartup = true;
    const persisted = this.connectRepo.getOwnedRemoteRoute();
    if (!persisted) {
      return;
    }
    const res = await this.remoteProvider.reconcileStaleOwnedRoute(persisted, this.remoteCleanupAbort.signal).catch(() => ({
      ok: false,
      staleRouteWarning: "Kh\xF4ng th\u1EC3 ki\u1EC3m tra tuy\u1EBFn Funnel c\u0169 t\u1EEB phi\xEAn tr\u01B0\u1EDBc."
    }));
    if (res.ok) {
      this.connectRepo.setOwnedRemoteRoute(null);
      this.staleRouteWarning = null;
      this.remoteLastShutdownReason = "stale_route_cleanup";
      this.remoteLastShutdownAt = (/* @__PURE__ */ new Date()).toISOString();
    } else {
      this.staleRouteWarning = res.staleRouteWarning;
    }
  }
  async shutdownRemoteAccessInternal(reason = "user_action") {
    const owned = this.activeOwnedRoute ?? this.connectRepo.getOwnedRemoteRoute();
    const wasActive = this.remoteState !== "DISABLED" || this.remoteGateway.isRunning() || owned !== null;
    if (!wasActive) {
      return;
    }
    this.remoteState = "STOPPING";
    this.budget.abortAllRemoteStreams(`Remote Access disabled (${reason})`);
    this.syncStreamSweepTimer();
    await this.remoteGateway.stop().catch(() => {
    });
    this.activeOwnedRoute = null;
    this.activeRemoteDescriptor = null;
    if (owned) {
      const deact = await this.remoteProvider.deactivateOwnedRoute(owned, this.remoteCleanupAbort.signal).catch(() => ({
        ok: false,
        staleRouteWarning: "Gateway c\u1EE5c b\u1ED9 \u0111\xE3 \u0111\xF3ng an to\xE0n, nh\u01B0ng g\u1EE1 c\u1EA5u h\xECnh Tailscale Funnel g\u1EB7p l\u1ED7i."
      }));
      if (deact.ok) {
        this.connectRepo.setOwnedRemoteRoute(null);
        this.staleRouteWarning = null;
      } else {
        this.staleRouteWarning = deact.staleRouteWarning;
      }
    }
    this.remoteState = "DISABLED";
    this.remoteReadinessStage = "disabled";
    this.remoteLastError = null;
    this.remoteLastProbeFailureKind = "none";
    this.remoteLastShutdownReason = reason;
    this.remoteLastShutdownAt = (/* @__PURE__ */ new Date()).toISOString();
    this.authService.recordSecurityEvent({
      category: "remote_access_disabled",
      outcome: "success",
      detail: `[reason=${reason}] \u0110\xE3 t\u1EAFt Remote HTTPS v\xE0 \u0111\xF3ng c\u1ED5ng Loopback Remote Gateway (LAN Direct gi\u1EEF nguy\xEAn).`
    });
  }
  async rotateIdentity() {
    const wasRunning = this.state === "STANDBY" || this.state === "ACTIVE";
    if (wasRunning) {
      await this.stop("identity_rotation");
    }
    const cfg = this.connectRepo.getHostConfig();
    this.activeIdentity = await this.identityService.rotateIdentity(cfg.displayName);
    this.authService.recordSecurityEvent({
      category: "identity_rotated",
      outcome: "success",
      detail: `\u0110\xE3 t\xE1i t\u1EA1o ch\u1EE9ng ch\u1EC9 danh t\xEDnh TLS c\u1EE7a Host (${this.activeIdentity.shortFingerprint}).`
    });
    if (wasRunning) {
      await this.start();
    } else {
      this.emitSnapshot();
    }
    return this.getSnapshot();
  }
  async enqueueTransition(work) {
    const next = this.transitionQueue.then(work, work);
    this.transitionQueue = next.catch(() => {
    });
    await next;
  }
  async cleanupAfterFailure() {
    await this.shutdownRemoteAccessInternal("startup_failure").catch(() => {
    });
    this.budget.markHostStopped();
    this.authService.clearVolatileState();
    await this.discovery.stopAdvertising().catch(() => {
    });
    await this.transport.stop().catch(() => {
    });
    this.clearCaches();
  }
  syncStandbyOrActiveState() {
    if (this.state !== "STANDBY" && this.state !== "ACTIVE") {
      return;
    }
    const nextState = this.budget.hasActiveStreams() ? "ACTIVE" : "STANDBY";
    if (nextState !== this.state) {
      this.state = nextState;
      this.powerManager.setHostState(nextState);
      this.emitSnapshot();
    }
  }
  emitSnapshot() {
    if (this.stateListeners.size === 0) {
      return;
    }
    const snap = this.getSnapshot();
    for (const listener of this.stateListeners) {
      listener(snap);
    }
  }
  recordError(code, message) {
    this.recentErrors.push({
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      code,
      message
    });
    if (this.recentErrors.length > MAX_RECENT_HOST_ERRORS) {
      this.recentErrors.splice(0, this.recentErrors.length - MAX_RECENT_HOST_ERRORS);
    }
  }
  clearArtworkCache() {
    this.artworkCache.clear();
    this.inflightArtwork.clear();
    this.artworkCacheTotalBytes = 0;
    this.budget.updateCacheSizes(
      this.libraryViewCache ? 1 : 0,
      0,
      this.lyricsCache.size
    );
  }
  clearLyricsCache() {
    this.lyricsCache.clear();
    this.lyricsCacheTotalBytes = 0;
    this.budget.updateCacheSizes(
      this.libraryViewCache ? 1 : 0,
      this.artworkCache.size,
      0
    );
  }
  clearCaches() {
    this.flacPlanHints.clear();
    this.libraryViewCache = null;
    this.cachedSharedSources = null;
    this.cachedDevicesRaw = null;
    this.cachedNetworkAvailable = null;
    this.clearArtworkCache();
    this.clearLyricsCache();
  }
  getOrBuildLibraryView() {
    const now = Date.now();
    if (this.libraryViewCache) {
      if (now - this.libraryViewCache.lastTokenCheckedAtMs < LIBRARY_STATE_TOKEN_RECHECK_MS) {
        return this.libraryViewCache;
      }
      const currentToken = this.connectRepo.getLibraryStateToken();
      if (currentToken === this.libraryViewCache.stateToken) {
        this.libraryViewCache.lastTokenCheckedAtMs = now;
        return this.libraryViewCache;
      }
    }
    const cfg = this.getConfigFast();
    const stateToken = this.connectRepo.getLibraryStateToken();
    const hostId = this.activeIdentity?.hostId ?? "00000000-0000-4000-8000-000000000000";
    const allTracks = this.trackRepo.findAll();
    const artworkMap = this.artworkService.getAllRowsMap();
    const lyricsRows = this.trackRepo.getDatabase().prepare(
      "SELECT track_id FROM track_lyrics WHERE COALESCE(custom_content, embedded_content, '') <> ''"
    ).all();
    const lyricsIds = new Set(lyricsRows.map((r) => r.track_id));
    const built = this.connectRepo.buildRemoteLibraryView(
      hostId,
      cfg.displayName,
      allTracks,
      artworkMap,
      lyricsIds
    );
    this.libraryViewCache = {
      generatedAtMs: now,
      lastTokenCheckedAtMs: now,
      stateToken,
      ...built
    };
    this.budget.updateCacheSizes(1, this.artworkCache.size, this.lyricsCache.size);
    return this.libraryViewCache;
  }
  async runHttpWork(res, work) {
    if (this.shuttingDown) {
      sendJson(res, 503, { code: "HOST_STOPPING", message: "Host is shutting down." });
      return;
    }
    await this.httpWork.run(work);
  }
  async handleHttpRequest(req, res) {
    if (this.state === "STOPPING" || this.state === "STOPPED") {
      sendJson(res, 503, { code: "HOST_STOPPING", message: "Host is shutting down." });
      return;
    }
    const rawUrl = req.url || "/";
    let url;
    try {
      url = new URL(rawUrl, "https://doremi.local");
    } catch {
      sendJson(res, 400, { code: "INVALID_URL", message: "Malformed request URL." });
      return;
    }
    const pathname = url.pathname;
    if (!pathname.startsWith(CONNECT_API_PREFIX)) {
      sendJson(res, 404, { code: "NOT_FOUND", message: "Unknown endpoint." });
      return;
    }
    const subPath = pathname.slice(CONNECT_API_PREFIX.length) || "/";
    const remoteIp = normalizeIpAddress(req.socket.remoteAddress) || "unknown";
    const isStreamSubPath = (req.method === "GET" || req.method === "HEAD") && subPath.startsWith("/stream/");
    if (isStreamSubPath) {
      req.setTimeout(0);
    } else {
      req.setTimeout(15e3, () => {
        if (!res.headersSent && !res.writableEnded) {
          sendJson(res, 408, { code: "REQUEST_TIMEOUT", message: "Request timed out." });
        }
        req.destroy();
      });
    }
    if (req.method === "GET" && subPath === "/capabilities") {
      const capSlot = this.budget.tryEnterHttpRequest(`pub:${remoteIp}`, "default");
      if (!capSlot.ok) {
        sendJson(res, 429, { code: "RATE_LIMITED", message: capSlot.reason });
        return;
      }
      try {
        const cfg = this.connectRepo.getHostConfig();
        const id = this.activeIdentity;
        if (!id) {
          sendJson(res, 503, { code: "IDENTITY_NOT_READY", message: "Host identity unavailable." });
          return;
        }
        const dto = {
          apiVersion: CONNECT_API_VERSION,
          minSupportedApiVersion: CONNECT_MIN_SUPPORTED_API_VERSION,
          appName: "DoReMi",
          appVersion: this.appVersion,
          hostId: id.hostId,
          hostDisplayName: cfg.displayName,
          hostFingerprintSha256: id.fingerprintSha256,
          shortFingerprint: id.shortFingerprint,
          supportedTransports: ["lan-direct"],
          authRequired: true,
          enrollmentOpen: this.authService.hasOpenEnrollment(),
          directStreamOnly: true
        };
        sendJson(res, 200, dto);
      } finally {
        capSlot.release();
      }
      return;
    }
    if (req.method === "POST" && subPath === "/enrollment/requests") {
      const slot = this.budget.tryEnterHttpRequest();
      if (!slot.ok) {
        sendJson(res, 429, { code: "RATE_LIMITED", message: slot.reason });
        return;
      }
      try {
        const body = await readBoundedJsonBody(req);
        const result = this.authService.submitEnrollmentRequest({
          inviteCode: typeof body.inviteCode === "string" ? body.inviteCode : "",
          deviceName: body.deviceName,
          platform: body.platform,
          clientNonce: body.clientNonce,
          remoteAddress: remoteIp
        });
        if (result.ok && result.status === "approved") {
          this.cachedDevicesRaw = null;
        }
        this.emitSnapshot();
        if (!result.ok) {
          sendJson(res, result.httpStatus, { code: result.code, message: result.message });
          return;
        }
        sendJson(res, result.status === "approved" ? 200 : 202, {
          status: result.status,
          requestId: result.requestId,
          pollToken: result.pollToken,
          ...result.deviceId ? { deviceId: result.deviceId, deviceToken: result.deviceToken } : {}
        });
      } catch (err) {
        const code = err instanceof Error && err.message === "PAYLOAD_TOO_LARGE" ? 413 : 400;
        sendJson(res, code, { code: "INVALID_BODY", message: "Invalid enrollment request body." });
      } finally {
        slot.release();
      }
      return;
    }
    if (req.method === "GET" && subPath.startsWith("/enrollment/requests/")) {
      const pollSlot = this.budget.tryEnterHttpRequest(`pub:${remoteIp}`, "default");
      if (!pollSlot.ok) {
        sendJson(res, 429, { code: "RATE_LIMITED", message: pollSlot.reason });
        return;
      }
      try {
        const requestId = subPath.slice("/enrollment/requests/".length);
        if (!isValidTrackUuid(requestId)) {
          sendJson(res, 400, { code: "INVALID_REQUEST_ID", message: "Invalid enrollment request ID." });
          return;
        }
        const pollToken = url.searchParams.get("pollToken") ?? "";
        const result = this.authService.pollEnrollmentRequest(requestId, pollToken, remoteIp);
        if (!result.ok) {
          sendJson(res, result.httpStatus, { code: result.code, message: result.message });
          return;
        }
        if (result.status === "approved") {
          this.cachedDevicesRaw = null;
          this.emitSnapshot();
        }
        sendJson(res, 200, result);
      } finally {
        pollSlot.release();
      }
      return;
    }
    const auth = this.authService.verifyBearerToken(req.headers.authorization, remoteIp);
    if (!auth.ok) {
      sendJson(res, auth.httpStatus, { code: auth.code, message: auth.message });
      return;
    }
    const device = auth.device;
    const isArtworkRequest = req.method === "GET" && subPath.startsWith("/library/tracks/") && subPath.endsWith("/artwork");
    const warmup = req.headers["x-doremi-stream-intent"] === "warmup";
    if (warmup && (req.method !== "GET" || !/^\/(?:stream|library\/tracks)\/[^/]+$/.test(subPath))) {
      sendJson(res, 400, { code: "INVALID_STREAM_INTENT", message: "Invalid warmup route." });
      return;
    }
    const reqSlot = this.budget.tryEnterHttpRequest(
      device.deviceId,
      isArtworkRequest ? "artwork" : "default",
      warmup
    );
    if (!reqSlot.ok) {
      sendJson(res, 429, { code: "CONCURRENCY_LIMIT", message: reqSlot.reason });
      return;
    }
    this.budget.markDeviceSeen(device.deviceId);
    const abortWarmup = () => {
      res.destroy();
    };
    reqSlot.signal?.addEventListener("abort", abortWarmup, { once: true });
    try {
      if (req.method === "POST" && subPath === "/auth/disconnect") {
        this.budget.markDeviceDisconnected(device.deviceId);
        this.powerManager.notifyDeviceTerminated(device.deviceId);
        this.emitSnapshot();
        sendJson(res, 200, { disconnected: true });
        return;
      }
      if (req.method === "POST" && subPath === "/auth/rotate-token") {
        if (this.rotatingDevices.has(device.deviceId)) {
          sendJson(res, 409, {
            code: "ROTATION_IN_PROGRESS",
            message: "Credential rotation is already in progress for this device."
          });
          return;
        }
        this.rotatingDevices.add(device.deviceId);
        try {
          const rotated = this.authService.rotateDeviceToken(device.deviceId);
          if (!rotated) {
            sendJson(res, 403, {
              code: "ACCESS_REVOKED",
              message: "Cannot rotate credential for revoked or unknown device."
            });
            return;
          }
          this.emitSnapshot();
          sendJson(res, 200, rotated);
        } finally {
          this.rotatingDevices.delete(device.deviceId);
        }
        return;
      }
      if (req.method === "POST" && subPath === "/remote/provision") {
        const latestDev = this.connectRepo.findDeviceById(device.deviceId);
        if (!latestDev || latestDev.authState !== "authorized") {
          sendJson(res, 403, { code: "ACCESS_REVOKED", message: "Device is revoked." });
          return;
        }
        const remoteEnabled = Boolean(latestDev.remoteAccessEnabled);
        let remoteCred = null;
        if (remoteEnabled) {
          const issued = this.authService.issueOrRotateRemoteToken(device.deviceId, {
            allowInterruptedRecoveryGrace: true
          });
          remoteCred = issued?.remoteToken ?? null;
        }
        const bundle = {
          hostId: this.activeIdentity?.hostId ?? "",
          deviceId: device.deviceId,
          remoteAccessEnabled: remoteEnabled,
          descriptor: this.activeRemoteDescriptor,
          remoteCredential: remoteCred,
          issuedAt: (/* @__PURE__ */ new Date()).toISOString()
        };
        sendJson(res, 200, bundle);
        return;
      }
      await this.serveSharedProtectedContent(req, res, url, subPath, device, "lan-direct", reqSlot.signal);
    } finally {
      reqSlot.signal?.removeEventListener("abort", abortWarmup);
      reqSlot.release();
    }
  }
  async handleRemoteGatewayRequest(ctx) {
    const { req, res, subPath, url } = ctx;
    const hostRunning = this.state === "STANDBY" || this.state === "ACTIVE";
    if (hostRunning && (this.remoteState === "READY" || this.remoteState === "STARTING_GATEWAY" || this.remoteState === "VERIFYING_ENDPOINT") && this.activeIdentity && req.method === "GET" && subPath === "/capabilities") {
      const id2 = this.activeIdentity;
      const capSlot = this.budget.tryEnterHttpRequest("__remote_public__", "default");
      if (!capSlot.ok) {
        sendJson(res, 429, { code: "RATE_LIMITED", message: capSlot.reason });
        return;
      }
      try {
        const dto = {
          apiVersion: CONNECT_API_VERSION,
          minSupportedApiVersion: CONNECT_MIN_SUPPORTED_API_VERSION,
          appName: "DoReMi",
          appVersion: this.appVersion,
          hostId: id2.hostId,
          hostDisplayName: "DoReMi Host",
          hostFingerprintSha256: id2.fingerprintSha256,
          shortFingerprint: id2.shortFingerprint,
          supportedTransports: ["remote-https"],
          authRequired: true,
          enrollmentOpen: false,
          directStreamOnly: true
        };
        sendJson(res, 200, dto);
      } finally {
        capSlot.release();
      }
      return;
    }
    if (!hostRunning || this.remoteState !== "READY" || !this.activeIdentity || !this.activeRemoteDescriptor) {
      sendJson(res, 503, {
        code: "REMOTE_ACCESS_UNAVAILABLE",
        message: "Remote Access is disabled or unavailable on this Host."
      });
      return;
    }
    const id = this.activeIdentity;
    const desc = this.activeRemoteDescriptor;
    if (req.method === "POST" && subPath === "/remote/verify-host") {
      const chalSlot = this.budget.tryEnterHttpRequest("__remote_challenge__", "default");
      if (!chalSlot.ok) {
        sendJson(res, 429, { code: "RATE_LIMITED", message: chalSlot.reason });
        return;
      }
      try {
        const body = await readBoundedJsonBody(req);
        const clientNonce = body.clientNonce;
        const expectedHostId = typeof body.expectedHostId === "string" ? body.expectedHostId.trim().toLowerCase() : "";
        if (!isValidRemoteChallengeNonce(clientNonce)) {
          sendJson(res, 400, { code: "INVALID_NONCE", message: "Invalid challenge nonce." });
          return;
        }
        if (expectedHostId && expectedHostId !== id.hostId.toLowerCase()) {
          sendJson(res, 403, {
            code: "HOST_IDENTITY_MISMATCH",
            message: "Requested Host ID does not match this Host."
          });
          return;
        }
        const proof = signRemoteHostIdentityProof({
          hostId: id.hostId,
          publicOrigin: desc.publicOrigin,
          apiBasePath: desc.apiBasePath,
          endpointGeneration: desc.endpointGeneration,
          clientNonce,
          certificatePem: id.certificatePem,
          privateKeyPem: id.privateKeyPem
        });
        sendJson(res, 200, proof);
      } catch (err) {
        const status = err instanceof Error && err.message === "PAYLOAD_TOO_LARGE" ? 413 : 400;
        sendJson(res, status, { code: "INVALID_CHALLENGE", message: "Malformed challenge body." });
      } finally {
        chalSlot.release();
      }
      return;
    }
    const auth = this.authService.verifyRemoteBearerToken(
      req.headers.authorization,
      "remote-gateway"
    );
    if (!auth.ok) {
      sendJson(res, auth.httpStatus, { code: auth.code, message: auth.message });
      return;
    }
    const device = auth.device;
    const isArtworkRequest = req.method === "GET" && subPath.startsWith("/library/tracks/") && subPath.endsWith("/artwork");
    const warmup = req.headers["x-doremi-stream-intent"] === "warmup";
    if (warmup && (req.method !== "GET" || !/^\/(?:stream|library\/tracks)\/[^/]+$/.test(subPath))) {
      sendJson(res, 400, { code: "INVALID_STREAM_INTENT", message: "Invalid warmup route." });
      return;
    }
    const reqSlot = this.budget.tryEnterHttpRequest(
      device.deviceId,
      isArtworkRequest ? "artwork" : "default",
      warmup
    );
    if (!reqSlot.ok) {
      sendJson(res, 429, { code: "CONCURRENCY_LIMIT", message: reqSlot.reason });
      return;
    }
    this.budget.markDeviceSeen(device.deviceId);
    const abortWarmup = () => {
      res.destroy();
    };
    reqSlot.signal?.addEventListener("abort", abortWarmup, { once: true });
    try {
      if (req.method === "POST" && subPath === "/auth/rotate-remote-token") {
        if (this.rotatingDevices.has(`rem:${device.deviceId}`)) {
          sendJson(res, 409, {
            code: "ROTATION_IN_PROGRESS",
            message: "Remote credential rotation is already in progress."
          });
          return;
        }
        this.rotatingDevices.add(`rem:${device.deviceId}`);
        try {
          const rotated = this.authService.issueOrRotateRemoteToken(device.deviceId);
          if (!rotated) {
            sendJson(res, 403, {
              code: "REMOTE_ACCESS_NOT_GRANTED",
              message: "Remote Access is not permitted for this device."
            });
            return;
          }
          this.emitSnapshot();
          sendJson(res, 200, rotated);
        } finally {
          this.rotatingDevices.delete(`rem:${device.deviceId}`);
        }
        return;
      }
      await this.serveSharedProtectedContent(req, res, url, subPath, device, "remote-https", reqSlot.signal);
    } finally {
      reqSlot.signal?.removeEventListener("abort", abortWarmup);
      reqSlot.release();
    }
  }
  async serveSharedProtectedContent(req, res, url, subPath, device, transport, warmupSignal) {
    if (req.method === "POST" && subPath === "/auth/disconnect") {
      if (transport === "remote-https") {
        this.budget.abortRemoteStreamsForDevice(device.deviceId, "Remote client disconnected");
        this.powerManager.notifyStreamActivityChanged();
      } else {
        this.budget.markDeviceDisconnected(device.deviceId);
        this.powerManager.notifyDeviceTerminated(device.deviceId);
      }
      this.emitSnapshot();
      sendJson(res, 200, { disconnected: true });
      return;
    }
    if (req.method === "POST" && subPath === "/playback/session") {
      try {
        const body = await readBoundedJsonBody(req);
        const sessionToken = typeof body.sessionToken === "string" ? body.sessionToken.trim().slice(0, 64) : "";
        const rawState = body.state;
        if (!sessionToken || rawState !== "playing" && rawState !== "paused" && rawState !== "stopped") {
          sendJson(res, 400, { code: "INVALID_SESSION_SIGNAL", message: "Invalid playback session payload." });
          return;
        }
        const accepted = this.powerManager.recordAuthenticatedPlaybackSignal({
          deviceId: device.deviceId,
          sessionToken,
          state: rawState
        });
        sendJson(res, accepted ? 200 : 409, { accepted });
      } catch {
        sendJson(res, 400, { code: "INVALID_BODY", message: "Malformed playback session body." });
      }
      return;
    }
    if (req.method === "GET" && subPath === "/library/summary") {
      const view = this.getOrBuildLibraryView();
      sendJson(res, 200, view.summary);
      return;
    }
    if (req.method === "GET" && subPath === "/library/tracks") {
      const view = this.getOrBuildLibraryView();
      const q = normalizeVietnameseText((url.searchParams.get("q") ?? "").slice(0, 120));
      const albumKey = (url.searchParams.get("albumKey") ?? "").trim();
      const artist = (url.searchParams.get("artist") ?? "").trim().normalize("NFC").toLowerCase();
      const sort = url.searchParams.get("sort");
      let filtered = view.tracks;
      if (albumKey) {
        filtered = filtered.filter((t) => view.albumByTrackId.get(t.trackId) === albumKey);
      }
      if (artist) {
        filtered = filtered.filter((t) => t.artist.normalize("NFC").toLowerCase() === artist);
      }
      if (q) {
        filtered = searchLibraryTracks(filtered, q, (t) => ({
          id: t.trackId,
          title: t.title,
          artist: t.artist,
          album: t.album,
          extra: `${t.codec ?? ""} ${t.container ?? ""} ${t.genre ?? ""} ${t.year ?? ""} ${t.bitDepth ? `${t.bitDepth}-bit` : ""}`
        }));
      }
      if (sort === "title" || sort === "artist" || sort === "album" || sort === "track_number" || albumKey) {
        const direction = url.searchParams.get("desc") === "1" ? -1 : 1;
        filtered = [...filtered].sort((a, b) => {
          const cmp = sort === "title" ? naturalCompare(a.title, b.title) : sort === "artist" ? naturalCompare(a.artist, b.artist) : sort === "album" ? naturalCompare(a.album ?? "", b.album ?? "") || compareAlbumTracksCanonical(a, b) : compareAlbumTracksCanonical(a, b);
          return direction * cmp || naturalCompare(a.trackId, b.trackId);
        });
      }
      const page = paginateItems(filtered, url.searchParams.get("offset"), url.searchParams.get("limit"));
      for (const [index, dto] of page.items.entries()) {
        if (res.destroyed) return;
        if (dto.codec?.toLowerCase() === "flac" || dto.container?.toLowerCase() === "flac") {
          page.items[index] = await this.withLiveTrackMetadata(dto, void 0, { catalogBrowse: true });
        }
      }
      if (!res.destroyed) sendJson(res, 200, { ...page, catalogRevision: view.summary.updatedAt });
      return;
    }
    if (req.method === "GET" && subPath === "/library/albums") {
      const view = this.getOrBuildLibraryView();
      const q = normalizeVietnameseText((url.searchParams.get("q") ?? "").slice(0, 120));
      const filtered = q ? view.albums.filter(
        (a) => [a.title, a.artist, a.edition].some((text) => matchesNormalizedVietnameseQuery(text, q))
      ) : view.albums;
      sendJson(
        res,
        200,
        { ...paginateItems(filtered, url.searchParams.get("offset"), url.searchParams.get("limit")), catalogRevision: view.summary.updatedAt }
      );
      return;
    }
    if (req.method === "GET" && subPath === "/library/artists") {
      const view = this.getOrBuildLibraryView();
      const q = normalizeVietnameseText((url.searchParams.get("q") ?? "").slice(0, 120));
      const filtered = q ? view.artists.filter((a) => matchesNormalizedVietnameseQuery(a.name, q)) : view.artists;
      sendJson(
        res,
        200,
        { ...paginateItems(filtered, url.searchParams.get("offset"), url.searchParams.get("limit")), catalogRevision: view.summary.updatedAt }
      );
      return;
    }
    if (req.method === "GET" && subPath.startsWith("/library/tracks/")) {
      const rest = subPath.slice("/library/tracks/".length);
      const parts = rest.split("/");
      const trackId = parts[0] ?? "";
      if (!isValidTrackUuid(trackId)) {
        sendJson(res, 400, { code: "INVALID_TRACK_ID", message: "Invalid track UUID." });
        return;
      }
      const view = this.getOrBuildLibraryView();
      const dto = view.tracks.find((t) => t.trackId === trackId.toLowerCase());
      if (!dto) {
        sendJson(res, 404, { code: "TRACK_NOT_FOUND", message: "Track is not in shared library." });
        return;
      }
      if (parts.length === 1) {
        const metadata = await this.withLiveTrackMetadata(dto, warmupSignal);
        if (!res.destroyed && !warmupSignal?.aborted) sendJson(res, 200, metadata);
        return;
      }
      if (parts.length === 2 && parts[1] === "artwork") {
        const size = url.searchParams.get("size") === "thumb" ? "thumb" : "full";
        await this.handleArtworkRequest(res, dto.trackId, size);
        return;
      }
      if (parts.length === 2 && parts[1] === "lyrics") {
        const cachedLyr = this.lyricsCache.get(dto.trackId);
        if (cachedLyr) {
          let sidecarValid = true;
          if (cachedLyr.sidecarPath) {
            const check = await this.fsGuard.resolveAuthorizedSideFile(
              dto.trackId,
              cachedLyr.sidecarPath
            );
            if (!check.ok) {
              this.lyricsCache.delete(dto.trackId);
              sendJson(res, 403, { code: check.code, message: check.message });
              return;
            }
            await check.handle.close().catch(() => {
            });
            if (Math.round(check.mtimeMs) !== cachedLyr.sidecarMtimeMs) {
              sidecarValid = false;
              this.lyricsCache.delete(dto.trackId);
            }
          }
          if (sidecarValid) {
            this.lyricsCache.delete(dto.trackId);
            this.lyricsCache.set(dto.trackId, cachedLyr);
            sendJson(res, 200, cachedLyr.payload);
            return;
          }
        }
        const lyrics = await this.lyricsService.resolveTrackLyrics(dto.trackId);
        let sidecarMtimeMs = null;
        if (lyrics.source === "sidecar" && lyrics.sidecarPath) {
          const check = await this.fsGuard.resolveAuthorizedSideFile(
            dto.trackId,
            lyrics.sidecarPath
          );
          if (!check.ok) {
            sendJson(res, 403, { code: check.code, message: check.message });
            return;
          }
          sidecarMtimeMs = Math.round(check.mtimeMs);
          await check.handle.close().catch(() => {
          });
        }
        const cleanPayload = { ...lyrics, sidecarPath: null };
        this.insertBoundedLyricsCache(dto.trackId, {
          payload: cleanPayload,
          byteSize: Buffer.byteLength(cleanPayload.rawContent || "", "utf8") + 256,
          sidecarPath: lyrics.source === "sidecar" ? lyrics.sidecarPath : null,
          sidecarMtimeMs
        });
        sendJson(res, 200, cleanPayload);
        return;
      }
    }
    if ((req.method === "GET" || req.method === "HEAD") && subPath.startsWith("/stream/")) {
      const trackId = subPath.slice("/stream/".length);
      await this.streamingService.handleStreamRequest({
        req,
        res,
        trackId,
        deviceId: device.deviceId,
        deviceName: device.displayName,
        transport,
        isStillAuthorized: () => {
          if (this.state !== "STANDBY" && this.state !== "ACTIVE") return false;
          const latest = this.connectRepo.findDeviceById(device.deviceId);
          return latest?.authState === "authorized" && (transport !== "remote-https" || latest.remoteAccessEnabled);
        }
      });
      return;
    }
    sendJson(res, 404, { code: "NOT_FOUND", message: "Endpoint not found." });
  }
  async withLiveTrackMetadata(dto, warmupSignal, options) {
    const codec = dto.codec?.toLowerCase();
    const flac = codec === "flac" || dto.container?.toLowerCase() === "flac";
    if (!flac && codec !== "alac") return dto;
    const resolved = await this.fsGuard.resolveAuthorizedAudioFile(dto.trackId);
    if (!resolved.ok) return dto;
    const { handle, size, mtimeMs, realPath } = resolved;
    const sourceRevision = `${size}:${Math.round(mtimeMs)}`;
    const live = { ...dto, fileSizeBytes: size, sourceRevision };
    const inspectionKey = ["host-flac", dto.trackId, sourceRevision, realPath, mtimeMs, "hint"].join("::");
    let catalogSlot = false;
    try {
      if (warmupSignal || !realPath.toLowerCase().endsWith(".flac")) return live;
      const cached = this.flacPlanHints.get(inspectionKey);
      if (cached) return { ...live, flacPlanHint: cached };
      if (options?.catalogBrowse) {
        if (this.activeCatalogFlacInspections >= MAX_CATALOG_FLAC_INSPECTIONS) return live;
        this.activeCatalogFlacInspections += 1;
        catalogSlot = true;
      }
      const plan = await inspectFlacPlanHintFromSource({
        fileSize: size,
        readAt: async (offset, length) => {
          const buffer = Buffer.allocUnsafe(length);
          let total = 0;
          while (total < length) {
            const { bytesRead } = await readAudioDescriptor(handle.fd, buffer, total, length - total, offset + total);
            if (!bytesRead) break;
            total += bytesRead;
          }
          return buffer.subarray(0, total);
        }
      });
      const current = await statAudioDescriptor(handle.fd);
      if (size !== current.size || mtimeMs !== current.mtimeMs) return dto;
      const flacPlanHint = plan.normalized ? {
        sourceRevision,
        normalized: true,
        diskAudioOffset: plan.diskAudioOffset,
        virtualFileSize: plan.virtualFileSize,
        strippedId3Header: plan.strippedId3Header,
        strippedPictureBlocks: plan.strippedPictureBlocks
      } : plan.verified ? { sourceRevision, normalized: false } : void 0;
      if (flacPlanHint) {
        if (this.flacPlanHints.size >= MAX_CACHED_FLAC_HINTS) {
          const oldest = this.flacPlanHints.keys().next().value;
          if (oldest !== void 0) this.flacPlanHints.delete(oldest);
        }
        this.flacPlanHints.set(inspectionKey, flacPlanHint);
        return { ...live, flacPlanHint };
      }
    } catch {
    } finally {
      await handle.close().catch(() => {
      });
      if (catalogSlot) this.activeCatalogFlacInspections -= 1;
    }
    return live;
  }
  async handleArtworkRequest(res, trackId, size) {
    const cacheKey = `${trackId}:${size}`;
    const cached = this.artworkCache.get(cacheKey);
    if (cached) {
      this.artworkCache.delete(cacheKey);
      this.artworkCache.set(cacheKey, cached);
      res.writeHead(200, {
        "Content-Type": cached.mime,
        "Content-Length": String(cached.bytes.length),
        "Cache-Control": "private, max-age=300"
      });
      res.end(cached.bytes);
      return;
    }
    const row = this.artworkService.getAllRowsMap().get(trackId);
    if (row?.folder_source_path && !row.custom_file && !row.embedded_cache_file) {
      const check = await this.fsGuard.resolveAuthorizedSideFile(trackId, row.folder_source_path);
      if (!check.ok) {
        sendJson(res, check.status, { code: check.code, message: check.message });
        return;
      }
      await check.handle.close().catch(() => {
      });
    }
    let loadPromise = this.inflightArtwork.get(cacheKey);
    if (!loadPromise) {
      loadPromise = (async () => {
        const internalResp = await this.artworkService.resolveArtworkHttpResponse(
          new Request(`lossless-media://artwork/${trackId}?size=${size}`)
        );
        if (!internalResp.ok) {
          return null;
        }
        const buf = Buffer.from(await internalResp.arrayBuffer());
        const mime = internalResp.headers.get("content-type") || "image/jpeg";
        const entry = { bytes: buf, mime };
        this.insertBoundedArtworkCache(cacheKey, entry);
        return entry;
      })().finally(() => {
        this.inflightArtwork.delete(cacheKey);
      });
      this.inflightArtwork.set(cacheKey, loadPromise);
    }
    const loaded = await loadPromise;
    if (!loaded) {
      sendJson(res, 404, { code: "ARTWORK_NOT_FOUND", message: "No artwork available." });
      return;
    }
    res.writeHead(200, {
      "Content-Type": loaded.mime,
      "Content-Length": String(loaded.bytes.length),
      "Cache-Control": "private, max-age=300"
    });
    res.end(loaded.bytes);
  }
  insertBoundedArtworkCache(key, entry) {
    if (entry.bytes.length > 4 * 1024 * 1024) {
      return;
    }
    while ((this.artworkCache.size >= MAX_CACHED_ARTWORK_ITEMS || this.artworkCacheTotalBytes + entry.bytes.length > MAX_CACHED_ARTWORK_BYTES) && this.artworkCache.size > 0) {
      const oldestKey = this.artworkCache.keys().next().value;
      if (!oldestKey) break;
      const old = this.artworkCache.get(oldestKey);
      this.artworkCache.delete(oldestKey);
      if (old) {
        this.artworkCacheTotalBytes = Math.max(0, this.artworkCacheTotalBytes - old.bytes.length);
      }
    }
    this.artworkCache.set(key, entry);
    this.artworkCacheTotalBytes += entry.bytes.length;
    this.budget.updateCacheSizes(
      this.libraryViewCache ? 1 : 0,
      this.artworkCache.size,
      this.lyricsCache.size
    );
  }
  insertBoundedLyricsCache(trackId, entry) {
    if (entry.byteSize > 256 * 1024) {
      return;
    }
    const prev = this.lyricsCache.get(trackId);
    if (prev) {
      this.lyricsCacheTotalBytes = Math.max(0, this.lyricsCacheTotalBytes - prev.byteSize);
      this.lyricsCache.delete(trackId);
    }
    while ((this.lyricsCache.size >= MAX_CACHED_LYRICS_ITEMS || this.lyricsCacheTotalBytes + entry.byteSize > MAX_CACHED_LYRICS_BYTES) && this.lyricsCache.size > 0) {
      const oldestKey = this.lyricsCache.keys().next().value;
      if (!oldestKey) break;
      const old = this.lyricsCache.get(oldestKey);
      this.lyricsCache.delete(oldestKey);
      if (old) {
        this.lyricsCacheTotalBytes = Math.max(0, this.lyricsCacheTotalBytes - old.byteSize);
      }
    }
    this.lyricsCache.set(trackId, entry);
    this.lyricsCacheTotalBytes += entry.byteSize;
    this.budget.updateCacheSizes(
      this.libraryViewCache ? 1 : 0,
      this.artworkCache.size,
      this.lyricsCache.size
    );
  }
  /** Helper for validating local path readability safely in tests/diagnostics. */
  async checkSharedSourceHealth(rootPath) {
    try {
      const stat = await import_promises4.default.stat(rootPath);
      return stat.isDirectory();
    } catch {
      return false;
    }
  }
};

// src/main/services/connect/secret-storage.ts
var import_node_crypto8 = __toESM(require("node:crypto"), 1);
var import_node_fs5 = __toESM(require("node:fs"), 1);
var import_promises5 = __toESM(require("node:fs/promises"), 1);
var import_node_path5 = __toESM(require("node:path"), 1);
function tryResolveElectronSafeStorage() {
  if (!process.versions.electron) {
    return null;
  }
  try {
    const electronModule3 = require_electron_stub();
    const storage = electronModule3?.safeStorage;
    if (storage && typeof storage.isEncryptionAvailable === "function") {
      return storage;
    }
  } catch {
  }
  return null;
}
var ConnectSecretStorage = class {
  vaultPath;
  safeStorage;
  fallbackKey;
  allowFileFallback;
  writeChain = Promise.resolve();
  constructor(options) {
    const connectDir = import_node_path5.default.join(options.userDataDir, "connect");
    this.vaultPath = import_node_path5.default.join(connectDir, "secrets.json");
    this.safeStorage = options.safeStorage !== void 0 ? options.safeStorage : tryResolveElectronSafeStorage();
    const isElectronGuiRuntime = Boolean(process.versions.electron) && process.env.ELECTRON_RUN_AS_NODE !== "1";
    this.allowFileFallback = options.allowFileFallback !== void 0 ? options.allowFileFallback : !isElectronGuiRuntime;
    this.fallbackKey = import_node_crypto8.default.createHash("sha256").update(`doremi-connect-vault::${import_node_path5.default.resolve(options.userDataDir)}`).digest();
  }
  getStorageBackend() {
    try {
      if (this.safeStorage && this.safeStorage.isEncryptionAvailable()) {
        return "electron-safe-storage";
      }
    } catch {
    }
    return this.allowFileFallback ? "file-fallback" : "unavailable";
  }
  isOsEncryptionAvailable() {
    try {
      return Boolean(this.safeStorage && this.safeStorage.isEncryptionAvailable());
    } catch {
      return false;
    }
  }
  readVaultSync() {
    try {
      if (!import_node_fs5.default.existsSync(this.vaultPath)) {
        return { version: 1, entries: {} };
      }
      const raw = import_node_fs5.default.readFileSync(this.vaultPath, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === 1 && parsed.entries && typeof parsed.entries === "object") {
        return { version: 1, entries: { ...parsed.entries } };
      }
    } catch {
    }
    return { version: 1, entries: {} };
  }
  async writeVaultAtomic(vault) {
    const dir = import_node_path5.default.dirname(this.vaultPath);
    await import_promises5.default.mkdir(dir, { recursive: true });
    const tmpPath = `${this.vaultPath}.tmp-${process.pid}-${import_node_crypto8.default.randomUUID().slice(0, 8)}`;
    await import_promises5.default.writeFile(tmpPath, JSON.stringify(vault, null, 2), {
      encoding: "utf8",
      mode: 384
    });
    await import_promises5.default.rename(tmpPath, this.vaultPath);
  }
  encryptValue(plaintext) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const backend = this.getStorageBackend();
    if (backend === "electron-safe-storage" && this.safeStorage) {
      const cipherBuf = this.safeStorage.encryptString(plaintext);
      return {
        encoding: "dpapi-safe-storage",
        payload: cipherBuf.toString("base64"),
        updatedAt: now
      };
    }
    if (!this.allowFileFallback) {
      throw new Error(
        "Kh\xF4ng th\u1EC3 l\u01B0u th\xF4ng tin b\u1EA3o m\u1EADt DoReMi Connect v\xEC h\u1EC7 th\u1ED1ng m\xE3 h\xF3a an to\xE0n c\u1EE7a Windows (OS safeStorage) hi\u1EC7n kh\xF4ng kh\u1EA3 d\u1EE5ng."
      );
    }
    const iv = import_node_crypto8.default.randomBytes(12);
    const cipher = import_node_crypto8.default.createCipheriv("aes-256-gcm", this.fallbackKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
      encoding: "file-fallback",
      payload: Buffer.concat([iv, tag, encrypted]).toString("base64"),
      updatedAt: now
    };
  }
  decryptValue(envelope) {
    try {
      const raw = Buffer.from(envelope.payload, "base64");
      if (envelope.encoding === "dpapi-safe-storage") {
        if (!this.safeStorage) {
          return null;
        }
        return this.safeStorage.decryptString(raw);
      }
      if (!this.allowFileFallback) {
        return null;
      }
      if (raw.length < 28) {
        return null;
      }
      const iv = raw.subarray(0, 12);
      const tag = raw.subarray(12, 28);
      const ciphertext = raw.subarray(28);
      const decipher = import_node_crypto8.default.createDecipheriv("aes-256-gcm", this.fallbackKey, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    } catch {
      return null;
    }
  }
  async setSecret(key, plaintext) {
    const next = this.writeChain.catch(() => void 0).then(async () => {
      const vault = this.readVaultSync();
      vault.entries[key] = this.encryptValue(plaintext);
      await this.writeVaultAtomic(vault);
    });
    this.writeChain = next;
    await next;
  }
  getSecret(key) {
    const vault = this.readVaultSync();
    const entry = vault.entries[key];
    if (!entry) {
      return null;
    }
    return this.decryptValue(entry);
  }
  async deleteSecret(key) {
    const next = this.writeChain.catch(() => void 0).then(async () => {
      const vault = this.readVaultSync();
      if (key in vault.entries) {
        delete vault.entries[key];
        await this.writeVaultAtomic(vault);
      }
    });
    this.writeChain = next;
    await next;
  }
};

// qa/experiments/nrc14-tauri/sidecar/connect-sidecar.ts
var PROTOCOL_VERSION = 1;
function emitMessage(msg) {
  process.stdout.write(`${JSON.stringify(msg)}
`);
}
function initConnectDatabase(connectDbPath, libraryDbPath) {
  import_node_fs6.default.mkdirSync(import_node_path6.default.dirname(connectDbPath), { recursive: true });
  const db = new import_better_sqlite3.default(connectDbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("synchronous = NORMAL");
  db.pragma("busy_timeout = 5000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_preferences (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connect_host_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      enabled INTEGER NOT NULL DEFAULT 0,
      auto_start INTEGER NOT NULL DEFAULT 0,
      display_name TEXT NOT NULL DEFAULT 'N\u1ED0T Desktop',
      port INTEGER NOT NULL DEFAULT 48620,
      bind_address TEXT NOT NULL DEFAULT 'auto-private',
      max_active_clients INTEGER NOT NULL DEFAULT 3,
      max_requests_per_device INTEGER NOT NULL DEFAULT 16,
      max_global_requests INTEGER NOT NULL DEFAULT 48,
      remote_provider TEXT NOT NULL DEFAULT 'tailscale-funnel',
      remote_public_port INTEGER NOT NULL DEFAULT 443,
      remote_mount_path TEXT NOT NULL DEFAULT '/doremi-connect',
      remote_endpoint_generation INTEGER NOT NULL DEFAULT 1,
      remote_owned_route_json TEXT,
      remote_user_acknowledged INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS connect_shared_sources (
      id TEXT PRIMARY KEY,
      root_id TEXT NOT NULL UNIQUE,
      enabled INTEGER NOT NULL DEFAULT 1,
      added_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_connect_shared_sources_root
      ON connect_shared_sources(root_id);

    CREATE TABLE IF NOT EXISTS connect_authorized_devices (
      device_id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      platform TEXT NOT NULL,
      auth_state TEXT NOT NULL DEFAULT 'authorized'
        CHECK (auth_state IN ('authorized', 'revoked')),
      token_hash TEXT NOT NULL,
      token_salt TEXT NOT NULL,
      enrolled_at TEXT NOT NULL,
      last_activity_at TEXT,
      last_ip TEXT,
      revoked_at TEXT,
      remote_access_enabled INTEGER NOT NULL DEFAULT 0,
      remote_token_hash TEXT NOT NULL DEFAULT '',
      remote_token_salt TEXT NOT NULL DEFAULT '',
      remote_granted_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_connect_authorized_devices_state
      ON connect_authorized_devices(auth_state);

    CREATE TABLE IF NOT EXISTS connect_remembered_hosts (
      host_id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      last_address TEXT NOT NULL,
      port INTEGER NOT NULL,
      pinned_fingerprint TEXT NOT NULL,
      short_fingerprint TEXT NOT NULL,
      device_id TEXT NOT NULL,
      api_version TEXT NOT NULL DEFAULT '1',
      credential_ref TEXT NOT NULL,
      preferred_transport TEXT NOT NULL DEFAULT 'lan-direct',
      remote_descriptor_json TEXT,
      remote_credential_ref TEXT,
      last_remote_connected_at TEXT,
      last_connected_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  if (libraryDbPath && import_node_fs6.default.existsSync(libraryDbPath)) {
    db.exec(`ATTACH DATABASE ${JSON.stringify(libraryDbPath)} AS lib`);
  } else {
    db.exec(`
      CREATE TEMP TABLE IF NOT EXISTS tracks (
        id TEXT PRIMARY KEY,
        original_path TEXT NOT NULL,
        normalized_path TEXT NOT NULL,
        title TEXT NOT NULL,
        artist TEXT NOT NULL,
        album TEXT,
        album_artist TEXT,
        track_number INTEGER,
        disc_number INTEGER,
        year INTEGER,
        genre TEXT,
        duration_ms INTEGER,
        codec TEXT,
        container TEXT,
        sample_rate_hz INTEGER,
        bit_depth INTEGER,
        channels INTEGER,
        file_size_bytes INTEGER,
        modified_at_ms INTEGER,
        status TEXT NOT NULL,
        added_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        artwork_hash TEXT,
        artwork_ext TEXT,
        artwork_source TEXT
      );
      CREATE TEMP TABLE IF NOT EXISTS library_roots (
        id TEXT PRIMARY KEY,
        original_path TEXT NOT NULL,
        normalized_path TEXT NOT NULL,
        added_at TEXT NOT NULL,
        last_scanned_at TEXT,
        status TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1
      );
      CREATE TEMP TABLE IF NOT EXISTS track_lyrics (
        track_id TEXT PRIMARY KEY,
        custom_content TEXT,
        custom_format TEXT,
        embedded_content TEXT,
        embedded_mtime_ms INTEGER,
        updated_at TEXT NOT NULL DEFAULT ''
      );
    `);
  }
  return db;
}
function mapTauriRowToTrackRecord(row) {
  const available = row.status === "available";
  return {
    id: row.id,
    original_path: row.original_path,
    normalized_path: row.normalized_path,
    title: row.title,
    artist: row.artist,
    album: row.album,
    album_artist: row.album_artist,
    genre: row.genre,
    year: row.year,
    track_number: row.track_number,
    track_total: null,
    disc_number: row.disc_number,
    disc_total: null,
    channels: row.channels,
    duration_ms: row.duration_ms,
    codec: row.codec,
    container: row.container,
    sample_rate_hz: row.sample_rate_hz,
    bit_depth: row.bit_depth,
    bitrate_bps: null,
    file_size_bytes: row.file_size_bytes,
    modified_at_ms: row.modified_at_ms,
    status: row.status,
    availability_state: available ? "available" : "missing",
    availability_reason: available ? null : "File \xE2m thanh g\u1ED1c kh\xF4ng c\xF2n t\u1ED3n t\u1EA1i.",
    added_at: row.added_at,
    updated_at: row.updated_at,
    artwork_url: null,
    artwork_thumb_url: null,
    artwork_source: row.artwork_source ?? "default",
    has_custom_artwork: false
  };
}
function createReadOnlyTrackRepoAdapter(db) {
  return {
    getDatabase: () => db,
    findAll: () => {
      const rows = db.prepare("SELECT * FROM tracks ORDER BY title COLLATE NOCASE ASC").all();
      return rows.map(mapTauriRowToTrackRecord);
    },
    findById: (id) => {
      const row = db.prepare("SELECT * FROM tracks WHERE id = ?").get(id);
      return row ? mapTauriRowToTrackRecord(row) : null;
    }
  };
}
function createReadOnlyArtworkAdapter(db, artworkCacheDir) {
  const extToMime = (ext) => {
    const clean = (ext ?? "").toLowerCase();
    if (clean === "png" || clean === ".png") return "image/png";
    if (clean === "webp" || clean === ".webp") return "image/webp";
    return "image/jpeg";
  };
  return {
    getAllRowsMap: () => {
      const rows = db.prepare(
        "SELECT id, artwork_hash, artwork_ext, artwork_source, updated_at FROM tracks WHERE COALESCE(artwork_hash, '') <> ''"
      ).all();
      const map = /* @__PURE__ */ new Map();
      for (const r of rows) {
        const ext = (r.artwork_ext ?? "jpg").replace(/^\./, "");
        const fileName = `${r.artwork_hash}.${ext}`;
        map.set(r.id, {
          track_id: r.id,
          source_type: r.artwork_source === "folder" ? "folder" : "embedded",
          embedded_cache_file: fileName,
          embedded_mime: extToMime(ext),
          folder_source_path: null,
          custom_file: null,
          custom_mime: null,
          thumb_file: fileName,
          thumb_mime: extToMime(ext),
          artwork_hash: r.artwork_hash,
          updated_at: r.updated_at
        });
      }
      return map;
    },
    resolveArtworkHttpResponse: async (request) => {
      try {
        const parsed = new URL(request.url);
        const trackId = parsed.pathname.replace(/^\/+/, "").split("/")[0]?.toLowerCase() ?? "";
        const row = db.prepare("SELECT artwork_hash, artwork_ext FROM tracks WHERE id = ?").get(trackId);
        if (!row?.artwork_hash) {
          return new Response("Not Found", { status: 404 });
        }
        const ext = (row.artwork_ext ?? "jpg").replace(/^\./, "");
        const artPath = import_node_path6.default.join(artworkCacheDir, `${row.artwork_hash}.${ext}`);
        if (!import_node_fs6.default.existsSync(artPath)) {
          return new Response("Not Found", { status: 404 });
        }
        const buf = await import_node_fs6.default.promises.readFile(artPath);
        return new Response(buf, {
          status: 200,
          headers: {
            "Content-Type": extToMime(ext),
            "Content-Length": String(buf.length)
          }
        });
      } catch {
        return new Response("Internal Error", { status: 500 });
      }
    }
  };
}
function createReadOnlyLyricsAdapter(db) {
  return {
    resolveTrackLyrics: async (trackId) => {
      const cleanId = trackId.trim().toLowerCase();
      const row = db.prepare("SELECT custom_content, custom_format, embedded_content, updated_at FROM track_lyrics WHERE track_id = ?").get(cleanId);
      const trackRow = db.prepare("SELECT original_path FROM tracks WHERE id = ?").get(cleanId);
      if (row?.custom_content && row.custom_content.trim().length > 0) {
        return {
          trackId: cleanId,
          source: "custom",
          format: row.custom_format === "lrc" ? "lrc" : "plain",
          rawText: row.custom_content,
          lines: [],
          hasSyncedTimestamps: /\[\d{1,2}:\d{2}/.test(row.custom_content),
          sidecarPath: null,
          updatedAt: row.updated_at ?? null
        };
      }
      if (trackRow?.original_path) {
        const parsed = import_node_path6.default.parse(trackRow.original_path);
        const lrcPath = import_node_path6.default.join(parsed.dir, `${parsed.name}.lrc`);
        if (import_node_fs6.default.existsSync(lrcPath)) {
          const text = await import_node_fs6.default.promises.readFile(lrcPath, "utf8");
          if (text.trim().length > 0) {
            return {
              trackId: cleanId,
              source: "sidecar-lrc",
              format: "lrc",
              rawText: text,
              lines: [],
              hasSyncedTimestamps: /\[\d{1,2}:\d{2}/.test(text),
              sidecarPath: lrcPath,
              updatedAt: null
            };
          }
        }
      }
      if (row?.embedded_content && row.embedded_content.trim().length > 0) {
        return {
          trackId: cleanId,
          source: "embedded",
          format: /\[\d{1,2}:\d{2}/.test(row.embedded_content) ? "lrc" : "plain",
          rawText: row.embedded_content,
          lines: [],
          hasSyncedTimestamps: /\[\d{1,2}:\d{2}/.test(row.embedded_content),
          sidecarPath: null,
          updatedAt: row.updated_at ?? null
        };
      }
      return {
        trackId: cleanId,
        source: "none",
        format: "plain",
        rawText: "",
        lines: [],
        hasSyncedTimestamps: false,
        sidecarPath: null,
        updatedAt: null
      };
    }
  };
}
function createSidecarPowerAdapter() {
  let nextId = 1;
  const activeIds = /* @__PURE__ */ new Set();
  let onBattery = null;
  const subscribers = /* @__PURE__ */ new Set();
  return {
    adapter: {
      startBlocker: () => {
        nextId += 1;
        activeIds.add(nextId);
        return nextId;
      },
      stopBlocker: (id) => {
        activeIds.delete(id);
      },
      isBlockerStarted: (id) => activeIds.has(id),
      isOnBatteryPower: () => onBattery,
      subscribePowerEvents: (handlers) => {
        subscribers.add(handlers);
        return () => {
          subscribers.delete(handlers);
        };
      }
    },
    emitPowerEvent: (kind) => {
      if (kind === "on-ac") onBattery = false;
      if (kind === "on-battery") onBattery = true;
      for (const sub of subscribers) {
        if (kind === "suspend") sub.onSuspend();
        else if (kind === "resume") sub.onResume();
        else if (kind === "on-ac") sub.onAc();
        else if (kind === "on-battery") sub.onBattery();
      }
    }
  };
}
async function startLoopbackMediaBridge(mediaToken, clientService) {
  const server = import_node_http3.default.createServer(async (req, res) => {
    const token = req.headers["x-not-media-token"];
    if (!mediaToken || token !== mediaToken) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ code: "FORBIDDEN" }));
      return;
    }
    const method = (req.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      res.writeHead(405);
      res.end();
      return;
    }
    const reqUrl = req.url || "/";
    const headers = new Headers();
    if (typeof req.headers.range === "string") {
      headers.set("range", req.headers.range);
    }
    try {
      let webResp;
      if (reqUrl.startsWith("/remote-track/")) {
        const rest = reqUrl.slice("/remote-track/".length);
        const internalUrl = `lossless-media://remote-track/${rest}`;
        webResp = await clientService.resolveRemoteTrackMediaResponse(
          new Request(internalUrl, { method, headers })
        );
      } else if (reqUrl.startsWith("/remote-artwork/")) {
        const rest = reqUrl.slice("/remote-artwork/".length);
        const internalUrl = `lossless-media://remote-artwork/${rest}`;
        webResp = await clientService.resolveRemoteArtworkMediaResponse(
          new Request(internalUrl, { method, headers })
        );
      } else {
        res.writeHead(404);
        res.end();
        return;
      }
      const outHeaders = {};
      webResp.headers.forEach((value, key) => {
        outHeaders[key] = value;
      });
      res.writeHead(webResp.status, outHeaders);
      if (method === "HEAD" || !webResp.body) {
        res.end();
        return;
      }
      const reader = webResp.body.getReader();
      req.on("close", () => {
        void reader.cancel().catch(() => {
        });
      });
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (res.destroyed) break;
        if (!res.write(value)) {
          await new Promise((resolve) => res.once("drain", resolve));
        }
      }
      res.end();
    } catch {
      if (!res.headersSent) {
        res.writeHead(500);
      }
      if (!res.destroyed) {
        res.end();
      }
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", reject);
      resolve();
    });
  });
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  return { server, port };
}
async function main() {
  const userDataDir = process.env.NOT_CONNECT_USER_DATA_DIR || import_node_path6.default.join(process.cwd(), ".tmp-connect-sidecar");
  const libraryDbPath = process.env.NOT_CONNECT_LIBRARY_DB || null;
  const artworkDir = process.env.NOT_CONNECT_ARTWORK_DIR || import_node_path6.default.join(userDataDir, "artwork-cache");
  const mediaToken = process.env.NOT_CONNECT_MEDIA_TOKEN || "";
  const appVersion = process.env.NOT_CONNECT_APP_VERSION || "1.0.0-nrc14-cca";
  const enableMdns = process.env.NOT_CONNECT_ENABLE_MDNS !== "0";
  const connectDbPath = import_node_path6.default.join(userDataDir, "cca-connect.db");
  const db = initConnectDatabase(connectDbPath, libraryDbPath);
  const connectRepo = new ConnectRepository(db);
  const secrets = new ConnectSecretStorage({ userDataDir, allowFileFallback: true });
  const trackRepo = createReadOnlyTrackRepoAdapter(db);
  const artworkService = createReadOnlyArtworkAdapter(db, artworkDir);
  const lyricsService = createReadOnlyLyricsAdapter(db);
  const power = createSidecarPowerAdapter();
  const connectWork = new ConnectWorkBarrier();
  const hostService = new ConnectHostService({
    appVersion,
    userDataDir,
    connectRepo,
    trackRepo,
    artworkService,
    lyricsService,
    secrets,
    enableMdns,
    powerAdapter: power.adapter
  });
  const clientService = new ConnectClientService({
    connectRepo,
    secrets,
    enableMdns
  });
  const mediaBridge = await startLoopbackMediaBridge(mediaToken, clientService);
  hostService.subscribe((snapshot) => {
    emitMessage({ event: "connect:host-state-changed", payload: snapshot });
  });
  clientService.subscribe((snapshot) => {
    emitMessage({ event: "connect:client-state-changed", payload: snapshot });
  });
  const capabilities = [
    "host.lifecycle",
    "client.lifecycle",
    "discovery.mdns",
    "pairing.qr",
    "tls.spki",
    "streaming.range",
    "streaming.alac-wasm",
    "remote.tailscale-funnel",
    "smart-connection",
    "power-policy"
  ];
  const handlers = {
    handshake: () => ({
      protocolVersion: PROTOCOL_VERSION,
      apiVersion: CONNECT_API_VERSION,
      pid: process.pid,
      mediaBridgePort: mediaBridge.port,
      capabilities
    }),
    ping: () => ({ ok: true, pid: process.pid }),
    "library.invalidated": () => {
      hostService.invalidateLibraryCache();
      return { ok: true };
    },
    "power.event": (kind) => {
      if (kind === "suspend" || kind === "resume" || kind === "on-ac" || kind === "on-battery") {
        power.emitPowerEvent(kind);
        if (kind === "suspend") clientService.handleSystemSuspend();
        if (kind === "resume") clientService.handleSystemResume();
      }
      return { ok: true };
    },
    // Host APIs
    "connect.getHostSnapshot": () => hostService.getSnapshot(),
    "connect.startHost": () => hostService.start(),
    "connect.stopHost": () => hostService.stop(),
    "connect.updateHostConfig": (patch) => hostService.updateConfig(patch && typeof patch === "object" ? patch : {}),
    "connect.addSharedSource": (rootId) => hostService.addSharedSource(String(rootId)),
    "connect.removeSharedSource": (rootId) => hostService.removeSharedSource(String(rootId)),
    "connect.createInvitation": (opts) => hostService.createInvitation(opts && typeof opts === "object" ? opts : {}),
    "connect.revokeInvitation": () => hostService.revokeInvitation(),
    "connect.approveEnrollment": (reqId) => hostService.approveEnrollment(String(reqId)),
    "connect.rejectEnrollment": (reqId) => hostService.rejectEnrollment(String(reqId)),
    "connect.renameDevice": (deviceId, name) => hostService.renameDevice(String(deviceId), String(name)),
    "connect.disconnectDevice": (deviceId) => hostService.disconnectDevice(String(deviceId)),
    "connect.revokeDevice": (deviceId) => hostService.revokeDevice(String(deviceId)),
    "connect.removeDevice": (deviceId) => hostService.removeDevice(String(deviceId)),
    "connect.setDeviceRemoteAccess": (deviceId, enabled) => hostService.setDeviceRemoteAccess(String(deviceId), Boolean(enabled)),
    "connect.checkRemoteProvider": () => hostService.checkRemoteProvider(),
    "connect.enableRemoteAccess": (opts) => hostService.enableRemoteAccess(opts && typeof opts === "object" ? opts : {}),
    "connect.disableRemoteAccess": () => hostService.disableRemoteAccess(),
    "connect.rotateHostIdentity": () => hostService.rotateIdentity(),
    "connect.setHostPowerPolicy": (policy) => hostService.setPowerPolicy(
      policy === "keep-awake-streaming" || policy === "keep-awake-host-on" ? policy : "follow-system"
    ),
    "connect.getHostResourceBreakdown": (opts) => hostService.getResourceBreakdown(opts && typeof opts === "object" ? opts : {}),
    // Client APIs
    "connect.getClientSnapshot": () => clientService.getSnapshot(),
    "connect.discoverHosts": (timeoutMs) => clientService.discoverHosts(typeof timeoutMs === "number" ? timeoutMs : 1500),
    "connect.probeHost": (address, port) => clientService.probeHost(String(address), Number(port)),
    "connect.enrollWithHost": (input) => clientService.enrollWithHost(input),
    "connect.enrollFromPairingPayload": (input) => clientService.enrollFromPairingPayload(
      input
    ),
    "connect.toRememberedHost": (hostId, addr, port, mode) => clientService.connectToRememberedHost(
      String(hostId),
      typeof addr === "string" ? addr : void 0,
      typeof port === "number" ? port : void 0,
      mode === "lan-direct" || mode === "remote-https" ? mode : void 0
    ),
    "connect.syncRemoteAccess": (hostId) => clientService.syncRemoteAccessOverLan(String(hostId)),
    "connect.setPreferredTransport": (hostId, mode) => clientService.setPreferredTransport(
      String(hostId),
      mode === "remote-https" ? "remote-https" : "lan-direct"
    ),
    "connect.setConnectionMode": (hostId, mode) => clientService.setConnectionMode(
      String(hostId),
      mode === "automatic" || mode === "remote-only" ? mode : "lan-only"
    ),
    "connect.manualReconnect": () => clientService.manualReconnect(),
    "connect.notifyNetworkHint": (hint) => {
      const h = hint === "online" || hint === "offline" ? hint : "recheck";
      clientService.notifyNetworkHint(h);
      return { ok: true };
    },
    "connect.verifyTrackSource": (params) => clientService.verifyTrackSourceConsistency(
      params
    ),
    "connect.recordHandoverOutcome": (params) => {
      clientService.recordHandoverPlaybackOutcome(
        params
      );
      return { ok: true };
    },
    "connect.rotateHostToken": () => clientService.rotateActiveHostCredential(),
    "connect.disconnectClient": () => clientService.disconnect(),
    "connect.removeRememberedHost": (hostId) => clientService.removeRememberedHost(String(hostId)),
    "connect.listRemoteTracks": (opts) => clientService.listRemoteTracks(opts && typeof opts === "object" ? opts : {}),
    "connect.listRemoteAlbums": (opts) => clientService.listRemoteAlbums(opts && typeof opts === "object" ? opts : {}),
    "connect.listRemoteArtists": (opts) => clientService.listRemoteArtists(opts && typeof opts === "object" ? opts : {}),
    "connect.getRemoteLyrics": (hostId, trackId) => clientService.getRemoteLyrics(String(hostId), String(trackId)),
    "connect.getClientDiagnostics": () => clientService.getClientDiagnosticsSnapshot(),
    "connect.setPlaybackContext": (ctx) => {
      clientService.setPlaybackContext(
        ctx,
        "tauri-renderer-main"
      );
      return { ok: true };
    }
  };
  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    connectWork.close();
    await connectWork.drain();
    await Promise.resolve(clientService.disconnect()).catch(() => {
    });
    await Promise.resolve(hostService.stop()).catch(() => {
    });
    mediaBridge.server.closeAllConnections?.();
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 1e3);
      mediaBridge.server.close(() => {
        clearTimeout(t);
        resolve();
      });
    });
    try {
      db.close();
    } catch {
    }
  };
  const rl = import_node_readline.default.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req;
    try {
      req = JSON.parse(trimmed);
    } catch {
      emitMessage({ id: null, ok: false, error: { code: "INVALID_JSON", message: "Malformed JSON request" } });
      return;
    }
    if (typeof req.id !== "number" || typeof req.method !== "string") {
      emitMessage({ id: req.id ?? null, ok: false, error: { code: "INVALID_REQUEST", message: "Missing id or method" } });
      return;
    }
    if (req.method === "shutdown") {
      await shutdown();
      emitMessage({ id: req.id, ok: true, result: { stopped: true } });
      process.exit(0);
    }
    const handler = handlers[req.method];
    if (!handler) {
      emitMessage({
        id: req.id,
        ok: false,
        error: { code: "UNKNOWN_METHOD", message: `Unknown Connect method: ${req.method}` }
      });
      return;
    }
    try {
      const args = Array.isArray(req.params) ? req.params : [];
      const result = await connectWork.run(() => handler(...args));
      emitMessage({ id: req.id, ok: true, result: result === void 0 ? null : result });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const code = err && typeof err === "object" && "code" in err && typeof err.code === "string" ? err.code : "CONNECT_RPC_ERROR";
      emitMessage({ id: req.id, ok: false, error: { code, message } });
    }
  });
  rl.on("close", () => {
    void shutdown().finally(() => process.exit(0));
  });
  emitMessage({
    event: "ready",
    payload: {
      protocolVersion: PROTOCOL_VERSION,
      pid: process.pid,
      mediaBridgePort: mediaBridge.port,
      capabilities
    }
  });
}
void main().catch((err) => {
  emitMessage({
    event: "fatal",
    payload: { message: err instanceof Error ? err.message : String(err) }
  });
  process.exit(1);
});
