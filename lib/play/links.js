import { createPlayLink, shareUrl } from "./api";
import { addMatch } from "./store";
import { shareText } from "./share";
import { pushTokenIfAllowed } from "../pushNotifications";
import { track } from "../analytics";
import { EV } from "../events";

/* Make a game link and remember it on this phone (with the owner token that
   lets us judge typed answers later, or hand the link to the partner in-app).
   Resolves to { code, ownerToken }. */
export async function createLink({ kind, lang, message, ...payload }) {
  const pushToken = await pushTokenIfAllowed().catch(() => null);
  const { code, ownerToken } = await createPlayLink({ kind, lang, pushToken, ...payload });
  await addMatch({ code, kind, ownerToken, createdAt: Date.now(), answered: false, ...payload });
  track(EV.GAME_LINK_CREATED, { game: kind });
  return { code, ownerToken };
}

/* Make a link and open the share sheet with `message` (a template with
   {url}). Resolves to the new code. */
export async function sendPlayLink(args) {
  const { code } = await createLink(args);
  await shareText(args.message.replace("{url}", shareUrl(code))).catch(() => {});
  return code;
}

export async function reshareLink(code, message) {
  await shareText(message.replace("{url}", shareUrl(code))).catch(() => {});
}
