import { RiAddLine, RiEqualLine, RiMoonLine, RiSunLine, RiTimerLine } from "@remixicon/react";
import { type ReactNode, useState } from "react";
import { CommandPalette, CommandPaletteItem, CommandPaletteSection } from "@/components/base/command-palette/command-palette";
import { TemplateCopyProvider } from "@/components/foundations/template-copy/template-copy";
import { later, ltr, t } from "../say";
import { useDecks } from "./decks";
import { useHomework } from "./homework";
import { AppIcon, type AppId } from "./icons";
import { lines, title, useNotes } from "./notes";
import { type AppProps, type Icon, Own } from "./parts";
import { useDark } from "./settings";
import { work, write } from "./sums";
import { ELEMENTS, nameOf } from "./table";
import { useFocusTimer } from "./timer";

const FEW = 5;
type Row = { id: string; name: string; icon: ReactNode; more?: string; go: () => void };

/** What BoardUI's palette says itself. */
const THEIRS: string[] = [later("No results"), later("Clear search"), later("Navigate"), later("Select"), later("Arrow up"), later("Arrow down")];
const theirs = (text: string) => (THEIRS.includes(text) ? t(text) : text);

const small = (Picture: Icon) => <Picture className="size-6 p-0.5 text-foreground-icon-secondary" aria-hidden />;

/** Finds apps, notes, decks, homework and elements, works out sums, and looks up the rest. */
export function Search({ apps, isOpen, onOpenChange, onOpen }: Pick<AppProps, "onOpen"> & {
  apps: { id: AppId; name: string; about: string }[];
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [words, setWords] = useState("");
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (isOpen) setWords(""); // the palette only does this when it opens itself
  }
  const [notes] = useNotes();
  const [decks] = useDecks();
  const { todo } = useHomework();
  const { begin } = useFocusTimer();
  const [dark, setDark] = useDark();

  const typed = words.trim();
  const low = typed.toLowerCase();
  const has = (text: string) => text.toLowerCase().includes(low);
  const icon = (id: AppId) => <AppIcon id={id} className="size-6" />;

  let answer = "";
  try {
    // A bare number isn't a sum
    if (/[^\d.\s]/.test(typed)) answer = write(work(typed));
  } catch {
    // Not a sum. Most searches aren't.
  }

  const sections: [title: string, rows: Row[]][] = [
    [t("Answer"), answer ? [{ id: "sum", name: ltr(`${typed} = ${answer}`), icon: small(RiEqualLine), more: t("Calculator"), go: () => onOpen("calculator", typed) }] : []],
    // By their English names too: a phone's keyboard is often still on that
    [t("Apps"), apps.filter((a) => has(a.name) || has(t(a.name)) || (low.length > 2 && has(t(a.about)))).map((a) => ({ id: a.id, name: t(a.name), icon: icon(a.id), more: t(a.about), go: () => onOpen(a.id) }))],
    [t("Notes"), !low ? [] : notes.filter((n) => has(n.text)).slice(0, FEW).map((n) => ({ id: n.id, name: title(n), icon: icon("notes"), more: lines(n).slice(1).find(has)?.slice(0, 40), go: () => onOpen("notes", n.id) }))],
    [t("Cards"), !low ? [] : decks.filter((d) => has(d.name) || d.cards.some((c) => has(c.front) || has(c.back))).slice(0, FEW).map((d) => ({ id: d.id, name: d.name || t("New deck"), icon: icon("cards"), go: () => onOpen("cards", d.id) }))],
    [t("Homework"), !low ? [] : todo.filter((t) => has(t.text)).slice(0, FEW).map((t) => ({ id: t.id, name: t.text, icon: icon("homework"), go: () => onOpen("homework") }))],
    [t("Elements"), !low ? [] : ELEMENTS.filter((e) => e.symbol.toLowerCase() === low || (low.length > 2 && [e.name.toLowerCase(), nameOf(e)].some((name) => name.startsWith(low)))).slice(0, FEW).map((e) => ({ id: `element-${e.symbol}`, name: `${nameOf(e)} (${e.symbol})`, icon: icon("elements"), more: t`Number ${e.number}`, go: () => onOpen("elements", e.symbol) }))],
    [t("Do"), [
      { id: "new-note", name: t("New note"), icon: small(RiAddLine), go: () => onOpen("notes", "new") },
      { id: "focus", name: t("Focus for 25 minutes"), icon: small(RiTimerLine), go: () => begin(25) },
      { id: "dark", name: dark ? t("Light mode") : t("Dark mode"), icon: small(dark ? RiSunLine : RiMoonLine), go: () => setDark((now) => !now) },
    ].filter((r) => has(r.name))],
    [t("Wikipedia"), typed ? [{ id: "look-up", name: t`Look up “${typed}”`, icon: icon("wikipedia"), go: () => onOpen("wikipedia", typed) }] : []],
  ];

  return (
    <TemplateCopyProvider translate={theirs}>
      <CommandPalette
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        shortcut={false} // the laptop listens for Ctrl+K itself, so it works only while you're at it
        aria-label={t("Search the laptop")}
        placeholder={t("Search, or type a sum")}
        inputValue={words}
        onInputChange={setWords}
        filter={null}
        // It opens over the whole page, outside the laptop, so it brings the laptop's colours along
        className={dark ? "recess-os dark scheme-dark" : "recess-os"}
      >
        {sections.flatMap(([name, rows]) =>
          rows.length ? (
            <CommandPaletteSection key={name} title={name}>
              {rows.map((r) => (
                <CommandPaletteItem key={r.id} id={r.id} textValue={r.name} description={r.more ? <span dir="auto" className="hidden sm:inline">{r.more}</span> : undefined} onAction={r.go} className="min-h-11">
                  {r.icon}
                  <Own>{r.name}</Own>
                </CommandPaletteItem>
              ))}
            </CommandPaletteSection>
          ) : [],
        )}
      </CommandPalette>
    </TemplateCopyProvider>
  );
}
