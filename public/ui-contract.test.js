import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

const indexHtml = readFileSync(new URL('./index.html', import.meta.url), 'utf8')
const readmeZh = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const readmeEn = readFileSync(new URL('../README.en.md', import.meta.url), 'utf8')

describe('Anki mapping console contract', () => {
  test('uses select controls for discovered deck fields', () => {
    expect(indexHtml).toContain('<select id="genericSourceField">')
    expect(indexHtml).toContain('<select id="genericTargetField">')
    expect(indexHtml).toContain('<select id="greenBookSourceField">')
    expect(indexHtml).toContain('<select id="greenBookTargetField">')
  })

  test('includes model library layout guidance in the UI', () => {
    expect(indexHtml).toContain('data-i18n="modelLibraryGuideTitle"')
    expect(indexHtml).toContain('data-i18n="modelLibraryGuideRoot"')
    expect(indexHtml).toContain('data-i18n="modelLibraryGuideYaml"')
  })
})

describe('README model library documentation', () => {
  test('documents the supported library layout in Chinese and English', () => {
    for (const content of [readmeZh, readmeEn]) {
      expect(content).toContain('CharacterVoice')
      expect(content).toContain('reference_audios')
      expect(content).toContain('reference_audio')
      expect(content).toContain('/models/')
      expect(content).toContain('.ckpt')
      expect(content).toContain('.pth')
      expect(content).toContain('.yaml')
    }
  })
})
