/**
 * LetterSend URL エンコーダ / デコーダ
 *
 * モバイルアプリから同じロジックを移植してください。
 * 生成URL: https://your-site.github.io/LetterSend/#v1.{Base64URL}
 */
const LetterCodec = (() => {
  const VERSION = "v1";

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

  /**
   * @param {{ to?: string, from?: string, pages?: string[], body?: string }} data
   * @returns {{ to: string, from: string, pages: string[] }}
   */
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

  /**
   * 手紙データを URL ハッシュ用文字列に変換
   * @param {{ to?: string, from?: string, pages?: string[], body?: string }} data
   * @returns {string} 例: "v1.eyJ0byI6..."
   */
  function encode(data) {
    const payload = normalizePayload(data);
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    return VERSION + "." + toBase64Url(bytes);
  }

  /**
   * URL ハッシュから手紙データを復元
   * @param {string} hash location.hash または "#" なしの文字列
   * @returns {{ to: string, from: string, pages: string[] } | null}
   */
  function decode(hash) {
    const raw = (hash || "").replace(/^#/, "").trim();
    if (!raw) return null;

    const dot = raw.indexOf(".");
    if (dot === -1) throw new Error("unsupported format");

    const version = raw.slice(0, dot);
    if (version !== VERSION) {
      throw new Error("unsupported version: " + version);
    }

    const bytes = fromBase64Url(raw.slice(dot + 1));
    const json = new TextDecoder().decode(bytes);
    return normalizePayload(JSON.parse(json));
  }

  /**
   * 閲覧サイトの完全な共有 URL を生成
   * @param {string} baseUrl 例: "https://user.github.io/LetterSend/"
   * @param {{ to?: string, from?: string, pages?: string[], body?: string }} data
   * @returns {string}
   */
  function buildShareUrl(baseUrl, data) {
    const base = baseUrl.replace(/#.*$/, "").replace(/\/?$/, "/");
    return base + "#" + encode(data);
  }

  return { encode, decode, buildShareUrl, normalizePayload, VERSION };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = LetterCodec;
}
