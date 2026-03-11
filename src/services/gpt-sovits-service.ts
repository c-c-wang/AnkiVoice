import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { basename, extname, join, relative } from 'node:path'
import { loadConfig } from './config-service'
import type {
  CharacterLibraryItem,
  GptSovitsLibraryScanResult,
  GptSovitsServiceStatus,
  LanguageLibraryItem,
  ModelBundleItem,
  ReferenceAudioItem,
  SeriesLibraryItem
} from '../types/gpt-sovits'

const AUDIO_EXTENSIONS = new Set(['.wav', '.ogg', '.mp3', '.flac', '.m4a', '.aac'])
const MODEL_EXTENSIONS = new Set(['.ckpt', '.pth', '.yaml', '.yml'])
const IGNORED_DIRECTORIES = new Set(['models', '__pycache__', '.git'])
const LIBRARY_CACHE_TTL_MS = 30_000

let cachedLibrary: { key: string; at: number; value: GptSovitsLibraryScanResult } | null = null

const normalizeToken = (value: string) =>
  value
    .toLowerCase()
    .replace(extname(value).toLowerCase(), '')
    .replace(/[-_ ]e\d+.*$/i, '')
    .replace(/[-_ ]s\d+.*$/i, '')
    .replace(/[-_ ]l\d+.*$/i, '')
    .replace(/[^a-z0-9\u4e00-\u9fff\u3040-\u30ff]+/gi, '')

const buildCharacterAliases = (characterName: string) => {
  const aliases = new Set<string>()
  const raw = characterName.trim()
  const simplified = raw
    .replace(/_(EN|CN|JP)$/i, '')
    .replace(/_voice$/i, '')
    .replace(/[-_ ]voice$/i, '')

  aliases.add(raw)
  aliases.add(simplified)

  return [...aliases].map(normalizeToken).filter(Boolean)
}

const compareByName = <T extends { name?: string; displayName?: string }>(left: T, right: T) =>
  (left.name || left.displayName || '').localeCompare(right.name || right.displayName || '')

const getCharacterVoiceRoot = (rootDir: string) =>
  basename(rootDir).toLowerCase() === 'charactervoice' ? rootDir : join(rootDir, 'CharacterVoice')

const safeReadDir = async (path: string) => readdir(path, { withFileTypes: true })

const isAudioFile = (name: string) => AUDIO_EXTENSIONS.has(extname(name).toLowerCase())

const isModelFile = (name: string) => MODEL_EXTENSIONS.has(extname(name).toLowerCase())

const loadEmotionMap = async (characterPath: string) => {
  const emotionMap = new Map<string, string>()
  const candidates = [join(characterPath, 'emotion_labels.txt')]

  for (const filePath of candidates) {
    if (!existsSync(filePath)) {
      continue
    }

    const content = await readFile(filePath, 'utf-8')
    const lines = content.split(/\r?\n/).filter(Boolean)

    for (const line of lines) {
      const [fileName, emotion] = line.split('\t')

      if (fileName && emotion) {
        emotionMap.set(fileName.trim(), emotion.trim())
      }
    }
  }

  return emotionMap
}

const isCharacterAssetDirectory = async (directoryPath: string) => {
  const entries = await safeReadDir(directoryPath)
  return entries.some((entry) => {
    if (entry.isDirectory()) {
      return entry.name === 'reference_audios' || entry.name === 'reference_audio'
    }

    return isModelFile(entry.name) || isAudioFile(entry.name)
  })
}

const collectReferenceAudios = async (characterPath: string, rootPath: string, emotionMap: Map<string, string>) => {
  const results = new Map<string, ReferenceAudioItem>()
  const entries = await safeReadDir(characterPath)
  const audioDirectories = entries
    .filter((entry) => entry.isDirectory() && (entry.name === 'reference_audios' || entry.name === 'reference_audio'))
    .map((entry) => join(characterPath, entry.name))

  const collectFromDirectory = async (directoryPath: string) => {
    const files = await safeReadDir(directoryPath)

    for (const file of files) {
      if (!file.isFile() || !isAudioFile(file.name)) {
        continue
      }

      const filePath = join(directoryPath, file.name)
      results.set(filePath, {
        key: relative(rootPath, filePath),
        displayName: file.name,
        relativePath: relative(rootPath, filePath),
        emotion: emotionMap.get(file.name) || 'neutral'
      })
    }
  }

  await collectFromDirectory(characterPath)

  for (const audioDirectory of audioDirectories) {
    await collectFromDirectory(audioDirectory)
  }

  return [...results.values()].sort(compareByName)
}

