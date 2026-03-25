import { createAutoSaveScheduler, getNextUiLanguage, resolveUiLanguage } from '/app-shared.js'
import { translations } from '/app-translations.js'

const state = {
  config: null,
  meta: null,
  uiLanguage: 'zh-CN',
  theme: 'dark',
  isSaving: false,
  logs: [],
  anki: { status: null, decks: [], preview: null },
  gptSovits: { status: null, library: null },
  ai: { status: null },
  task: { status: null, plan: null }
}

const configFields = {
  ankiConnectUrl: ['anki', 'ankiConnectUrl'],
  selectedDeck: ['anki', 'selectedDeck'],
  selectedNoteType: ['anki', 'selectedNoteType'],
  mappingMode: ['anki', 'mappingMode'],
  genericSourceField: ['anki', 'genericSourceField'],
  genericTargetField: ['anki', 'genericTargetField'],
  genericSourceFieldPrefix: ['anki', 'genericSourceFieldPrefix'],
  genericTargetFieldPrefix: ['anki', 'genericTargetFieldPrefix'],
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

const escapeHtml = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const msg = (key, values = {}) => {
  const dynamic = translations[state.uiLanguage]?.dynamic || {}
  const text = dynamic[key] ?? translations['zh-CN'].dynamic[key] ?? key
  return Object.entries(values).reduce((result, [name, value]) => result.replaceAll(`{${name}}`, String(value)), text)
}

const staticText = (key) => translations[state.uiLanguage]?.static?.[key] ?? translations['zh-CN'].static[key] ?? key
const placeholderText = (key) => translations[state.uiLanguage]?.placeholders?.[key] ?? translations['zh-CN'].placeholders[key] ?? ''
const themeStorageKey = 'anki-voice-theme'

const resolveInitialTheme = () => {
  try {
    const savedTheme = window.localStorage.getItem(themeStorageKey)
    if (savedTheme === 'light' || savedTheme === 'dark') {
      return savedTheme
    }
  } catch {}

  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

const applyTheme = () => {
  document.documentElement.dataset.theme = state.theme
  const toggle = document.getElementById('themeToggle')
  if (toggle) {
    toggle.dataset.theme = state.theme
    toggle.setAttribute('aria-pressed', String(state.theme === 'dark'))
    toggle.setAttribute('title', state.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme')
    const icon = toggle.querySelector('.theme-toggle-icon')
    if (icon) icon.textContent = state.theme === 'dark' ? '☾' : '☼'
  }

  try {
    window.localStorage.setItem(themeStorageKey, state.theme)
  } catch {}
}

const initializeTheme = () => {
  state.theme = resolveInitialTheme()
  applyTheme()
}

const toggleTheme = () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark'
  applyTheme()
}

const setStatus = (text) => {
  document.getElementById('statusText').textContent = text
}

const fetchJson = async (url, options) => {
  const response = await fetch(url, options)
  const payload = await response.json()
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.error || `Request failed: ${response.status}`)
  }
  return payload
}

const logLevelOrder = ['ERROR', 'WARN', 'INFO', 'DEBUG', 'OTHER']

const getLogCopy = () =>
  state.uiLanguage === 'zh-CN'
    ? {
        total: '总日志',
        error: '错误',
        warn: '警告',
        info: '信息',
        debug: '调试',
        other: '其他',
        unknownTime: '未知时间'
      }
    : {
        total: 'Total Logs',
        error: 'Errors',
        warn: 'Warnings',
        info: 'Info',
        debug: 'Debug',
        other: 'Other',
        unknownTime: 'Unknown time'
      }

const normalizeLogLevel = (level) => {
  const normalized = String(level || 'OTHER').toUpperCase()
  return logLevelOrder.includes(normalized) ? normalized : 'OTHER'
}

const splitLogMessageAndContext = (value) => {
  const trimmed = String(value || '').trim()
  if (!trimmed) {
    return { message: '', context: null }
  }

  let start = trimmed.lastIndexOf(' {')
  while (start >= 0) {
    const candidate = trimmed.slice(start + 1).trim()
    try {
      return {
        message: trimmed.slice(0, start).trim(),
        context: JSON.parse(candidate)
      }
    } catch {
      start = trimmed.lastIndexOf(' {', start - 1)
    }
  }

  return { message: trimmed, context: null }
}

const parseLogLine = (line) => {
  const match = String(line || '').match(/^\[([^\]]+)\] \[([^\]]+)\]\s*(.*)$/)
  if (!match) {
    return {
      level: 'OTHER',
      timestamp: '',
      message: String(line || '').trim(),
      context: null,
      raw: String(line || '')
    }
  }

  const [, timestamp, level, remainder] = match
  const { message, context } = splitLogMessageAndContext(remainder)

  return {
    level: normalizeLogLevel(level),
    timestamp,
    message,
    context,
    raw: String(line || '')
  }
}

