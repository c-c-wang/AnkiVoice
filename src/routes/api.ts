import { Elysia, t } from 'elysia'
import { getAiStatus, testAiConnection } from '../services/ai-service'
import { getAnkiStatus, getDeckNames, getDeckPreview, getModelFieldNames, getModelNames } from '../services/anki-service'
import { getBootstrapPayload } from '../services/bootstrap-service'
import { loadConfig, saveConfig } from '../services/config-service'
import { getGptSovitsStatus, resolveReferenceAudioAbsolutePath, scanGptSovitsLibrary } from '../services/gpt-sovits-service'
import { readRecentLogs, writeLog } from '../services/log-service'
import { buildGenerationPlan, getCurrentTask, startGenerationTask } from '../services/task-service'

export const apiRoutes = new Elysia({ prefix: '/api' })
  .get('/health', () => ({ ok: true, service: 'anki-voice' }))
  .get('/bootstrap', async () => getBootstrapPayload())
  .get('/config', async () => loadConfig())
  .get('/anki/status', async ({ query }) => getAnkiStatus(typeof query.url === 'string' ? query.url : undefined))
  .get('/anki/decks', async ({ query }) => ({ decks: await getDeckNames(typeof query.url === 'string' ? query.url : undefined) }))
  .get('/anki/models', async ({ query }) => ({ models: await getModelNames(typeof query.url === 'string' ? query.url : undefined) }))
  .get('/anki/model-fields', async ({ query, set }) => {
    const modelName = typeof query.modelName === 'string' ? query.modelName : ''

    if (!modelName) {
      set.status = 400
      return { ok: false, error: '缺少 modelName 参数' }
    }

    return {
      ok: true,
      fields: await getModelFieldNames(modelName, typeof query.url === 'string' ? query.url : undefined)
    }
  })
  .get('/anki/deck-preview', async ({ query, set }) => {
    const deck = typeof query.deck === 'string' ? query.deck : ''
    const noteType = typeof query.noteType === 'string' ? query.noteType : ''
    const limit = Number(typeof query.limit === 'string' ? query.limit : 8)

    if (!deck) {
      set.status = 400
      return { ok: false, error: '缺少 deck 参数' }
    }

    try {
      const preview = await getDeckPreview({
        deck,
        noteType,
        limit: Number.isNaN(limit) ? 8 : limit,
        url: typeof query.url === 'string' ? query.url : undefined
      })

      return {
        ok: true,
        preview
      }
    } catch (error) {
      set.status = 500
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      }
    }
  })
  .get('/gpt-sovits/status', async ({ query }) =>
    getGptSovitsStatus(typeof query.endpoint === 'string' ? query.endpoint : undefined)
  )
  .get('/gpt-sovits/reference-audio', async ({ query, set }) => {
    const key = typeof query.key === 'string' ? query.key : ''

    if (!key) {
      set.status = 400
      return { ok: false, error: '缺少 key 参数' }
    }

    try {
      const resolved = await resolveReferenceAudioAbsolutePath(key)
      return Bun.file(resolved.absolutePath)
    } catch (error) {
      set.status = 404
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      }
    }
  })
  .get('/ai/status', async () => getAiStatus())
  .post('/ai/test', async ({ set }) => {
    try {
      return {
        ok: true,
        result: await testAiConnection()
      }
    } catch (error) {
      set.status = 500
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      }
    }
  })
  .get('/gpt-sovits/library', async ({ query, set }) => {
    try {
      const library = await scanGptSovitsLibrary(typeof query.rootDir === 'string' ? query.rootDir : undefined)
      return {
        ok: true,
        library
      }
    } catch (error) {
      set.status = 500
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      }
    }
  })
  .get('/tasks/status', async () => ({ ok: true, task: getCurrentTask() }))
  .get('/tasks/plan', async ({ query, set }) => {
    try {
      const limit = Number(typeof query.limit === 'string' ? query.limit : 5)
      return {
        ok: true,
        plan: await buildGenerationPlan(Number.isNaN(limit) ? 5 : limit)
      }
    } catch (error) {
      set.status = 500
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      }
    }
  })
  .post(
    '/tasks/run',
    async ({ body, set }) => {
      try {
        return {
          ok: true,
          task: await startGenerationTask(body.limit)
        }
      } catch (error) {
        set.status = 500
        return {
          ok: false,
          error: error instanceof Error ? error.message : String(error)
        }
      }
    },
    {
      body: t.Object({
        limit: t.Number({ minimum: 1 })
      })
    }
  )
  .post(
    '/config',
    async ({ body }) => {
      const config = await saveConfig(body)
      await writeLog('info', 'Configuration saved from web console')

      return {
        ok: true,
        config
      }
    },
    {
      body: t.Partial(
        t.Object({
          app: t.Optional(
            t.Object({
              host: t.Optional(t.String()),
              port: t.Optional(t.Number()),
              projectName: t.Optional(t.String()),
              uiLanguage: t.Optional(t.Union([t.Literal('zh-CN'), t.Literal('en')]))
            })
          ),
          anki: t.Optional(
            t.Object({
              ankiConnectUrl: t.Optional(t.String()),
              selectedDeck: t.Optional(t.String()),
              selectedNoteType: t.Optional(t.String()),
              mappingMode: t.Optional(t.String()),
              genericSourceField: t.Optional(t.String()),
              genericTargetField: t.Optional(t.String()),
              genericSourceFieldPrefix: t.Optional(t.String()),
              genericTargetFieldPrefix: t.Optional(t.String()),
              jlptSourceFieldPrefix: t.Optional(t.String()),
              jlptTargetFieldPrefix: t.Optional(t.String()),
              greenBookSourceField: t.Optional(t.String()),
              greenBookTargetField: t.Optional(t.String()),
              overwriteExistingAudio: t.Optional(t.Boolean())
            })
          ),
          gptSovits: t.Optional(
            t.Object({
              rootDir: t.Optional(t.String()),
              apiEndpoint: t.Optional(t.String()),
              fallbackCliEnabled: t.Optional(t.Boolean()),
              textLanguage: t.Optional(t.String()),
              promptLanguage: t.Optional(t.String()),
              referenceAudioEmotion: t.Optional(t.String()),
              randomModelEnabled: t.Optional(t.Boolean()),
              randomReferenceEnabled: t.Optional(t.Boolean())
            })
          ),
          ai: t.Optional(
            t.Object({
              enabledModelSelection: t.Optional(t.Boolean()),
              enabledReferenceSelection: t.Optional(t.Boolean()),
              apiBaseUrl: t.Optional(t.String()),
              apiKey: t.Optional(t.String()),
              model: t.Optional(t.String()),
              rolePrompt: t.Optional(t.String()),
              referencePrompt: t.Optional(t.String())
            })
          ),
          voiceLibrary: t.Optional(
            t.Object({
              selectedLanguage: t.Optional(t.String()),
              selectedSeries: t.Optional(t.String()),
              selectedCharacter: t.Optional(t.String()),
              selectedModel: t.Optional(t.String()),
              selectedReferenceAudio: t.Optional(t.String()),
              selectedEmotion: t.Optional(t.String()),
              characterWeights: t.Optional(t.Record(t.String(), t.Number()))
            })
          )
        })
      )
    }
  )
  .get('/logs', async ({ query }) => {
    const limit = Number(query.limit || 200)
    return readRecentLogs(Number.isNaN(limit) ? 200 : limit)
  })
  .post('/logs/demo', async () => {
    await writeLog('info', 'Demo task queued from web console')
    await writeLog('info', 'Demo task scanning Anki decks')
    await writeLog('info', 'Demo task waiting for GPT-SoVITS integration phase')

    return { ok: true }
  })
