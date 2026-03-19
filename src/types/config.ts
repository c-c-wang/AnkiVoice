export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export type AnkiMappingMode = 'generic-single' | 'generic-prefix' | 'jlpt' | 'greenbook' | 'legacy-auto'

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends Record<string, unknown> ? DeepPartial<T[K]> : T[K]
}

export interface AppConfig {
  app: {
    host: string
    port: number
    projectName: string
    uiLanguage: 'zh-CN' | 'en'
  }
  anki: {
    ankiConnectUrl: string
    selectedDeck: string
    selectedNoteType: string
    mappingMode: AnkiMappingMode
    genericSourceField: string
    genericTargetField: string
    genericSourceFieldPrefix: string
    genericTargetFieldPrefix: string
    jlptSourceFieldPrefix: string
    jlptTargetFieldPrefix: string
    greenBookSourceField: string
    greenBookTargetField: string
    overwriteExistingAudio: boolean
  }
  gptSovits: {
    rootDir: string
    apiEndpoint: string
    fallbackCliEnabled: boolean
    textLanguage: string
    promptLanguage: string
    referenceAudioEmotion: string
    randomModelEnabled: boolean
    randomReferenceEnabled: boolean
  }
  ai: {
    enabledModelSelection: boolean
    enabledReferenceSelection: boolean
    apiBaseUrl: string
    apiKey: string
    model: string
    rolePrompt: string
    referencePrompt: string
  }
  voiceLibrary: {
    selectedLanguage: string
    selectedSeries: string
    selectedCharacter: string
    selectedModel: string
    selectedReferenceAudio: string
    selectedEmotion: string
    characterWeights: Record<string, number>
  }
}
