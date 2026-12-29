import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return ["/invite/:path*", "/manage/:path*", "/dashboard", "/settings", "/profile"].map(source=>({
      source,
      headers:[
        {key:"X-Robots-Tag",value:"noindex, nofollow"},
        {key:"Referrer-Policy",value:"no-referrer"},
      ],
    }));
  },
  async rewrites() {
    const backendUrl = process.env.BACKEND_URL || "http://localhost:5000";
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