const formatLogTimestamp = (timestamp) => {
  if (!timestamp) {
    return getLogCopy().unknownTime
  }

  const parsed = new Date(timestamp)
  if (Number.isNaN(parsed.getTime())) {
    return timestamp
  }

  return parsed.toLocaleString(state.uiLanguage === 'zh-CN' ? 'zh-CN' : 'en-US', {
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

const formatLogLevelLabel = (level) => {
  const copy = getLogCopy()
  switch (normalizeLogLevel(level)) {
    case 'ERROR':
      return copy.error
    case 'WARN':
      return copy.warn
    case 'INFO':
      return copy.info
    case 'DEBUG':
      return copy.debug
    default:
      return copy.other
  }
}

const getLogSortValue = (entry) => {
  const parsed = entry.timestamp ? new Date(entry.timestamp).getTime() : Number.NaN
  return Number.isNaN(parsed) ? 0 : parsed
}

const renderLogContext = (context) => {
  if (!context || typeof context !== 'object' || Array.isArray(context)) {
    return ''
  }

  const entries = Object.entries(context)
  if (!entries.length) {
    return ''
  }

  return `<div class="log-entry-context">${entries
    .map(
      ([key, value]) => `<div class="log-context-item"><span class="log-context-key">${escapeHtml(key)}</span><strong class="log-context-value">${escapeHtml(
        typeof value === 'string' ? value : JSON.stringify(value)
      )}</strong></div>`
    )
    .join('')}</div>`
}

const renderLogs = () => {
  const summaryElement = document.getElementById('logSummary')
  const categoriesElement = document.getElementById('logCategories')
  const viewerElement = document.getElementById('logViewer')
  const parsedLogs = state.logs.map(parseLogLine)
  const sortedLogs = [...parsedLogs].sort((left, right) => getLogSortValue(right) - getLogSortValue(left))
  const counts = parsedLogs.reduce(
    (result, entry) => {
      result[entry.level] = (result[entry.level] || 0) + 1
      return result
    },
    { ERROR: 0, WARN: 0, INFO: 0, DEBUG: 0, OTHER: 0 }
  )

  summaryElement.innerHTML = [
    [getLogCopy().total, parsedLogs.length],
    [formatLogLevelLabel('ERROR'), counts.ERROR],
    [formatLogLevelLabel('WARN'), counts.WARN],
    [formatLogLevelLabel('INFO'), counts.INFO]
  ]
    .map(
      ([label, value]) =>
        `<article class="summary-card"><span class="muted">${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`
    )
    .join('')

  categoriesElement.innerHTML = logLevelOrder
    .filter((level) => counts[level] > 0)
    .map((level) => {
      const pillClass = level === 'ERROR' ? 'danger' : level === 'INFO' ? 'success' : ''
      return `<span class="pill ${pillClass}">${escapeHtml(formatLogLevelLabel(level))} · ${escapeHtml(counts[level])}</span>`
    })
    .join('')

  if (!sortedLogs.length) {
    viewerElement.innerHTML = `<div class="log-empty-state">${escapeHtml(msg('logsEmpty'))}</div>`
    return
  }

  viewerElement.innerHTML = `<section class="log-group">${sortedLogs
    .map((entry) => {
      const pillClass = entry.level === 'ERROR' ? 'danger' : entry.level === 'INFO' ? 'success' : ''

      return `<article class="log-entry level-${entry.level.toLowerCase()}"><div class="log-entry-head"><div class="log-entry-meta"><span class="pill ${pillClass}">${escapeHtml(
        formatLogLevelLabel(entry.level)
      )}</span><span class="log-timestamp">${escapeHtml(formatLogTimestamp(entry.timestamp))}</span></div></div><div class="log-entry-message">${escapeHtml(
        entry.message || entry.raw || '-'
      )}</div>${renderLogContext(entry.context)}</article>`
    })
    .join('')}</section>`
}

const getValueAtPath = (source, path) => path.reduce((current, key) => current?.[key], source)

const setValueAtPath = (source, path, value) => {
  let current = source
  for (let index = 0; index < path.length - 1; index += 1) {
    current[path[index]] = current[path[index]] || {}
    current = current[path[index]]
  }
  current[path[path.length - 1]] = value
}

const applyTranslations = () => {
  document.documentElement.lang = state.uiLanguage
  const toggle = document.getElementById('languageToggle')
  toggle.dataset.lang = state.uiLanguage
  toggle.setAttribute('aria-label', msg('languageToggleAria'))
  const languageTooltip = toggle.querySelector('.nav-tooltip')
  if (languageTooltip) {
    languageTooltip.textContent = msg('languageToggleAria')
  }

  document.querySelectorAll('[data-i18n]').forEach((element) => {
    const key = element.dataset.i18n
    element.innerHTML = translations[state.uiLanguage]?.static?.[key] ?? translations['zh-CN'].static[key] ?? msg(key)
  })
  document.querySelectorAll('[data-i18n-placeholder]').forEach((element) => {
    element.setAttribute('placeholder', placeholderText(element.dataset.i18nPlaceholder))
  })
}

const routePageMap = {
  '/': 'anki',
  '/anki': 'anki',
  '/models': 'models',
  '/tasks': 'tasks',
  '/logs': 'logs'
}

const resolveCurrentPage = () => routePageMap[window.location.pathname] || 'anki'

const applyPageRoute = () => {
  const currentPage = resolveCurrentPage()

  document.querySelectorAll('.page-view').forEach((page) => {
    page.classList.toggle('is-active', page.dataset.page === currentPage)
  })

  document.querySelectorAll('[data-page-link]').forEach((link) => {
    const isActive = link.dataset.pageLink === currentPage
    link.classList.toggle('is-active', isActive)
    if (isActive) {
      link.setAttribute('aria-current', 'page')
    } else {
      link.removeAttribute('aria-current')
    }
  })
}

const bindPageNavigation = () => {
  applyPageRoute()

  window.addEventListener('popstate', applyPageRoute)

  document.querySelectorAll('[data-page-link]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const href = link.getAttribute('href')
      if (!href || href === window.location.pathname) {
        event.preventDefault()
        return
      }

      event.preventDefault()
      window.history.pushState({}, '', href)
      window.scrollTo({ top: 0, behavior: 'auto' })
      applyPageRoute()
    })
  })
}

