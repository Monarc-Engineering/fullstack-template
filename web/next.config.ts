import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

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
