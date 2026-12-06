import { Send, Link2 } from "lucide-react-native";
import { PlayButton } from "./PlayShell";
import { C } from "../../lib/theme";

/* The footer for a finished link game. Paired: "Send to <partner>" goes
   straight to them in Futari, and "Send as a link" opens the share sheet for
   anyone else. Not paired: just the link. */
export default function SendButtons({ game, payload, disabled, t, linkLabel }) {
  const { paired, busy, send, partnerName } = game;
  const off = disabled || busy;
  if (!paired) {
    return <PlayButton label={linkLabel || t.modeLink} onPress={() => send(payload, "link")} disabled={off} icon={<Send size={18} color={off ? C.inkSoft : "#fff"} />} />;
  }
  return (
    <>
      <PlayButton label={t.sgToPartner.replace("{n}", partnerName)} onPress={() => send(payload, "partner")} disabled={off} icon={<Send size={18} color={off ? C.inkSoft : "#fff"} />} />
      <PlayButton label={t.sgAsLink} onPress={() => send(payload, "link")} disabled={off} tone="ghost" icon={<Link2 size={18} color={off ? C.inkSoft : C.pinkText} />} />
    </>
  );
}
