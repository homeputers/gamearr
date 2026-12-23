# Single-admin Compose installation

Use Docker Compose v2 and the root `docker-compose.yml`. Start with a copy of `.env.example`. Set these values in `.env` before starting services.

- Generate separate values for `POSTGRES_PASSWORD`, `AUTH_TOKEN`, and `SETTINGS_KEY` using `openssl rand -hex 32`. An existing instance must retain its database password and settings key.
- Run `docker run --rm -it caddy:2-alpine caddy hash-password`. Store the resulting bcrypt hash in single quotes as `ADMIN_PASSWORD_HASH`. Your browser login is `admin` with the password you entered.
- Set absolute host paths for `LIB_ROOT`, `DOWNLOADS_ROOT`, and `DATA_ROOT`. Create all three directories. The library is writable by the worker. The downloads mount is read-only. The application stores settings, activity, and DAT files under the data mount. To use manual import, also set `IMPORT_ROOT` and create that directory; it is mounted at `/import` in both the API and the worker.
- Set `QBIT_REMOTE_ROOT` to the download root as qBittorrent sees it. For example, if qBittorrent reports `/torrents/completed/Title`, map its `/torrents` directory to the worker's `/downloads` and use `QBIT_REMOTE_ROOT=/torrents`.
- For published images set `GAMEARR_VERSION` to the image version without the `v` prefix, for example `0.2.1`, then run `docker compose pull && docker compose up -d`. New releases publish images for Linux AMD64 and ARM64. For a checkout use `docker compose build api worker web && docker compose up -d --no-build`.

Open the web interface on port 5173. The default bind is loopback. For NAS access, forward through a TLS reverse proxy to that port. HTTP Basic authentication requires an encrypted connection when crossing a network.

Add a library using its container path, for example `/library/NES`. Scan it, then upload and activate a platform DAT to verify the files. Configure the qBittorrent Web UI address and credentials under Providers and add a Torznab or RSS indexer. From Search, choose a destination library and a result. Check Activity for queue failures and retries.

To import files you already have, open Wanted → Missing and choose Manual import. Enter a source directory that is visible to both the API and the worker (a path under `/import`). gamearr lists the files, infers each game from the filename and DAT hashes (including inside `.zip` archives), and lets you correct, exclude, or batch-map files before enqueueing the move.

## Upgrade

Stop the old writers and back up their database, library, download settings, DAT files, and encryption key before changing images. For the former root Compose stack, keep the same Compose project name to reuse its database volume. For an installation using a host-mounted PostgreSQL directory, restore its logical dump into the new Postgres service before running the migration service. An empty database produces a fresh catalog.

Copy the old `settings.json` and `activity.json` into the new data directory and preserve DAT paths recorded in PostgreSQL. Existing library paths must resolve inside the configured library root. If an older installation used other absolute paths, mount the library and data at those original locations in a Compose override and set matching container environment variables across migrate, API, and worker.

Run `docker compose up migrate` first and inspect its exit status. Preflight inventories stored paths and stops on unreadable settings, missing files, or failed migration history. Legacy DAT rows are staged and restored into per-platform snapshots. For an earlier failed migration, restore a pre-failure backup before retrying. Once migration succeeds, start the stack with `docker compose up -d`. See [backup and restore](backup-restore.md).
