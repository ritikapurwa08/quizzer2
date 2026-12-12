import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  compress: true,
  outputFileTracingIncludes: {
    "/api/**/*": [
      "./data/questions/second-grade/**/*",
      "./data/questions/extra/**/*",
      "./data/mock-tests/**/*",
      "./data/questions/english/marathon_500_questions.json",
      "./data/questions/variants/**/*",
      "./data/sets/*.json",
      "./data/archive/**/*",
      "./data/audit/**/*",
    ],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts"],
  },
  async headers() {
    return [
      {
        source: "/icons/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
