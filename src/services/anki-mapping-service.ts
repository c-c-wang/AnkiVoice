import { defaultConfig } from '../config/default-config'
import type { AnkiMappingMode, AppConfig, DeepPartial } from '../types/config'
import { stripHtml, type AnkiNoteInfo } from './anki-service'

const MAX_PREFIX_ITEMS = 24

const mergeObject = <T extends object>(baseValue: T, patchValue: Partial<T>): T => {
  const result: Record<string, unknown> = { ...baseValue }

  for (const [key, value] of Object.entries(patchValue)) {
    const currentValue = result[key]

    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      currentValue &&
      typeof currentValue === 'object' &&
      !Array.isArray(currentValue)
    ) {
      result[key] = mergeObject(currentValue as Record<string, unknown>, value as Record<string, unknown>)
      continue
    }

    if (value !== undefined) {
      result[key] = value
    }
  }

  return result as T
}

const cleanSourceText = (value: string) =>
  stripHtml(value)
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()

const shouldSkipItem = (targetValue: string, overwriteExistingAudio: boolean) => Boolean(targetValue) && !overwriteExistingAudio

type ResolvedMappingMode = Exclude<AnkiMappingMode, 'legacy-auto'>

const shouldRepairAiPrompt = (value: string) => {
  const normalized = value.trim()
  if (!normalized) {
    return false
  }

  const placeholderCount = (normalized.match(/[?？�]/g) || []).length
  const latinCount = (normalized.match(/[A-Za-z]/g) || []).length

  return placeholderCount >= Math.max(6, Math.floor(normalized.length * 0.35)) && latinCount === 0
}

export const normalizeAppConfig = (partialConfig: DeepPartial<AppConfig>): AppConfig => {
  const mergedConfig = mergeObject(defaultConfig, partialConfig)

  if (partialConfig.anki && !('mappingMode' in partialConfig.anki)) {
    mergedConfig.anki.mappingMode = 'legacy-auto'
  }

  if (shouldRepairAiPrompt(mergedConfig.ai.rolePrompt)) {
    mergedConfig.ai.rolePrompt = defaultConfig.ai.rolePrompt
  }

  if (shouldRepairAiPrompt(mergedConfig.ai.referencePrompt)) {
    mergedConfig.ai.referencePrompt = defaultConfig.ai.referencePrompt
  }

  return mergedConfig
}

export const resolveMappingMode = (notes: AnkiNoteInfo[], ankiConfig: AppConfig['anki']): ResolvedMappingMode => {
  if (ankiConfig.mappingMode !== 'legacy-auto') {
    return ankiConfig.mappingMode
  }

  if (notes.some((note) => ankiConfig.greenBookSourceField in note.fields)) {
    return 'greenbook'
  }

  return 'jlpt'
}

const buildSingleItem = (
  note: AnkiNoteInfo,
  overwriteExistingAudio: boolean,
  sourceField: string,
  targetField: string
) => {
  if (!sourceField || !targetField) {
    return { items: [] as GenerationItems, skipped: 0 }
  }

  const sourceValue = note.fields[sourceField]?.value || ''
  const targetValue = note.fields[targetField]?.value?.trim() || ''

  if (!sourceValue.trim()) {
    return { items: [] as GenerationItems, skipped: 0 }
  }

  if (shouldSkipItem(targetValue, overwriteExistingAudio)) {
    return { items: [] as GenerationItems, skipped: 1 }
  }

  const text = cleanSourceText(sourceValue)

  if (!text) {
    return { items: [] as GenerationItems, skipped: 0 }
  }

  return {
    items: [
      {
        noteId: note.noteId,
        noteType: note.modelName,
        sourceField,
        targetField,
        text
      }
    ],
    skipped: 0
  }
}

type GenerationItems = Array<{
  noteId: number
  noteType: string
  sourceField: string
  targetField: string
  text: string
}>

const buildPrefixItems = (
  note: AnkiNoteInfo,
  overwriteExistingAudio: boolean,
  sourcePrefix: string,
  targetPrefix: string
) => {
  if (!sourcePrefix || !targetPrefix) {
    return { items: [] as GenerationItems, skipped: 0 }
  }

  const items: GenerationItems = []
  let skipped = 0

  for (let index = 1; index <= MAX_PREFIX_ITEMS; index += 1) {
    const sourceField = `${sourcePrefix}${index}`
    const targetField = `${targetPrefix}${index}`
    const sourceValue = note.fields[sourceField]?.value || ''

    if (!sourceValue.trim()) {
      break
    }

    const targetValue = note.fields[targetField]?.value?.trim() || ''

    if (shouldSkipItem(targetValue, overwriteExistingAudio)) {
      skipped += 1
      continue
    }

    const text = cleanSourceText(sourceValue)

    if (!text) {
      continue
    }

    items.push({
      noteId: note.noteId,
      noteType: note.modelName,
      sourceField,
      targetField,
      text
    })
  }

  return { items, skipped }
}

export const buildItemsForNote = (
  note: AnkiNoteInfo,
  ankiConfig: AppConfig['anki'],
  mappingMode: ResolvedMappingMode
) => {
  switch (mappingMode) {
    case 'generic-single':
      return buildSingleItem(note, ankiConfig.overwriteExistingAudio, ankiConfig.genericSourceField, ankiConfig.genericTargetField)
    case 'generic-prefix':
      return buildPrefixItems(
        note,
        ankiConfig.overwriteExistingAudio,
        ankiConfig.genericSourceFieldPrefix,
        ankiConfig.genericTargetFieldPrefix
      )
    case 'jlpt':
      return buildPrefixItems(note, ankiConfig.overwriteExistingAudio, ankiConfig.jlptSourceFieldPrefix, ankiConfig.jlptTargetFieldPrefix)
    case 'greenbook':
      return buildSingleItem(note, ankiConfig.overwriteExistingAudio, ankiConfig.greenBookSourceField, ankiConfig.greenBookTargetField)
  }
}

export const validateMappingConfig = (ankiConfig: AppConfig['anki'], mappingMode: ResolvedMappingMode) => {
  switch (mappingMode) {
    case 'generic-single':
      return ankiConfig.genericSourceField && ankiConfig.genericTargetField
        ? null
        : 'Select both source and target fields for generic single mode.'
    case 'generic-prefix':
      return ankiConfig.genericSourceFieldPrefix && ankiConfig.genericTargetFieldPrefix
        ? null
        : 'Provide both source and target prefixes for generic prefix mode.'
    case 'jlpt':
      return ankiConfig.jlptSourceFieldPrefix && ankiConfig.jlptTargetFieldPrefix
        ? null
        : 'Provide both JLPT source and target prefixes.'
    case 'greenbook':
      return ankiConfig.greenBookSourceField && ankiConfig.greenBookTargetField
        ? null
        : 'Provide both Green Book source and target fields.'
  }
}
