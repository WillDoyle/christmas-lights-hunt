import { Outfit } from "next/font/google";
import "./globals.css";

const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", display: "swap" });

export const metadata = {
  title: "Brisbane Christmas Light Hunt 2026",
  description: "Will & Lixey's map of the best Christmas light displays around Brisbane, 2026 edition.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Light Hunt", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#14141c",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="dark">
      <body className={`${outfit.variable} antialiased`}>{children}</body>
    </html>
  );
}
