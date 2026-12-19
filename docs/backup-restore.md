# Backup and restore

From the Compose checkout, run `python3 infra/release/manage.py backup /path/to/new-backup`. Choose a new directory outside the library and data trees. Writers and Redis stop while the command copies the library, DATs, settings, activity, Redis queue data, and a PostgreSQL custom-format dump. Services restart on success. A failed operation leaves writers stopped and reports the failing command.

Keep a separate protected copy of the installation's environment file, particularly its settings key. The external qBittorrent instance owns its seed files and client configuration. Back those up with the client.

For recovery, provision an empty instance with the original credentials and mounted paths. Run `python3 infra/release/manage.py restore /path/to/backup`. Restore requires a complete backup, empty application storage, and an empty database. Use a trusted backup. Compare artifact paths and hashes after startup and check Activity for interrupted work.
