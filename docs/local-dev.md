# Local Development

## Prerequisites

- [Node.js](https://nodejs.org/) 24 LTS
- [pnpm](https://pnpm.io/)
- [Docker Compose](https://docs.docker.com/compose/)

## Setup

1. Copy `.env.example` to `.env` and adjust values as needed.
2. Start PostgreSQL and Redis:
   ```bash
   pnpm dev:infra:core
   ```
3. Install dependencies:
   ```bash
   pnpm -w install
   ```
4. Apply migrations, then run the API, worker, and web from source:
   ```bash
   pnpm migrate
   pnpm dev:local
   ```

The web app is at <http://127.0.0.1:5174> and the API is at <http://127.0.0.1:3000>. `dev:local` builds workspace packages once and then watches API, worker, web, and package source for changes. It uses Docker only for PostgreSQL and Redis. Stop an existing API process on port 3000 before starting a second copy.

Individual apps can be started with `pnpm dev:api`, `pnpm dev:worker`, or `pnpm dev:web` after the workspace build.

The local API can run on localhost with an unset `AUTH_TOKEN`. Use the authenticated Compose deployment for network access.
