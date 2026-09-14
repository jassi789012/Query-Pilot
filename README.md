# Query Pilot — Text-to-SQL AI Agent

An AI-powered chatbot that converts plain English questions into SQL queries. Ask a question, and the agent discovers your database schema, writes and validates SQL, runs the query, and streams back a natural-language answer — all through a real-time chat interface.

## Tech Stack

| Layer       | Technology                                             |
| ----------- | ------------------------------------------------------ |
| Frontend    | React 19 · Vite · React Markdown                      |
| Backend     | FastAPI · Uvicorn · SSE (Server-Sent Events) streaming |
| AI Agent    | LangChain · LangGraph · Groq (gpt-oss-20b)            |
| Database    | MySQL · SQLAlchemy · PyMySQL                           |
| Chat History| SQLite (LangGraph async checkpoints)                   |
| Runtime     | Python 3.14 · uv · Node.js                            |

## Features

- **Natural language → SQL** — ask questions in plain English
- **Real-time streaming** — see the agent think, use tools, and generate the answer token by token
- **Chat history** — conversations are persisted via LangGraph checkpoints in SQLite
- **Multiple chats** — create, switch between, and delete chat threads
- **Markdown responses** — AI answers are rendered with full Markdown support (tables, code blocks, etc.)
- **Read-only safety** — the agent is restricted to SELECT queries only

## Project Structure

```
Text-To-SQL-Agent/
├── Backend/
│   ├── api.py              # FastAPI app — endpoints + SSE streaming
│   ├── functions.py         # Agent setup, DB connection, chat logic
│   └── checkpoints.db       # SQLite chat history (auto-created)
├── Frontend/
│   ├── src/
│   │   ├── App.jsx          # Main app — state management & streaming
│   │   ├── api.js           # API client (SSE stream, history, delete)
│   │   └── Components/
│   │       ├── Sidebar.jsx  # Chat list & navigation
│   │       ├── Sidebar.css
│   │       ├── ChatBox.jsx  # Message display, input, live activity feed
│   │       └── ChatBox.css
│   ├── package.json
│   └── vite.config.js
├── DATA/                    # Sample CSV files for the database
├── .env.example             # Template for environment variables
├── pyproject.toml           # Python dependencies & project config
└── README.md
```

## Getting Started

### Prerequisites

- [Python 3.14+](https://www.python.org/downloads/)
- [uv](https://docs.astral.sh/uv/) (Python package manager)
- [Node.js 18+](https://nodejs.org/)
- [MySQL 8.0+](https://dev.mysql.com/downloads/mysql/)
- [Groq API Key](https://console.groq.com/)

---

### Step 1 — Clone the repo

```bash
git clone https://github.com/jassi789012/Text-To-SQL-Agent.git
cd Text-To-SQL-Agent
```

### Step 2 — Install Python dependencies

```bash
uv sync
```

### Step 3 — Activate the virtual environment

```bash
# Windows (PowerShell)
.venv\Scripts\Activate.ps1

# Windows (CMD)
.venv\Scripts\activate.bat

# macOS / Linux
source .venv/bin/activate
```

### Step 4 — Install & set up MySQL

1. Download and install [MySQL Community Server](https://dev.mysql.com/downloads/mysql/)
   - **Windows:** Use the MSI Installer and follow the setup wizard
   - **macOS:** `brew install mysql`
   - **Linux:** `sudo apt install mysql-server`
2. Start the MySQL service:
   - **Windows:** It starts automatically, or use `net start mysql`
   - **macOS/Linux:** `sudo systemctl start mysql`
3. Log in and create the database:
   ```bash
   mysql -u root -p
   ```
   ```sql
   CREATE DATABASE text_to_sql;
   ```
4. Import the CSV files from the `DATA/` directory into the `text_to_sql` database

### Step 5 — Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` and fill in your MySQL password and Groq API key.

### Step 6 — Start the backend

```bash
cd Backend
uv run uvicorn api:app --reload
```

The API will be running at `http://127.0.0.1:8000`.  
Interactive API docs available at `http://127.0.0.1:8000/docs`.

### Step 7 — Start the frontend

Open a **new terminal** from the project root:

```bash
cd Frontend
npm install
npm run dev
```

The app will open at `http://localhost:5173`.

---

## API Endpoints

| Method   | Endpoint                  | Description                                      |
| -------- | ------------------------- | ------------------------------------------------ |
| `POST`   | `/invoke-agent`           | Send a question — returns SSE stream of events   |
| `GET`    | `/chat-history/{thread_id}` | Get messages for a specific chat thread         |
| `DELETE` | `/delete-chat/{thread_id}`  | Delete a chat thread and its checkpoints        |

## Author

**Jaswinder Singh** — [jassi789012](https://github.com/jassi789012)