const buildModelBundles = async (options: {
  rootPath: string
  languagePath: string
  seriesName: string
  characterName: string
  characterPath: string
}) => {
  const { rootPath, languagePath, seriesName, characterName, characterPath } = options
  const entries = await safeReadDir(characterPath)
  const directFiles = entries.filter((entry) => entry.isFile()).map((entry) => entry.name)
  const directModelFiles = directFiles.filter(isModelFile)
  const ckpts = directModelFiles.filter((name) => extname(name).toLowerCase() === '.ckpt')
  const pths = directModelFiles.filter((name) => extname(name).toLowerCase() === '.pth')
  const localYamls = directModelFiles.filter((name) => ['.yaml', '.yml'].includes(extname(name).toLowerCase()))
  const modelGroups = new Map<string, ModelBundleItem>()
  const languageModelsPath = join(languagePath, 'models')
  let languageModelYamls: string[] = []

  if (existsSync(languageModelsPath)) {
    const languageEntries = await safeReadDir(languageModelsPath)
    const characterTokens = buildCharacterAliases(characterName)
    const fallbackTokens = normalizeToken(seriesName) === normalizeToken(characterName) ? [normalizeToken(seriesName)] : []
    const matchTokens = [...characterTokens, ...fallbackTokens].filter(Boolean)

    languageModelYamls = languageEntries
      .filter((entry) => entry.isFile() && ['.yaml', '.yml'].includes(extname(entry.name).toLowerCase()))
      .map((entry) => entry.name)
      .filter((fileName) => matchTokens.some((token) => token && normalizeToken(fileName).includes(token)))
  }

  const ensureBundle = (groupKey: string, displayName: string) => {
    if (!modelGroups.has(groupKey)) {
      modelGroups.set(groupKey, {
        key: `${relative(rootPath, characterPath)}::${groupKey}`,
        displayName,
        ckptPath: '',
        pthPath: '',
        yamlPath: '',
        source: 'direct'
      })
    }

    return modelGroups.get(groupKey) as ModelBundleItem
  }

  for (const fileName of ckpts) {
    const groupKey = normalizeToken(fileName) || normalizeToken(characterName) || fileName
    const bundle = ensureBundle(groupKey, ckpts.length + pths.length > 2 ? fileName : characterName)
    bundle.ckptPath = join(characterPath, fileName)
  }

  for (const fileName of pths) {
    const groupKey = normalizeToken(fileName) || normalizeToken(characterName) || fileName
    const bundle = ensureBundle(groupKey, ckpts.length + pths.length > 2 ? fileName : characterName)
    bundle.pthPath = join(characterPath, fileName)
  }

  const directYamlFiles = [...localYamls, ...languageModelYamls]
  for (const fileName of directYamlFiles) {
    const sourcePath = localYamls.includes(fileName) ? join(characterPath, fileName) : join(languageModelsPath, fileName)
    const groupKey = normalizeToken(fileName) || normalizeToken(characterName) || fileName
    const bundle = ensureBundle(groupKey, ckpts.length + pths.length > 2 ? fileName : characterName)
    bundle.yamlPath = sourcePath
    bundle.source = localYamls.includes(fileName)
      ? bundle.source === 'language-models'
        ? 'mixed'
        : 'direct'
      : bundle.source === 'direct'
        ? 'mixed'
        : 'language-models'
  }

  if (modelGroups.size === 0 && languageModelYamls.length > 0) {
    for (const fileName of languageModelYamls) {
      const groupKey = normalizeToken(fileName) || normalizeToken(characterName) || fileName
      modelGroups.set(groupKey, {
        key: `${relative(rootPath, characterPath)}::${groupKey}`,
        displayName: characterName,
        ckptPath: '',
        pthPath: '',
        yamlPath: join(languageModelsPath, fileName),
        source: 'language-models'
      })
    }
  }

  return [...modelGroups.values()]
    .map((bundle) => ({
      ...bundle,
      displayName: bundle.displayName || characterName,
      key: bundle.key,
      ckptPath: bundle.ckptPath ? relative(rootPath, bundle.ckptPath) : '',
      pthPath: bundle.pthPath ? relative(rootPath, bundle.pthPath) : '',
      yamlPath: bundle.yamlPath ? relative(rootPath, bundle.yamlPath) : ''
    }))
    .sort(compareByName)
}

