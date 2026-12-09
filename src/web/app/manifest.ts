import type { MetadataRoute } from "next";

/*
 * The install metadata (plan F11). Colours are the court (theme) and floor (background) tokens of
 * DESIGN.md. There is no service worker: nothing a signed-in player sees is cached on the device, and
 * offline must never show a join or a payment as done (GL-07 BR04).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Badminton Hub",
    short_name: "Badminton Hub",
    description: "Muốn đánh cầu — luôn có kèo phù hợp.",
    start_url: "/matches",
    scope: "/",
    display: "standalone",
    background_color: "#e9f1ec",
    theme_color: "#175a45",
    lang: "vi",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
