# Production image for the API. Platform-neutral: any container host
# (Railway, Fly.io, Render, Cloud Run, ECS, Kubernetes, a VPS with Docker)
# can build or pull it. See RUNBOOK.md → "Deploying the backend".
#
# The image holds two static binaries:
#   /api       the HTTP server (default command)
#   /migrate   the goose CLI, with every SQL migration embedded
# Run migrations as the platform's pre-deploy / release step, inside the
# platform's network, with the same env as the API:  /migrate up
#
# Base images are pinned by digest; Renovate keeps the digests current.

FROM golang:1.26-alpine@sha256:7092ef53ed1c692a612acc4547cd4f7779deff8936f5e12bd0da12e61fc06b95 AS build
WORKDIR /src

# Download modules in their own layer so source edits don't refetch them.
COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/api ./cmd/api \
 && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/migrate ./cmd/migrate

# Static, shell-less runtime with CA certificates (outbound HTTPS to Firebase,
# Mailjet, R2, ipapi) and tzdata. Runs as an unprivileged user.
FROM gcr.io/distroless/static-debian12:nonroot@sha256:afa5c872c891853ca7fcf1f12c3edb23f7eeef36189728842dd51042ff57f7ab
COPY --from=build /out/api /api
COPY --from=build /out/migrate /migrate
# Sentry tags every event with this release; CI passes the commit SHA.
ARG SENTRY_RELEASE=""
ENV SENTRY_RELEASE=${SENTRY_RELEASE}
USER nonroot:nonroot
# The API listens on $PORT (default 8080); most platforms set PORT themselves.
EXPOSE 8080
# CMD, not ENTRYPOINT: platforms override the command to run /migrate.
CMD ["/api"]