const renderMeta = (meta) => {
  state.meta = meta
  const panels = ['panelAnki', 'panelModels', 'panelTasks', 'panelLogs']
    .map((key) => msg(key))
    .join(', ')

  const element = document.getElementById('metaInfo')
  if (!element) return

  element.innerHTML = [
    [msg('metaConfigFile'), meta.configPath],
    [msg('metaLogFile'), meta.logPath],
    [msg('metaPanels'), panels]
  ]
    .map(([key, value]) => `<div><dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd></div>`)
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
    element.value = selectedValue || ''
  }
}

const getFieldSelectionValue = (elementId, availableFields, fallbackValue) => {
  const currentValue = document.getElementById(elementId).value
  if (currentValue && availableFields.includes(currentValue)) {
    return currentValue
  }

  const savedValue = getValueAtPath(state.config, configFields[elementId])
  if (savedValue && availableFields.includes(savedValue)) {
    return savedValue
  }

  return fallbackValue && availableFields.includes(fallbackValue) ? fallbackValue : ''
}

const renderConfig = (config) => {
  state.config = structuredClone(config)
  state.uiLanguage = resolveUiLanguage(config)
  document.getElementById('projectName').textContent = config.app.projectName

  Object.entries(configFields).forEach(([elementId, path]) => {
    const element = document.getElementById(elementId)
    if (!element) return
    const value = getValueAtPath(config, path)
    if (element.type === 'checkbox') {
      element.checked = Boolean(value)
    } else {
      element.value = value ?? ''
    }
  })

  applyTranslations()
}

const mappingModeLabel = (mode) =>
  ({
    'generic-single': staticText('mappingModeGenericSingle'),
    'generic-prefix': staticText('mappingModeGenericPrefix'),
    jlpt: staticText('mappingModeJlpt'),
    greenbook: staticText('mappingModeGreenbook'),
    'legacy-auto': staticText('mappingModeLegacyAuto')
  })[mode] || mode

const renderAnkiStatus = (status) => {
  state.anki.status = status
  document.getElementById('ankiStatusPanel').innerHTML = status.ok
    ? `<span class="pill success">${escapeHtml(msg('ankiConnectedPill'))}</span> ${escapeHtml(`AnkiConnect ${status.version} @ ${status.url}`)}`
    : `<span class="pill danger">${escapeHtml(msg('ankiUnavailablePill'))}</span> ${escapeHtml(status.error || 'Unknown error')}`
}

const renderAnkiFieldSelectors = (preview) => {
  const availableFields = [...new Set(preview.fields || [])].sort((left, right) => left.localeCompare(right))
  const suggestedSource = preview.detectedProfiles?.suggestedSourceFields?.[0] || ''
  const suggestedTarget = preview.detectedProfiles?.suggestedTargetFields?.[0] || ''

  renderSelectOptions(
    'genericSourceField',
    availableFields,
    getFieldSelectionValue('genericSourceField', availableFields, suggestedSource),
    staticText('placeholderPreviewDeckFirst')
  )
  renderSelectOptions(
    'genericTargetField',
    availableFields,
    getFieldSelectionValue('genericTargetField', availableFields, suggestedTarget),
    staticText('placeholderPreviewDeckFirst')
  )
  renderSelectOptions(
    'greenBookSourceField',
    availableFields,
    getFieldSelectionValue('greenBookSourceField', availableFields, suggestedSource),
    staticText('placeholderPreviewDeckFirst')
  )
  renderSelectOptions(
    'greenBookTargetField',
    availableFields,
    getFieldSelectionValue('greenBookTargetField', availableFields, suggestedTarget),
    staticText('placeholderPreviewDeckFirst')
  )
}

