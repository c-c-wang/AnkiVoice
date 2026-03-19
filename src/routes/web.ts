import { Elysia } from 'elysia'
import { resolveProjectPath } from '../lib/paths'

export const webRoutes = new Elysia()
  .get('/', () => Bun.file(resolveProjectPath('public', 'index.html')))
  .get('/app.js', () => Bun.file(resolveProjectPath('public', 'app.js')))
  .get('/app-shared.js', () => Bun.file(resolveProjectPath('public', 'app-shared.js')))
  .get('/app-translations.js', () => Bun.file(resolveProjectPath('public', 'app-translations.js')))
  .get('/styles.css', () => Bun.file(resolveProjectPath('public', 'styles.css')))
