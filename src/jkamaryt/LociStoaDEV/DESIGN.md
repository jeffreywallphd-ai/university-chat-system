# DESIGN.md � LociStoaDEV Client Architecture

> Draft document � content pending refinement.

## 1. Purpose and Scope

- **Repository**: `Jkamaryt/LociStoaDEV`
- **Folder**: `src/jkamaryt/LociStoaDEV`
- **Platform**: SwiftUI (iOS / macOS)
- **Current phase**: Prototype UI scaffold with partial backend-integration scaffolding planned via `COMM.md`.

This document describes the architecture of the LociStoaDEV client folder: its components, technologies in use, data flow, and examples.

### 1.1 Technologies in Use

| Category | Technology | Where / How Used |
|----------|-----------|------------------|
| **Language** | Swift 5+ | All `.swift` source files |
| **UI Framework** | SwiftUI | `MyApp.swift`, `ContentView.swift`, all view files (`@ViewBuilder`, `@State`, `@ObservedObject`, `@Environment`) |
| **Networking** | `URLSession` | REST calls (`GET /health`, `GET /sources`, `POST /ingest`, `GET /search`, `GET /highlights`) |
| **Streaming** | `URLSession.AsyncSequence` | SSE client for `POST /chat` streaming events (`status`, `token`, `sources`, `done`, `error`) |
| **JSON Parsing** | `JSONDecoder` | Decoding REST JSON responses into Swift model types |
| **State Management** | `@State`, `@ObservedObject`, `@Environment`, `@Binding` | View state (admin auth, to-do items, SSE event stream) |
| **Asset Catalog** | `Assets.xcassets` | Colors (`lociBackground`, `lociAccent`), images (`campus_map`) |
| **Foundation** | `Date`, `UUID`, `SecureField`, `ColorPicker`, `DatePicker` | To-do item models, admin PIN entry, branding color pickers |
| **Secure Storage** | Keychain (planned) | Admin `X-API-Key` storage for ingest endpoints (per COMM.md) |
| **Platforms** | iOS / macOS | `#if os(iOS)` conditional compilation blocks |
| **Backend Target** | FastAPI (AI-Chatbot / Beven) | `src/beven/main.py` � REST + SSE endpoints consumed by client |
| **Vector DB (backend)** | Chroma / pgvector | Backend-only; client does not access directly |

## 2. Entry Point

- `MyApp.swift` � SwiftUI app entry (`@main struct MyApp: App`) hosting `ContentView()`.
- `ContentView.swift` � root view hosting a `TabView` with tabs:
  - `HomeView()` (referenced; file not yet present in folder)
  - `ScheduleView()`
  - `MapView()`
  - `CareerFairView()`
  - `CommonLinksView()`

## 3. Planned View Components

- `ChatView.swift` � chatbot conversation view (planned; consumed `SSEClient` events).
- `AdminSettingsView.swift` � admin PIN authentication + tenant branding color pickers.
- `ScheduleView.swift` � upcoming classes UI.
- `ToDoList.swift` / `AddItemView.swift` � task management UI (in-memory model usage).
- `MapView.swift` / `MapImageView.swift` � campus map views.
- `CareerFairView.swift` � career fair information UI.
- `CommonLinksView.swift` � quick links UI.
- `ButtonStyles.swift` � custom SwiftUI `ButtonStyle`s (primary, secondary, bordered).

## 4. Key Design Decisions

### 4.1 SSE over WebSockets
- Chosen because the FastAPI backend uses **Server-Sent Events (`text/event-stream`)** on `POST /chat`.
- Swift supports `URLSession.AsyncSequence` natively (iOS 15+), avoiding third-party WebSocket libraries.
- Event format: `data: {json}\n\n` parsed manually; each event type mapped to a Swift enum (`ChatEvent`).

