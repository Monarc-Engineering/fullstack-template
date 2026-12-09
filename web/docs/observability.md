---
topic: observability
last_verified: 2026-12-10
sources:
  - instrumentation.ts
  - instrumentation-client.ts
  - sentry.server.config.ts
  - sentry.edge.config.ts
  - lib/sentry.ts
  - next.config.ts
  - .env.example
---

# Observability

## Sentry SDK

| Package | Version |
|---|---|
| `@sentry/nextjs` | 10.78.0 |

## How Sentry starts in each runtime

Next.js does **not** load `sentry.*.config.ts` files by itself. Sentry starts through Next's instrumentation files:

| File | Runtime | What it does |
|---|---|---|
| `instrumentation-client.ts` | Browser | `Sentry.init` with Session Replay; exports `onRouterTransitionStart` to trace App Router navigations |
| `instrumentation.ts` | Server | `register()` imports `sentry.server.config.ts` when `NEXT_RUNTIME === "nodejs"` and `sentry.edge.config.ts` when `"edge"`; `onRequestError = Sentry.captureRequestError` reports errors from Server Components, route handlers, Server Actions and `proxy.ts` |
| `sentry.server.config.ts` | Node.js | `Sentry.init(baseSentryOptions())` |
| `sentry.edge.config.ts` | Edge (routes with `runtime = "edge"`) | `Sentry.init(baseSentryOptions())` |

There is no `sentry.client.config.ts`: Turbopack never loads it. An earlier version of the template had one, plus no `instrumentation.ts`, so neither the browser nor the server reported anything. `__tests__/sentry.test.ts` checks each runtime's wiring and that the client config file stays gone.

## Shared options — `lib/sentry.ts`

`baseSentryOptions()` is what every runtime passes to `Sentry.init`:

| Option | Value |
|---|---|
| `dsn` | `NEXT_PUBLIC_SENTRY_DSN`; `undefined` when empty, which keeps Sentry off |
| `environment` | `sentryEnvironment()`: `NEXT_PUBLIC_SENTRY_ENVIRONMENT`, else Vercel's `NEXT_PUBLIC_VERCEL_ENV` (so previews aren't filed as production), else `NODE_ENV` |
| `tracesSampleRate` | `1.0` in development, `0.1` elsewhere |
| `enableLogs` | `true` |
| `beforeSend` | `scrubPrivateHeaders` — drops `x-forwarded-for`, `x-real-ip`, `forwarded`, Vercel/Cloudflare client-IP headers and `cookie` from the event's request |

The browser init also sets `tracePropagationTargets` to `localhost`, same-origin paths and `NEXT_PUBLIC_BACKEND_URL`, so API calls carry `sentry-trace`/`baggage` and the Go API continues the trace. The API's CORS policy allows those two headers; a host outside these targets never receives them.

`sendDefaultPii` is left at its default (off). Session Replay keeps its privacy defaults: all text masked, all media blocked. It records 10% of sessions and every session with an error.

## Environment variables

| Variable | Required | Default |
|---|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | No | unset — Sentry off |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | No | Vercel's environment, else `NODE_ENV` |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | Build only | unset — no source-map upload |

**Local development** — in `web/.env.local`:
```dotenv
NEXT_PUBLIC_SENTRY_DSN=https://<key>@o<org>.ingest.sentry.io/<project>
```

**Production** — set the same in the platform's environment. Set `NEXT_PUBLIC_SENTRY_ENVIRONMENT=staging` on the staging deployment.

## next.config.ts — withSentryConfig

`next.config.ts` wraps the config with `withSentryConfig(nextConfig, sentryBuildOptions())`. `sentryBuildOptions(env)` reads `SENTRY_ORG` and `SENTRY_PROJECT` from the environment (unset rather than empty when missing); `withSentryConfig` reads `SENTRY_AUTH_TOKEN` itself. With all three set, the build uploads source maps and then deletes them from the output so they are not served publicly.

Other options: `silent: true` (quiet builds), `widenClientFileUpload: true` (more client chunks get source maps), `webpack.treeshake.removeDebugLogging: true` (Sentry debug logging stripped from the bundle).
