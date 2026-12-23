import path from "node:path";
import type { NextConfig } from "next";
import { LOGS_RPC_URL, RPC_URL } from "./src/lib/config";

/**
 * Everything the app may contact. The browser refuses the rest, so an injected script cannot simply send a salary away.
 * Zama's relayer names the address of the public encryption key. It is a bucket on Amazon S3, whose name Zama can change.
 */
const CONNECT = [
  "'self'", new URL(RPC_URL).origin, new URL(LOGS_RPC_URL).origin,
  "https://relayer.testnet.zama.org", "https://ethereum-sepolia-rpc.publicnode.com", "https://*.s3.eu-west-1.amazonaws.com",
];
const dev = process.env.NODE_ENV === "development";
const policy = [
  "default-src 'self'",
  // Next.js writes inline scripts into static pages. The FHE runtime compiles WebAssembly and starts workers from blobs.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:${dev ? " 'unsafe-eval'" : ""}`,
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  `connect-src ${CONNECT.join(" ")} blob: data:${dev ? " ws:" : ""}`,
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-src 'none'", "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: { root: path.resolve(import.meta.dirname) },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // Cross-origin isolation gives the FHE runtime SharedArrayBuffer, so encryption can use several threads.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
          { key: "Content-Security-Policy", value: policy },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
