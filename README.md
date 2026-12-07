# AI chat over your own API: an end-to-end demo

A business assistant that answers questions about a pretend shop's data. The model never touches
the database: it calls a few read-only **tools** that wrap the app's own queries, and the answer
streams to the browser as it is written.

Stack: [AI SDK](https://ai-sdk.dev) v7 · Hono · Vue 3 + Vite · Zod 4. Any Anthropic or
OpenAI-compatible model (including a local Ollama).

## Run it

```bash
npm install
cp .env.example .env     # pick a provider and model, add the key
npm run dev              # API on :3001, chat on http://localhost:5173
```

Or from the terminal, with the API running (`npm run dev:api`):

```bash
npm run ask -- "How much did we sell this month?"
npm run ask -- --chat <id it printed> "And how much of that is still owed?"
npm run ask -- --user cashier "What is Amina Bakery's phone number?"   # cashier has no customer tool
```

Needs Node 22.18+ (it runs the TypeScript directly).

## The flow

```
Browser (useChat)                 API (Hono)                              Model
─────────────────                 ──────────                              ─────
"How much did we sell?" ──POST /api/chat {conversationId?, text}──▶
                                  load chat history (text only)
                                  pick the tools this user may use
                                  streamText(instructions, history, tools) ──▶ reads question
                                                                         ◀── calls sales_summary({from,to})
                                  run the tool on real data ───────────────▶ reads the result
                                                                         ◀── writes the answer
◀── SSE: start {conversationId} · tool call · text deltas · finish
                                  save the reply (text + which tools ran)
```

| Step | File | What to look at |
| --- | --- | --- |
| 1. Model | `src/server/model.ts` | Provider from env. Everything else only sees an AI SDK `LanguageModel`. |
| 2. Tools | `src/server/tools.ts` | `defineTool`: name, permission, description, Zod input, `run`. |
| 3. Answer | `src/server/assistant.ts` | `streamText` with tools and `stopWhen`, then `toUIMessageStreamResponse`. |
| 4. HTTP | `src/server/index.ts` | Plain Hono routes; the chat route returns the SSE `Response` as is. |
| 5. Wire | `src/web/transport.ts` | `DefaultChatTransport` that posts only the new question. |
| 6. Screen | `src/web/App.vue` | `useChat` renders text and tool parts as they stream. |

## Design choices worth copying

- **Tools, not SQL.** Each tool wraps an existing query and says in its description what it
  returns and its limits. The model picks tools; your code decides what data exists.
- **Permissions before the model.** A user only gets the tools they may use
  (`availableTools`), so the model can't even ask for data the user can't see.
- **The server owns the history.** The browser sends only the new question. It can't rewrite
  earlier messages or slip in fake tool results. Old tool calls are replayed as text only, so the
  model fetches fresh figures instead of trusting stale ones.
- **Errors the model can act on.** A refused input ("at most 366 days: call once per year"),
  `found: false` with candidates, and a `page` that says a list is partial all steer the model
  away from guessing. The instructions say the same: no figure that isn't from a tool.
- **The answer finishes without the browser.** `consumeSseStream` keeps reading on the server,
  so closing the tab mid-answer still saves the reply. The Stop button only stops reading, and
  a chat takes one question at a time (409 while an answer is still running).
- **Store less than you stream.** A saved reply keeps its text and which tools ran, not their
  input or output, which hold the business's data.
- **Safe error text.** Provider errors are logged on the server; the user sees a short message
  (`describeError`).

## What a real app adds

A database for chats and runs, real sessions instead of the `x-user` header, a per-user rate
limit, usage and cost tracking per answer (`onStepEnd` gives the tokens), a Stop button that
stops the run on the server (an `AbortController` per run), the sources each answer used, and
follow-up question suggestions (a second small `generateText` call with `Output.array`).

## Model notes

Use a model that is good at tool calling. Small local models (a 4B Qwen on Ollama, say) work
for the first question but sometimes write a tool call as text instead of making it. Reasoning
models think before they answer, so `maxOutputTokens` leaves them room.
