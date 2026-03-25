import { describe, expect, test } from 'bun:test'
import type { AppConfig, DeepPartial } from '../types/config'
import type { AnkiNoteInfo } from './anki-service'
import { buildItemsForNote, normalizeAppConfig, resolveMappingMode } from './anki-mapping-service'

const makeNote = (fields: Record<string, string>): AnkiNoteInfo => ({
  noteId: 42,
  modelName: 'Basic',
  fields: Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, { value }]))
})

const makeConfig = (patch: DeepPartial<AppConfig> = {}): DeepPartial<AppConfig> => ({
  anki: {
    mappingMode: 'generic-single',
    genericSourceField: 'Sentence',
    genericTargetField: 'Audio',
    genericSourceFieldPrefix: 'Sentence',
    genericTargetFieldPrefix: 'Audio',
    overwriteExistingAudio: false
  },
  ...patch
})

describe('normalizeAppConfig', () => {
  test('defaults new public config fields and leaves runtime paths empty', () => {
    const normalized = normalizeAppConfig({})

    expect(normalized.app.uiLanguage).toBe('zh-CN')
    expect(normalized.anki.mappingMode).toBe('generic-single')
    expect(normalized.anki.genericSourceField).toBe('')
    expect(normalized.anki.genericTargetField).toBe('')
    expect(normalized.gptSovits.rootDir).toBe('')
  })

  test('repairs garbled ai prompts back to English defaults', () => {
    const normalized = normalizeAppConfig({
      ai: {
        rolePrompt: '??????????????,?????????????',
        referencePrompt: '?????????????,?????????????????'
      }
    })

    expect(normalized.ai.rolePrompt).toContain('Pick the most suitable character voice')
    expect(normalized.ai.referencePrompt).toContain('Pick the most suitable reference audio')
  })

  test('preserves backward compatibility for configs without mapping mode', () => {
    const normalized = normalizeAppConfig({
      anki: {
        selectedDeck: 'Legacy Deck',
        jlptSourceFieldPrefix: 'Example',
        jlptTargetFieldPrefix: 'Audio',
        greenBookSourceField: 'example_en',
        greenBookTargetField: 'Example_Voice'
      }
    })

    expect(normalized.anki.mappingMode).toBe('legacy-auto')
    expect(normalized.anki.selectedDeck).toBe('Legacy Deck')
  })
})

describe('resolveMappingMode', () => {
  test('uses greenbook in legacy mode when configured source field exists', () => {
    const config = normalizeAppConfig({
      anki: {
        mappingMode: 'legacy-auto',
        greenBookSourceField: 'example_en'
      }
    })
    const note = makeNote({
      example_en: 'Hello world'
    })

    expect(resolveMappingMode([note], config.anki)).toBe('greenbook')
  })
})

describe('buildItemsForNote', () => {
  test('builds a generic single-field item', () => {
    const config = normalizeAppConfig(makeConfig())
    const note = makeNote({
      Sentence: '<div>Hello world</div>',
      Audio: ''
    })

    const result = buildItemsForNote(note, config.anki, 'generic-single')

    expect(result.items).toHaveLength(1)
    expect(result.items[0]).toMatchObject({
      noteId: 42,
      sourceField: 'Sentence',
      targetField: 'Audio',
      text: 'Hello world'
    })
    expect(result.skipped).toBe(0)
  })

  test('builds prefix items and skips filled targets when overwrite is disabled', () => {
    const config = normalizeAppConfig(
      makeConfig({
        anki: {
          mappingMode: 'generic-prefix',
          genericSourceFieldPrefix: 'Sentence',
          genericTargetFieldPrefix: 'Audio',
          overwriteExistingAudio: false
        }
      })
    )
    const note = makeNote({
      Sentence1: 'First line',
      Audio1: '',
      Sentence2: 'Second line',
      Audio2: '[sound:existing.mp3]'
    })

    const result = buildItemsForNote(note, config.anki, 'generic-prefix')

    expect(result.items).toHaveLength(1)
    expect(result.items[0]).toMatchObject({
      sourceField: 'Sentence1',
      targetField: 'Audio1',
      text: 'First line'
    })
    expect(result.skipped).toBe(1)
  })
})
