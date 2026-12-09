# Deploy examples

Starter configs for running the backend on a specific platform. Nothing here
is used as-is: copy the one you need to where its recipe says, and fill in
the placeholders. They live outside `backend/` and the repository root so no
platform detects and applies one by accident.

| File | Platform | Copy to |
|---|---|---|
| `railway.json` | Railway | `backend/railway.json` |
| `render.yaml` | Render (Blueprint) | `render.yaml` at the repository root |
| `fly.toml` | Fly.io | `backend/fly.toml` |
| `docker-compose.prod.yml` | A VPS with Docker Compose | the server |

Every one of them maps the same deploy contract (image, `/api`, `/migrate up`
before traffic, `/health`, env) — see
[RUNBOOK.md → Deploying the backend](../../RUNBOOK.md#deploying-the-backend)
for the contract and step-by-step recipes, Cloud Run and Kubernetes included.
