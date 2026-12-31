# Car Faults API

Backend for **Auto Crónica** - a SaaS focused on **chronic reliability by vehicle model**: what typically fails on a given make / model / year / engine, how severe it is, typical cost and how it gets fixed.

Initial market: **Portugal** (later ES/FR). Product languages: `pt-PT`, `pt-BR`, `en-GB`, `en-US`, `es-ES`, `es-MX`, `fr-FR`, `de-DE` and `it-IT`.

## What we are

Structured answers to: _before you buy (or if you already own the car), what are the known chronic issues for this model, symptoms, typical cost, and community fixes?_

Example value:

| Model        | Typical issues                                      |
| ------------ | --------------------------------------------------- |
| VW Polo 6N1  | Weak 1.0 engine; high consumption; gearbox problems |
| Peugeot 206  | Chronic axles                                       |
| Renault Clio | Electrical; interior plastics                       |

## What we are not

We do **not** provide VIN history, odometer fraud checks, or accident records for a specific vehicle (that problem space belongs to services like carVertical / Certidão / IPO).

## Problem we solve

Known-issue information is fragmented across forums, YouTube, ADAC/TÜV reports, and Facebook groups. Buyers and used-car owners often discover chronic faults too late. We consolidate that into one place.

## Stack

| Layer    | Technology                                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| API      | NestJS + TypeORM + PostgreSQL                                                                                                        |
| Cache    | Redis (cached lookup responses by model)                                                                                             |
| Auth     | Google OAuth (JWT cookie); avatars are the Google account picture URL, no avatar upload endpoint                                     |
| Storage  | Cloudflare R2 - `POST /v1/storage/comment-images` (JWT, any signed-in user) and `POST /v1/storage/vehicle-images` (JWT + admin only) |
| Frontend | Next.js (consumes this API)                                                                                                          |
| AI       | [`car-faults-ai-api`](../car-faults-ai-api) sidecar - see [AI provider](#ai-provider) below                                          |
| Runtime  | Distroless Docker image (optional)                                                                                                   |

## MVP (Phase 1)

1. Lookup by make, model, year, and engine
2. Cache flow: Redis → Postgres → AI (on miss), then persist and cache
3. Response: `known_issues` + `tech_specs`
4. Google login
5. Reviews and comments on issues
6. Fixes (AI-generated and/or user-submitted)
7. Vehicle photo uploads → R2

## Lookup flow

```
User (make + model + year + engine)
        │
        ▼
API lookup
        │
        ├─ Redis HIT ──────────────────────────► cached JSON
        │
        ├─ Redis MISS → Postgres HIT ─► warm Redis ► JSON
        │
        └─ Postgres MISS → AI
                │
                ▼
          Persist model + issues + fixes
          Warm Redis → JSON response
```

Authenticated users can then review issues, comment, link a model to “my car”, upload photos, and view or suggest fixes.

AI content is marked as generated, sources are stored when available, and product copy should treat results as indicative - not a substitute for a mechanic. `sources` can include `https://` URLs when the AI provider names a real one; entries are otherwise a short source name.

## AI provider

This API never calls an AI vendor directly - lookups and translations are delegated to the [`car-faults-ai-api`](../car-faults-ai-api) Python sidecar over HTTP.

| Variable           | Purpose                                                                             |
| ------------------ | ----------------------------------------------------------------------------------- |
| `AI_PROVIDER`      | `stub` (canned responses, default outside production) or `http` (calls the sidecar) |
| `AI_API_URL`       | Sidecar lookup endpoint, e.g. `http://localhost:8000/lookup`                        |
| `AI_TRANSLATE_URL` | Sidecar translate endpoint, e.g. `http://localhost:8000/translate`                  |
| `AI_MAINTENANCE_URL` | Sidecar maintenance explanation endpoint, e.g. `http://localhost:8000/maintenance/explain` (optional; the explanations endpoint returns 503 when unset) |
| `AI_MAINTENANCE_TRANSLATE_URL` | Sidecar maintenance translation endpoint, e.g. `http://localhost:8000/maintenance/translate` (optional; when unset, explanations are generated again for each language instead of translated) |
| `AI_API_KEY`       | Optional bearer token sent to the sidecar                                           |

**In production (`NODE_ENV=production`), `AI_PROVIDER` must be `http`** - the app refuses to boot with the stub provider outside local/test environments, so lookups can never silently return fake AI content in prod. See `src/ai/ai-lookup-provider.factory.ts` and `src/ai/ai-translate-provider.factory.ts`.

## Getting started

```bash
npm install
```

```bash
# development
npm run start

# watch mode
npm run start:dev

# production
npm run start:prod
```

Port and CORS origins come from `PORT` and `CORS_ORIGINS` in `.env` (required).

### Database & cache (Docker)

`docker-compose.yml` provisions PostgreSQL, Redis, and (in development) the API itself, wired together on one network.

```bash
cp .env.example .env
docker compose down && docker compose up -d --build
docker compose ps              # postgres, redis and api should be "healthy" / running
docker compose logs -f api
```

The `api` service runs on `node:24-bookworm-slim` (not the Distroless image - dev needs a shell, `pino-pretty` and `--watch`), mounts the repo as a bind volume, and runs `npm run start:dev`. Inside the container `DATABASE_HOST`/`REDIS_HOST` are overridden to `postgres`/`redis` (Postgres and Redis are separate containers, so `localhost` would point at the `api` container itself). `api_node_modules` is a named volume so the container's `node_modules` never mixes with the host's. `--build` only affects `postgres`/`redis` image pulls here - the `api` service is source-mounted dev tooling, not a built image, so `--build` is a no-op for it; edit and save files as usual and `--watch` picks them up.

Run migrations inside the container:

```bash
docker compose exec api npm run migration:run
```

Prefer running the API on the host instead of in Docker? That still works - just set `DATABASE_HOST=localhost` and `REDIS_HOST=localhost` in `.env` and run `npm run start:dev` as usual; only skip starting the `api` service (`docker compose up -d postgres redis`).

### Storage (Cloudflare R2)

Both endpoints share the same `R2_*` bucket configuration; `R2_PUBLIC_BASE_URL` is also the value returned `url`s must resolve under.

- `POST /v1/storage/comment-images` - JWT, any signed-in user, multipart, `image/jpeg|png|webp`, max 5 MB.
- `POST /v1/storage/vehicle-images` - JWT + admin only, same constraints; used by the admin panel to set a vehicle model's catalog photo.

There is no avatar upload endpoint - user avatars are the Google account picture URL returned by OAuth.

### Cursor pagination

List endpoints use cursor pagination instead of page numbers. Each accepts optional `cursor` and `limit` query params and returns `{ items, nextCursor }`.

- First request: call without `cursor`.
- Next page: pass the previous response's `nextCursor` as the `cursor` query param.
- Last page: `nextCursor` is `null` - stop paging.
- `cursor` is an opaque, resource-specific token; an invalid or malformed cursor returns `400 Bad Request`.
- `limit` is optional and capped per resource - see the table below. Swagger (`/docs`) is the source of truth for each endpoint's request/response schema.

| Endpoint                          | Default `limit` | Max `limit` |
| --------------------------------- | --------------: | ----------: |
| `GET /v1/fixes`                   |              20 |         100 |
| `GET /v1/reviews`                 |              20 |         100 |
| `GET /v1/comments`                |              20 |         100 |
| `GET /v1/user-vehicles`           |              20 |         100 |
| `GET /v1/activity-logs/favorites` |              20 |         100 |
| `GET /v1/admin/known-issues`      |              20 |         100 |
| `GET /v1/admin/vehicle-models`    |              20 |         100 |
| `GET /v1/platform/faults`         |               9 |          48 |
| `GET /v1/platform/vehicles`       |              50 |         200 |

### Useful URLs

The API listens on `PORT` from `.env` (the web app's `.env.example` defaults `NEXT_PUBLIC_API_URL` to `http://localhost:3001`).

| Resource     | URL                                    |
| ------------ | -------------------------------------- |
| Health       | `GET http://localhost:$PORT/v1/health` |
| Swagger UI   | `http://localhost:$PORT/docs`          |
| OpenAPI JSON | `http://localhost:$PORT/docs-json`     |

All API routes are versioned under `/v1`.

## Tests

```bash
# unit tests
npm run test

# e2e tests
npm run test:e2e

# coverage (prints a Coverage summary at the end)
npm run test:coverage
```

Global coverage (statements, branches, functions, lines) must stay at **90%+**. `npm run test:cov` is a legacy alias for `npm run test:coverage`. PRs and pushes to `main` run `npm run test:cov` in CI and fail below that threshold.

## Docker

```bash
docker build -t car-faults-api .
docker run --rm -p 3001:3001 --env-file .env car-faults-api
```

Multi-stage build onto a distroless nonroot image - no shell in the runtime layer. Postgres, Redis and TypeORM migrations stay outside this image; keep using `docker-compose.yml` and `npm run migration:run` as today.

## License

Proprietary - All Rights Reserved (Daniel Fonseca da Silva). See [LICENSE](LICENSE).
Use and run allowed; modification and derivative works require written permission.

You may use and run this software. You may **not** modify it or create derivative works without prior written permission from the copyright holder.
