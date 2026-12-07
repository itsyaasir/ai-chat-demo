import { DefaultChatTransport } from 'ai'
import { type ChatMessage, type ChatRequest, messageText } from '../shared/types.ts'

// Step 5: the client side of the wire, shared by the web chat and the CLI. The AI SDK's default
// transport would post every message; this one posts only the new question and the chat id,
// since the server keeps the history.

export function createChatTransport(options: {
  /** `http://localhost:3001` from Node; empty in the browser (Vite proxies `/api`). */
  origin?: string
  user: () => string
  conversationId: () => string | undefined
}) {
  return new DefaultChatTransport<ChatMessage>({
    api: `${options.origin ?? ''}/api/chat`,
    prepareSendMessagesRequest: ({ messages }) => {
      const body: ChatRequest = {
        conversationId: options.conversationId(),
        text: messageText(messages.at(-1)),
      }
      return { body, headers: { 'x-user': options.user() } }
    },
  })
}
