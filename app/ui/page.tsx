import type { Metadata } from "next";
import { Kit } from "./kit";

export const metadata: Metadata = {
  title: "Buttons and fonts | Studyland",
  robots: { index: false },
};

export default function Page() {
  return <Kit />;
}