const scanCharacterDirectory = async (options: {
  rootPath: string
  languageName: string
  languagePath: string
  seriesName: string
  characterPath: string
  warnings: string[]
}) => {
  const { rootPath, languageName, languagePath, seriesName, characterPath, warnings } = options
  const characterName = basename(characterPath)
  const emotionMap = await loadEmotionMap(characterPath)
  const models = await buildModelBundles({
    rootPath,
    languagePath,
    seriesName,
    characterName,
    characterPath
  })
  const referenceAudios = await collectReferenceAudios(characterPath, rootPath, emotionMap)
  const availableEmotions = [...new Set(['neutral', ...referenceAudios.map((item) => item.emotion).filter(Boolean)])].sort((left, right) =>
    left.localeCompare(right)
  )

  if (models.length === 0) {
    warnings.push(`角色 ${languageName}/${seriesName}/${characterName} 未检测到可用模型文件，将依赖后续 CLI 降级。`)
  }

  if (referenceAudios.length === 0) {
    warnings.push(`角色 ${languageName}/${seriesName}/${characterName} 未检测到参考音频。`)
  }

  const item: CharacterLibraryItem = {
    key: `${languageName}/${seriesName}/${characterName}`,
    name: characterName,
    relativePath: relative(rootPath, characterPath),
    language: languageName,
    series: seriesName,
    models,
    referenceAudios,
    availableEmotions
  }

  return item
}

const scanLanguageDirectory = async (rootPath: string, languagePath: string, warnings: string[]) => {
  const languageName = basename(languagePath)
  const entries = await safeReadDir(languagePath)
  const seriesItems: SeriesLibraryItem[] = []

  for (const entry of entries) {
    if (!entry.isDirectory() || IGNORED_DIRECTORIES.has(entry.name)) {
      continue
    }

    const entryPath = join(languagePath, entry.name)

    if (await isCharacterAssetDirectory(entryPath)) {
      const character = await scanCharacterDirectory({
        rootPath,
        languageName,
        languagePath,
        seriesName: entry.name,
        characterPath: entryPath,
        warnings
      })

      seriesItems.push({
        key: `${languageName}/${entry.name}`,
        name: entry.name,
        characters: [character]
      })
      continue
    }

    const nestedEntries = await safeReadDir(entryPath)
    const characters: CharacterLibraryItem[] = []

    for (const nestedEntry of nestedEntries) {
      if (!nestedEntry.isDirectory() || IGNORED_DIRECTORIES.has(nestedEntry.name)) {
        continue
      }

      const nestedPath = join(entryPath, nestedEntry.name)
      if (!(await isCharacterAssetDirectory(nestedPath))) {
        continue
      }

      characters.push(
        await scanCharacterDirectory({
          rootPath,
          languageName,
          languagePath,
          seriesName: entry.name,
          characterPath: nestedPath,
          warnings
        })
      )
    }

    if (characters.length > 0) {
      seriesItems.push({
        key: `${languageName}/${entry.name}`,
        name: entry.name,
        characters: characters.sort(compareByName)
      })
    }
  }

  return {
    key: languageName,
    name: languageName,
    series: seriesItems.sort(compareByName)
  } satisfies LanguageLibraryItem
}

export const scanGptSovitsLibrary = async (rootDir?: string): Promise<GptSovitsLibraryScanResult> => {
  const config = await loadConfig()
  const resolvedRoot = rootDir || config.gptSovits.rootDir
  const characterVoiceRoot = getCharacterVoiceRoot(resolvedRoot)
  const cacheKey = characterVoiceRoot

  if (cachedLibrary && cachedLibrary.key === cacheKey && Date.now() - cachedLibrary.at < LIBRARY_CACHE_TTL_MS) {
    return cachedLibrary.value
  }

  if (!existsSync(characterVoiceRoot)) {
    throw new Error(`未找到 CharacterVoice 目录：${characterVoiceRoot}`)
  }

  const entries = await safeReadDir(characterVoiceRoot)
  const warnings: string[] = []
  const languages: LanguageLibraryItem[] = []

  for (const entry of entries) {
    if (!entry.isDirectory() || IGNORED_DIRECTORIES.has(entry.name)) {
      continue
    }

    languages.push(await scanLanguageDirectory(characterVoiceRoot, join(characterVoiceRoot, entry.name), warnings))
  }

  const seriesCount = languages.reduce((sum, language) => sum + language.series.length, 0)
  const characterCount = languages.reduce(
    (sum, language) => sum + language.series.reduce((seriesSum, series) => seriesSum + series.characters.length, 0),
    0
  )
  const modelCount = languages.reduce(
    (sum, language) =>
      sum +
      language.series.reduce(
        (seriesSum, series) => seriesSum + series.characters.reduce((characterSum, character) => characterSum + character.models.length, 0),
        0
      ),
    0
  )
  const referenceAudioCount = languages.reduce(
    (sum, language) =>
      sum +
      language.series.reduce(
        (seriesSum, series) =>
          seriesSum + series.characters.reduce((characterSum, character) => characterSum + character.referenceAudios.length, 0),
        0
      ),
    0
  )

  const result = {
    rootDir: resolvedRoot,
    characterVoiceRoot,
    languages: languages.sort(compareByName),
    warnings,
    stats: {
      languageCount: languages.length,
      seriesCount,
      characterCount,
      modelCount,
      referenceAudioCount
    }
  }

  cachedLibrary = {
    key: cacheKey,
    at: Date.now(),
    value: result
  }

  return result
}

