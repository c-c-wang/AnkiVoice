import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'

const indexHtml = readFileSync(new URL('./index.html', import.meta.url), 'utf8')
const stylesCss = readFileSync(new URL('./styles.css', import.meta.url), 'utf8')
const readmeZh = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const readmeEn = readFileSync(new URL('../README.en.md', import.meta.url), 'utf8')

describe('Anki mapping console contract', () => {
  test('uses a hover-sidebar multi-page shell', () => {
    expect(indexHtml).toContain('id="shellNav"')
    expect(indexHtml).toContain('href="/anki"')
    expect(indexHtml).toContain('href="/models"')
    expect(indexHtml).toContain('href="/tasks"')
    expect(indexHtml).toContain('href="/logs"')
    expect(indexHtml).not.toContain('id="stepNav"')
  })

  test('uses select controls for discovered deck fields', () => {
    expect(indexHtml).toContain('<select id="genericSourceField">')
    expect(indexHtml).toContain('<select id="genericTargetField">')
    expect(indexHtml).toContain('<select id="greenBookSourceField">')
    expect(indexHtml).toContain('<select id="greenBookTargetField">')
  })

  test('keeps key workflow controls in the page shell', () => {
    for (const id of ['saveAllButton', 'previewDeckButton', 'planTaskButton', 'runTaskButton', 'logViewer']) {
      expect(indexHtml).toContain(`id="${id}"`)
    }
  })

  test('uses full-width model summary/config blocks plus a denser list area', () => {
    expect(indexHtml).toContain('id="page-models"')
    expect(indexHtml).toContain('id="gptLibrarySummary" class="summary-grid four-column-list"')
    expect(indexHtml).toContain('class="grid compact-three"')
    expect(indexHtml).toContain('id="gptLibraryDetails"')
    expect(indexHtml).toContain('class="list-grid four-column-list"')
  })

  test('uses structured log containers instead of a raw pre block', () => {
    expect(indexHtml).toContain('id="logSummary"')
    expect(indexHtml).toContain('id="logCategories"')
    expect(indexHtml).toContain('id="logViewer" class="log-viewer structured-log-viewer"')
  })

  test('styles select options for dark mode readability', () => {
    expect(stylesCss).toContain('option {')
    expect(stylesCss).toContain('background: var(--surface-strong);')
    expect(stylesCss).toContain('color: var(--text);')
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
