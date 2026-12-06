import { useState } from "react";
import { useRouter } from "expo-router";
import { useApp } from "../appState";
import { createLink, sendPlayLink } from "./links";
import { updateMatch } from "./store";
import { track } from "../analytics";
import { EV } from "../events";

/* Sending a link game. When you're paired it goes straight to your partner
   inside Futari (a note in their games inbox and a push) — no share sheet.
   Otherwise, or when you choose to, it goes out as a link through the share
   sheet as before. Either way you land on the game's result screen. */
export function useSendGame() {
  const router = useRouter();
  const { t, me, api, isDemo, partnerName, showToast } = useApp();
  const paired = !!me?.pairId && !isDemo && !!api?.sendGameToPartner;
  const [busy, setBusy] = useState(false);

  const send = async (payload, how = paired ? "partner" : "link") => {
    if (busy) return;
    setBusy(true);
    try {
      if (how === "partner") {
        const { code, ownerToken } = await createLink(payload);
        let sent = false;
        try {
          await api.sendGameToPartner(code, ownerToken);
          await updateMatch(code, { sentInApp: true });
          sent = true;
          track(EV.GAME_SHARED, { game: payload.kind, as: "in_app" });
        } catch {
          // The link exists; the result screen offers to send it again.
        }
        router.push({ pathname: "/play/link", params: { code, ...(sent ? { sent: "partner" } : {}) } });
      } else {
        const code = await sendPlayLink(payload);
        router.push({ pathname: "/play/link", params: { code } });
      }
    } catch {
      showToast(t.plErrNet, "info");
    } finally {
      setBusy(false);
    }
  };

  return { paired, busy, send, partnerName };
}
