const state = {
  config: null,
  logs: [],
  anki: {
    status: null,
    decks: [],
    preview: null
  }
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

const escapeHtml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const fetchJson = async (url, options) => {
  const response = await fetch(url, options)
  const payload = await response.json()

  if (!response.ok || payload.ok === false) {
    throw new Error(payload.error || `请求失败: ${response.status}`)
  }

  return payload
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

const renderSelectOptions = (elementId, values, selectedValue, placeholder) => {
  const element = document.getElementById(elementId)

  element.innerHTML = ''

  const placeholderOption = document.createElement('option')
  placeholderOption.value = ''
  placeholderOption.textContent = placeholder
  element.appendChild(placeholderOption)

  values.forEach((value) => {
    const option = document.createElement('option')
    option.value = value
    option.textContent = value
    option.selected = value === selectedValue
    element.appendChild(option)
  })

  if (!values.includes(selectedValue || '')) {
    element.value = ''
  }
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

const renderAnkiStatus = (status) => {
  state.anki.status = status
  const panel = document.getElementById('ankiStatusPanel')

  if (status.ok) {
    panel.innerHTML = `<span class="pill success">连接成功</span> AnkiConnect ${escapeHtml(status.version)} · ${escapeHtml(status.url)}`
    return
  }

  panel.innerHTML = `<span class="pill danger">连接失败</span> ${escapeHtml(status.error || '未知错误')}`
}

const renderAnkiPreview = (preview) => {
  state.anki.preview = preview

  document.getElementById('ankiPreviewSummary').innerHTML = [
    `卡组：<strong>${escapeHtml(preview.deck)}</strong>`,
    `笔记模型：<strong>${escapeHtml(preview.noteType || '自动/全部模型')}</strong>`,
    `总笔记数：<strong>${escapeHtml(preview.totalNotes)}</strong>`,
    `预览样本：<strong>${escapeHtml(preview.previewedNotes)}</strong>`
  ].join(' · ')

  document.getElementById('ankiDetectedProfiles').innerHTML = [
    preview.detectedProfiles.jlptCompatible ? '<span class="pill success">检测到 JLPT 多例句结构</span>' : '<span class="pill">未检测到 JLPT 多例句结构</span>',
    preview.detectedProfiles.greenBookCompatible ? '<span class="pill success">检测到绿宝书单字段结构</span>' : '<span class="pill">未检测到绿宝书单字段结构</span>',
    ...preview.detectedProfiles.suggestedSourceFields.slice(0, 6).map((field) => `<span class="pill">源字段建议：${escapeHtml(field)}</span>`),
    ...preview.detectedProfiles.suggestedTargetFields.slice(0, 6).map((field) => `<span class="pill">目标字段建议：${escapeHtml(field)}</span>`)
  ].join('')

  document.getElementById('ankiFieldStats').innerHTML = preview.fieldStats.length
    ? preview.fieldStats
        .map(
          (field) => `
            <article class="mini-card">
              <strong>${escapeHtml(field.name)}</strong>
              <div class="muted">非空样本数：${escapeHtml(field.nonEmptyCount)}</div>
              <div>${escapeHtml(field.sampleValue || '（暂无样本）')}</div>
            </article>
          `
        )
        .join('')
    : '<div class="muted">当前卡组没有可用字段统计。</div>'

  document.getElementById('ankiSampleNotes').innerHTML = preview.samples.length
    ? preview.samples
        .map(
          (sample) => `
            <article class="mini-card">
              <strong>笔记 ${escapeHtml(sample.noteId)}</strong>
              <div class="muted">${escapeHtml(sample.modelName)}</div>
              <div>${escapeHtml(sample.previewText)}</div>
            </article>
          `
        )
        .join('')
    : '<div class="muted">当前卡组没有可预览的笔记。</div>'

  renderSelectOptions('selectedNoteType', preview.noteTypes, document.getElementById('selectedNoteType').value, '自动/全部模型')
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

  const payload = await fetchJson('/api/bootstrap')

  renderConfig(payload.config)
  renderMeta(payload.meta)
  setStatus('配置加载完成')
}

const saveConfig = async () => {
  setStatus('正在保存配置...')

  const payload = await fetchJson('/api/config', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(collectConfig())
  })

  renderConfig(payload.config)
  setStatus('配置已保存')
}

const refreshLogs = async () => {
  const payload = await fetchJson('/api/logs?limit=200')

  state.logs = payload.lines
  document.getElementById('logViewer').textContent = state.logs.join('\n') || '当前暂无日志'
}

const writeDemoLog = async () => {
  await fetchJson('/api/logs/demo', { method: 'POST' })
  await refreshLogs()
  setStatus('已写入测试日志')
}

const testAnkiConnection = async () => {
  setStatus('正在测试 AnkiConnect...')
  const url = document.getElementById('ankiConnectUrl').value
  const status = await fetchJson(`/api/anki/status?url=${encodeURIComponent(url)}`)
  renderAnkiStatus(status)
  setStatus(status.ok ? 'AnkiConnect 已连接' : 'AnkiConnect 连接失败')
}

const loadAnkiDecks = async () => {
  setStatus('正在读取 Anki 卡组...')
  const url = document.getElementById('ankiConnectUrl').value
  const payload = await fetchJson(`/api/anki/decks?url=${encodeURIComponent(url)}`)
  state.anki.decks = payload.decks
  renderSelectOptions('selectedDeck', payload.decks, document.getElementById('selectedDeck').value, '请选择卡组')
  setStatus(`已加载 ${payload.decks.length} 个卡组`)
}

const previewCurrentDeck = async () => {
  const deck = document.getElementById('selectedDeck').value
  const noteType = document.getElementById('selectedNoteType').value

  if (!deck) {
    setStatus('请先选择卡组')
    return
  }

  setStatus('正在分析当前卡组字段与样本...')
  const url = document.getElementById('ankiConnectUrl').value
  const payload = await fetchJson(
    `/api/anki/deck-preview?deck=${encodeURIComponent(deck)}&noteType=${encodeURIComponent(noteType)}&limit=8&url=${encodeURIComponent(url)}`
  )

  renderAnkiPreview(payload.preview)
  setStatus('卡组预览已更新')
}

document.getElementById('saveAllButton').addEventListener('click', saveConfig)
document.getElementById('demoLogButton').addEventListener('click', writeDemoLog)
document.getElementById('testAnkiButton').addEventListener('click', () => testAnkiConnection().catch((error) => renderAnkiStatus({ ok: false, error: error.message, url: document.getElementById('ankiConnectUrl').value })))
document.getElementById('loadDecksButton').addEventListener('click', () => loadAnkiDecks().catch((error) => setStatus(`读取卡组失败：${error.message}`)))
document.getElementById('previewDeckButton').addEventListener('click', () => previewCurrentDeck().catch((error) => setStatus(`预览卡组失败：${error.message}`)))

bindTabs()
await loadBootstrap()
await testAnkiConnection().catch((error) => {
  renderAnkiStatus({ ok: false, error: error.message, url: document.getElementById('ankiConnectUrl').value })
})
await loadAnkiDecks().catch(() => {
  document.getElementById('ankiStatusPanel').insertAdjacentHTML('beforeend', ' · 卡组列表加载失败')
})
await refreshLogs()
setInterval(refreshLogs, 1500)
