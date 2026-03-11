const state = {
  config: null,
  logs: []
}

const fields = {
  ankiConnectUrl: ['anki', 'ankiConnectUrl'],
  selectedDeck: ['anki', 'selectedDeck'],
  selectedNoteType: ['anki', 'selectedNoteType'],
  jlptSourceFieldPrefix: ['anki', 'jlptSourceFieldPrefix'],
  jlptTargetFieldPrefix: ['anki', 'jlptTargetFieldPrefix'],
  greenBookSourceField: ['anki', 'greenBookSourceField'],
  greenBookTargetField: ['anki', 'greenBookTargetField'],
  overwriteExistingAudio: ['anki', 'overwriteExistingAudio'],
  gptRootDir: ['gptSovits', 'rootDir'],
  gptApiEndpoint: ['gptSovits', 'apiEndpoint'],
  fallbackCliEnabled: ['gptSovits', 'fallbackCliEnabled'],
  textLanguage: ['gptSovits', 'textLanguage'],
  promptLanguage: ['gptSovits', 'promptLanguage'],
  referenceAudioEmotion: ['gptSovits', 'referenceAudioEmotion'],
  randomModelEnabled: ['gptSovits', 'randomModelEnabled'],
  randomReferenceEnabled: ['gptSovits', 'randomReferenceEnabled'],
  apiBaseUrl: ['ai', 'apiBaseUrl'],
  apiKey: ['ai', 'apiKey'],
  aiModel: ['ai', 'model'],
  enabledModelSelection: ['ai', 'enabledModelSelection'],
  enabledReferenceSelection: ['ai', 'enabledReferenceSelection'],
  rolePrompt: ['ai', 'rolePrompt'],
  referencePrompt: ['ai', 'referencePrompt'],
  selectedLanguage: ['voiceLibrary', 'selectedLanguage'],
  selectedSeries: ['voiceLibrary', 'selectedSeries'],
  selectedCharacter: ['voiceLibrary', 'selectedCharacter'],
  selectedReferenceAudio: ['voiceLibrary', 'selectedReferenceAudio']
}

const setStatus = (text) => {
  document.getElementById('statusText').textContent = text
}

const getValueAtPath = (source, path) => path.reduce((current, key) => current?.[key], source)

const setValueAtPath = (source, path, value) => {
  let current = source

  for (let index = 0; index < path.length - 1; index += 1) {
    const key = path[index]
    current[key] = current[key] || {}
    current = current[key]
  }

  current[path[path.length - 1]] = value
}

const bindTabs = () => {
  document.querySelectorAll('.tab').forEach((button) => {
    button.addEventListener('click', () => {
      const { tab } = button.dataset

      document.querySelectorAll('.tab').forEach((item) => item.classList.remove('active'))
      document.querySelectorAll('.panel').forEach((panel) => panel.classList.remove('active'))

      button.classList.add('active')
      document.getElementById(tab).classList.add('active')
    })
  })
}

const renderMeta = (meta) => {
  const metaInfo = document.getElementById('metaInfo')
  metaInfo.innerHTML = [
    ['配置文件', meta.configPath],
    ['日志文件', meta.logPath],
    ['选项卡', meta.tabs.join(', ')]
  ]
    .map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`)
    .join('')
}

const renderConfig = (config) => {
  state.config = structuredClone(config)
  document.getElementById('projectName').textContent = config.app.projectName

  Object.entries(fields).forEach(([elementId, path]) => {
    const element = document.getElementById(elementId)
    const value = getValueAtPath(config, path)

    if (!element) {
      return
    }

    if (element.type === 'checkbox') {
      element.checked = Boolean(value)
      return
    }

    element.value = value ?? ''
  })
}

const collectConfig = () => {
  const nextConfig = structuredClone(state.config)

  Object.entries(fields).forEach(([elementId, path]) => {
    const element = document.getElementById(elementId)

    if (!element) {
      return
    }

    const value = element.type === 'checkbox' ? element.checked : element.value
    setValueAtPath(nextConfig, path, value)
  })

  return nextConfig
}

const loadBootstrap = async () => {
  setStatus('正在加载项目配置...')

  const response = await fetch('/api/bootstrap')
  const payload = await response.json()

  renderConfig(payload.config)
  renderMeta(payload.meta)
  setStatus('配置加载完成')
}

const saveConfig = async () => {
  setStatus('正在保存配置...')

  const response = await fetch('/api/config', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(collectConfig())
  })

  const payload = await response.json()
  renderConfig(payload.config)
  setStatus('配置已保存')
}

const refreshLogs = async () => {
  const response = await fetch('/api/logs?limit=200')
  const payload = await response.json()

  state.logs = payload.lines
  document.getElementById('logViewer').textContent = state.logs.join('\n') || '当前暂无日志'
}

const writeDemoLog = async () => {
  await fetch('/api/logs/demo', { method: 'POST' })
  await refreshLogs()
  setStatus('已写入测试日志')
}

document.getElementById('saveAllButton').addEventListener('click', saveConfig)
document.getElementById('demoLogButton').addEventListener('click', writeDemoLog)

bindTabs()
await loadBootstrap()
await refreshLogs()
setInterval(refreshLogs, 1500)
