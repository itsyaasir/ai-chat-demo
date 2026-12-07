import type { UIMessage } from 'ai'
import * as z from 'zod'

// Shared by the server, the web chat and the CLI.

/** Metadata on the reply's first chunk: the chat it belongs to (a new chat gets its id here). */
export type ChatMetadata = { conversationId: string }

/** A chat message as the AI SDK's `useChat` reads it. */
export type ChatMessage = UIMessage<ChatMetadata>

/**
 * What the browser sends: only the new question. The server keeps the history, so a client can
 * never rewrite earlier messages or forge tool results.
 */
export const ChatRequestSchema = z.object({
  conversationId: z.uuid().optional(),
  text: z.string().trim().min(1).max(4000),
})
export type ChatRequest = z.infer<typeof ChatRequestSchema>

/** The demo's users. A real app reads the user from its session. */
export const USERS = {
  owner: { name: 'Owner', permissions: ['sales:view', 'customers:view'] },
  cashier: { name: 'Cashier', permissions: ['sales:view'] },
} as const
export type UserKey = keyof typeof USERS
export type Permission = (typeof USERS)[UserKey]['permissions'][number]

/** The text of a message: its text parts, one per line. */
export function messageText(message: Pick<ChatMessage, 'parts'> | undefined): string {
  return (message?.parts ?? [])
    .flatMap(part => (part.type === 'text' ? [part.text] : []))
    .join('\n')
    .trim()
}
