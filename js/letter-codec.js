/**
 * LetterSend URL エンコーダ / デコーダ
 *
 * 形式:
 *   v1.{Base64URL(JSON UTF-8)}           … 非圧縮
 *   v2.{Base64URL(deflate-raw(JSON UTF-8))} … 圧縮（長文向け）
 *
 * URL 構成:
 *   /              … 手紙を書く
 *   /view/#v2.xxx  … 共有・閲覧
 */
const LetterCodec = (() => {
  const VERSIONS = { PLAIN: "v1", COMPRESSED: "v2" };
  const COMPRESS_THRESHOLD = 180;

  function toBase64Url(bytes) {
    let binary = "";
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function fromBase64Url(base64url) {
    const padded =
      base64url.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (base64url.length % 4)) % 4);
    const binary = atob(padded);
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  }

  async function concatStream(readable) {
    const chunks = [];
    const reader = readable.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    const total = chunks.reduce((n, c) => n + c.length, 0);
    const out = new Uint8Array(total);
    let offset = 0;
    chunks.forEach((c) => {
      out.set(c, offset);
      offset += c.length;
    });
    return out;
  }

  async function compressBytes(bytes) {
    if (typeof CompressionStream === "undefined") {
      throw new Error("CompressionStream is not supported");
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    return concatStream(stream);
  }

  async function decompressBytes(bytes) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("DecompressionStream is not supported");
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return concatStream(stream);
  }

  function normalizePayload(data) {
    if (!data || typeof data !== "object") {
      throw new Error("invalid payload");
    }

    const to = typeof data.to === "string" ? data.to.trim() : "";
    let pages = [];

    if (Array.isArray(data.pages) && data.pages.length > 0) {
      pages = data.pages.map((p) => String(p)).filter((p) => p.length > 0);
    } else if (typeof data.body === "string" && data.body.trim()) {
      pages = data.body.split(/\n---\n/).map((p) => p.trim()).filter(Boolean);
    }

    if (pages.length === 0) {
      throw new Error("empty letter");
    }

    return {
      to,
      pages,
      from: typeof data.from === "string" ? data.from.trim() : "",
    };
  }

  function parseHash(hash) {
    const raw = (hash || "").replace(/^#/, "").trim();
    if (!raw) return null;

    const dot = raw.indexOf(".");
    if (dot === -1) throw new Error("unsupported format");

    return {
      version: raw.slice(0, dot),
      payload: raw.slice(dot + 1),
    };
  }

  /**
   * 現在のページ URL から閲覧用ベース URL を求める
   * 例: /LetterSend/ → /LetterSend/view/
   */
  function resolveViewBaseUrl(fromHref) {
    const url = new URL(fromHref || (typeof location !== "undefined" ? location.href : "http://localhost/"));
    const parts = url.pathname.split("/").filter(Boolean);

    if (parts.length && /\.html?$/i.test(parts[parts.length - 1])) {
      parts.pop();
    }
    if (parts[parts.length - 1] === "view") {
      parts.pop();
    }

    const root = parts.length ? `/${parts.join("/")}/` : "/";
    return `${url.origin}${root}view/`;
  }

  /**
   * @param {{ to?: string, from?: string, pages?: string[], body?: string }} data
   * @param {{ version?: "v1"|"v2"|"auto", compress?: boolean }} [options]
   */
  async function encode(data, options = {}) {
    const payload = normalizePayload(data);
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);

    const preferV2 =
      options.version === VERSIONS.COMPRESSED ||
      (options.version !== VERSIONS.PLAIN &&
        options.compress !== false &&
        bytes.length >= COMPRESS_THRESHOLD);

    if (preferV2 && typeof CompressionStream !== "undefined") {
      const compressed = await compressBytes(bytes);
      if (options.version !== VERSIONS.COMPRESSED && compressed.length >= bytes.length) {
        return VERSIONS.PLAIN + "." + toBase64Url(bytes);
      }
      return VERSIONS.COMPRESSED + "." + toBase64Url(compressed);
    }

    if (options.version === VERSIONS.COMPRESSED) {
      throw new Error("compression is not supported in this environment");
    }

    return VERSIONS.PLAIN + "." + toBase64Url(bytes);
  }

  /** @returns {Promise<{ to: string, from: string, pages: string[] } | null>} */
  async function decode(hash) {
    const parsed = parseHash(hash);
    if (!parsed) return null;

    const { version, payload } = parsed;
    let json;

    if (version === VERSIONS.PLAIN) {
      json = new TextDecoder().decode(fromBase64Url(payload));
    } else if (version === VERSIONS.COMPRESSED) {
      const decompressed = await decompressBytes(fromBase64Url(payload));
      json = new TextDecoder().decode(decompressed);
    } else {
      throw new Error("unsupported version: " + version);
    }

    return normalizePayload(JSON.parse(json));
  }

  /**
   * 共有用 URL（/view/ 階層）を生成
   * @param {{ to?: string, from?: string, pages?: string[], body?: string }} data
   * @param {{ fromHref?: string, viewBaseUrl?: string, version?: "v1"|"v2"|"auto" }} [options]
   */
  async function buildShareUrl(data, options = {}) {
    const base = (options.viewBaseUrl || resolveViewBaseUrl(options.fromHref)).replace(/#.*$/, "");
    const normalized = base.endsWith("/") ? base : base + "/";
    const hash = await encode(data, options);
    return normalized + "#" + hash;
  }

  function hasLetterHash(hash) {
    try {
      const parsed = parseHash(hash);
      return !!(parsed && (parsed.version === VERSIONS.PLAIN || parsed.version === VERSIONS.COMPRESSED));
    } catch {
      return false;
    }
  }

  return {
    encode,
    decode,
    buildShareUrl,
    resolveViewBaseUrl,
    normalizePayload,
    hasLetterHash,
    VERSIONS,
    COMPRESS_THRESHOLD,
  };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = LetterCodec;
}