const renderAnkiPreview = (preview) => {
  state.anki.preview = preview
  document.getElementById('ankiPreviewSummary').innerHTML = [
    `${msg('previewSummaryDeck')}: <strong>${escapeHtml(preview.deck)}</strong>`,
    `${msg('previewSummaryNoteTypes')}: <strong>${escapeHtml(preview.noteTypes.join(', ') || 'mixed')}</strong>`,
    `${msg('previewSummaryPreviewedNotes')}: <strong>${escapeHtml(preview.previewedNotes)}</strong>`,
    `${msg('previewSummaryTotalNotes')}: <strong>${escapeHtml(preview.totalNotes)}</strong>`
  ].join(' | ')

  document.getElementById('ankiDetectedProfiles').innerHTML = [
    `<span class="pill ${preview.detectedProfiles.jlptCompatible ? 'success' : ''}">${escapeHtml(
      msg('previewJlptCompatible', { value: msg(preview.detectedProfiles.jlptCompatible ? 'yes' : 'no') })
    )}</span>`,
    `<span class="pill ${preview.detectedProfiles.greenBookCompatible ? 'success' : ''}">${escapeHtml(
      msg('previewGreenbookCompatible', { value: msg(preview.detectedProfiles.greenBookCompatible ? 'yes' : 'no') })
    )}</span>`,
    ...preview.detectedProfiles.suggestedSourceFields.slice(0, 5).map((field) => `<span class="pill">${escapeHtml(msg('suggestedSource', { field }))}</span>`),
    ...preview.detectedProfiles.suggestedTargetFields.slice(0, 5).map((field) => `<span class="pill">${escapeHtml(msg('suggestedTarget', { field }))}</span>`)
  ].join('')

  document.getElementById('ankiFieldStats').innerHTML = preview.fieldStats.length
    ? preview.fieldStats
        .map(
          (field) => `<article class="mini-card"><strong>${escapeHtml(field.name)}</strong><div class="muted">${escapeHtml(
            msg('fieldStatNonEmptySamples', { count: field.nonEmptyCount })
          )}</div><div>${escapeHtml(field.sampleValue || msg('noSample'))}</div></article>`
        )
        .join('')
    : `<div class="muted">${escapeHtml(msg('noFieldStats'))}</div>`

  document.getElementById('ankiSampleNotes').innerHTML = preview.samples.length
    ? preview.samples
        .map(
          (sample) => `<article class="mini-card"><strong>${escapeHtml(msg('noteLabel', { id: sample.noteId }))}</strong><div class="muted">${escapeHtml(
            sample.modelName
          )}</div><div>${escapeHtml(sample.previewText)}</div></article>`
        )
        .join('')
    : `<div class="muted">${escapeHtml(msg('noPreviewNotes'))}</div>`

  renderSelectOptions(
    'selectedNoteType',
    preview.noteTypes,
    document.getElementById('selectedNoteType').value || state.config?.anki?.selectedNoteType,
    msg('placeholderNoteTypeAuto')
  )
  renderAnkiFieldSelectors(preview)
}

const getCurrentLanguageNode = () =>
  state.gptSovits.library?.languages.find((language) => language.name === document.getElementById('selectedLanguage').value)

const getCurrentSeriesNode = () =>
  getCurrentLanguageNode()?.series.find((series) => series.name === document.getElementById('selectedSeries').value)

const getVisibleSeries = () => getCurrentLanguageNode()?.series || []

const getVisibleCharacters = () => {
  const language = getCurrentLanguageNode()
  const seriesValue = document.getElementById('selectedSeries').value
  if (!language) return []
  return !seriesValue || seriesValue === '__ALL__' ? language.series.flatMap((series) => series.characters) : getCurrentSeriesNode()?.characters || []
}

const getCurrentCharacterNode = () =>
  getVisibleCharacters().find((character) => character.key === document.getElementById('selectedCharacter').value)

const getCharacterWeightValue = (characterKey) => {
  const value = state.config?.voiceLibrary?.characterWeights?.[characterKey]
  return typeof value === 'number' && Number.isFinite(value) ? value : 1
}

const updateCharacterWeight = (characterKey, rawValue) => {
  state.config.voiceLibrary.characterWeights ||= {}
  const numericValue = Number(rawValue)
  state.config.voiceLibrary.characterWeights[characterKey] = Number.isFinite(numericValue) ? Math.max(0, numericValue) : 1
}

const renderCharacterWeightEditor = () => {
  const characters = getVisibleCharacters()
  const summary = document.getElementById('weightEditorSummary')
  const container = document.getElementById('weightEditor')
  if (!characters.length) {
    summary.textContent = msg('weightEditorEmpty')
    container.innerHTML = ''
    return
  }
  summary.textContent = msg('weightEditorSummary', { count: characters.length })
  container.innerHTML = characters
    .map(
      (character) => `<article class="weight-card"><div class="weight-meta"><strong>${escapeHtml(character.name)}</strong><span class="muted">${escapeHtml(
        msg('weightEditorMeta', { series: character.series, models: character.models.length, references: character.referenceAudios.length })
      )}</span></div><div class="weight-actions"><button class="secondary preview-audio-button" data-preview-key="${escapeHtml(
        character.referenceAudios[0]?.key || ''
      )}" ${character.referenceAudios[0] ? '' : 'disabled'}>${escapeHtml(msg('previewDefaultAudio'))}</button><input class="weight-input" type="number" min="0" step="0.1" value="${escapeHtml(
        getCharacterWeightValue(character.key)
      )}" data-weight-key="${escapeHtml(character.key)}" /></div></article>`
    )
    .join('')

  container.querySelectorAll('.weight-input').forEach((input) =>
    input.addEventListener('input', (event) => {
      updateCharacterWeight(event.target.dataset.weightKey, event.target.value)
      queueAutoSave()
    })
  )
  container.querySelectorAll('.preview-audio-button').forEach((button) => button.addEventListener('click', () => playReferenceAudio(button.dataset.previewKey)))
}

const syncEmotionOptions = () => {
  const character = getCurrentCharacterNode()
  const configEmotion = document.getElementById('selectedEmotion').value || state.config?.voiceLibrary?.selectedEmotion || 'neutral'
  const emotions = character?.availableEmotions?.length ? character.availableEmotions : ['neutral']
  renderSelectOptions('selectedEmotion', emotions, configEmotion, msg('placeholderSelectEmotion'))
  renderSelectOptions(
    'referenceAudioEmotion',
    emotions,
    document.getElementById('referenceAudioEmotion').value || state.config?.gptSovits?.referenceAudioEmotion || 'neutral',
    msg('placeholderSelectDefaultEmotion')
  )
}

