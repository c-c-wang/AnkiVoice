import { loadConfig } from './config-service'
import type { AnkiDeckPreview, AnkiDetectedProfiles, AnkiStatus } from '../types/anki'

const ANKI_CONNECT_VERSION = 6
const DEFAULT_TIMEOUT_MS = 8000
const DEFAULT_PREVIEW_LIMIT = 8

export interface AnkiNoteInfo {
  noteId: number
  modelName: string
  fields: Record<string, { value: string }>
}

export const stripHtml = (value: string) =>
  value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const truncate = (value: string, maxLength = 120) =>
  value.length > maxLength ? `${value.slice(0, maxLength)}...` : value

const escapeQueryValue = (value: string) => value.replace(/(["\\])/g, '\\$1')

export const buildDeckQuery = (deck: string, noteType?: string) => {
  const queryParts = [`deck:"${escapeQueryValue(deck)}"`]

  if (noteType) {
    queryParts.push(`note:"${escapeQueryValue(noteType)}"`)
  }

  return queryParts.join(' ')
}

const resolveUrl = async (url?: string) => {
  if (url) {
    return url
  }

  const config = await loadConfig()
  return config.anki.ankiConnectUrl
}

export const invokeAnki = async <TResult>(action: string, params: Record<string, unknown> = {}, url?: string) => {
  const targetUrl = await resolveUrl(url)
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS)

  try {
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        action,
        version: ANKI_CONNECT_VERSION,
        params
      }),
      signal: controller.signal
    })

    if (!response.ok) {
      throw new Error(`AnkiConnect HTTP ${response.status}`)
    }

    const payload = (await response.json()) as {
      result: TResult
      error: string | null
    }

    if (payload.error) {
      throw new Error(payload.error)
    }

    return payload.result
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error('连接 AnkiConnect 超时，请确认 Anki 与 AnkiConnect 插件已启动。')
    }

    throw error
  } finally {
    clearTimeout(timeoutId)
  }
}

const rankFieldNames = (fieldNames: string[], patterns: RegExp[]) =>
  fieldNames
    .filter((name) => patterns.some((pattern) => pattern.test(name)))
    .sort((left, right) => left.localeCompare(right))

const detectProfiles = (fieldNames: string[]): AnkiDetectedProfiles => {
  const jlptCompatible = fieldNames.some((name) => /^Example\d+$/i.test(name))
  const greenBookCompatible = fieldNames.includes('example_en') || fieldNames.includes('Example_Voice')

  return {
    jlptCompatible,
    greenBookCompatible,
    suggestedSourceFields: rankFieldNames(fieldNames, [/example/i, /sentence/i, /japanese/i, /^text$/i, /example_en/i]),
    suggestedTargetFields: rankFieldNames(fieldNames, [/audio/i, /voice/i, /sound/i])
  }
}

const collectFieldStats = (notes: AnkiNoteInfo[]) => {
  const fieldMap = new Map<string, { nonEmptyCount: number; sampleValue: string }>()

  for (const note of notes) {
    for (const [fieldName, fieldInfo] of Object.entries(note.fields)) {
      const cleanedValue = stripHtml(fieldInfo.value || '')
      const current = fieldMap.get(fieldName) || { nonEmptyCount: 0, sampleValue: '' }

      if (cleanedValue) {
        current.nonEmptyCount += 1
        if (!current.sampleValue) {
          current.sampleValue = truncate(cleanedValue)
        }
      }

      fieldMap.set(fieldName, current)
    }
  }

  return [...fieldMap.entries()]
    .map(([name, value]) => ({
      name,
      nonEmptyCount: value.nonEmptyCount,
      sampleValue: value.sampleValue
    }))
    .sort((left, right) => left.name.localeCompare(right.name))
}

const makePreviewText = (fields: Record<string, { value: string }>) => {
  const preferredFieldOrder = ['Example1', 'Example', 'example_en', 'Sentence', 'Text', 'Japanese', 'Word']

  for (const fieldName of preferredFieldOrder) {
    const value = fields[fieldName]?.value
    const cleanedValue = stripHtml(value || '')

    if (cleanedValue) {
      return truncate(cleanedValue, 160)
    }
  }

  for (const fieldInfo of Object.values(fields)) {
    const cleanedValue = stripHtml(fieldInfo.value || '')

    if (cleanedValue) {
      return truncate(cleanedValue, 160)
    }
  }

  return '（没有可预览的文本字段）'
}

export const getAnkiStatus = async (url?: string): Promise<AnkiStatus> => {
  const targetUrl = await resolveUrl(url)

  try {
    const version = await invokeAnki<number>('version', {}, targetUrl)
    return {
      ok: true,
      url: targetUrl,
      version
    }
  } catch (error) {
    return {
      ok: false,
      url: targetUrl,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

export const getDeckNames = async (url?: string) => {
  const deckNames = await invokeAnki<string[]>('deckNames', {}, url)
  return deckNames.sort((left, right) => left.localeCompare(right))
}

export const getModelNames = async (url?: string) => {
  const modelNames = await invokeAnki<string[]>('modelNames', {}, url)
  return modelNames.sort((left, right) => left.localeCompare(right))
}

export const getModelFieldNames = async (modelName: string, url?: string) =>
  invokeAnki<string[]>('modelFieldNames', { modelName }, url)

export const findNotes = async (options: { deck: string; noteType?: string; url?: string }) =>
  invokeAnki<number[]>('findNotes', { query: buildDeckQuery(options.deck, options.noteType) }, options.url)

export const getNotesInfo = async (noteIds: number[], url?: string) => {
  if (noteIds.length === 0) {
    return [] as AnkiNoteInfo[]
  }

  return invokeAnki<AnkiNoteInfo[]>('notesInfo', { notes: noteIds }, url)
}

export const storeMediaFile = async (filename: string, path: string, url?: string) =>
  invokeAnki<string>('storeMediaFile', { filename, path }, url)

export const updateNoteField = async (noteId: number, fieldName: string, value: string, url?: string) =>
  invokeAnki('updateNoteFields', { note: { id: noteId, fields: { [fieldName]: value } } }, url)

export const getDeckPreview = async (options: {
  deck: string
  noteType?: string
  limit?: number
  url?: string
}): Promise<AnkiDeckPreview> => {
  const { deck, noteType, limit = DEFAULT_PREVIEW_LIMIT, url } = options

  const query = buildDeckQuery(deck, noteType)
  const noteIds = await invokeAnki<number[]>('findNotes', { query }, url)
  const previewNoteIds = noteIds.slice(0, Math.max(1, limit))

  const noteInfos = previewNoteIds.length
    ? await invokeAnki<AnkiNoteInfo[]>('notesInfo', { notes: previewNoteIds }, url)
    : []

  const noteTypes = [...new Set(noteInfos.map((note) => note.modelName))].sort((left, right) => left.localeCompare(right))
  const fieldStats = collectFieldStats(noteInfos)
  const fields = fieldStats.map((field) => field.name)
  const detectedProfiles = detectProfiles(fields)

  return {
    deck,
    noteType: noteType || '',
    totalNotes: noteIds.length,
    previewedNotes: noteInfos.length,
    noteTypes,
    fields,
    fieldStats,
    detectedProfiles,
    samples: noteInfos.map((note) => ({
      noteId: note.noteId,
      modelName: note.modelName,
      previewText: makePreviewText(note.fields),
      fields: Object.fromEntries(
        Object.entries(note.fields)
          .map(([fieldName, fieldInfo]) => [fieldName, truncate(stripHtml(fieldInfo.value || ''), 120)])
          .filter(([, value]) => Boolean(value))
      )
    }))
  }
}
