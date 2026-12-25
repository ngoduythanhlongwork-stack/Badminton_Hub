import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The SÂN NHÀ game is a static build copied to public/san-nha (scripts/copy-game.mjs, ADR-024).
  // Next does not serve index.html for a directory, so the bare path is rewritten to the file.
  async rewrites() {
    return [{ source: "/san-nha", destination: "/san-nha/index.html" }];
  },
  async headers() {
    return [
      {
        // Vite puts a content hash in every file name under assets/.
        source: "/san-nha/assets/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
