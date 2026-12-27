import { RiSearchLine, RiShuffleLine } from "@remixicon/react";
import { useState } from "react";
import { spoken, t } from "../say";
import { TouchButton } from "../ui";
import { type AppProps, Field, QuietButton, useWanted } from "./parts";

/** Goes straight to the article if there is one, or lists what comes close. */
const find = (words: string) => `https://${spoken()}.wikipedia.org/wiki/Special:Search?go=Go&search=${encodeURIComponent(words)}`;

const surprise = () => `https://${spoken()}.wikipedia.org/wiki/Special:Random`;

export function Wikipedia({ wanted }: AppProps) {
  const [words, setWords] = useState("");
  const [page, setPage] = useState<{ url: string; visit: number }>();

  const go = (url: string) => setPage({ url, visit: (page?.visit ?? 0) + 1 });
  useWanted(wanted, (what) => {
    setWords(what);
    go(find(what));
  });

  return (
    <div className="flex h-full flex-col">
      <form
        role="search"
        className="flex gap-2 p-3 pt-0"
        onSubmit={(e) => {
          e.preventDefault();
          if (!words.trim()) return;
          go(find(words.trim()));
          (e.nativeEvent as SubmitEvent).submitter?.focus(); // puts a phone's keyboard away
        }}
      >
        <Field
          autoFocus
          aria-label={t("Search Wikipedia")}
          placeholder={t("Search Wikipedia")}
          type="search"
          enterKeyHint="search"
          leadingIcon={RiSearchLine}
          value={words}
          onChange={setWords}
          className="min-w-0 flex-1"
        />
        <TouchButton type="submit" className="h-11 shrink-0">
          {t("Search")}
        </TouchButton>
        <QuietButton icon={RiShuffleLine} label={t("Surprise me")} onClick={() => go(surprise())} />
      </form>
      <div className="relative min-h-0 flex-1 border-t border-separator-border">
        <p role="status" className="absolute inset-0 grid place-content-center p-6 text-center text-body-regular text-text-secondary">
          {page ? t("Opening Wikipedia") : t("Look up anything you're learning about.")}
        </p>
        {page ? (
          <iframe
            key={page.visit} // the same search again starts over
            title={t("Wikipedia")}
            src={page.url}
            // Its own scripts and storage, or the list of contents covers half the window. It's another site, so it
            // can't reach ours. It still can't open windows, download, or take the student out of Studyland.
            sandbox="allow-scripts allow-same-origin allow-forms"
            referrerPolicy="no-referrer"
            // Clicks on a window at the back must reach the window, to bring it to the front
            className="absolute inset-0 size-full in-data-[front=false]:pointer-events-none"
          />
        ) : null}
      </div>
    </div>
  );
}
