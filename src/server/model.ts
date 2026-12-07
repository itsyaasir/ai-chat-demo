import { createAnthropic } from '@ai-sdk/anthropic'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { LanguageModel } from 'ai'

// Step 1: the model. Everything else talks to the AI SDK's `LanguageModel`, so swapping the
// provider changes only this file. Configured from the environment (see `.env.example`).

export function languageModel(): Exclude<LanguageModel, string> {
  const provider = process.env.AI_PROVIDER ?? 'anthropic'
  const modelId = required('AI_MODEL')

  if (provider === 'anthropic') {
    return createAnthropic({ apiKey: required('ANTHROPIC_API_KEY') })(modelId)
  }
  if (provider === 'openai-compatible') {
    // OpenAI, OpenRouter, Groq, a local Ollama or LM Studio: anything with an OpenAI-style API.
    return createOpenAICompatible({
      name: 'openai-compatible',
      baseURL: required('OPENAI_COMPATIBLE_BASE_URL'),
      apiKey: process.env.OPENAI_COMPATIBLE_API_KEY,
      includeUsage: true,
    })(modelId)
  }
  throw new Error(`AI_PROVIDER must be "anthropic" or "openai-compatible", not "${provider}"`)
}

function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`Set ${name} in .env (see .env.example)`)
  return value
}
