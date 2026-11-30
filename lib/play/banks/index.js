import en from "./en";
import es from "./es";
import fr from "./fr";
import de from "./de";
import it from "./it";
import pt from "./pt";
import id from "./id";
import ja from "./ja";
import zh from "./zh";
import ko from "./ko";

/* Every language has the same lists of the same length; an item's id is its
   index. Lists ending in "Adult" are only used once 18+ mode is on. */
export const BANKS = { en, es, fr, de, it, pt, id, ja, zh, ko };

export function bank(lang) {
  return BANKS[lang] || BANKS.en;
}

/** "A|B" → ["A", "B"] */
export const splitPair = (s) => String(s || "").split("|");
