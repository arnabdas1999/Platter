import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import Link from "next/link";
import NavLinks from "@/components/NavLinks";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "600"],
});

export const metadata: Metadata = {
  title: "Platter — food, on your schedule",
  description: "Platter membership — free delivery, member pricing, and a renewal you're always notified about first.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <nav className="site-nav">
          <div className="site-nav-inner">
            <Link href="/" className="brand">
              <span className="brand-mark">🍽</span>
              Platter
            </Link>
            <NavLinks />
          </div>
        </nav>

        <main>{children}</main>

        <footer className="site-footer">
          Platter is a fictional product built to demonstrate a pre-debit notice gate on
          Hyperswitch. Not a real food-delivery service. ·{" "}
          <Link href="/dev" style={{ textDecoration: "underline" }}>
            Developer &amp; QA tools
          </Link>
        </footer>
      </body>
    </html>
  );
}
