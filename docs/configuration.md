# Compose configuration

Use the root Compose file and [installation guide](installing.md).

| Variable | Purpose |
| --- | --- |
| `GAMEARR_VERSION` | Published image version. The local build uses `dev`. |
| `POSTGRES_PASSWORD` | Shared password for Postgres and the internal connection URL. Use a hex value on new installations. |
| `AUTH_TOKEN` | Internal bearer credential shared by Caddy and the API. |
| `ADMIN_PASSWORD_HASH` | Bcrypt hash for the browser's `admin` account. |
| `SETTINGS_KEY` | Key needed to read the existing settings. Preserve it when upgrading or restoring. |
| `LIB_ROOT` | Host library directory, mounted at `/library`. The worker has write access. |
| `DOWNLOADS_ROOT` | Host directory containing qBittorrent payloads, mounted read-only at `/downloads` in the worker. |
| `QBIT_REMOTE_ROOT` | Absolute path reported by qBittorrent for the same payload directory. |
| `DATA_ROOT` | Host directory for settings, DAT files, and activity history, mounted at `/data`. |
| `IMPORT_ROOT` | Optional host directory for manual-import sources, mounted read-only at `/import` in the API and read-write at `/import` in the worker. Manual import can only read paths visible to both the API and the worker, so point the source path at a directory under this mount (or another path mounted into both services). |
| `WEB_BIND` | Host bind address. Defaults to loopback. |
| `WEB_PORT` | Host port. Defaults to 5173. |
| `MAX_DAT_UPLOAD_MB` | Maximum DAT upload size. Defaults to 512. |
| `DAT_PRUNE_KEEP` | Number of inactive DAT snapshots to keep per platform. Defaults to 2. |

Configure provider keys, indexers, and the qBittorrent Web UI under Settings. Credential fields indicate whether a value is configured. Leave password fields empty to retain the saved credentials.

Local development uses the database and Redis URLs in `.env`. The Compose deployment provides those URLs internally.
