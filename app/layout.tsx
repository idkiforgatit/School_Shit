import type { Metadata, Viewport } from "next";
import { Gabarito, Inter } from "next/font/google";
import "@/styles/globals.css";
import "./campus.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], axes: ["opsz"] });
const gabarito = Gabarito({ variable: "--font-gabarito", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "handesAI",
  description: "A place to hang out and learn together, with friends and AI teachers.",
};

export const viewport: Viewport = {
  themeColor: "#4a2536",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${gabarito.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
