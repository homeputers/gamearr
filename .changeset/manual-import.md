---
"@gamearr/domain": minor
"@gamearr/api": minor
"@gamearr/worker": minor
"@gamearr/web": minor
"@gamearr/adapters": minor
---

Add Radarr-style manual import: point at a directory (including .zip archives), infer each game by filename and DAT hash, map/exclude/batch-map files, then move them into the target library and link them to a game with region support. Imported games also get their metadata enriched from configured providers.