export interface ReferenceAudioItem {
  key: string
  displayName: string
  relativePath: string
  emotion: string
}

export interface ModelBundleItem {
  key: string
  displayName: string
  ckptPath: string
  pthPath: string
  yamlPath: string
  source: 'direct' | 'language-models' | 'mixed'
}

export interface CharacterLibraryItem {
  key: string
  name: string
  relativePath: string
  language: string
  series: string
  models: ModelBundleItem[]
  referenceAudios: ReferenceAudioItem[]
  availableEmotions: string[]
}

export interface SeriesLibraryItem {
  key: string
  name: string
  characters: CharacterLibraryItem[]
}

export interface LanguageLibraryItem {
  key: string
  name: string
  series: SeriesLibraryItem[]
}

export interface GptSovitsLibraryScanResult {
  rootDir: string
  characterVoiceRoot: string
  languages: LanguageLibraryItem[]
  warnings: string[]
  stats: {
    languageCount: number
    seriesCount: number
    characterCount: number
    modelCount: number
    referenceAudioCount: number
  }
}

export interface GptSovitsServiceStatus {
  ok: boolean
  endpoint: string
  statusCode?: number
  error?: string
}
