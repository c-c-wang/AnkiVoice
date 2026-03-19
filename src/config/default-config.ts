import type { AppConfig } from '../types/config'

export const defaultConfig: AppConfig = {
  app: {
    host: '0.0.0.0',
    port: 3000,
    projectName: 'AnkiVoice',
    uiLanguage: 'zh-CN'
  },
  anki: {
    ankiConnectUrl: 'http://127.0.0.1:8765',
    selectedDeck: '',
    selectedNoteType: '',
    mappingMode: 'generic-single',
    genericSourceField: '',
    genericTargetField: '',
    genericSourceFieldPrefix: '',
    genericTargetFieldPrefix: '',
    jlptSourceFieldPrefix: 'Example',
    jlptTargetFieldPrefix: 'Audio',
    greenBookSourceField: 'example_en',
    greenBookTargetField: 'Example_Voice',
    overwriteExistingAudio: true
  },
  gptSovits: {
    rootDir: '',
    apiEndpoint: 'http://127.0.0.1:9880/tts',
    fallbackCliEnabled: true,
    textLanguage: 'ja',
    promptLanguage: 'ja',
    referenceAudioEmotion: 'neutral',
    randomModelEnabled: true,
    randomReferenceEnabled: true
  },
  ai: {
    enabledModelSelection: false,
    enabledReferenceSelection: false,
    apiBaseUrl: 'https://api.siliconflow.cn/v1',
    apiKey: '',
    model: process.env.SILICONFLOW_MODEL || 'deepseek-ai/DeepSeek-V3.2',
    rolePrompt:
      'Pick the most suitable character voice for the source text using language, tone, and available library metadata. Prefer stable choices over novelty.',
    referencePrompt:
      'Pick the most suitable reference audio for the source text using tone, emotion, and content. Prefer references that best match delivery.'
  },
  voiceLibrary: {
    selectedLanguage: '',
    selectedSeries: '',
    selectedCharacter: '',
    selectedModel: '',
    selectedReferenceAudio: '',
    selectedEmotion: 'neutral',
    characterWeights: {}
  }
}
