import * as en from "./en";
import * as es from "./es";
import * as fr from "./fr";
import * as de from "./de";
import * as it from "./it";
import * as ja from "./ja";
import * as pt from "./pt";
import * as zh from "./zh";
import * as id from "./id";
import * as ko from "./ko";

/* Themed prompt packs for premium couples, one module per language.

   When a couple picks a pack, the day's shared prompt comes from that pack
   instead of the general `pair` list in lib/prompts. Each language exports the
   same four arrays of 30 — ldr, intl, marriage, living — as translations of one
   master list (en.js), so index i means the same prompt in every language and a
   saved prompt can be switched into another language by its index. */

export const PACKS = { en, es, fr, de, it, ja, pt, zh, id, ko };

export const PACK_IDS = ["ldr", "intl", "marriage", "living"];
