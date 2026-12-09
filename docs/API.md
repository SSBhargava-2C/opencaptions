# OpenCaptions HTTP API (v1)

The `opencaptions ui` server exposes a small REST API so another client, such as a
mobile app, can upload videos, start captioning, follow progress and fetch the
results. The web page uses the same API, so both always show the same videos and jobs.

## Running it

```bash
# This computer only (default)
bun run packages/cli/src/index.ts ui

# Let phones on the same network reach the API
bun run packages/cli/src/index.ts ui --host 0.0.0.0 --no-open
```

With `--host 0.0.0.0` the server prints the addresses phones can use and the API token:

```
API for other devices (same network):
  http://192.168.1.20:4173/api/v1
  Header: Authorization: Bearer <token>
```

## Authentication

Every request from another device needs the token:

```
Authorization: Bearer <token>
```

- The token is created on first start and saved in `~/.opencaptions/api-token`
  (readable by your user only). Set `OPENCAPTIONS_API_TOKEN` to use your own.
- Media players that cannot set headers may pass `?token=<token>` on `GET` requests,
  for example `.../source?token=...`.
- Without a valid token the API answers `401`.
- The web page, and anything that reads files by path, works only from a browser on
  the computer running the server. Other devices can never pass file paths: options
  such as `fontsDir`, `referenceText` and `output` are ignored for them.

The server uses plain HTTP and is meant for a trusted local network. Do not expose it
to the internet. A hosted version needs HTTPS and real user accounts.

## Data model

Video:

```json
{
  "id": "343ee8a6-…",
  "name": "ipl-sample2.mp4",
  "size_bytes": 48211234,
  "width": 1920,
  "height": 1080,
  "duration": 260.1,
  "created_at": "2026-12-09T12:30:00.000Z",
  "has_captions": true,
  "caption_count": 48,            // detail view only, when captions exist
  "speaker_count": 1,             // detail view only
  "word_count": 512,              // detail view only
  "latest_job": { …Job } | null,
  "urls": {
    "source": "/api/v1/videos/{id}/source",
    "cwi": "/api/v1/videos/{id}/cwi" | null,
    "captioned": "/api/v1/jobs/{jobId}/output" | null
  },
  "jobs": [ …Job ]                // detail view only, newest first
}
```

Job:

```json
{
  "id": "9b1c…",
  "video_id": "343ee8a6-…",
  "status": "queued" | "running" | "done" | "error",
  "step": 2,                      // 0 until the first step starts
  "step_total": 5,
  "label": "Detecting speakers",  // human-readable current step
  "percent": 43.3,                // 0–100, weighted by typical step length
  "error": null | "Your ffmpeg was built without libass…",
  "created_at": "…", "started_at": "…" | null, "finished_at": "…" | null,
  "output_url": "/api/v1/jobs/{id}/output" | null,
  "log": ["[1/5] Transcribing speech...", …]   // only with ?log=1
}
```

Jobs run one at a time. Others wait as `queued`. The steps are: 1 transcribe,
2 detect speakers, 3 read tone/pitch/emotion, 4 build captions, 5 burn into video.

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | `{ "ok": true, "version": "0.1.0" }` |
| GET | `/api/v1/videos` | List videos, newest first: `{ "videos": [Video] }` |
| POST | `/api/v1/videos` | Upload a video, returns `201` + Video |
| GET | `/api/v1/videos/{id}` | Video detail, including all jobs |
| DELETE | `/api/v1/videos/{id}` | Remove (deletes uploaded files). `409` while a job is active |
| POST | `/api/v1/videos/{id}/jobs` | Start captioning, returns `202` + Job. `409` + `{job}` if one is already active |
| GET | `/api/v1/videos/{id}/jobs` | `{ "jobs": [Job] }` |
| GET | `/api/v1/jobs/{id}` | Job progress. Add `?log=1` for the log lines |
| GET | `/api/v1/videos/{id}/cwi` | The CWI caption file (`application/json`), `404` until captioned |
| GET | `/api/v1/videos/{id}/source` | The original video (supports `Range`) |
| GET | `/api/v1/jobs/{id}/output` | The captioned MP4 (supports `Range`) |

### Upload

Either send the raw file as the body with the name in the query string (best for
large files, as it is streamed straight to disk):

```bash
curl -X POST "http://HOST:4173/api/v1/videos?name=match.mp4" \
  -H "Authorization: Bearer $TOKEN" \
  --data-binary @match.mp4
```

or as `multipart/form-data` with a `file` field:

```bash
curl -X POST "http://HOST:4173/api/v1/videos" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@match.mp4"
```

Accepted types: mp4, mov, mkv, webm, m4v, avi, up to 8 GB.

### Start captioning

```bash
curl -X POST "http://HOST:4173/api/v1/videos/$VIDEO/jobs" \
  -H "Authorization: Bearer $TOKEN" -H "content-type: application/json" \
  -d '{"options": {"position": "bottom", "speakers": 2, "box": true}}'
```

All options are optional:

| Option | Type | Meaning |
|---|---|---|
| `position` | `"bottom"` \| `"middle"` \| `"top"` | Where captions sit |
| `speakers` | 1–99 | Known speaker count. `1` skips speaker detection, so it's faster |
| `box` | boolean | Dark background behind captions |
| `fontSize` | 8–400 | Text size in px |
| `maxChars` | 8–120 | Characters per line |
| `marginV`, `marginL`, `marginR` | px | Spacing from the edges |
| `regen` | boolean | Re-transcribe even if captions exist (the old file is backed up) |

If captions already exist and `regen` is not set, only the burn step runs, which is
quick.

### Follow progress

Poll every 1–2 seconds until `status` is `done` or `error`:

```bash
curl "http://HOST:4173/api/v1/jobs/$JOB" -H "Authorization: Bearer $TOKEN"
```

Progress is stored in the library database, so it survives the app closing or the
page reloading. If the server restarts mid-job, that job ends as `error` with an
"Interrupted" message and can be started again.

## Storage

- Database: `~/.opencaptions/library.db` (SQLite). Override the folder with `OPENCAPTIONS_HOME`.
- Uploaded videos go in `~/.opencaptions/uploads/<id>/<name>`, with their
  outputs next to them: `<name>.cwi.json`, `<name>.vtt`, `<name>.captioned.mp4`.
- Videos uploaded before the library existed are imported automatically on start.
