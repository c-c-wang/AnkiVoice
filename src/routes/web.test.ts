import { describe, expect, test } from 'bun:test'
import { createApp } from '../app'

const assertShell = async (path) => {
  const app = createApp()
  const response = await app.handle(new Request(`http://localhost${path}`))
  const html = await response.text()

  expect(response.status).toBe(200)
  expect(html).toContain('id="shellNav"')
  expect(html).toContain('href="/anki"')
  expect(html).toContain('href="/models"')
  expect(html).toContain('href="/tasks"')
  expect(html).toContain('href="/logs"')
  expect(html).toContain('id="page-anki"')
  expect(html).toContain('id="page-models"')
  expect(html).toContain('id="page-tasks"')
  expect(html).toContain('id="page-logs"')
  expect(html).not.toContain('id="stepNav"')
  expect(html).not.toContain('href="#step-anki-connect"')
}

describe('web shell', () => {
  test('serves the multi-page shell on the default route', async () => {
    await assertShell('/')
  })

  test('serves the same shell on each page route', async () => {
    for (const path of ['/anki', '/models', '/tasks', '/logs']) {
      await assertShell(path)
    }
  })
})
