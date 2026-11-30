import { createPlayLink, shareUrl } from "./api";
import { addMatch } from "./store";
import { shareText } from "./share";
import { pushTokenIfAllowed } from "../pushNotifications";
import { track } from "../analytics";
import { EV } from "../events";

/* Make a game link, remember it on this phone (with the owner token that lets
   us judge typed answers later), and open the share sheet with `message`
   (a template with {url}). Resolves to the new code. */
export async function sendPlayLink({ kind, lang, message, ...payload }) {
  const pushToken = await pushTokenIfAllowed().catch(() => null);
  const { code, ownerToken } = await createPlayLink({ kind, lang, pushToken, ...payload });
  await addMatch({ code, kind, ownerToken, createdAt: Date.now(), answered: false, ...payload });
  track(EV.GAME_LINK_CREATED, { game: kind });
  await shareText(message.replace("{url}", shareUrl(code))).catch(() => {});
  return code;
}

export async function reshareLink(code, message) {
  await shareText(message.replace("{url}", shareUrl(code))).catch(() => {});
}
