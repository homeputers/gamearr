---
"@gamearr/api": minor
"@gamearr/worker": minor
"@gamearr/web": minor
---

Add a "refresh metadata" action for selected games or all games (from the Games section and each game page), running asynchronously via a worker queue to re-fetch metadata from configured providers. The Activity page now surfaces background job status (manual import, metadata refresh, hashing, scans) alongside downloads.