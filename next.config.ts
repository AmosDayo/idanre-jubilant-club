import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  async headers(){return [
    {source:"/manifest.webmanifest",headers:[{key:"Cache-Control",value:"public, max-age=0, must-revalidate"}]},
    {source:"/ijc-offline-worker.js",headers:[{key:"Cache-Control",value:"no-cache, no-store, must-revalidate"}]}
  ];},
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**"
      },
      {
        protocol: "https",
        hostname: "**.supabase.co",
        pathname: "/storage/v1/object/public/**"
      }
    ]
  }
};
export default nextConfig;