const syncReferenceAudioOptions = () => {
  const character = getCurrentCharacterNode()
  const references = character?.referenceAudios || []
  renderSelectOptions(
    'selectedReferenceAudio',
    references.map((item) => item.key),
    document.getElementById('selectedReferenceAudio').value || state.config?.voiceLibrary?.selectedReferenceAudio,
    msg('placeholderSelectReferenceAudio'),
    (key) => {
      const item = references.find((entry) => entry.key === key)
      return item ? `${item.displayName} | ${item.emotion}` : key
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
    msg('placeholderSelectModel'),
    (key) => {
      const model = models.find((entry) => entry.key === key)
      return model ? `${model.displayName} | ${model.source}` : key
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
    msg('placeholderSelectCharacter'),
    (value) => {
      if (value === '__ALL__') return msg('optionAllVisibleCharacters')
      const character = characters.find((item) => item.key === value)
      return character ? `${character.series} / ${character.name}` : value
    }
  )
  syncModelOptions()
}

const syncSeriesOptions = () => {
  const seriesItems = getVisibleSeries()
  renderSelectOptions(
    'selectedSeries',
    ['__ALL__', ...seriesItems.map((item) => item.name)],
    document.getElementById('selectedSeries').value || state.config?.voiceLibrary?.selectedSeries,
    msg('placeholderSelectSeries'),
    (value) => (value === '__ALL__' ? msg('optionAllVisibleSeries') : value)
  )
  syncCharacterOptions()
}

const renderGptSovitsStatus = (status) => {
  state.gptSovits.status = status
  document.getElementById('gptSovitsStatusPanel').innerHTML = status.ok
    ? `<span class="pill success">${escapeHtml(msg('gptReachablePill'))}</span> ${escapeHtml(`${status.endpoint} | HTTP ${status.statusCode}`)}`
    : `<span class="pill danger">${escapeHtml(msg('gptUnavailablePill'))}</span> ${escapeHtml(status.error || 'Unknown error')}`
}

const renderAiStatus = (status) => {
  state.ai.status = status
  document.getElementById('aiStatusPanel').innerHTML = status.ok
    ? `<span class="pill success">${escapeHtml(msg('aiConfiguredPill'))}</span> ${escapeHtml(`${status.model} | ${status.apiBaseUrl}`)}`
    : `<span class="pill danger">${escapeHtml(msg('aiNotReadyPill'))}</span> ${escapeHtml(status.error || 'Unknown error')}`
}

const renderVisibleLibraryDetails = () => {
  const language = getCurrentLanguageNode()
  const characters = getVisibleCharacters()
  const container = document.getElementById('gptLibraryDetails')
  if (!language) {
    container.innerHTML = `<div class="muted">${escapeHtml(msg('libraryChooseLanguage'))}</div>`
    return
  }
  if (!characters.length) {
    container.innerHTML = `<div class="muted">${escapeHtml(msg('libraryNoCharacters'))}</div>`
    return
  }
  container.innerHTML = characters
    .map(
      (character) => `<article class="mini-card"><strong>${escapeHtml(language.name)} / ${escapeHtml(character.series)} / ${escapeHtml(
        character.name
      )}</strong><div class="muted">${escapeHtml(
        msg('libraryModelsAndRefs', { models: character.models.length, references: character.referenceAudios.length })
      )}</div><div>${escapeHtml(character.models.map((model) => model.displayName).join(' / ') || msg('libraryNoModels'))}</div></article>`
    )
    .join('')
}

const renderGptLibrary = (library) => {
  state.gptSovits.library = library
  document.getElementById('gptLibrarySummary').innerHTML = [
    [msg('librarySummaryLanguages'), library.stats.languageCount],
    [msg('librarySummarySeries'), library.stats.seriesCount],
    [msg('librarySummaryCharacters'), library.stats.characterCount],
    [msg('librarySummaryModels'), library.stats.modelCount],
    [msg('librarySummaryReferences'), library.stats.referenceAudioCount],
    [msg('librarySummaryScanned'), library.characterVoiceRoot]
  ]
    .map(
      ([label, value]) =>
        `<article class="summary-card"><span class="muted">${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`
    )
    .join('')
  document.getElementById('gptLibraryWarnings').innerHTML = library.warnings.length
    ? library.warnings.slice(0, 10).map((warning) => `<span class="pill">${escapeHtml(warning)}</span>`).join('')
    : `<span class="pill success">${escapeHtml(msg('libraryNoWarnings'))}</span>`
  renderSelectOptions(
    'selectedLanguage',
    library.languages.map((item) => item.name),
    document.getElementById('selectedLanguage').value || state.config?.voiceLibrary?.selectedLanguage,
    msg('placeholderSelectLanguage')
  )
  syncSeriesOptions()
  renderVisibleLibraryDetails()
  renderCharacterWeightEditor()
}

let previewAudioPlayer = null

const playReferenceAudio = (referenceKey) => {
  if (!referenceKey) {
    setStatus(msg('statusAudioPreviewUnavailable'))
    return
  }
  previewAudioPlayer?.pause()
  previewAudioPlayer = new Audio(`/api/gpt-sovits/reference-audio?key=${encodeURIComponent(referenceKey)}`)
  previewAudioPlayer.play().catch((error) => setStatus(msg('statusAudioPreviewFailed', { message: error.message })))
}

const renderTaskStatus = (task) => {
  state.task.status = task
  const panel = document.getElementById('taskStatusPanel')
  if (!task || task.phase === 'idle') {
    panel.textContent = staticText('taskStatusIdle')
    return
  }
  const typeClass = task.phase === 'completed' ? 'success' : task.phase === 'failed' ? 'danger' : ''
  panel.innerHTML = `<span class="pill ${typeClass}">${escapeHtml(msg('taskState'))}: ${escapeHtml(task.phase)}</span> ${escapeHtml(task.message)} | ${escapeHtml(
    msg('taskMetrics', { processed: task.processed, total: task.total, success: task.success, failed: task.failed, skipped: task.skipped })
  )}`
}

const renderTaskPlan = (plan) => {
  state.task.plan = plan
  document.getElementById('taskPlanSummary').innerHTML = [
    `${msg('taskSummaryMode')}: <strong>${escapeHtml(mappingModeLabel(plan.mode))}</strong>`,
    `${msg('taskSummaryDeck')}: <strong>${escapeHtml(plan.deck)}</strong>`,
    `${msg('taskSummaryItems')}: <strong>${escapeHtml(plan.totalItems)}</strong>`,
    `${msg('taskSummarySkipped')}: <strong>${escapeHtml(plan.skippedItems)}</strong>`
  ].join(' | ')
  document.getElementById('taskPlanGroups').innerHTML = plan.groups?.length
    ? plan.groups.map((group) => `<span class="pill">${escapeHtml(msg('taskGroupCount', { name: group.characterName, count: group.itemCount }))}</span>`).join('')
    : `<span class="pill">${escapeHtml(msg('noTaskGroups'))}</span>`
  document.getElementById('taskPlanItems').innerHTML = plan.items.length
    ? plan.items
        .map(
          (item) => `<article class="mini-card"><strong>${escapeHtml(msg('noteLabel', { id: item.noteId }))}</strong><div class="muted">${escapeHtml(
            item.sourceField
          )} -> ${escapeHtml(item.targetField)}</div><div class="muted">${escapeHtml(item.assignedCharacterName || msg('taskItemVoicePending'))} | ${escapeHtml(
            item.assignedReferenceName || msg('taskItemReferencePending')
          )}</div><div>${escapeHtml(item.text.slice(0, 140))}</div></article>`
        )
        .join('')
    : `<div class="muted">${escapeHtml(msg('noEligibleItems'))}</div>`
}

const collectConfig = () => {
  const nextConfig = structuredClone(state.config)
  nextConfig.app.uiLanguage = state.uiLanguage
  Object.entries(configFields).forEach(([elementId, path]) => {
    const element = document.getElementById(elementId)
    if (!element) return
    setValueAtPath(nextConfig, path, element.type === 'checkbox' ? element.checked : element.value)
  })
  return nextConfig
}

const saveConfig = async ({ auto = false } = {}) => {
  if (!state.config || state.isSaving) return
  state.isSaving = true
  if (!auto) setStatus(msg('statusSaving'))
  try {
    const payload = await fetchJson('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(collectConfig())
    })
    renderConfig(payload.config)
    if (state.meta) renderMeta(state.meta)
    setStatus(msg(auto ? 'statusAutoSaved' : 'statusSaved'))
  } finally {
    state.isSaving = false
  }
}

const autoSaveScheduler = createAutoSaveScheduler(() => {
  void saveConfig({ auto: true }).catch((error) => setStatus(msg('failSaveConfig', { message: error.message })))
}, 700)

const queueAutoSave = () => {
  if (!state.config) return
  setStatus(msg('statusAutoSavePending'))
  autoSaveScheduler.schedule('config-change')
}

const loadBootstrap = async () => {
  setStatus(msg('statusLoading'))
  const payload = await fetchJson('/api/bootstrap')
  renderConfig(payload.config)
  renderMeta(payload.meta)
  setStatus(msg('statusLoaded'))
}

const refreshLogs = async () => {
  const payload = await fetchJson('/api/logs?limit=200')
  state.logs = payload.lines
  renderLogs()
}

const writeDemoLog = async () => {
  await fetchJson('/api/logs/demo', { method: 'POST' })
  await refreshLogs()
  setStatus(msg('statusDemoLogsWritten'))
}

const testAnkiConnection = async () => {
  setStatus(msg('statusTestingAnki'))
  const status = await fetchJson(`/api/anki/status?url=${encodeURIComponent(document.getElementById('ankiConnectUrl').value)}`)
  renderAnkiStatus(status)
  setStatus(msg(status.ok ? 'statusAnkiConnected' : 'statusAnkiFailed'))
}

const loadAnkiDecks = async () => {
  setStatus(msg('statusLoadingDecks'))
  const payload = await fetchJson(`/api/anki/decks?url=${encodeURIComponent(document.getElementById('ankiConnectUrl').value)}`)
  state.anki.decks = payload.decks
  renderSelectOptions('selectedDeck', payload.decks, document.getElementById('selectedDeck').value || state.config?.anki?.selectedDeck, msg('placeholderSelectDeck'))
  setStatus(msg('statusDecksLoaded', { count: payload.decks.length }))
}

const previewCurrentDeck = async () => {
  const deck = document.getElementById('selectedDeck').value
  const noteType = document.getElementById('selectedNoteType').value
  if (!deck) {
    setStatus(msg('statusNeedDeckBeforePreview'))
    return
  }
  setStatus(msg('statusPreviewingDeck'))
  const payload = await fetchJson(
    `/api/anki/deck-preview?deck=${encodeURIComponent(deck)}&noteType=${encodeURIComponent(noteType)}&limit=8&url=${encodeURIComponent(document.getElementById('ankiConnectUrl').value)}`
  )
  renderAnkiPreview(payload.preview)
  setStatus(msg('statusPreviewLoaded'))
}

const previewCurrentDeckIfSelected = async () => {
  if (!document.getElementById('selectedDeck').value) {
    return
  }

  await previewCurrentDeck()
}

const testGptSovitsService = async () => {
  setStatus(msg('statusTestingGpt'))
  const payload = await fetchJson(`/api/gpt-sovits/status?endpoint=${encodeURIComponent(document.getElementById('gptApiEndpoint').value)}`)
  renderGptSovitsStatus(payload)
  setStatus(msg(payload.ok ? 'statusGptConnected' : 'statusGptFailed'))
}

const testAiService = async () => {
  setStatus(msg('statusTestingAi'))
  await saveConfig()
  const status = await fetchJson('/api/ai/status')
  renderAiStatus(status)
  if (!status.ok) {
    setStatus(msg('statusAiNotReady'))
    return
  }
  const payload = await fetchJson('/api/ai/test', { method: 'POST' })
  renderAiStatus({ ok: payload.result.ok, model: state.config.ai.model, apiBaseUrl: state.config.ai.apiBaseUrl })
  setStatus(msg(payload.result.ok ? 'statusAiPassed' : 'statusAiFailed'))
}

const scanGptSovitsLibrary = async () => {
  setStatus(msg('statusScanningLibrary'))
  const payload = await fetchJson(`/api/gpt-sovits/library?rootDir=${encodeURIComponent(document.getElementById('gptRootDir').value)}`)
  renderGptLibrary(payload.library)
  setStatus(msg('statusLibraryScanned'))
}

const refreshTaskStatus = async () => {
  const payload = await fetchJson('/api/tasks/status')
  renderTaskStatus(payload.task)
}

const buildTaskPlan = async () => {
  setStatus(msg('statusBuildingPlan'))
  await saveConfig()
  const payload = await fetchJson(`/api/tasks/plan?limit=${encodeURIComponent(Number(document.getElementById('taskLimit').value || '1'))}`)
  renderTaskPlan(payload.plan)
  setStatus(msg('statusPlanBuilt'))
}

const setTaskLimitToDeckMax = async () => {
  const selectedDeck = document.getElementById('selectedDeck').value
  const selectedNoteType = document.getElementById('selectedNoteType').value
  if (!selectedDeck) {
    setStatus(msg('statusNeedDeckBeforeMax'))
    return
  }
  if (state.anki.preview?.deck === selectedDeck && (state.anki.preview?.noteType || '') === (selectedNoteType || '')) {
    document.getElementById('taskLimit').value = String(state.anki.preview.totalNotes)
    setStatus(msg('statusSetTaskLimit', { count: state.anki.preview.totalNotes }))
    return
  }
  const payload = await fetchJson(
    `/api/anki/deck-preview?deck=${encodeURIComponent(selectedDeck)}&noteType=${encodeURIComponent(selectedNoteType)}&limit=1&url=${encodeURIComponent(document.getElementById('ankiConnectUrl').value)}`
  )
  document.getElementById('taskLimit').value = String(payload.preview.totalNotes)
  setStatus(msg('statusSetTaskLimit', { count: payload.preview.totalNotes }))
}

const runTask = async () => {
  setStatus(msg('statusStartingTask'))
  await saveConfig()
  const payload = await fetchJson('/api/tasks/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ limit: Number(document.getElementById('taskLimit').value || '1') })
  })
  renderTaskStatus(payload.task)
  setStatus(msg('statusTaskStarted'))
}

