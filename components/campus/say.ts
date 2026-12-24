// The language of the game. Everything people read goes through `t`, and the Hebrew is in he/, by its English words.
import type { ReactNode } from "react";
import clothes from "./he/clothes";
import games from "./he/games";
import kitchen from "./he/kitchen";
import laptop from "./he/laptop";
import pokes from "./he/pokes";
import screens from "./he/screens";
import study from "./he/study";
import tv from "./he/tv";

export type Lang = "en" | "he";
export const HE: Record<string, string> = { ...clothes, ...laptop, ...games, ...screens, ...study, ...tv, ...kitchen, ...pokes };
let lang: Lang = "en";

/** See settings.ts: that knows what somebody chose. */
export const speak = (to: Lang) => void (lang = to);
export const spoken = () => lang;

/** Hebrew when that is on: t("Come in"), or t`${name} wants to race`, which is "{0} wants to race" in he/. */
export function t(text: string | TemplateStringsArray, ...values: (string | number)[]) {
  const said = fill(typeof text === "string" ? text : text.reduce((all, part, i) => `${all}{${i - 1}}${part}`)).map((part) => (typeof part === "string" ? part : values[part])).join("");
  return lang === "he" ? said.replace(/([א-ת])(?=\u200f?[A-Za-z])/g, "$1־") : said; // מדנה, but מ־Dana
}

/** The same with elements in it: tx("{0} wants to race", <bdi>{name}</bdi>). Give every element a key. */
export const tx = (text: string, ...values: ReactNode[]) => fill(text).map((part) => (typeof part === "string" ? part : values[part]));

/** Maths, a formula or English inside a Hebrew line: it keeps its own direction, or "3 + 5" would show as "5 + 3". */
export const ltr = (text: string | number) => (lang === "he" ? `\u2066${text}\u2069` : `${text}`);

/** Dana, Tom and Noa. Or Dana, Tom, Noa and 9 more. */
export const list = (names: string[]) => (lang === "he" ? "\u200f" : "") + new Intl.ListFormat(lang).format(names.length > 4 ? [...names.slice(0, 3), t`${names.length - 3} more`] : names);

/** For words that wait in a list and only go through `t` when they are shown: it does nothing but tell say.test.ts that they need Hebrew. */
export const later = <S extends string>(text: S) => text;

/** A line goes the way of its first letter (campus.css), so Hebrew that starts with a name or with "Claude" gets a mark that says it is Hebrew. Not the cards, which are saved. */
const hebrew = (text: string) => (/^[^א-ת\n]*(\{\d\}|[A-Za-z])[^\n]*[א-ת][^\n]*$/.test(text) ? `\u200f${text}` : text);
const fill = (key: string) => (lang === "he" ? hebrew(HE[key] ?? key) : key).split(/\{(\d)\}/).map((part, i) => (i % 2 ? Number(part) : part));
