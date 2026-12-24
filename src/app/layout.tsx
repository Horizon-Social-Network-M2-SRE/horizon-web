import type { Metadata, Viewport } from "next";
import { Alfa_Slab_One, Figtree } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { ServiceWorker } from "./service-worker";

// Heavy slab, the closest open face to the letters of the Horizon logo: headlines only.
const slab = Alfa_Slab_One({
  variable: "--font-slab",
  subsets: ["latin", "latin-ext"],
  weight: "400",
});

// Reading and interface text.
const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: { default: "Horizon Social Network", template: "%s | Horizon" },
  description:
    "Horizon University's own social network: find students, teachers and staff by major, speciality or office, connect, and follow your campus in a live feed.",
  // Added to the home screen from Safari: its own window, the short name under the icon. The icon
  // itself is app/apple-icon.png (the apple-touch-icon link), the manifest comes from app/manifest.ts.
  appleWebApp: { capable: true, title: "Horizon", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#0a3174",
  // Without viewport-fit=cover, iOS reports 0 for env(safe-area-inset-bottom): the tab bar would
  // sit on the home indicator.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${slab.variable} ${figtree.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
        <ServiceWorker />
      </body>
    </html>
  );
}