const saveCharacterWeights = async () => {
  await saveConfig()
  renderCharacterWeightEditor()
  setStatus(msg('statusWeightSaved'))
}

const rerenderForLanguageChange = () => {
  applyTranslations()
  if (state.meta) renderMeta(state.meta)
  if (state.anki.decks.length) {
    renderSelectOptions('selectedDeck', state.anki.decks, document.getElementById('selectedDeck').value || state.config?.anki?.selectedDeck, msg('placeholderSelectDeck'))
  }
  if (state.anki.status) renderAnkiStatus(state.anki.status)
  if (state.anki.preview) renderAnkiPreview(state.anki.preview)
  if (state.gptSovits.status) renderGptSovitsStatus(state.gptSovits.status)
  if (state.gptSovits.library) renderGptLibrary(state.gptSovits.library)
  if (state.ai.status) renderAiStatus(state.ai.status)
  if (state.task.status) renderTaskStatus(state.task.status)
  if (state.task.plan) renderTaskPlan(state.task.plan)
  renderLogs()
}

const toggleLanguage = async () => {
  state.uiLanguage = getNextUiLanguage(state.uiLanguage)
  if (state.config) state.config.app.uiLanguage = state.uiLanguage
  rerenderForLanguageChange()
  queueAutoSave()
}

