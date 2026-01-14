import type { NextConfig } from "next";

// Local proxy targets to avoid CORS in the browser.
// Override with env vars as needed when pointing to Minikube/port-forward/NodePort/Ingress.
// - INVENTORY_TARGET (e.g., http://localhost:8000 or http://<minikube-ip>:30001)
// - MINIO_TARGET (e.g., http://localhost:9000 when port-forwarding to the minio service)
const INVENTORY_TARGET = process.env.INVENTORY_TARGET || "http://localhost:8000";
const MINIO_TARGET = process.env.MINIO_TARGET || "http://localhost:9000";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
      { protocol: "http", hostname: "**" },
    ],
    // In some dev environments Node's image optimizer cannot resolve external hosts.
    // Set NEXT_IMAGE_UNOPTIMIZED=true to bypass Next's optimizer and let the browser fetch images directly.
    unoptimized: process.env.NEXT_IMAGE_UNOPTIMIZED === "true",
  },
  async rewrites() {
    return [
      {
        source: "/api/inventory/:path*",
        destination: `${INVENTORY_TARGET}/:path*`,
      },
      // Proxy for MinIO to allow browser access to in-cluster minio via Next dev server
      {
        source: "/s3/:path*",
        destination: `${MINIO_TARGET}/:path*`,
      },
    ];
  },
};

export default nextConfig;
