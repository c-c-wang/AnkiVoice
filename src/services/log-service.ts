import { appendFile, readFile, writeFile } from 'node:fs/promises'
import { existsSync, mkdirSync } from 'node:fs'
import { resolveProjectPath } from '../lib/paths'
import type { LogLevel } from '../types/config'

const logsDirectory = resolveProjectPath('logs')
const logPath = resolveProjectPath('logs', 'app.log')

const ensureLogFile = async () => {
  if (!existsSync(logsDirectory)) {
    mkdirSync(logsDirectory, { recursive: true })
  }

  if (!existsSync(logPath)) {
    await writeFile(logPath, '', 'utf-8')
  }
}

export const getLogPath = () => logPath

export const writeLog = async (level: LogLevel, message: string, context?: Record<string, unknown>) => {
  await ensureLogFile()

  const timestamp = new Date().toISOString()
  const line = `[${timestamp}] [${level.toUpperCase()}] ${message}${context ? ` ${JSON.stringify(context)}` : ''}\n`

  await appendFile(logPath, line, 'utf-8')
  return line
}

export const readRecentLogs = async (limit = 200) => {
  await ensureLogFile()

  const content = await readFile(logPath, 'utf-8')
  const lines = content.split(/\r?\n/).filter(Boolean)

  return {
    path: logPath,
    total: lines.length,
    lines: lines.slice(-limit)
  }
}