export const getGptSovitsStatus = async (endpoint?: string): Promise<GptSovitsServiceStatus> => {
  const config = await loadConfig()
  const targetEndpoint = endpoint || config.gptSovits.apiEndpoint

  try {
    const response = await fetch(targetEndpoint, { method: 'GET' })
    return {
      ok: true,
      endpoint: targetEndpoint,
      statusCode: response.status
    }
  } catch (error) {
    return {
      ok: false,
      endpoint: targetEndpoint,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

export const resolveReferenceAudioAbsolutePath = async (referenceKey: string, rootDir?: string) => {
  const library = await scanGptSovitsLibrary(rootDir)
  const reference = library.languages
    .flatMap((language) => language.series)
    .flatMap((series) => series.characters)
    .flatMap((character) => character.referenceAudios)
    .find((item) => item.key === referenceKey)

  if (!reference) {
    throw new Error('未找到指定的参考音频')
  }

  return {
    absolutePath: join(library.characterVoiceRoot, reference.relativePath),
    reference,
    library
  }
}

const deriveApiBase = (endpoint: string) => {
  const url = new URL(endpoint)
  return `${url.protocol}//${url.host}`
}

const normalizeReferenceKey = (value: string) => value.replaceAll('\\', '/').replaceAll('//', '/')

export const resolveVoiceSelection = async (options: {
  rootDir?: string
  modelKey?: string
  referenceKey?: string
  language?: string
  series?: string
  character?: string
  preferredEmotion?: string
}) => {
  const library = await scanGptSovitsLibrary(options.rootDir)
  const character = library.languages
    .flatMap((language) => language.series)
    .flatMap((series) => series.characters)
    .find((item) => {
      if (options.character && item.name !== options.character) {
        return false
      }
      if (options.series && item.series !== options.series) {
        return false
      }
      if (options.language && item.language !== options.language) {
        return false
      }
      return true
    })

  if (!character) {
    throw new Error('未找到当前选择的角色，请先在模型库页完成四级选择。')
  }

  const model =
    character.models.find((item) => item.key === options.modelKey) ||
    character.models[0] ||
    null

  const referenceAudio =
    character.referenceAudios.find((item) => item.key === options.referenceKey) ||
    character.referenceAudios.find((item) => item.emotion === options.preferredEmotion) ||
    character.referenceAudios[0] ||
    null

  return {
    library,
    character,
    model,
    referenceAudio,
    modelAbsolute: model
      ? {
          ckptPath: model.ckptPath ? join(library.characterVoiceRoot, model.ckptPath) : '',
          pthPath: model.pthPath ? join(library.characterVoiceRoot, model.pthPath) : '',
          yamlPath: model.yamlPath ? join(library.characterVoiceRoot, model.yamlPath) : ''
        }
      : null,
    referenceAbsolutePath: referenceAudio ? join(library.characterVoiceRoot, normalizeReferenceKey(referenceAudio.relativePath)) : ''
  }
}

export const switchGptSovitsWeights = async (endpoint: string, weights: { ckptPath?: string; pthPath?: string }) => {
  const apiBase = deriveApiBase(endpoint)

  if (weights.ckptPath) {
    const response = await fetch(`${apiBase}/set_gpt_weights?weights_path=${encodeURIComponent(weights.ckptPath)}`)
    if (!response.ok) {
      throw new Error(`切换 GPT 权重失败：HTTP ${response.status}`)
    }
  }

  if (weights.pthPath) {
    const response = await fetch(`${apiBase}/set_sovits_weights?weights_path=${encodeURIComponent(weights.pthPath)}`)
    if (!response.ok) {
      throw new Error(`切换 SoVITS 权重失败：HTTP ${response.status}`)
    }
  }
}

export const synthesizeSpeechToFile = async (options: {
  endpoint: string
  text: string
  textLanguage: string
  referenceAudioPath: string
  promptLanguage: string
  promptText: string
  outputPath: string
}) => {
  const response = await fetch(options.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      text: options.text,
      text_lang: options.textLanguage,
      ref_audio_path: options.referenceAudioPath,
      prompt_text: options.promptText,
      prompt_lang: options.promptLanguage,
      streaming_mode: false
    })
  })

  if (!response.ok) {
    const message = await response.text()
    throw new Error(`TTS 生成失败：HTTP ${response.status} ${message}`)
  }

  const arrayBuffer = await response.arrayBuffer()
  await Bun.write(options.outputPath, arrayBuffer)

  return options.outputPath
}
