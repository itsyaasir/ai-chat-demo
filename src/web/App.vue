<script setup lang="ts">
import { useChat } from '@ai-sdk/vue'
import { getToolName, isToolUIPart } from 'ai'
import { computed, onMounted, ref, watch } from 'vue'
import { type ChatMessage, USERS, type UserKey } from '../shared/types.ts'
import { createChatTransport } from './transport.ts'

// Step 6: the chat screen. `useChat` reads the stream into `messages` as it arrives: text grows
// word by word and each tool call shows up as its own part.

const user = ref<UserKey>('owner')
const conversationId = ref<string>()
const input = ref('')
const toolLabels = ref<Record<string, string>>({})

const chat = useChat<ChatMessage>({
  transport: createChatTransport({
    user: () => user.value,
    conversationId: () => conversationId.value,
  }),
  // The answer's first chunk carried the chat's id (see `messageMetadata` on the server).
  onFinish: ({ message }) => {
    conversationId.value ??= message.metadata?.conversationId
  },
})

const busy = computed(() => chat.status.value === 'submitted' || chat.status.value === 'streaming')

function send() {
  const text = input.value.trim()
  if (!text || busy.value) return
  input.value = ''
  void chat.sendMessage({ text })
}

function newChat() {
  void chat.stop()
  chat.messages.value = []
  conversationId.value = undefined
}

// Chats belong to a user: switching user starts over.
watch(user, newChat)

onMounted(async () => {
  const response = await fetch('/api/tool-labels', { headers: { 'x-user': user.value } })
  if (response.ok) toolLabels.value = await response.json()
})
</script>

<template>
  <main>
    <header>
      <h1>Business assistant</h1>
      <label>
        Signed in as
        <select v-model="user">
          <option v-for="(info, key) in USERS" :key="key" :value="key">{{ info.name }}</option>
        </select>
      </label>
      <button type="button" @click="newChat">New chat</button>
    </header>

    <p v-if="chat.messages.value.length === 0" class="hint">
      Try: “How much did we sell this month?”, “List our unpaid invoices”, “What does Corner owe?”
    </p>

    <article v-for="message in chat.messages.value" :key="message.id" :class="message.role">
      <template v-for="(part, index) in message.parts" :key="index">
        <p v-if="part.type === 'text'" class="text">{{ part.text }}</p>
        <p v-else-if="isToolUIPart(part)" class="tool">
          {{ toolLabels[getToolName(part)] ?? getToolName(part) }}
          <span v-if="part.state === 'output-error'">(failed)</span>
          <span v-else-if="part.state !== 'output-available'">…</span>
        </p>
      </template>
    </article>

    <p v-if="chat.status.value === 'submitted'" class="hint">Thinking…</p>
    <p v-if="chat.error.value" class="error">{{ chat.error.value.message }}</p>

    <form @submit.prevent="send">
      <input v-model="input" placeholder="Ask about your business" autofocus />
      <!-- Stops reading only: the server still finishes and saves the answer. -->
      <button v-if="busy" type="button" @click="chat.stop()">Stop</button>
      <button v-else type="submit">Send</button>
    </form>
  </main>
</template>

<style>
:root {
  --bg: #fff;
  --fg: #1a1a1a;
  --muted: #6b6b6b;
  --bubble: #f1f1f1;
  --accent: #2557d6;
  color-scheme: light dark;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #111;
    --fg: #eee;
    --muted: #9a9a9a;
    --bubble: #222;
    --accent: #7aa2ff;
  }
}
body {
  margin: 0;
  background: var(--bg);
  color: var(--fg);
  font: 15px/1.5 system-ui, sans-serif;
}
main {
  max-width: 720px;
  margin: 0 auto;
  padding: 16px;
}
header {
  display: flex;
  gap: 12px;
  align-items: center;
  flex-wrap: wrap;
}
h1 {
  font-size: 18px;
  margin-right: auto;
}
article {
  margin: 12px 0;
  padding: 8px 12px;
  border-radius: 10px;
}
article.user {
  background: var(--bubble);
  margin-left: 20%;
}
.text {
  white-space: pre-wrap;
  margin: 4px 0;
}
.tool {
  color: var(--muted);
  font-size: 13px;
  margin: 2px 0;
}
.tool::before {
  content: '✓ ';
}
.hint {
  color: var(--muted);
}
.error {
  color: #d33;
}
form {
  display: flex;
  gap: 8px;
  position: sticky;
  bottom: 0;
  padding: 12px 0;
  background: var(--bg);
}
input {
  flex: 1;
  padding: 10px;
  font: inherit;
}
button {
  padding: 8px 14px;
  font: inherit;
}
</style>
