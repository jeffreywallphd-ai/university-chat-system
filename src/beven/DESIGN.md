
# Preliminary Analysis: src/beven Component Architecture

## Executive Summary

The `src/beven` directory contains a Retrieval-Augmented Generation (RAG) chatbot backend for Michigan Technological University (MTU). It scrapes public MTU web pages, chunks and embeds content locally, stores it in a vector database (ChromaDB default, optionally Postgres/pgvector), and answers questions via a local LLM.

**Important caveat:** The `src/beven` folder appears to be an incomplete partial extraction of a larger system at `src/mtu-assistant`. Several cross-file imports are unresolved within `src/beven` (e.g., missing `scraper.py`, missing `Source`/`SOURCES` in config, missing event functions).

## File Inventory (src/beven)

| File | Lines | Role |
|------|-------|------|
| `main.py` | ~115 | FastAPI entry point and REST API endpoints |
| `config.py` | ~61 | Settings and source URL registry |
| `embed.py` | ~41 | Local embeddings and text chunking |
| `ingest.py` | ~37 | Ingestion pipeline + APScheduler |
| `events.py` | ~107 | Event parsing from events.mtu.edu |
| `rag.py` | ~88 | RAG pipeline (retrieve -> LangChain -> local LLM -> SSE) |
| `store.py` | ~16 | Vector store abstraction (chroma / pgvector) |
| `store_chroma.py` | ~69 | ChromaDB implementation |
| `store_pg.py` | ~83 | PostgreSQL/pgvector implementation |
| `DESIGN.md` | 0 | **Empty placeholder** |
| `.env.example` | ~37 | Environment variable template |
| `docker-compose.yml` | ~31 | Docker: api + postgres (pgvector) |
| `requirements.txt` | ~19 | Core dependencies |
| `requirements-optional.txt` | ~4 | Optional deps (pgvector, playwright) |
| `app/__init__.py` | 1 | Package marker |

## Component Inventory and Interplay

### 1. main.py — API Layer (FastAPI)
**Filepath:** `src/beven/main.py`
Endpoints: `/`, `/health`, `/highlights`, `/sources`, `/chat`, `/ingest`, `/ingest/{source}`, `/search`. Returns SSE via StreamingResponse. Imports `Doc` from missing `scraper`; imports event helpers not present in `events.py`.

### 2. config.py — Configuration Layer
**Filepath:** `src/beven/config.py`
- `Settings`: llm_backend, llm_model, ollama_base_url, max_new_tokens, embed_model, chunk_size, chunk_overlap, chroma_dir, user_agent, admin_api_key, request_delay_s, max_pages_per_source, vector_backend, database_url, cors_origins.
- `Sources`: dict of source name → MTU URLs.
- Instantiates `settings = Settings()` and `source_settings = Sources()`. Gaps: no `Source` dataclass, no `SOURCES` list, no `stats()`, no `_cache`.

### 3. embed.py — Embedding & Chunking Layer
**Filepath:** `src/beven/embed.py`
- `embed(texts)`: lazy thread-safe loading of sentence-transformers model.
- `chunk(text, size=1000, overlap=200)`: paragraph-based overlapping chunks.

### 4. ingest.py — Ingestion Layer
**Filepath:** `src/beven/ingest.py`
- `run_source(src)`: with lock, fetches docs via scraper, upserts, prunes stale pages.
- `start_scheduler()`: APScheduler background jobs per source, timezone America/Detroit.

### 5. events.py — Events Layer
**Filepath:** `src/beven/events.py`
- `_parse_events(text, limit=18)`: regex parse into `{title, when, place, date}`.
- `_live_events()`: httpx fetch + trafilatura extraction → upsert Doc (missing scraper).
- `upcoming_events()`: cached (900s TTL) or live.
- `_format_events(events)`.

### 6. rag.py — RAG Layer
**Filepath:** `src/beven/rag.py`
- `get_chain()`: lazy LangChain chain.
- `_build_llm()`: Ollama or HuggingFace.
- `retrieve(query, k=4, category=None)`.
- `stream_chat(...) -> Iterator[dict]`.
- `warm_model()`.

### 7. store.py / store_chroma.py / store_pg.py — Vector Store Layer
See DESIGN.md sections below.

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Web Framework | FastAPI >=0.115 |
| ASGI Server | uvicorn[standard] >=0.30 |
| Config | pydantic-settings >=2.4 |
| LLM (default) | HuggingFace Transformers Qwen/Qwen2.5-0.5B-Instruct |
| LLM (alt) | Ollama localhost:11434 |
| Embeddings | sentence-transformers/all-MiniLM-L6-v2 |
| Vector DB (default) | ChromaDB >=0.5 (persistent client, collection "mtu", HNSW cosine) |
| Vector DB (alt) | PostgreSQL+pgvector psycopg[binary]>=3.2, pgvector>=0.3 |
| Prompt Orchestration | LangChain core/huggingface/ollama |
| HTTP/Scrape | httpx>=0.27, trafilatura>=1.12, bs4, lxml, feedparser |
| Scheduler | APScheduler>=3.10,<4 |
| Container | docker-compose.yml (api + pgvector:pg16) |

## Data Storage Patterns

1. **Vector store primary memory**: questions retrieve similar page chunks (not keyword, not graph).
2. **Local embeddings only**: vectors generated locally, never stored on host.
3. **Content-hash dedup**: SHA-256 of page text; chunk IDs include hash.
4. **Metadata-rich chunks**: url, title, category, source, content_hash, chunk idx, ingested_at.
5. **In-memory event cache**: 900 s TTL.
6. **Relational fallback**: PostgreSQL `chunks` table with HNSW index (`chunks_emb_idx`, `vector_cosine_ops`), indexes on url/source.

---

*Note: Several modules import from a missing `src/beven/scraper.py` (fetch_source, fetch_page). This module exists at `src/mtu-assistant/app/scraper.py` and should be merged.*