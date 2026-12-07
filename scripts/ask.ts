import { parseArgs } from 'node:util'
import type { ChatMessage } from '../src/shared/types.ts'
import { createChatTransport } from '../src/web/transport.ts'

// The same flow from a terminal, printing the raw chunks the browser receives. Needs the API
// running (`npm run dev:api`).
//
//   npm run ask -- "How much did we sell this month?"
//   npm run ask -- --user cashier "What does Corner Books owe?"
//   npm run ask -- --chat <id from the first answer> "And last month?"

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    user: { type: 'string', default: 'owner' },
    chat: { type: 'string' },
    api: { type: 'string', default: `http://localhost:${process.env.PORT ?? 3001}` },
  },
})
const question = positionals.join(' ').trim()
if (!question) {
  console.error('Usage: npm run ask -- [--user owner|cashier] [--chat <id>] "your question"')
  process.exit(1)
}

const transport = createChatTransport({
  origin: values.api,
  user: () => values.user,
  conversationId: () => values.chat,
})

const message: ChatMessage = {
  id: crypto.randomUUID(),
  role: 'user',
  parts: [{ type: 'text', text: question }],
}
const stream = await transport.sendMessages({
  trigger: 'submit-message',
  chatId: values.chat ?? 'new',
  messageId: undefined,
  messages: [message],
  abortSignal: undefined,
})

let finished = false
for await (const chunk of stream) {
  switch (chunk.type) {
    case 'start':
      console.log(`[chat ${(chunk.messageMetadata as ChatMessage['metadata'])?.conversationId}]`)
      break
    case 'tool-input-available':
      console.log(`\n→ ${chunk.toolName}(${JSON.stringify(chunk.input)})`)
      break
    case 'tool-output-available':
      console.log(`← ${JSON.stringify(chunk.output).slice(0, 160)}`)
      break
    case 'tool-output-error':
      console.log(`← failed: ${chunk.errorText}`)
      break
    case 'text-delta':
      process.stdout.write(chunk.delta)
      break
    case 'error':
      console.error(`\n[error] ${chunk.errorText}`)
      break
    case 'abort':
      console.error('\n[stopped: the answer timed out or was cancelled]')
      break
    case 'finish':
      finished = true
      console.log(`\n[finish: ${chunk.finishReason}]`)
      break
  }
}
process.exit(finished ? 0 : 1)
