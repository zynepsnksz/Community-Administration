// The cover image of a Medium article: its og:image, fetched on the server.
// Only Medium article pages are fetched and only Medium image addresses are
// kept, so a pasted link can't make the site fetch or show anything else.

const MAX_HTML_BYTES = 1024 * 1024;
const TIMEOUT_MS = 5000;
const MAX_REDIRECTS = 2;

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

export function isMediumArticleUrl(url: string): boolean {
  const u = parse(url);
  return !!u && u.protocol === "https:" && !u.username && !u.password && !u.port &&
    (u.hostname === "medium.com" || u.hostname.endsWith(".medium.com"));
}

export function isMediumImageUrl(url: string): boolean {
  const u = parse(url);
  return !!u && u.protocol === "https:" && !u.username && !u.password && !u.port &&
    (u.hostname === "miro.medium.com" || /^cdn-images-\d+\.medium\.com$/.test(u.hostname)) &&
    !/\s/.test(url);
}

// og:image (or twitter:image) from a page's HTML, if it is a Medium image.
export function extractOgImage(html: string): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!/(?:property|name)\s*=\s*["'](?:og:image|twitter:image(?::src)?)["']/i.test(tag)) continue;
    const content = tag.match(/content\s*=\s*["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g, "&");
    if (content && isMediumImageUrl(content)) return content;
  }
  return null;
}

async function readLimited(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_HTML_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder().decode(Buffer.concat(chunks).subarray(0, MAX_HTML_BYTES));
}

export async function fetchMediumCover(url: string): Promise<string | null> {
  let current = url;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isMediumArticleUrl(current)) return null;
      const res = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        // Medium turns away clients that look like scripts, so ask like a browser.
        headers: {
          accept: "text/html,application/xhtml+xml",
          "accept-language": "tr-TR,tr;q=0.9,en;q=0.8",
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const next = res.headers.get("location");
        if (!next) return null;
        current = new URL(next, current).toString();
        continue;
      }
      if (!res.ok || !(res.headers.get("content-type") ?? "").includes("text/html")) return null;
      return extractOgImage(await readLimited(res));
    }
  } catch {
    return null;
  }
  return null;
}
