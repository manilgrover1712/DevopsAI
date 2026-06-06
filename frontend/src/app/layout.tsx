import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "OpsPilot AI - DevOps Intelligence Platform",
  description: "AI-powered DevOps platform for infrastructure management",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans">
        <script
          dangerouslySetInnerHTML={{
            __html: `(() => { try { if (localStorage.getItem("theme") === "light") document.documentElement.classList.add("theme-light"); } catch {} })();`,
          }}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