const bindAutoSave = () => {
  Object.keys(configFields).forEach((elementId) => {
    const element = document.getElementById(elementId)
    if (!element) return
    const eventName = element.tagName === 'SELECT' || element.type === 'checkbox' ? 'change' : 'input'
    element.addEventListener(eventName, queueAutoSave)
  })
}

document.getElementById('selectedLanguage').addEventListener('change', () => {
  syncSeriesOptions()
  renderCharacterWeightEditor()
  renderVisibleLibraryDetails()
})
document.getElementById('selectedDeck').addEventListener('change', () => {
  document.getElementById('selectedNoteType').value = ''
  previewCurrentDeckIfSelected().catch((error) => setStatus(msg('failPreviewDeck', { message: error.message })))
})
document.getElementById('selectedNoteType').addEventListener('change', () => {
  previewCurrentDeckIfSelected().catch((error) => setStatus(msg('failPreviewDeck', { message: error.message })))
})
document.getElementById('selectedSeries').addEventListener('change', () => {
  syncCharacterOptions()
  renderCharacterWeightEditor()
  renderVisibleLibraryDetails()
})
document.getElementById('selectedCharacter').addEventListener('change', syncModelOptions)
document.getElementById('selectedModel').addEventListener('change', syncReferenceAudioOptions)
document.getElementById('selectedReferenceAudio').addEventListener('change', syncEmotionOptions)
document.getElementById('languageToggle').addEventListener('click', () =>
  toggleLanguage().catch((error) => setStatus(msg('failLanguageToggle', { message: error.message })))
)
document.getElementById('themeToggle').addEventListener('click', toggleTheme)
document.getElementById('saveAllButton').addEventListener('click', () =>
  saveConfig().catch((error) => setStatus(msg('failSaveConfig', { message: error.message })))
)
document.getElementById('demoLogButton').addEventListener('click', writeDemoLog)
document.getElementById('testAnkiButton').addEventListener('click', () =>
  testAnkiConnection().catch((error) => renderAnkiStatus({ ok: false, error: error.message, url: document.getElementById('ankiConnectUrl').value }))
)
document.getElementById('loadDecksButton').addEventListener('click', () =>
  loadAnkiDecks().catch((error) => setStatus(msg('failLoadDecks', { message: error.message })))
)
document.getElementById('previewDeckButton').addEventListener('click', () =>
  previewCurrentDeck().catch((error) => setStatus(msg('failPreviewDeck', { message: error.message })))
)
document.getElementById('testGptSovitsButton').addEventListener('click', () =>
  testGptSovitsService().catch((error) =>
    renderGptSovitsStatus({ ok: false, error: error.message, endpoint: document.getElementById('gptApiEndpoint').value })
  )
)
document.getElementById('scanLibraryButton').addEventListener('click', () =>
  scanGptSovitsLibrary().catch((error) => setStatus(msg('failScanLibrary', { message: error.message })))
)
document.getElementById('saveWeightsButton').addEventListener('click', () =>
  saveCharacterWeights().catch((error) => setStatus(msg('failSaveWeights', { message: error.message })))
)
document.getElementById('testAiButton').addEventListener('click', () =>
  testAiService().catch((error) => setStatus(msg('failAiTest', { message: error.message })))
)
document.getElementById('planTaskButton').addEventListener('click', () =>
  buildTaskPlan().catch((error) => setStatus(msg('failBuildPlan', { message: error.message })))
)
document.getElementById('runTaskButton').addEventListener('click', () =>
  runTask().catch((error) => setStatus(msg('failRunTask', { message: error.message })))
)
document.getElementById('setTaskMaxButton').addEventListener('click', () =>
  setTaskLimitToDeckMax().catch((error) => setStatus(msg('failSetDeckTotal', { message: error.message })))
)

