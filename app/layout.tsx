import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const BASE = process.env.BASE_PATH?.replace(/\/$/, "") ?? "";

export const metadata: Metadata = {
  title: "Blueprint — a thinking board",
  applicationName: "Blueprint",
  appleWebApp: { capable: true, title: "Blueprint", statusBarStyle: "black-translucent" },
  icons: {
    icon: { url: `${BASE}/icon.svg`, type: "image/svg+xml" },
    apple: `${BASE}/icons/apple-touch-icon.png`,
  },
  description:
    "Collect evidence, say how sure you are, link it up, and let the board point out where your reasoning — or your plan — doesn't hold.",
};

export const viewport: Viewport = { themeColor: "#0b335f", viewportFit: "cover" };

/**
 * The only place outside this site the page may talk to is OpenRouter, and only when you press
 * an online AI button. The on-device sorter runs in its own worker, so nothing here has to allow it. Next's static pages start with inline scripts, hence 'unsafe-inline'.
 * Left out in development, where hot reloading needs more.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' data: blob: https://openrouter.ai",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>{process.env.NODE_ENV === "production" && <meta httpEquiv="Content-Security-Policy" content={CSP} />}</head>
      <body className="h-full overflow-hidden font-sans">{children}</body>
    </html>
  );
}
