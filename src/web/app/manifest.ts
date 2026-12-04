import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Badminton Hub",
    short_name: "Badminton Hub",
    description: "Muốn đánh cầu — luôn có kèo phù hợp.",
    start_url: "/",
    display: "standalone",
    background_color: "#e9f1ec",
    theme_color: "#175a45",
    lang: "vi",
  };
}
