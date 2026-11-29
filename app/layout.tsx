import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Folio — A little perspective on your investments",
  description: "Your personal market workspace. Research twenty stocks and funds, explore historical ranges, and keep your next move in perspective.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Folio" },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: "/icons/apple-touch-icon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
