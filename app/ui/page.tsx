import type { Metadata } from "next";
import { Kit } from "./kit";

export const metadata: Metadata = {
  title: "Buttons and fonts | Recess",
  robots: { index: false },
};

export default function Page() {
  return <Kit />;
}
