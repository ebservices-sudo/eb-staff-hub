/**
 * Who is asking: the client IP and a short device label. Server only.
 *
 * The IP comes from the request headers set by the proxy, never from anything the browser sends
 * in the body. On Cloudflare (production) `cf-connecting-ip` is always present and Cloudflare
 * overwrites any value a client tries to send, so the fallbacks below are only reached when the
 * app runs somewhere else (for example locally).
 */

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const IPV6 = /^[0-9a-f:.]{2,45}$/i;

function cleanIp(raw: string | null | undefined): string | null {
  const v = raw?.trim().replace(/^\[|\]$/g, "");
  if (!v) return null;
  if (IPV4.test(v)) return v;
  if (v.includes(":") && IPV6.test(v)) return v.toLowerCase();
  return null;
}

export function clientIp(headers: Headers): string | null {
  return (
    cleanIp(headers.get("cf-connecting-ip")) ??
    cleanIp(headers.get("x-forwarded-for")?.split(",")[0]) ??
    cleanIp(headers.get("x-real-ip")) ??
    null
  );
}

/** "Chrome · Windows", "Safari · iPhone", "CRM app · Android" … */
export function deviceLabel(ua: string | null | undefined): string {
  const s = ua ?? "";
  if (!s) return "—";
  const os = /iPhone/.test(s)
    ? "iPhone"
    : /iPad/.test(s)
      ? "iPad"
      : /Android/.test(s)
        ? "Android"
        : /Windows/.test(s)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(s)
            ? "Mac"
            : /CrOS/.test(s)
              ? "ChromeOS"
              : /Linux/.test(s)
                ? "Linux"
                : "";
  const browser = /Edg\//.test(s)
    ? "Edge"
    : /OPR\/|Opera/.test(s)
      ? "Opera"
      : /SamsungBrowser/.test(s)
        ? "Samsung Internet"
        : /Firefox\/|FxiOS/.test(s)
          ? "Firefox"
          : /Chrome\/|CriOS/.test(s)
            ? "Chrome"
            : /Safari\//.test(s)
              ? "Safari"
              : "";
  return [browser, os].filter(Boolean).join(" · ") || s.slice(0, 60);
}
