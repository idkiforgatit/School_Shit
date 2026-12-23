import type { Metadata } from "next";
import { Kit } from "./kit";

export const metadata: Metadata = {
  title: "Buttons and fonts | handesAI",
  robots: { index: false },
};

export default function Page() {
  return <Kit />;
}
