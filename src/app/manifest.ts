import type { MetadataRoute } from "next";

// Installable app (S5-12): served at /manifest.webmanifest and linked from every page by Next.
// Colours from DESIGN.md: navy for the browser and system bars, the light ground behind the splash.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Horizon",
    short_name: "Horizon",
    description: "Horizon University's own social network: find people on campus, connect and follow the live feed.",
    // Opens on the feed; without a session the app sends the person to /login.
    start_url: "/feed",
    scope: "/",
    display: "standalone",
    theme_color: "#0a3174",
    background_color: "#f4f6fb",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Full-bleed navy with the H inside the safe zone, for launchers that crop icons to a shape.
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
