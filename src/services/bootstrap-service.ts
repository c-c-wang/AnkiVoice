import { loadConfig, getConfigPath } from './config-service'
import { getLogPath, writeLog } from './log-service'

export const getBootstrapPayload = async () => {
  const config = await loadConfig()

  return {
    config,
    meta: {
      configPath: getConfigPath(),
      logPath: getLogPath(),
      tabs: ['overview', 'anki', 'models', 'tasks', 'ai', 'logs', 'settings']
    }
  }
}

export const logStartup = async () => {
  await writeLog('info', 'AnkiVoice Bun + Elysia scaffold started')
}
