import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The HUYỀN THOẠI SÂN CẦU game is a static build copied to public/huyen-thoai-san-cau (scripts/copy-game.mjs, ADR-024).
  // Next does not serve index.html for a directory, so the bare path is rewritten to the file.
  async rewrites() {
    return [{ source: "/huyen-thoai-san-cau", destination: "/huyen-thoai-san-cau/index.html" }];
  },
  // The game's first address (D-32). Next adds the query string itself, and drops a trailing slash before this runs.
  async redirects() {
    return [{ source: "/san-nha", destination: "/huyen-thoai-san-cau", permanent: true }];
  },
  async headers() {
    return [
      {
        // Vite puts a content hash in every file name under assets/.
        source: "/huyen-thoai-san-cau/assets/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
