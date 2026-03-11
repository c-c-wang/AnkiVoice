import type { AppConfig } from '../types/config'

export const defaultConfig: AppConfig = {
  app: {
    host: '0.0.0.0',
    port: 3000,
    projectName: 'AnkiVoice'
  },
  anki: {
    ankiConnectUrl: 'http://127.0.0.1:8765',
    selectedDeck: '',
    selectedNoteType: '',
    jlptSourceFieldPrefix: 'Example',
    jlptTargetFieldPrefix: 'Audio',
    greenBookSourceField: 'example_en',
    greenBookTargetField: 'Example_Voice',
    overwriteExistingAudio: true
  },
  gptSovits: {
    rootDir: 'F:/Tools/GPT-SoVITS',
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
    rolePrompt: '请根据例句内容、语言和角色库，选择最适合的角色语音模型。',
    referencePrompt: '请根据例句语气、情绪和内容，从候选参考音频中选择最适合的一个。'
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
