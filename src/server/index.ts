import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { ChatRequestSchema, USERS, type UserKey } from '../shared/types.ts'
import { getConversation, listConversations, streamAnswer } from './assistant.ts'
import { languageModel } from './model.ts'
import { TOOL_LABELS } from './tools.ts'

// Step 4: the HTTP API. Plain Hono routes; the chat route returns the AI SDK's SSE response as is.

const PORT = Number(process.env.PORT ?? 3001)

// Fail at startup, not on the first question, when the model isn't configured.
languageModel()

type Env = { Variables: { userKey: UserKey } }
const app = new Hono<Env>()

// "Auth": the `x-user` header picks a demo user. A real app reads its session here.
app.use('/api/*', async (c, next) => {
  const key = c.req.header('x-user')
  if (!key || !(key in USERS)) return c.json({ error: 'Send x-user: owner or cashier' }, 401)
  c.set('userKey', key as UserKey)
  await next()
})

/** Sends a question and streams the answer. Without `conversationId` a new chat starts. */
app.post('/api/chat', async c => {
  const body = ChatRequestSchema.safeParse(await c.req.json().catch(() => null))
  if (!body.success) return c.json({ error: body.error.issues }, 400)

  const userKey = c.var.userKey
  const response = streamAnswer({
    user: { key: userKey, permissions: USERS[userKey].permissions },
    conversationId: body.data.conversationId,
    text: body.data.text,
  })
  if (response === 'not-found') return c.json({ error: 'Chat not found' }, 404)
  if (response === 'busy') {
    return c.json({ error: 'Still answering the last question in this chat. Wait for it.' }, 409)
  }
  return response
})

app.get('/api/conversations', c => c.json(listConversations(c.var.userKey)))

app.get('/api/conversations/:id', c => {
  const conversation = getConversation(c.var.userKey, c.req.param('id'))
  return conversation ? c.json(conversation) : c.json({ error: 'Chat not found' }, 404)
})

/** What the chat shows for a tool call ("Checked sales"). */
app.get('/api/tool-labels', c => c.json(TOOL_LABELS))

serve({ fetch: app.fetch, port: PORT }, ({ port }) => {
  console.log(`API on http://localhost:${port}`)
})
