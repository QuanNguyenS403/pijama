import { fetchWithResilience, redactSecretsInText } from '../../httpClient.js'

/**
 * Groq Cloud Provider (Free Tier LPU Inference)
 * Sử dụng native fetch với OpenAI-compatible endpoint.
 */

export async function generateGroq({
  apiKey,
  system,
  messages = [],
  maxTokens = 350,
  model = process.env.GROQ_MODEL || 'qwen/qwen3.8-27b',
}) {
  if (!apiKey) {
    throw new Error('GROQ_API_KEY_MISSING')
  }

  const formattedMessages = []
  if (system) {
    formattedMessages.push({ role: 'system', content: system })
  }

  for (const m of messages) {
    const role = m.role === 'assistant' || m.role === 'model' ? 'assistant' : 'user'
    formattedMessages.push({ role, content: m.content || '' })
  }

  const url = 'https://api.groq.com/openai/v1/chat/completions'

  const res = await fetchWithResilience(url, {
    provider: 'groq',
    timeoutMs: 5500,
    retries: 0,
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: formattedMessages,
      temperature: 0.65,
      max_completion_tokens: Math.max(Number(maxTokens) || 350, 600),
      ...(/qwen/i.test(model)
        ? { reasoning_effort: 'none' }
        : /gpt-oss/i.test(model)
          ? { reasoning_effort: 'low' }
          : {}),
    }),
  })

  if (!res.ok) {
    const errorBody = await res.text()
    const error = new Error(redactSecretsInText(`Groq API Error ${res.status}: ${errorBody.slice(0, 300)}`))
    error.status = res.status
    error.provider = 'groq'
    throw error
  }

  const data = await res.json()
  const text = (data.choices?.[0]?.message?.content || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim()

  return {
    text: text.trim(),
    usage: {
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
      totalTokens: data.usage?.total_tokens || 0,
    },
    provider: 'groq',
    model,
  }
}
