import path from "path";
import type { NextConfig } from "next";
import { sourceFingerprint } from "./build-version";

// Kept in process.env so build workers that load this file again inherit the
// same values; a second `new Date()` would give the client bundle and the
// server different build times.
process.env.APP_BUILT_AT ??= new Date().toISOString();
process.env.APP_VERSION_ID ??= sourceFingerprint(__dirname);

const nextConfig: NextConfig = {
  serverExternalPackages: ["@sparticuz/chromium-min", "puppeteer-core"],
  // Workspace packages ship raw .ts — Next transpiles them in-place.
  transpilePackages: ["@eg/db", "@eg/auth", "@eg/llm", "@eg/google"],
  // Monorepo: deps hoist to the repo-root node_modules; point file tracing
  // at the workspace root so serverless bundles still pick them up.
  outputFileTracingRoot: path.join(__dirname, "../.."),
  env: {
    APP_BUILT_AT: process.env.APP_BUILT_AT,
    APP_VERSION_ID: process.env.APP_VERSION_ID,
  },
  experimental: {
    // Cache dynamic routes in the client router for 30s so bouncing
    // between dashboard and product detail feels instant. Next.js 15+
    // defaults dynamic to 0 (always re-render on back), which made
    // PMs see loading.tsx every time they navigated back from a
    // product page. Mutation sites (save translation, generate PDF,
    // layout-ack, resync) all call router.refresh() which busts this
    // cache immediately — so the 30s window only papers over
    // read-only round trips.
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
};

export default nextConfig;
