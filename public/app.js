const state = {
  config: null,
  logs: [],
  anki: {
    status: null,
    decks: [],
    preview: null
  },
  gptSovits: {
    status: null,
    library: null
  },
  task: {
    status: null,
    plan: null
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
  selectedModel: ['voiceLibrary', 'selectedModel'],
  selectedReferenceAudio: ['voiceLibrary', 'selectedReferenceAudio'],
  selectedEmotion: ['voiceLibrary', 'selectedEmotion']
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

const renderSelectOptions = (elementId, values, selectedValue, placeholder, mapLabel) => {
  const element = document.getElementById(elementId)
  element.innerHTML = ''

  const placeholderOption = document.createElement('option')
  placeholderOption.value = ''
  placeholderOption.textContent = placeholder
  element.appendChild(placeholderOption)

  values.forEach((value) => {
    const option = document.createElement('option')
    option.value = value
    option.textContent = mapLabel ? mapLabel(value) : value
    option.selected = value === selectedValue
    element.appendChild(option)
  })

  if (!values.includes(selectedValue || '')) {
    element.value = values[0] || ''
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

const getCurrentLanguageNode = () =>
  state.gptSovits.library?.languages.find((language) => language.name === document.getElementById('selectedLanguage').value)

const getCurrentSeriesNode = () =>
  getCurrentLanguageNode()?.series.find((series) => series.name === document.getElementById('selectedSeries').value)

const getCurrentCharacterNode = () =>
  getVisibleCharacters().find((character) => character.key === document.getElementById('selectedCharacter').value)

const getVisibleSeries = () => getCurrentLanguageNode()?.series || []

const getVisibleCharacters = () => {
  const seriesValue = document.getElementById('selectedSeries').value
  const language = getCurrentLanguageNode()

  if (!language) {
    return []
  }

  if (!seriesValue || seriesValue === '__ALL__') {
    return language.series.flatMap((series) => series.characters)
  }

  return getCurrentSeriesNode()?.characters || []
}

const getCharacterWeightValue = (characterKey) => {
  const weights = state.config?.voiceLibrary?.characterWeights || {}
  const value = weights[characterKey]
  return typeof value === 'number' && Number.isFinite(value) ? value : 1
}

const getCurrentWeightCharacters = () => {
  return getVisibleCharacters()
}

const updateCharacterWeight = (characterKey, rawValue) => {
  if (!state.config.voiceLibrary.characterWeights) {
    state.config.voiceLibrary.characterWeights = {}
  }

  const numericValue = Number(rawValue)
  state.config.voiceLibrary.characterWeights[characterKey] = Number.isFinite(numericValue) ? Math.max(0, numericValue) : 1
}

const renderCharacterWeightEditor = () => {
  const characters = getCurrentWeightCharacters()
  const summary = document.getElementById('weightEditorSummary')
  const container = document.getElementById('weightEditor')

  if (!characters.length) {
    summary.textContent = '请先扫描模型库并选择语言/作品。'
    container.innerHTML = ''
    return
  }

  summary.textContent = `当前共 ${characters.length} 个角色，可直接批量修改权重。默认权重为 1。`
  container.innerHTML = characters
    .map(
      (character) => `
        <div class="weight-row" data-character-key="${escapeHtml(character.key)}">
          <div class="weight-meta">
            <strong>${escapeHtml(character.name)}</strong>
            <span class="muted">${escapeHtml(character.series)} · ${escapeHtml(character.models.length)} 个模型 · ${escapeHtml(character.referenceAudios.length)} 个参考音频</span>
          </div>
          <div class="weight-actions">
            <button class="secondary preview-audio-button" data-preview-key="${escapeHtml(character.referenceAudios[0]?.key || '')}" ${character.referenceAudios[0] ? '' : 'disabled'}>试听默认</button>
            <input
              class="weight-input"
              type="number"
              min="0"
              step="0.1"
              value="${escapeHtml(getCharacterWeightValue(character.key))}"
              data-weight-key="${escapeHtml(character.key)}"
            />
          </div>
        </div>
      `
    )
    .join('')

  container.querySelectorAll('.weight-input').forEach((input) => {
    input.addEventListener('input', (event) => {
      updateCharacterWeight(event.target.dataset.weightKey, event.target.value)
    })
  })

  container.querySelectorAll('.preview-audio-button').forEach((button) => {
    button.addEventListener('click', () => playReferenceAudio(button.dataset.previewKey))
  })
}

const syncEmotionOptions = () => {
  const character = getCurrentCharacterNode()
  const configEmotion = document.getElementById('selectedEmotion').value || state.config?.voiceLibrary?.selectedEmotion || 'neutral'
  const emotions = character?.availableEmotions?.length ? character.availableEmotions : ['neutral']

  renderSelectOptions('selectedEmotion', emotions, configEmotion, '请选择情绪')
  renderSelectOptions('referenceAudioEmotion', emotions, document.getElementById('referenceAudioEmotion').value || state.config?.gptSovits?.referenceAudioEmotion || 'neutral', '请选择默认情绪')
}

const syncReferenceAudioOptions = () => {
  const character = getCurrentCharacterNode()
  const referenceItems = character?.referenceAudios || []
  renderSelectOptions(
    'selectedReferenceAudio',
    referenceItems.map((item) => item.key),
    document.getElementById('selectedReferenceAudio').value || state.config?.voiceLibrary?.selectedReferenceAudio,
    '请选择参考音频',
    (key) => {
      const item = referenceItems.find((entry) => entry.key === key)
      return item ? `${item.displayName} · ${item.emotion}` : key
    }
  )
  syncEmotionOptions()
}

const syncModelOptions = () => {
  const character = getCurrentCharacterNode()
  const models = character?.models || []
  renderSelectOptions(
    'selectedModel',
    models.map((item) => item.key),
    document.getElementById('selectedModel').value || state.config?.voiceLibrary?.selectedModel,
    '请选择模型',
    (key) => {
      const model = models.find((entry) => entry.key === key)
      return model ? `${model.displayName} · ${model.source}` : key
    }
  )
  syncReferenceAudioOptions()
}

const syncCharacterOptions = () => {
  const characters = getVisibleCharacters()
  renderSelectOptions(
    'selectedCharacter',
    ['__ALL__', ...characters.map((item) => item.key)],
    document.getElementById('selectedCharacter').value || state.config?.voiceLibrary?.selectedCharacter,
    '请选择角色',
    (value) => (value === '__ALL__' ? '全部角色（当前范围）' : value)
  )
  const characterSelect = document.getElementById('selectedCharacter')
  ;[...characterSelect.options].forEach((option) => {
    if (!option.value || option.value === '__ALL__') {
      return
    }

    const character = characters.find((item) => item.key === option.value)
    if (character) {
      option.textContent = `${character.series} / ${character.name}`
    }
  })

  syncModelOptions()
}

const syncSeriesOptions = () => {
  const seriesItems = getVisibleSeries()
  renderSelectOptions(
    'selectedSeries',
    ['__ALL__', ...seriesItems.map((item) => item.name)],
    document.getElementById('selectedSeries').value || state.config?.voiceLibrary?.selectedSeries,
    '请选择作品/游戏/动漫',
    (value) => (value === '__ALL__' ? '全部作品（当前语言）' : value)
  )
  syncCharacterOptions()
}

const renderGptSovitsStatus = (status) => {
  state.gptSovits.status = status
  const panel = document.getElementById('gptSovitsStatusPanel')

  if (status.ok) {
    panel.innerHTML = `<span class="pill success">服务可达</span> ${escapeHtml(status.endpoint)} · HTTP ${escapeHtml(status.statusCode)}`
    return
  }

  panel.innerHTML = `<span class="pill danger">服务未启动</span> ${escapeHtml(status.error || '未知错误')}`
}

const renderAiStatus = (status) => {
  const panel = document.getElementById('aiStatusPanel')

  if (status.ok) {
    panel.innerHTML = `<span class="pill success">AI 已配置</span> ${escapeHtml(status.model)} · ${escapeHtml(status.apiBaseUrl)}`
    return
  }

  panel.innerHTML = `<span class="pill danger">AI 未就绪</span> ${escapeHtml(status.error || '未知错误')}`
}

const renderGptLibrary = (library) => {
  state.gptSovits.library = library

  document.getElementById('gptLibrarySummary').innerHTML = [
    `扫描目录：<strong>${escapeHtml(library.characterVoiceRoot)}</strong>`,
    `语言：<strong>${escapeHtml(library.stats.languageCount)}</strong>`,
    `作品：<strong>${escapeHtml(library.stats.seriesCount)}</strong>`,
    `角色：<strong>${escapeHtml(library.stats.characterCount)}</strong>`,
    `模型：<strong>${escapeHtml(library.stats.modelCount)}</strong>`,
    `参考音频：<strong>${escapeHtml(library.stats.referenceAudioCount)}</strong>`
  ].join(' · ')

  document.getElementById('gptLibraryWarnings').innerHTML = library.warnings.length
    ? library.warnings.slice(0, 10).map((warning) => `<span class="pill">${escapeHtml(warning)}</span>`).join('')
    : '<span class="pill success">未发现明显扫描问题</span>'

  renderSelectOptions('selectedLanguage', library.languages.map((item) => item.name), document.getElementById('selectedLanguage').value || state.config?.voiceLibrary?.selectedLanguage, '请选择语言')
  syncSeriesOptions()
  renderVisibleLibraryDetails()
  renderCharacterWeightEditor()
}

const renderVisibleLibraryDetails = () => {
  const language = getCurrentLanguageNode()
  const characters = getVisibleCharacters()
  const container = document.getElementById('gptLibraryDetails')

  if (!language) {
    container.innerHTML = '<div class="muted">请先选择语言。</div>'
    return
  }

  if (!characters.length) {
    container.innerHTML = '<div class="muted">当前范围内没有模型数据。</div>'
    return
  }

  container.innerHTML = characters
    .map(
      (character) => `
        <article class="mini-card">
          <strong>${escapeHtml(language.name)} / ${escapeHtml(character.series)} / ${escapeHtml(character.name)}</strong>
          <div class="muted">模型 ${escapeHtml(character.models.length)} 个 · 参考音频 ${escapeHtml(character.referenceAudios.length)} 个</div>
          <div>${escapeHtml(character.models.map((model) => model.displayName).join(' / ') || '无模型')}</div>
        </article>
      `
    )
    .join('')
}

let previewAudioPlayer = null

const playReferenceAudio = (referenceKey) => {
  if (!referenceKey) {
    setStatus('当前角色没有可试听的默认参考音频')
    return
  }

  if (previewAudioPlayer) {
    previewAudioPlayer.pause()
  }

  previewAudioPlayer = new Audio(`/api/gpt-sovits/reference-audio?key=${encodeURIComponent(referenceKey)}`)
  previewAudioPlayer.play().catch((error) => {
    setStatus(`试听失败：${error.message}`)
  })
}

const renderTaskStatus = (task) => {
  state.task.status = task
  const panel = document.getElementById('taskStatusPanel')

  if (!task || task.phase === 'idle') {
    panel.innerHTML = '等待任务开始...'
    return
  }

  const typeClass = task.phase === 'completed' ? 'success' : task.phase === 'failed' ? 'danger' : ''
  panel.innerHTML = `<span class="pill ${typeClass}">状态：${escapeHtml(task.phase)}</span> ${escapeHtml(task.message)} · ${escapeHtml(task.processed)}/${escapeHtml(task.total)} · 成功 ${escapeHtml(task.success)} · 失败 ${escapeHtml(task.failed)} · 跳过 ${escapeHtml(task.skipped)}`
}

const renderTaskPlan = (plan) => {
  state.task.plan = plan
  document.getElementById('taskPlanSummary').innerHTML = [
    `模式：<strong>${escapeHtml(plan.mode)}</strong>`,
    `卡组：<strong>${escapeHtml(plan.deck)}</strong>`,
    `本次计划处理：<strong>${escapeHtml(plan.totalItems)}</strong>`,
    `跳过：<strong>${escapeHtml(plan.skippedItems)}</strong>`
  ].join(' · ')

  document.getElementById('taskPlanGroups').innerHTML = plan.groups?.length
    ? plan.groups.map((group) => `<span class="pill">${escapeHtml(group.characterName)} × ${escapeHtml(group.itemCount)}</span>`).join('')
    : '<span class="pill">暂无分组</span>'

  document.getElementById('taskPlanItems').innerHTML = plan.items.length
    ? plan.items
        .map(
          (item) => `
            <article class="mini-card">
              <strong>笔记 ${escapeHtml(item.noteId)}</strong>
              <div class="muted">${escapeHtml(item.sourceField)} → ${escapeHtml(item.targetField)}</div>
              <div class="muted">${escapeHtml(item.assignedCharacterName || '未分配角色')} · ${escapeHtml(item.assignedReferenceName || '未分配参考音频')}</div>
              <div>${escapeHtml(item.text.slice(0, 140))}</div>
            </article>
          `
        )
        .join('')
    : '<div class="muted">当前配置下没有可生成的条目。</div>'
}

const saveCharacterWeights = async () => {
  await saveConfig()
  renderCharacterWeightEditor()
  setStatus('角色权重已保存到配置')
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
  renderSelectOptions('selectedDeck', payload.decks, document.getElementById('selectedDeck').value || state.config?.anki?.selectedDeck, '请选择卡组')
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

const testGptSovitsService = async () => {
  setStatus('正在检测 GPT-SoVITS 服务...')
  const endpoint = document.getElementById('gptApiEndpoint').value
  const payload = await fetchJson(`/api/gpt-sovits/status?endpoint=${encodeURIComponent(endpoint)}`)
  renderGptSovitsStatus(payload)
  setStatus(payload.ok ? 'GPT-SoVITS 服务可达' : 'GPT-SoVITS 服务未启动')
}

const testAiService = async () => {
  setStatus('正在检测 AI 连通性...')
  await saveConfig()
  const status = await fetchJson('/api/ai/status')
  renderAiStatus(status)

  if (!status.ok) {
    setStatus('AI 尚未配置完成')
    return
  }

  const payload = await fetchJson('/api/ai/test', { method: 'POST' })
  renderAiStatus({ ok: payload.result.ok, model: state.config.ai.model, apiBaseUrl: state.config.ai.apiBaseUrl })
  setStatus(payload.result.ok ? 'AI 连通性正常' : 'AI 测试失败')
}

const scanGptSovitsLibrary = async () => {
  setStatus('正在扫描 GPT-SoVITS 模型库...')
  const rootDir = document.getElementById('gptRootDir').value
  const payload = await fetchJson(`/api/gpt-sovits/library?rootDir=${encodeURIComponent(rootDir)}`)
  renderGptLibrary(payload.library)
  setStatus('模型库扫描完成')
}

const refreshTaskStatus = async () => {
  const payload = await fetchJson('/api/tasks/status')
  renderTaskStatus(payload.task)
}

const buildTaskPlan = async () => {
  setStatus('正在生成任务计划...')
  await saveConfig()
  const limit = Number(document.getElementById('taskLimit').value || '1')
  const payload = await fetchJson(`/api/tasks/plan?limit=${encodeURIComponent(limit)}`)
  renderTaskPlan(payload.plan)
  setStatus('任务计划已更新')
}

const setTaskLimitToDeckMax = async () => {
  const selectedDeck = document.getElementById('selectedDeck').value
  const selectedNoteType = document.getElementById('selectedNoteType').value

  if (!selectedDeck) {
    setStatus('请先选择卡组')
    return
  }

  if (state.anki.preview?.deck === selectedDeck && (state.anki.preview?.noteType || '') === (selectedNoteType || '')) {
    document.getElementById('taskLimit').value = String(state.anki.preview.totalNotes)
    setStatus(`已将任务上限设置为当前卡组总笔记数 ${state.anki.preview.totalNotes}`)
    return
  }

  const url = document.getElementById('ankiConnectUrl').value
  const payload = await fetchJson(
    `/api/anki/deck-preview?deck=${encodeURIComponent(selectedDeck)}&noteType=${encodeURIComponent(selectedNoteType)}&limit=1&url=${encodeURIComponent(url)}`
  )

  document.getElementById('taskLimit').value = String(payload.preview.totalNotes)
  setStatus(`已将任务上限设置为当前卡组总笔记数 ${payload.preview.totalNotes}`)
}

const runTask = async () => {
  setStatus('正在启动生成任务...')
  await saveConfig()
  const limit = Number(document.getElementById('taskLimit').value || '1')
  const payload = await fetchJson('/api/tasks/run', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ limit })
  })
  renderTaskStatus(payload.task)
  setStatus('任务已启动')
}

document.getElementById('selectedLanguage').addEventListener('change', () => {
  syncSeriesOptions()
  renderCharacterWeightEditor()
  renderVisibleLibraryDetails()
})
document.getElementById('selectedSeries').addEventListener('change', () => {
  syncCharacterOptions()
  renderCharacterWeightEditor()
  renderVisibleLibraryDetails()
})
document.getElementById('selectedCharacter').addEventListener('change', syncModelOptions)
document.getElementById('selectedModel').addEventListener('change', syncReferenceAudioOptions)
document.getElementById('selectedReferenceAudio').addEventListener('change', syncEmotionOptions)

document.getElementById('saveAllButton').addEventListener('click', saveConfig)
document.getElementById('demoLogButton').addEventListener('click', writeDemoLog)
document.getElementById('testAnkiButton').addEventListener('click', () => testAnkiConnection().catch((error) => renderAnkiStatus({ ok: false, error: error.message, url: document.getElementById('ankiConnectUrl').value })))
document.getElementById('loadDecksButton').addEventListener('click', () => loadAnkiDecks().catch((error) => setStatus(`读取卡组失败：${error.message}`)))
document.getElementById('previewDeckButton').addEventListener('click', () => previewCurrentDeck().catch((error) => setStatus(`预览卡组失败：${error.message}`)))
document.getElementById('testGptSovitsButton').addEventListener('click', () => testGptSovitsService().catch((error) => renderGptSovitsStatus({ ok: false, error: error.message, endpoint: document.getElementById('gptApiEndpoint').value })))
document.getElementById('scanLibraryButton').addEventListener('click', () => scanGptSovitsLibrary().catch((error) => setStatus(`扫描模型库失败：${error.message}`)))
document.getElementById('saveWeightsButton').addEventListener('click', () => saveCharacterWeights().catch((error) => setStatus(`保存权重失败：${error.message}`)))
document.getElementById('testAiButton').addEventListener('click', () => testAiService().catch((error) => setStatus(`AI 测试失败：${error.message}`)))
document.getElementById('planTaskButton').addEventListener('click', () => buildTaskPlan().catch((error) => setStatus(`生成任务计划失败：${error.message}`)))
document.getElementById('runTaskButton').addEventListener('click', () => runTask().catch((error) => setStatus(`启动任务失败：${error.message}`)))
document.getElementById('setTaskMaxButton').addEventListener('click', () => setTaskLimitToDeckMax().catch((error) => setStatus(`读取卡组最大值失败：${error.message}`)))

bindTabs()
await loadBootstrap()
await testAnkiConnection().catch((error) => {
  renderAnkiStatus({ ok: false, error: error.message, url: document.getElementById('ankiConnectUrl').value })
})
await loadAnkiDecks().catch(() => {
  document.getElementById('ankiStatusPanel').insertAdjacentHTML('beforeend', ' · 卡组列表加载失败')
})
await scanGptSovitsLibrary().catch((error) => {
  document.getElementById('gptSovitsStatusPanel').innerHTML = `<span class="pill danger">扫描失败</span> ${escapeHtml(error.message)}`
})
await fetchJson('/api/ai/status').then(renderAiStatus).catch(() => {
  renderAiStatus({ ok: false, error: '无法读取 AI 状态' })
})
await refreshTaskStatus().catch(() => {})
await refreshLogs()
setInterval(refreshLogs, 1500)
setInterval(() => {
  refreshTaskStatus().catch(() => {})
}, 2000)
