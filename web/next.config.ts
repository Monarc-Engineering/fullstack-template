import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";
import { posthogRewrites } from "./lib/analytics";

type SentryBuildOptions = NonNullable<Parameters<typeof withSentryConfig>[1]>;

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
  },
  // PostHog's API paths end in a slash; redirecting them would break ingestion.
  skipTrailingSlashRedirect: true,
  // Analytics go through this site's /ingest (lib/analytics.ts), so ad
  // blockers that block posthog.com don't drop them.
  async rewrites() {
    return posthogRewrites(process.env.NEXT_PUBLIC_POSTHOG_HOST);
  },
};

/**
 * Sentry's build options: source maps go to the org and project named by
 * SENTRY_ORG and SENTRY_PROJECT, using SENTRY_AUTH_TOKEN (which
 * withSentryConfig reads itself). Without them nothing is uploaded.
 */
export function sentryBuildOptions(
  env: Record<string, string | undefined> = process.env,
): SentryBuildOptions {
  return {
    silent: true,
    org: env.SENTRY_ORG || undefined,
    project: env.SENTRY_PROJECT || undefined,
    widenClientFileUpload: true,
    sourcemaps: {
      deleteSourcemapsAfterUpload: true,
    },
    webpack: {
      treeshake: {
        removeDebugLogging: true,
      },
    },
  };
}

export default withSentryConfig(nextConfig, sentryBuildOptions());
