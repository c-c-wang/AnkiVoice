import { Elysia } from 'elysia'
import { resolveProjectPath } from '../lib/paths'

const indexFile = () => Bun.file(resolveProjectPath('public', 'index.html'))

export const webRoutes = new Elysia()
  .get('/', indexFile)
  .get('/anki', indexFile)
  .get('/models', indexFile)
  .get('/tasks', indexFile)
  .get('/logs', indexFile)
  .get('/app.js', () => Bun.file(resolveProjectPath('public', 'app.js')))
  .get('/app-shared.js', () => Bun.file(resolveProjectPath('public', 'app-shared.js')))
  .get('/app-translations.js', () => Bun.file(resolveProjectPath('public', 'app-translations.js')))
  .get('/styles.css', () => Bun.file(resolveProjectPath('public', 'styles.css')))
