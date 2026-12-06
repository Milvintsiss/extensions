import { showHUD } from "@raycast/api";
import { setSpotifyClient } from "./helpers/withSpotifyClient";
import { searchTracks } from "./api/searchTracks";
import { play } from "./api/play";
import { getErrorMessage } from "./helpers/getError";
import { looksLikeSpotifyLink, parseSpotifyLink, spotifyLinkLabels } from "./helpers/parseSpotifyLink";

type Props = { arguments: { query: string } };

export default async function Command(props: Props) {
  const { query } = props.arguments;
  await setSpotifyClient();

  try {
    // A Spotify link plays what it points to instead of being searched as a song title.
    const link = parseSpotifyLink(query);
    if (link) {
      await play(link);
      await showHUD(`Playing ${spotifyLinkLabels[link.type]}`);
      return;
    }
    // Searching a link Play can't start (Liked Songs, short links…) would play an unrelated song.
    if (looksLikeSpotifyLink(query)) {
      await showHUD("Unsupported Spotify link");
      return;
    }

    const response = await searchTracks(query, 1);
    const firstMatch = response?.items?.[0] ?? undefined;

    if (firstMatch?.artists) {
      await play({ id: firstMatch.id, type: "track" });
      await showHUD(`Playing ${firstMatch.name} by ${firstMatch.artists[0].name}`);
    } else {
      await showHUD(`No results for ${query}`);
    }
  } catch (err) {
    const error = getErrorMessage(err);
    await showHUD(error);
  }
}