### 4.2 Public Chat, Admin-Ingest Auth
- **`POST /chat`** is **public** � no auth required. Simplifies UI flow; anyone can start a conversation.
- **`POST /ingest`**, **`POST /ingest/{name}`** require `X-API-Key` header. Client adds this conditionally based on user role/settings.
- Split auth model defined in `COMM.md` and enforced via `Depends(require_admin)` in `main.py`.

### 4.3 Static SwiftUI Views, Dynamic API Data
- Views are declarative SwiftUI layouts; data (event streams, search results, source lists) fetched at runtime from the backend.
- Backend may evolve (add sources, change event types) without recompiling iOS app, as long as JSON schema stays compatible.

### 4.4 CORS Configuration
- Backend: `src/beven/main.py` lines 28�33 sets `allow_origins=["*"]`.
- Client: mobile apps don't use CORS; backend permits all origins.
- If backend switches to restricted origins, adjust client base URL accordingly.

---
 
## 5. File Summary (`src/jkamaryt/LociStoaDEV/`)

| File | Role |
|------|------|
| `MyApp.swift` | `@main` app entry ? hosts `ContentView()` |
| `ContentView.swift` | Root view ? `TabView`: HomeView, ScheduleView, MapView, CareerFairView, CommonLinksView |
| `AdminSettingsView.swift` | Admin PIN + tenant branding color pickers (`ColorPicker`, `SecureField`) |
| `HomeView.swift` *(referenced)* | Not yet present in folder |
| `ScheduleView.swift` | Upcoming classes UI (e.g., CS 4601, CS 4800) |
| `ToDoList.swift` / `AddItemView.swift` | Task management (form: Picker, DatePicker, TextField) |
| `MapView.swift` / `MapImageView.swift` | Campus map views (image-based) |
| `CareerFairView.swift` | Career fair announcement UI |
| `CommonLinksView.swift` | Quick links (Official Site, News, Events, Library, Career Fair) |
| `ButtonStyles.swift` | Custom `ButtonStyle`s: `PrimaryButton`, `SecondaryButton`, `BorderedButton` |

---

## 6. Development & Extension Guidelines

### Adding a New Endpoint
1. **Backend** (`src/beven/main.py`): Add route; update config/events/ingest/store models.
2. **Client** (`APIClient.swift` / `SSEClient.swift`): Add corresponding Swift method following existing patterns (URLSession + JSONDecoder, or SSE async sequence).
3. **View**: Wire new API call into appropriate SwiftUI view; update state management (`@State`, `@ObservedObject`).
4. **Test**: Run backend (`uvicorn app.main:app --port 8000`), then preview/build iOS app.

### Changing an Endpoint Signature
- Response JSON field added/removed ? update Pydantic models on backend **and** Swift `Decodable` structs on client.
- New SSE event type ? update `SSEClient.swift`'s event enum and `ChatView.swift`'s handler.

### Switching Backends (Beven vs MTU Assistant)
- `src/mtu-assistant/app/main.py` exposes same endpoint contract (`/`, `/health`, `/highlights`, `/sources`, `/search`, `/chat`, `/ingest`).
- Only `APIClient.swift` and `SSEClient.swift` need minor adjustments (URL base, small model-name differences); SwiftUI views remain unchanged.

---

## 7. TODO / Next Steps (from COMM.md)

| # | Task |
|---|------|
| 1 | Stand up Beven backend on local machine / Docker host (`src/beven/`) |
| 2 | Run first ingest: `POST /ingest` |
| 3 | Verify `GET /health` returns chunk count > 0 |
| 4 | Implement Swift `APIClient`: GET endpoints ? `URLSession` + `JSONDecoder` |
| 5 | Implement Swift `SSEClient`: POST /chat ? `URLSession.AsyncSequence` for SSE or manual event parsing |
| 6 | Implement Swift `ChatView` using the SSE stream events |
| 7 | Add CORS: set `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173` (or port used by Swift simulator/webview) |
| 8 | Wire up authentication for admin endpoints (`/ingest`) via shared API key (e.g., environment or keychain) |

---