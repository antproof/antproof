import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist_Mono, Instrument_Sans } from "next/font/google";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Chrome } from "@/components/chrome";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Providers } from "@/components/providers";
import { env } from "@/lib/env";
import { siteConfig } from "@/lib/site";

const head = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-head", display: "swap" });
const text = Instrument_Sans({ subsets: ["latin"], variable: "--font-text", display: "swap" });
const code = Geist_Mono({ subsets: ["latin"], variable: "--font-code", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const title = "ANTPROOF: check the rules, record the proof";
  const description = "Paste a contract on Robinhood Chain. See who can mint, pause or upgrade it, with evidence, and put the result onchain.";
  return { metadataBase: new URL(env().PUBLIC_URL), title: { default: title, template: "%s | ANTPROOF" }, description, openGraph: { title, description, siteName: "ANTPROOF", type: "website" }, twitter: { card: "summary_large_image", site: "@AntProofTech" } };
}
export const viewport: Viewport = { themeColor: [{ color: "#f6f1ea" }] };

const themeScript = `try{if(localStorage.getItem("antproof-theme")==="dark")document.documentElement.dataset.theme="dark"}catch{}`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html lang="en" suppressHydrationWarning className={`${head.variable} ${text.variable} ${code.variable}`}>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2">Skip to content</a>
        <Providers site={siteConfig()}>
          <Chrome><Header /></Chrome>
          <main id="main">{children}</main>
          <Chrome><Footer /></Chrome>
        </Providers>
      </body>
    </html>
  );
}
