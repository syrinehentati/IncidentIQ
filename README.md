# IncidentIQ — AI Incident Intelligence Platform

IncidentIQ is a multilingual incident analysis platform built with NestJS,
React, and Google Gemini. It combines a RAG pipeline, vector embeddings, and
cosine similarity search to analyze support tickets, surface relevant historical
context, and generate structured resolutions — across any language.

Built for real operational complexity. Not a tutorial project.

[![Made with NestJS](https://img.shields.io/badge/Backend-NestJS-red)](https://nestjs.com)
[![Made with React](https://img.shields.io/badge/Frontend-React-blue)](https://reactjs.org)
[![AI Powered](https://img.shields.io/badge/AI-Google%20Gemini-orange)](https://ai.google.dev)

## Live Demo

🔗 [Live App](https://majestic-crumble-3f7673.netlify.app)

[![IncidentIQ Demo](https://img.youtube.com/vi/UN4Iyu9GDAs/maxresdefault.jpg)](https://youtu.be/UN4Iyu9GDAs)
## Screenshots

### Dashboard

![Dashboard](screenshots/Dashboard-Page.jpg)

### Analyze Ticket

![Analyze](screenshots/Analyze-Page.jpg)
![Analyze](screenshots/Analyze-Page2.jpg)

### Incidents

![Incidents](screenshots/Incidents-Page.jpg)
![Incidents](screenshots/Incidents-Page2.jpg)

### Knowledge Base

![Knowledge Base](screenshots/Knowledge-Base-Page.jpg)
![Knowledge Base](screenshots/Knowledge-Base-Page2.jpg)

### Bulk Operations

![Bulk Ops](screenshots/Bulk-Operations-Page.jpg)
![Bulk Ops](screenshots/Bulk-Operations-Page2.jpg)

---

## What it does

- **Multilingual analysis** — reading incident reports across multiple languages

- **RAG pipeline** — uses vector embeddings and cosine similarity search to
  surface semantically similar past incidents and improve analysis accuracy
- **Closed feedback loop** — engineers resolve tickets by confirming or
  editing the AI's steps. The fix that actually worked becomes a *verified*
  knowledge base entry, and the AI's suggestion is scored as worked as-is,
  needed changes, or wrong
- **Measurable improvement** — the dashboard compares how often the AI's fix
  worked when it had similar past incidents to draw on versus when it didn't
- **Recurring incident detection** — near-identical past incidents are flagged
  so teams can fix the underlying cause instead of the symptom
- **Knowledge base** — verified fixes are weighted above unverified AI
  suggestions when informing future analyses
- **Bulk analysis** — upload JSON or Excel files and analyze multiple tickets
  at once with a real-time progress bar
- **Temperature control** — adjustable AI creativity from fully deterministic
  to highly creative, showing understanding of LLM behavior
- **Dashboard** — live stats showing total incidents, critical issues, top
  category, and knowledge base size
- **Dark mode** — full theme support across all screens

---

## Architecture

Frontend (React + React Query)
↓ HTTP
Backend (NestJS REST API)
↓ ↓
PostgreSQL DB Google Gemini AI
↓
Embedding API (RAG)
Generation API (Analysis)

**Key engineering decisions:**

- RAG over simple keyword search — finds semantically similar incidents
  across languages using cosine similarity on Gemini embeddings
- React Query for server state — automatic caching, background refetch,
  and cache invalidation instead of manual useState/useEffect patterns
- Modular NestJS architecture — separate modules for tickets, analysis,
  and knowledge base with explicit dependency injection
- DTOs with class-validator — all incoming data validated at the API
  boundary before reaching business logic

---

## Tech stack

| Layer              | Technology           |
| ------------------ | -------------------- |
| Backend framework  | NestJS + TypeScript  |
| Database           | PostgreSQL + TypeORM |
| AI / Embeddings    | Google Gemini API    |
| Frontend framework | React + TypeScript   |
| Server state       | TanStack React Query |
| HTTP client        | Axios                |
| File parsing       | SheetJS (xlsx)       |
| Validation         | class-validator      |

---

## Getting started

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Google Gemini API key (free at aistudio.google.com)

### Backend

```bash
cd backend
npm install
cp .env.example .env
# fill in your values:
# GEMINI_API_KEY=your_key
# DATABASE_URL=postgresql://postgres:your_password@localhost:5432/ticket_analyzer
# GEMINI_MODEL=gemini-3-flash-preview   (optional)
npm run start:dev
```

The schema is managed by migrations, which run automatically on startup. They
also upgrade databases created by older versions of the app.

Or run the backend and Postgres together with Docker:

```bash
GEMINI_API_KEY=your_key docker compose up
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
# REACT_APP_API_URL=http://localhost:3000
npm start
```

---

## API Endpoints

### Tickets

| Method | Endpoint                | Description                       |
| ------ | ----------------------- | --------------------------------- |
| `GET`  | `/tickets`              | Get all analyzed tickets          |
| `GET`  | `/tickets/:id`          | Get ticket by ID                  |
| `POST` | `/tickets`              | Analyze and store a single ticket |
| `POST` | `/tickets/bulk-analyze` | Bulk analyze multiple tickets     |
| `PATCH`  | `/tickets/:id/status`  | Set status to `open` / `in_progress` (reopening clears the resolution) |
| `POST`   | `/tickets/:id/resolve` | Record the verified fix and AI outcome; saves a verified KB entry |
| `DELETE` | `/tickets/:id`        | Delete a ticket                   |

### Analysis

| Method | Endpoint            | Description                      |
| ------ | ------------------- | -------------------------------- |
| `POST` | `/analysis/analyze` | Analyze a ticket without storing |

### Knowledge Base

| Method | Endpoint                | Description                                 |
| ------ | ----------------------- | ------------------------------------------- |
| `GET`  | `/knowledge-base`       | Get all knowledge base entries              |
| `GET`  | `/knowledge-base/count` | Get total entry count                       |
| `POST` | `/knowledge-base`       | Add a resolved ticket to the knowledge base |
| `DELETE` | `/knowledge-base/:ticket_id` | Remove a knowledge base entry          |

---

## The feedback loop

```
analyze ──▶ open ──▶ in progress ──▶ resolve
   ▲                                    │  engineer confirms or edits the steps
   │                                    ▼
   └──── verified knowledge base ◀── fix that actually worked
                                        + outcome: worked / needed changes / wrong
```

Entries saved straight from AI output are marked **unverified**, and the
prompt tells the model to trust them less. Only resolving a ticket produces a
**verified** entry, so the system learns from what worked in practice, not
from its own guesses.

## How the RAG pipeline works

1. When a ticket is resolved and added to the knowledge base, its text
   is converted to a vector using Gemini's embedding API
2. When a new ticket arrives, its text is also embedded
3. Cosine similarity is calculated against every stored embedding
4. The top 3 past incidents above 60% similarity are retrieved (the ticket
   itself is never matched against its own entry)
5. Matches above 92% are flagged as a **recurring incident**: the analysis
   reuses the proven fix and suggests addressing why it keeps coming back
6. Those incidents are injected into the Gemini prompt as context, with the
   ticket content clearly delimited as untrusted input
7. Gemini returns JSON constrained by a response schema, which the backend
   validates (retrying once on malformed output) before storing it

This means the system gets smarter the more incidents you resolve.

---

## Why I built this

I spent months working second-level technical support for enterprise
automotive clients reading incident reports in multiple languages
and manually identifying root causes and writing resolutions every single day.

I built IncidentIQ because I was tired of doing that work manually every day
and wanted to see if I could automate it. Turns out, doing it properly meant
learning about embeddings, RAG pipelines, and how to make AI actually useful
in a real workflow, not just prompt it and hope for the best.
