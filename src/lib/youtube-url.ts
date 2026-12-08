// The video id from a YouTube link (watch?v=, youtu.be/, /live/, /shorts/,
// /embed/), or null.
export function youtubeVideoId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
    else if (host === "youtube.com" || host === "music.youtube.com") {
      id = u.searchParams.get("v") ?? u.pathname.match(/^\/(?:live|shorts|embed)\/([^/?#]+)/)?.[1] ?? null;
    }
    return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

// The cover shown on a broadcast card: the uploaded one, else the video's thumbnail.
export function coverImage(url: string, coverUrl: string | null): string | null {
  if (coverUrl) return coverUrl;
  const id = youtubeVideoId(url);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}
