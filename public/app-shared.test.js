import { describe, expect, test } from 'bun:test'
import { createAutoSaveScheduler, getNextUiLanguage, resolveUiLanguage } from './app-shared.js'

describe('resolveUiLanguage', () => {
  test('defaults to zh-CN', () => {
    expect(resolveUiLanguage({})).toBe('zh-CN')
  })

  test('uses config language when present', () => {
    expect(resolveUiLanguage({ app: { uiLanguage: 'en' } })).toBe('en')
  })
})

describe('getNextUiLanguage', () => {
  test('toggles from zh-CN to en and back', () => {
    expect(getNextUiLanguage('zh-CN')).toBe('en')
    expect(getNextUiLanguage('en')).toBe('zh-CN')
  })
})

describe('createAutoSaveScheduler', () => {
  test('debounces rapid saves into one call', async () => {
    const calls = []
    const scheduler = createAutoSaveScheduler((reason) => {
      calls.push(reason)
    }, 20)

    scheduler.schedule('first')
    scheduler.schedule('second')

    await Bun.sleep(50)

    expect(calls).toEqual(['second'])
  })
})
