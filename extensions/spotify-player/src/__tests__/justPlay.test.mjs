import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import harness from "../../tests/harness.cjs";
const { api, fixture, stats, resetStats } = harness;
import { createRequire } from "node:module";
// The fixture loader transpiles the TypeScript sources at runtime.
const loadSource = createRequire(import.meta.url);
const { parseSpotifyLink, looksLikeSpotifyLink, spotifyLinkLabels } = loadSource("../helpers/parseSpotifyLink.ts");
const JustPlay = loadSource("../justPlay.ts").default;

const id = "0vvXsWCC9xrXsKd4FyS8kM";
const originalShowHUD = api.showHUD;
afterEach(() => {
  api.showHUD = originalShowHUD;
});

test("reads share links and URIs for every type Play can start", () => {
  const types = Object.keys(spotifyLinkLabels);
  assert.deepEqual(types.sort(), ["album", "artist", "episode", "playlist", "show", "track"]);
  for (const type of types) {
    assert.deepEqual(parseSpotifyLink(`https://open.spotify.com/${type}/${id}`), { type, id });
    assert.deepEqual(parseSpotifyLink(`spotify:${type}:${id}`), { type, id });
  }
});

test("reads the share link variants Spotify hands out", () => {
  const playlist = { type: "playlist", id };
  for (const link of [
    `https://open.spotify.com/playlist/${id}?si=14c0ad66e5fb4f9d`,
    `https://open.spotify.com/playlist/${id}/`,
    `https://open.spotify.com/playlist/${id}#top`,
    `  https://open.spotify.com/playlist/${id}  `,
    `https://OPEN.SPOTIFY.COM/playlist/${id}`,
    `https://open.spotify.com/intl-fr/playlist/${id}`,
    `https://open.spotify.com/intl-pt-br/playlist/${id}`,
    `https://open.spotify.com/embed/playlist/${id}?utm_source=generator`,
    `https://open.spotify.com/user/someone/playlist/${id}`,
    `http://open.spotify.com/playlist/${id}`,
    `open.spotify.com/playlist/${id}`,
    `spotify:user:someone:playlist:${id}`,
    `Spotify:Playlist:${id}`,
    `  spotify:playlist:${id}  `,
  ])
    assert.deepEqual(parseSpotifyLink(link), playlist, link);
});

test("leaves text that isn't a Spotify link to the song search", () => {
  for (const text of [
    "Daft Punk",
    "Spotify: The Song",
    "spotify",
    "spotify:playlist:",
    `https://example.com/playlist/${id}`,
    `https://open.spotify.com.example.com/playlist/${id}`,
  ]) {
    assert.equal(parseSpotifyLink(text), undefined, text);
    assert.equal(looksLikeSpotifyLink(text), false, text);
  }
});

test("recognizes Spotify links that Play can't start", () => {
  for (const link of [
    "https://open.spotify.com/collection/tracks",
    "https://spotify.link/AbCdEf123",
    "https://spoti.fi/3xYzAbC",
    "spotify:user:someone:collection",
    "spotify:local:Artist:Album:Song:123",
    `spotify:user:someone:collection:artist:${id}`,
    `https://open.spotify.com/audiobook/${id}`,
    `https://open.spotify.com/artist/${id}/discography/all`,
    `https://open.spotify.com/genre/${id}`,
    "https://open.spotify.com/playlist/not-an-id",
    "spotify:track:tooShort",
  ]) {
    assert.equal(parseSpotifyLink(link), undefined, link);
    assert.equal(looksLikeSpotifyLink(link), true, link);
  }
});

function playerFixture() {
  resetStats();
  const client = fixture();
  const played = [];
  client.putMePlayerPlay = async (body, options) => {
    played.push([body, options]);
  };
  const huds = [];
  api.showHUD = async (message) => {
    huds.push(message);
  };
  return { client, played, huds };
}

test("Just Play plays a linked playlist without searching", async () => {
  const { played, huds } = playerFixture();
  await JustPlay({ arguments: { query: `https://open.spotify.com/playlist/${id}?si=14c0ad66e5fb4f9d` } });
  assert.deepEqual(played, [[{ context_uri: `spotify:playlist:${id}` }, { deviceId: undefined }]]);
  assert.equal(stats.calls.search, undefined);
  assert.deepEqual(huds, ["Playing playlist"]);
});

test("Just Play plays a linked song as a single track", async () => {
  const { played, huds } = playerFixture();
  await JustPlay({ arguments: { query: `spotify:track:${id}` } });
  assert.deepEqual(played, [[{ uris: [`spotify:track:${id}`] }, { deviceId: undefined }]]);
  assert.equal(stats.calls.search, undefined);
  assert.deepEqual(huds, ["Playing song"]);
});

test("Just Play names a linked show a podcast", async () => {
  const { played, huds } = playerFixture();
  await JustPlay({ arguments: { query: `https://open.spotify.com/show/${id}` } });
  assert.deepEqual(played, [[{ context_uri: `spotify:show:${id}` }, { deviceId: undefined }]]);
  assert.deepEqual(huds, ["Playing podcast"]);
});

test("Just Play refuses a Spotify link it can't play instead of searching it", async () => {
  const { played, huds } = playerFixture();
  await JustPlay({ arguments: { query: "https://open.spotify.com/collection/tracks" } });
  assert.deepEqual(played, []);
  assert.equal(stats.calls.search, undefined);
  assert.deepEqual(huds, ["Unsupported Spotify link"]);
});

test("Just Play shows the error when Spotify refuses to play a link", async () => {
  const { client, huds } = playerFixture();
  client.putMePlayerPlay = async () => {
    throw new Error("Invalid context uri");
  };
  await JustPlay({ arguments: { query: `spotify:playlist:${id}` } });
  assert.equal(huds.length, 1);
  assert.match(huds[0], /Invalid context uri/);
});

test("Just Play still searches for other text and plays the first song", async () => {
  const { played, huds } = playerFixture();
  await JustPlay({ arguments: { query: "Daft Punk" } });
  assert.equal(stats.calls.search, 1);
  assert.deepEqual(played, [[{ uris: ["spotify:track:0"] }, { deviceId: undefined }]]);
  assert.deepEqual(huds, ["Playing Song 0 by Fixture artist"]);
});
