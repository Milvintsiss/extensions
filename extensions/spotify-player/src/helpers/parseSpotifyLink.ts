import type { ContextTypes } from "../api/play";

export type SpotifyLink = { type: ContextTypes; id: string };

// Every type Play can start, with the word the extension uses for it elsewhere.
// Typed as a Record so that a type added to or removed from ContextTypes fails to compile here.
export const spotifyLinkLabels: Record<ContextTypes, string> = {
  album: "album",
  artist: "artist",
  playlist: "playlist",
  track: "song",
  show: "podcast",
  episode: "episode",
};

const types = Object.keys(spotifyLinkLabels).join("|");
// Spotify IDs are 22 base-62 characters.
const id = "([A-Za-z0-9]{22})";
// spotify:playlist:<id>, and the older spotify:user:<name>:playlist:<id>
const uriPattern = new RegExp(`^spotify:(?:user:[^:\\s]+:)?(${types}):${id}$`, "i");
// /playlist/<id>, optionally after /intl-<language>, /embed and /user/<name>, with an optional trailing slash
const pathPattern = new RegExp(`^/(?:intl-[a-z-]+/)?(?:embed/)?(?:user/[^/]+/)?(${types})/${id}/?$`, "i");

// Reads what a Spotify link points to, or returns undefined when the text isn't a link Play can start.
// Accepts share links (https://open.spotify.com/playlist/<id>?si=…) and URIs (spotify:playlist:<id>).
export function parseSpotifyLink(text: string): SpotifyLink | undefined {
  const value = text.trim();

  const uri = uriPattern.exec(value);
  if (uri) return { type: uri[1].toLowerCase() as ContextTypes, id: uri[2] };

  const url = parseUrl(value);
  if (!url || url.hostname !== "open.spotify.com") return undefined;
  const path = pathPattern.exec(url.pathname);
  if (path) return { type: path[1].toLowerCase() as ContextTypes, id: path[2] };
  return undefined;
}

// Whether the text is a Spotify link at all, even one Play can't start (Liked Songs, short links, audiobooks…).
// Such links shouldn't be searched as a song title.
export function looksLikeSpotifyLink(text: string): boolean {
  const value = text.trim();
  // A URI has no spaces and at least two parts after "spotify:", so "Spotify: The Song" is still searched.
  if (/^spotify(?::[^:\s]+){2,}$/i.test(value)) return true;

  const url = parseUrl(value);
  if (!url) return false;
  const host = url.hostname;
  return host === "spotify.com" || host.endsWith(".spotify.com") || host === "spotify.link" || host === "spoti.fi";
}

function parseUrl(value: string): URL | undefined {
  // A Spotify link pasted without "https://" still counts, e.g. open.spotify.com/playlist/<id>
  const withScheme = /^https?:\/\//i.test(value)
    ? value
    : /^(?:[a-z0-9-]+\.)*(?:spotify\.com|spotify\.link|spoti\.fi)\//i.test(value)
      ? `https://${value}`
      : undefined;
  if (!withScheme) return undefined;
  try {
    return new URL(withScheme);
  } catch {
    return undefined;
  }
}
