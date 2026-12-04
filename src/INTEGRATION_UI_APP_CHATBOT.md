# Hybrid Architecture: AI-Chatbot (Beven) + LociStoaDEV (Jkamaryt)

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                         SwiftUI (LociStoaDEV)                         │
│  ┌──────────────┐         HTTP/HTTPS requests         ┌──────────────┐ │
│  │ ChatView.swift│ ────────────────────────────────▶ │              │
│  │ APIClient.swift│                                 │  FastAPI     │
│  │ SSEClient.swift│ ◀─────────────────────────────── │  AI-Chatbot  │
│  └──────────────┘        SSE streaming / REST          │  (Beven)     │
│                                                        └──────────────┘
│  ┌──────────────┐         ┌──────────────┐
│  │ SearchView.swift       │  Vector DB (Chroma)
│  │ ...                   │  (local)
│  └──────────────┘         └──────────────┘
└─────────────────────────────────────────────────────────────────────┘
```

## Repository Sources

| Folder | Repo | Purpose |
|--------|------|---------|
| `src/beven/` | `bmpofu-create/AI-Chatbot` | FastAPI backend + vector DB + local LLM |
| `src/jkamaryt/` | `Jkamaryt/LociStoaDEV` | SwiftUI iOS/macOS client |

## Endpoint Portability Assessment

### ✅ HIGHLY PORTABLE

1. **`GET /health`** — Simple health check. Portable.
2. **`GET /sources`** — Source metadata. Portable.
3. **`GET /highlights`** — Event data. Portable.
4. **`POST /ingest`** / `POST /ingest/{source}` — Admin-only. Optional portability (auth via `X-API-Key`).
5. **`GET /search`** — Vector search. Requires the AI-Chatbot vector DB to be running or a local backend (Chroma/pgvector) shared via network.

### ⚠️ MODERATELY PORTABLE

6. **`POST /chat`** — Streaming chat via **Server-Sent Events (SSE)**. This is the most complex endpoint:
   - Uses SSE format: `data: {...}\n\n`
   - Event types: `status`, `token`, `sources`, `done`, `error`
   - Requires streaming HTTP in the Swift client (URLSession with `URLSession.AsyncSequence` or manual SSE parsing).

### ❌ NOT PORTABLE (by design)

7. **Local LLM (Ollama/Transformers)** — Runs on the AI-Chatbot machine. The Swift app should NOT run the model; it only calls the API.

8. **Chroma DB** — Runs locally in the AI-Chatbot container. Swift app does not need access.

## Proposed Hybrid Architecture

### Backend (Beven) — `/src/beven/`
- FastAPI app with all RAG logic
- Ingestion + scheduling
- Vector store (Chroma)
- Local LLM inference
- Serves chat UI at `GET /`

### Frontend (Jkamaryt) — `/src/jkamaryt/`
- SwiftUI views adapted to consume the AI-Chatbot API
- `APIClient` for REST calls
- `SSEClient` for streaming chat
- `ChatView` to render conversation

### Communication
- REST endpoints: JSON over HTTP
- Streaming: SSE on `POST /chat`
- Auth: `X-API-Key` header for ingest endpoints (admin); chat is public

## Where API Endpoints May Be Modified

### Primary Definition — `/src/beven/` (FastAPI backend, AI-Chatbot)

All REST and SSE endpoints are defined in **`src/beven/main.py`**:

| Endpoint | Method | Line | Purpose |
|----------|--------|------|---------|
| `GET /` | GET | L36 | Serve the static UI / API root |
| `GET /health` | GET | L44 | Health check |
| `GET /highlights` | GET | L55 | Upcoming Michigan Tech events |
| `GET /sources` | GET | L64 | List configured sources |
| `POST /chat` | POST | L73 | Streaming chat via Server-Sent Events |
| `POST /ingest` | POST | L83 | Ingest all configured sources (admin) |
| `POST /ingest/{source_name}` | POST | L93 | Ingest a single source by name (admin) |
| `GET /search` | GET | L102 | Vector search (Chroma/pgvector backend) |

Supporting files where endpoint **behavior** (not just route declaration) can be modified:

- **`src/beven/config.py`** — `settings` object, `SOURCES` list, `admin_api_key`, `stats()`
- **`src/beven/events.py`** — `upcoming_events()`, `answer_about()`, `_stream_chat()` (SSE event generation)
- **`src/beven/ingest.py`** — `ingest_all()`, `ingest_one()` (backend for `/ingest` endpoints)
- **`src/beven/store.py`** / **`store_chroma.py`** / **`store_pg.py`** — `search()`, `list_texts()`, `upsert_doc()`, `prune_source()` (vector-store backing for `/search`)
- **`src/beven/embed.py`** — `embed()` (embedding model used by RAG/chat)
- **`src/beven/.env.example`** — environment variables (CORS origins, admin API key)

### Alternative Backend — `src/mtu-assistant/app/main.py`

A second FastAPI app exposing the same endpoint contract (`/`, `/health`, `/highlights`, `/sources`, `/search`, `/chat`, `/ingest`). Modify here only if the architecture is switched to the MTU assistant backend.

### Client-Side Consumption — `/src/jkamaryt/` (SwiftUI client)

Endpoints are consumed (and may require client updates if signatures change) in:

- **`LociStoaDEV/APIClient.swift`** — REST calls (`URLSession` + `JSONDecoder`)
- **`LociStoaDEV/SSEClient.swift`** — SSE streaming for `POST /chat`
- **`LociStoaDEV/ChatView.swift`** — renders conversation from streamed events

### Communication Layer Notes

- REST endpoints: JSON over HTTP (both GET and POST)
- Streaming: SSE on `POST /chat` (`text/event-stream`)
- Auth: `X-API-Key` header for `/ingest` admin endpoints; chat is public
- CORS is configured in `src/beven/main.py` via `allow_origins=["*"]`

## Next Steps

1. **Stand up Beven backend** on a local machine / Docker host:
   - `docker-compose up -d db`
   - `uvicorn app.main:app --host 127.0.0.1 --port 8000`
2. **Run first ingest**: `POST /ingest`
3. **Verify** `GET /health` returns chunk count > 0.
4. **Implement Swift `APIClient`**:
   - GET endpoints → `URLSession` + `JSONDecoder`
   - POST /chat → `URLSession.AsyncSequence` for SSE or manual event parsing
5. **Implement Swift `ChatView`** using the SSE stream events.
6. **Add CORS**: set `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173` (or port used by Swift simulator/webview).
7. **Wire up authentication** for admin endpoints (`/ingest`) via shared API key (e.g., environment or keychain).

---

*Assessment date: 2026-12-01 · Source repos: `bmpofu-create/AI-Chatbot`, `Jkamaryt/LociStoaDEV`*
