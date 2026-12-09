---
topic: data-fetching
last_verified: 2026-12-10
sources:
  - app/page.tsx
  - app/layout.tsx
  - server/trpc.ts
  - server/routers/_app.ts
  - server/routers/health.ts
  - lib/trpc/client.tsx
  - lib/trpc/server.ts
  - lib/trpc/utils.ts
  - app/providers.tsx
  - lib/user-profile.ts
  - lib/api.ts
  - app/(dashboard)/dashboard/page.tsx
  - app/(dashboard)/dashboard/ProfileCard.tsx
---

# Data Fetching

## Core principle
Fetch data in Server Components — not in client components, not via `useEffect`.
Server Components run only on the server, so `fetch` calls go directly to the backend without CORS restrictions or exposed API keys.

## Server Component fetch (preferred pattern)
```tsx
// app/users/page.tsx — Server Component (no "use client")
export default async function UsersPage() {
  const res = await fetch('http://localhost:8080/api/users', {
    // Next.js 16: opt into caching explicitly
    next: { revalidate: 60 }, // revalidate every 60s
    // or: cache: 'no-store'  // always fresh
  });

  if (!res.ok) throw new Error('Failed to fetch users');
  const users = await res.json();

  return <ul>{users.map(u => <li key={u.id}>{u.name}</li>)}</ul>;
}
```

## Server Actions (mutations)
For form submissions and data mutations, use Server Actions — not client-side `fetch`:

```tsx
// app/users/actions.ts
'use server';

export async function createUser(formData: FormData) {
  const name = formData.get('name') as string;
  await fetch('http://localhost:8080/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  revalidatePath('/users');
}
```

```tsx
// app/users/page.tsx — use the action
import { createUser } from './actions';
<form action={createUser}>
  <input name="name" />
  <button type="submit">Add</button>
</form>
```

## When client-side fetching is acceptable
Only when data depends on runtime browser state (e.g., user interaction, live updates).
Use tRPC with React Query (via `trpc.<router>.<procedure>.useQuery()`) for client-side data — never bare `useEffect + fetch`.

## Backend URL
Backend runs at `http://localhost:8080` in development.
Server code reads `BACKEND_URL` (server-only) through `backendFetch`; browser code that must call the API directly reads `NEXT_PUBLIC_BACKEND_URL`.

## Error handling
- Throw in `async` Server Components — Next.js catches it and renders `error.tsx`.
- Always check `res.ok` before `.json()`.
- Use `notFound()` from `next/navigation` for 404 cases.

## Caching (Next.js 16)
Next.js 16 changes default caching behavior from v14. Check `web/node_modules/next/dist/docs/` for the current defaults before assuming cached or uncached behavior.

## tRPC (preferred for typed API calls)

For calls to the Go backend that benefit from end-to-end type safety, use tRPC instead of bare `fetch`.

**When to use tRPC vs. plain `fetch`:**
- Use tRPC when calling procedures already defined in `server/routers/` — you get compile-time type inference and no manual `res.json()` casting.
- Use plain `fetch` for one-off external APIs, webhooks, or cases where a tRPC router would be disproportionate overhead.

**Server Components** — use `createServerCaller` from `lib/trpc/server.ts`:
```tsx
import { createServerCaller } from '@/lib/trpc/server'

export default async function HealthPage() {
  const caller = await createServerCaller()
  const health = await caller.health.query()
  return <p>Status: {health.status}</p>
}
```

**Client Components** — use `trpc.<router>.<procedure>.useQuery()` or `useMutation()` from `lib/trpc/client.tsx`:
```tsx
'use client'
import { trpc } from '@/lib/trpc/client'

export function HealthStatus() {
  const { data, isLoading, isError } = trpc.health.query.useQuery()
  if (isLoading) return <p>Loading…</p>
  if (isError) return <p>Error</p>
  return <p>Status: {data?.status}</p>
}
```

See [`docs/trpc.md`](trpc.md) for full setup details, context, protected procedures, and how to add new routers.

## Calling the Go API from the server — `backendFetch` (`lib/api.ts`)

Every server-side call to the Go API goes through `backendFetch(path, init)`. It prefixes `BACKEND_URL`, sets `cache: 'no-store'`, and sends the signed-in user's **Firebase session cookie as the bearer token** — the API's `FirebaseAuth` middleware accepts it, so protected routes work from Server Components, Server Actions and tRPC exactly as they do from the mobile app. With nobody signed in, no `Authorization` header is sent.

```ts
import { backendFetch } from '@/lib/api'

const res = await backendFetch('/api/v1/me')
const res2 = await backendFetch('/api/v1/me', { method: 'PUT', body: JSON.stringify({ name }), headers: { 'Content-Type': 'application/json' } })
```

`lib/api.ts` imports `server-only`; importing it from a Client Component fails the build.

### A typed utility on top (`lib/user-profile.ts`)

For calls that don't warrant a tRPC procedure, wrap `backendFetch` in a typed function in `lib/`:

```ts
export async function fetchUserProfile(): Promise<UserProfile> {
  const res = await backendFetch('/api/v1/me')
  if (!res.ok) throw new Error(`Failed to fetch user profile: ${res.status} ${res.statusText}`)
  const body = (await res.json()) as { data?: { uid: string; email?: string; name?: string } }
  if (!body.data) throw new Error('Backend response missing data envelope')
  const { uid, email = '', name } = body.data
  return { uid, email, displayName: name || email }
}
```

Key rules:
- Always assert `res.ok` before `res.json()`.
- Unwrap the Go backend's `{ "data": ... }` envelope, and map its field names (`name`) onto the UI's (`displayName`).
- Test it by mocking `./api` (`lib/user-profile.test.ts`); test `backendFetch` itself by mocking `./session` and `fetch` (`lib/api.test.ts`).

### Server Component with fallback

`app/(dashboard)/dashboard/page.tsx` calls `fetchUserProfile` and falls back to session data when the backend is unreachable:

```tsx
export default async function DashboardPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const fallbackProfile: UserProfile = {
    uid: session.uid,
    email: session.email ?? '',
    displayName: session.name ?? session.email ?? 'User',
  }

  let profile: UserProfile = fallbackProfile
  try {
    profile = await fetchUserProfile()
  } catch {
    profile = fallbackProfile
  }

  return <ProfileCard profile={profile} />
}
```

`ProfileCard` (`app/(dashboard)/dashboard/ProfileCard.tsx`) is a pure Server Component — no `"use client"` directive — that receives a `UserProfile` prop and renders it.

> Auth note: the page reads the signed-in user with `getSession()` (Firebase session cookie, see [auth](auth.md)).
