"use client";

import { useEffect } from "react";
import { t } from "@/components/campus/say";
import { Slab } from "@/components/campus/ui";

export default function Broken({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="hud paper paper-marigold grid h-dvh content-center justify-items-start gap-5 px-[max(2rem,5vw)]">
      <h1 className="shout shout-lg">{t("Something broke")}</h1>
      <p className="text-title-3-medium">{t("Your name, looks and laptop are saved.")}</p>
      <Slab tone="ink" size="l" onClick={retry}>{t("Back to school")}</Slab>
    </main>
  );
}