initializeTheme()
bindPageNavigation()
bindAutoSave()
applyTranslations()

await loadBootstrap().catch((error) => setStatus(msg('failLoadBootstrap', { message: error.message })))
await testAnkiConnection().catch((error) => renderAnkiStatus({ ok: false, error: error.message, url: document.getElementById('ankiConnectUrl').value }))
await loadAnkiDecks().catch(() => {
  document.getElementById('ankiStatusPanel').insertAdjacentHTML('beforeend', ` | ${escapeHtml(msg('deckListLoadFailed'))}`)
})
await previewCurrentDeckIfSelected().catch(() => {})
if (document.getElementById('gptRootDir').value) {
  await scanGptSovitsLibrary().catch((error) => {
    document.getElementById('gptSovitsStatusPanel').innerHTML = `<span class="pill danger">${escapeHtml(msg('libraryScanFailed'))}</span> ${escapeHtml(error.message)}`
  })
}
await fetchJson('/api/ai/status')
  .then(renderAiStatus)
  .catch(() => renderAiStatus({ ok: false, error: msg('aiStatusReadFailed') }))
await refreshTaskStatus().catch(() => {})
await refreshLogs()
setInterval(refreshLogs, 1500)
setInterval(() => {
  refreshTaskStatus().catch(() => {})
}, 2000)
