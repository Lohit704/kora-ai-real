# Kora — Context-Aware Gemini AI Workspace

Kora is a full-stack conversational AI web application powered by **Google Gemini** (`@google/genai` Interactions API) with a decoupled, modular backend memory layer prepared for **Hindsight AI** long-term memory integration.

## Project Architecture

```text
├── server.ts                         # Express entry point + Vite dev middleware + API routes
├── server/
│   └── services/
│       ├── geminiService.ts          # Google Gemini Interactions API streaming & context injection
│       ├── hindsightService.ts       # Modular Hindsight AI service (saveMemory, retrieveMemory, searchMemory)
│       └── conversationStore.ts      # Server-side per-user session conversations & settings
├── src/
│   ├── App.tsx                       # Root application shell & workspace navigation
│   ├── types/app.ts                  # Shared TypeScript interfaces
│   ├── lib/api.ts                    # Typed client API & SSE stream reader
│   └── components/
│       ├── LandingPage.tsx           # Marketing overview, bento architecture, & setup guide
│       ├── WorkspaceSidebar.tsx      # Conversation history, new chat, user memory switcher
│       ├── ChatDashboard.tsx         # Streaming Gemini chat UI + recalled memory disclosure
│       ├── MemoryManager.tsx         # Per-user memory bank management & Hindsight status
│       └── SettingsView.tsx          # Model preferences, theme switch, & setup documentation
├── .env.example                      # Environment variable template
└── package.json
```

## Where to Configure Your Gemini API Key

All AI credentials live strictly on the server and are never exposed in frontend JavaScript:

- **In Google AI Studio**: Open **Settings > Secrets** and configure `GEMINI_API_KEY`.
- **Running Locally / Self-Hosted**: Copy `.env.example` to `.env` and set:
  ```env
  GEMINI_API_KEY="your-google-gemini-api-key"
  ```

## Running & Deploying

```bash
# 1. Install dependencies
npm install

# 2. Start full-stack development server on port 3000
npm run dev

# 3. Build frontend assets for production
npm run build

# 4. Run production server on port 3000
npm start
```

## Preparing for Hindsight AI Integration (Next Step)

Memory operations are isolated in `server/services/hindsightService.ts` with dedicated `saveMemory()`, `retrieveMemory()`, `searchMemory()`, `deleteMemory()`, and multi-user bank management (`listMemoryBanks()`, `createMemoryBank()`).

Until Hindsight credentials are configured, the backend explicitly reports `connected: false` (`awaiting_credentials`) and stages test notes strictly in the server session buffer rather than using `localStorage`.

To connect a live Hindsight AI instance, add the following variables to your server environment (`.env` or hosting secrets):

```env
HINDSIGHT_API_URL="https://your-hindsight-endpoint"
HINDSIGHT_API_KEY="your-hindsight-api-key"
HINDSIGHT_DEFAULT_BANK_ID="personal-workspace"
```

Once set, `hindsightService.ts` automatically routes memory reads, semantic recall, and writes to Hindsight AI while injecting relevant recalled memories into Gemini's `system_instruction`.
