import type { Metadata, Viewport } from "next";
import { Gabarito, Inter, Karantina, Rubik } from "next/font/google";
import "@/styles/globals.css";
import "./campus.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], axes: ["opsz"] });
const gabarito = Gabarito({ variable: "--font-gabarito", subsets: ["latin"], adjustFontFallback: false }); // the fallback would take the Hebrew letters
const rubik = Rubik({ variable: "--font-rubik", subsets: ["latin"] }); // its Hebrew letters only come when there are any
const karantina = Karantina({ variable: "--font-karantina", weight: "700", subsets: ["latin", "hebrew"] });

export const metadata: Metadata = {
  title: "Studyland",
  description: "A place to hang out and learn together, with friends and AI teachers.",
  manifest: "/manifest.webmanifest", // for the home screen. No `start_url` in it, so it opens the room it was added from
  appleWebApp: { capable: true, title: "Studyland", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#1b1719",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${gabarito.variable} ${rubik.variable} ${karantina.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
