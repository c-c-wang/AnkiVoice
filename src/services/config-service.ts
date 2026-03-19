import { mkdirSync, existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { defaultConfig } from '../config/default-config'
import { normalizeAppConfig } from './anki-mapping-service'
import { toJson } from '../lib/json'
import { resolveProjectPath } from '../lib/paths'
import type { AppConfig, DeepPartial } from '../types/config'

const dataDirectory = resolveProjectPath('data')
const configPath = resolveProjectPath('data', 'config.json')

const deepMerge = <T extends object>(baseValue: T, patchValue: Partial<T>): T => {
  const result: Record<string, unknown> = { ...baseValue }

  for (const [key, value] of Object.entries(patchValue)) {
    const currentValue = result[key]

    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      currentValue &&
      typeof currentValue === 'object' &&
      !Array.isArray(currentValue)
    ) {
      result[key] = deepMerge(currentValue as Record<string, unknown>, value as Record<string, unknown>)
      continue
    }

    if (value !== undefined) {
      result[key] = value
    }
  }

  return result as T
}

const ensureConfigFile = async () => {
  if (!existsSync(dataDirectory)) {
    mkdirSync(dataDirectory, { recursive: true })
  }

  if (!existsSync(configPath)) {
    await writeFile(configPath, toJson(defaultConfig), 'utf-8')
  }
}

export const getConfigPath = () => configPath

export const loadConfig = async (): Promise<AppConfig> => {
  await ensureConfigFile()

  const content = await readFile(configPath, 'utf-8')
  const parsed = JSON.parse(content) as DeepPartial<AppConfig>

  return normalizeAppConfig(deepMerge(defaultConfig, parsed))
}

export const saveConfig = async (nextConfig: DeepPartial<AppConfig>) => {
  const currentConfig = await loadConfig()
  const mergedConfig = normalizeAppConfig(deepMerge(currentConfig, nextConfig))

  await writeFile(configPath, toJson(mergedConfig), 'utf-8')

  return mergedConfig
}
