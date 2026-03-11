import { loadConfig } from './config-service'
import type { CharacterLibraryItem, ModelBundleItem, ReferenceAudioItem } from '../types/gpt-sovits'

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string
    }
  }>
}

interface AiStatus {
  ok: boolean
  apiBaseUrl: string
  model: string
  configured: boolean
  error?: string
}

const getApiKey = async () => {
  const config = await loadConfig()
  return config.ai.apiKey || process.env.SILICONFLOW_API_KEY || ''
}

const getChatEndpoint = (apiBaseUrl: string) => `${apiBaseUrl.replace(/\/$/, '')}/chat/completions`

const extractJsonObject = (text: string) => {
  const direct = text.trim()
  if (direct.startsWith('{') && direct.endsWith('}')) {
    return JSON.parse(direct)
  }

  const match = text.match(/\{[\s\S]*\}/)
  if (!match) {
    throw new Error('AI 返回中未找到 JSON 对象')
  }

  return JSON.parse(match[0])
}

const callChatCompletion = async (messages: ChatMessage[]) => {
  const config = await loadConfig()
  const apiKey = await getApiKey()

  if (!apiKey) {
    throw new Error('未配置硅基流动 API Key，请先在 AI 页面填写或通过 SILICONFLOW_API_KEY 环境变量提供。')
  }

  const response = await fetch(getChatEndpoint(config.ai.apiBaseUrl), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: config.ai.model,
      temperature: 0.2,
      messages,
      response_format: { type: 'json_object' }
    })
  })

  if (!response.ok) {
    const message = await response.text()
    throw new Error(`AI 请求失败：HTTP ${response.status} ${message}`)
  }

  const payload = (await response.json()) as ChatCompletionResponse
  const content = payload.choices?.[0]?.message?.content

  if (!content) {
    throw new Error('AI 返回为空')
  }

  return extractJsonObject(content)
}

export const getAiStatus = async (): Promise<AiStatus> => {
  const config = await loadConfig()
  const apiKey = await getApiKey()

  return {
    ok: Boolean(apiKey),
    apiBaseUrl: config.ai.apiBaseUrl,
    model: config.ai.model,
    configured: Boolean(apiKey),
    error: apiKey ? undefined : '未配置 API Key'
  }
}

export const testAiConnection = async () => {
  const result = await callChatCompletion([
    {
      role: 'system',
      content: '你是一个 JSON 接口测试助手，只返回 JSON。'
    },
    {
      role: 'user',
      content: '请返回 {"ok": true, "message": "pong"}'
    }
  ])

  return {
    ok: result.ok === true,
    result
  }
}

const compactModelCandidates = (character: CharacterLibraryItem) => ({
  character_key: character.key,
  character_name: character.name,
  language: character.language,
  series: character.series,
  models: character.models.map((model) => ({
    model_key: model.key,
    model_name: model.displayName,
    source: model.source,
    has_weights: Boolean(model.ckptPath || model.pthPath)
  })),
  emotions: character.availableEmotions
})

export const chooseVoiceByAi = async (options: {
  text: string
  rolePrompt: string
  candidates: CharacterLibraryItem[]
}) => {
  const candidates = options.candidates.map(compactModelCandidates)
  const result = await callChatCompletion([
    {
      role: 'system',
      content: `${options.rolePrompt}\n你必须只返回 JSON，格式为 {"character_key":"...","model_key":"...","reason":"..."}`
    },
    {
      role: 'user',
      content: JSON.stringify(
        {
          sentence: options.text,
          candidates
        },
        null,
        2
      )
    }
  ])

  return {
    characterKey: typeof result.character_key === 'string' ? result.character_key : '',
    modelKey: typeof result.model_key === 'string' ? result.model_key : '',
    reason: typeof result.reason === 'string' ? result.reason : ''
  }
}

const sampleReferenceCandidates = (items: ReferenceAudioItem[], maxCount = 36) => {
  if (items.length <= maxCount) {
    return items
  }

  const grouped = new Map<string, ReferenceAudioItem[]>()
  for (const item of items) {
    const key = item.emotion || 'neutral'
    if (!grouped.has(key)) {
      grouped.set(key, [])
    }
    grouped.get(key)?.push(item)
  }

  const result: ReferenceAudioItem[] = []
  const perEmotion = Math.max(1, Math.floor(maxCount / grouped.size))
  for (const bucket of grouped.values()) {
    result.push(...bucket.slice(0, perEmotion))
  }

  return result.slice(0, maxCount)
}

export const chooseReferenceByAi = async (options: {
  text: string
  referencePrompt: string
  character: CharacterLibraryItem
  references: ReferenceAudioItem[]
}) => {
  const sampledReferences = sampleReferenceCandidates(options.references).map((item) => ({
    reference_key: item.key,
    reference_name: item.displayName,
    emotion: item.emotion
  }))

  const result = await callChatCompletion([
    {
      role: 'system',
      content: `${options.referencePrompt}\n你必须只返回 JSON，格式为 {"emotion":"...","reference_key":"...","reason":"..."}`
    },
    {
      role: 'user',
      content: JSON.stringify(
        {
          sentence: options.text,
          character: {
            character_key: options.character.key,
            character_name: options.character.name,
            emotions: options.character.availableEmotions
          },
          references: sampledReferences
        },
        null,
        2
      )
    }
  ])

  return {
    emotion: typeof result.emotion === 'string' ? result.emotion : '',
    referenceKey: typeof result.reference_key === 'string' ? result.reference_key : '',
    reason: typeof result.reason === 'string' ? result.reason : ''
  }
}
