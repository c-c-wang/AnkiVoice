import { existsSync, mkdirSync } from 'node:fs'
import { unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { chooseReferenceByAi, chooseVoiceByAi } from './ai-service'
import {
  findNotes,
  getNotesInfo,
  storeMediaFile,
  stripHtml,
  updateNoteField,
  type AnkiNoteInfo
} from './anki-service'
import { loadConfig } from './config-service'
import { buildItemsForNote, resolveMappingMode, validateMappingConfig } from './anki-mapping-service'
import { resolveProjectPath } from '../lib/paths'
import { scanGptSovitsLibrary, switchGptSovitsWeights, synthesizeSpeechToFile } from './gpt-sovits-service'
import { writeLog } from './log-service'
import type { CharacterLibraryItem, ModelBundleItem, ReferenceAudioItem } from '../types/gpt-sovits'
import type { GenerationPlan, GenerationPlanGroup, GenerationTaskItem, GenerationTaskState } from '../types/task'

const TMP_DIRECTORY = resolveProjectPath('tmp')
const MAX_JLPT_EXAMPLES = 24
const NOTE_FETCH_PADDING = 10

interface ExecutionGroup {
  groupKey: string
  character: CharacterLibraryItem
  model: ModelBundleItem | null
  items: GenerationTaskItem[]
}

let currentTask: GenerationTaskState = {
  id: 'idle',
  phase: 'idle',
  deck: '',
  noteType: '',
  total: 0,
  processed: 0,
  success: 0,
  failed: 0,
  skipped: 0,
  message: '等待任务开始',
  planPreview: [],
  errors: []
}

const ensureTmpDirectory = () => {
  if (!existsSync(TMP_DIRECTORY)) {
    mkdirSync(TMP_DIRECTORY, { recursive: true })
  }
}

const cleanSourceText = (value: string) =>
  stripHtml(value)
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()

const shouldSkipItem = (targetValue: string, overwriteExistingAudio: boolean) => Boolean(targetValue) && !overwriteExistingAudio

const expandJlptItems = (note: AnkiNoteInfo, overwriteExistingAudio: boolean) => {
  const items: GenerationTaskItem[] = []
  let skipped = 0

  for (let index = 1; index <= MAX_JLPT_EXAMPLES; index += 1) {
    const sourceField = `Example${index}`
    const targetField = `Audio${index}`
    const sourceValue = note.fields[sourceField]?.value || ''

    if (!sourceValue?.trim()) {
      break
    }

    const targetValue = note.fields[targetField]?.value?.trim() || ''
    if (shouldSkipItem(targetValue, overwriteExistingAudio)) {
      skipped += 1
      continue
    }

    const text = cleanSourceText(sourceValue)
    if (!text) {
      continue
    }

    items.push({
      noteId: note.noteId,
      noteType: note.modelName,
      sourceField,
      targetField,
      text
    })
  }

  return { items, skipped }
}

const expandGreenBookItems = (note: AnkiNoteInfo, overwriteExistingAudio: boolean, sourceField: string, targetField: string) => {
  const sourceValue = note.fields[sourceField]?.value || ''
  const targetValue = note.fields[targetField]?.value?.trim() || ''

  if (!sourceValue?.trim()) {
    return { items: [] as GenerationTaskItem[], skipped: 0 }
  }

  if (shouldSkipItem(targetValue, overwriteExistingAudio)) {
    return { items: [] as GenerationTaskItem[], skipped: 1 }
  }

  const text = cleanSourceText(sourceValue)
  if (!text) {
    return { items: [] as GenerationTaskItem[], skipped: 0 }
  }

  return {
    items: [
      {
        noteId: note.noteId,
        noteType: note.modelName,
        sourceField,
        targetField,
        text
      }
    ],
    skipped: 0
  }
}

const detectMode = (notes: AnkiNoteInfo[], selectedNoteType: string, greenBookSourceField: string) => {
  if (selectedNoteType === 'TOEFL 绿宝书' || notes.some((note) => greenBookSourceField in note.fields)) {
    return 'greenbook' as const
  }

  return 'jlpt' as const
}

const setTaskState = (patch: Partial<GenerationTaskState>) => {
  currentTask = {
    ...currentTask,
    ...patch
  }
}

const randomPick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)]

const weightedPick = <T>(items: T[], getWeight: (item: T) => number) => {
  const weights = items.map((item) => Math.max(0, getWeight(item)))
  const total = weights.reduce((sum, value) => sum + value, 0)

  if (total <= 0) {
    return randomPick(items)
  }

  let threshold = Math.random() * total
  for (let index = 0; index < items.length; index += 1) {
    threshold -= weights[index]
    if (threshold <= 0) {
      return items[index]
    }
  }

  return items[items.length - 1]
}

const flattenCharacters = (library: Awaited<ReturnType<typeof scanGptSovitsLibrary>>) =>
  library.languages.flatMap((language) => language.series.flatMap((series) => series.characters))

const filterCharacterCandidates = (
  library: Awaited<ReturnType<typeof scanGptSovitsLibrary>>,
  config: Awaited<ReturnType<typeof loadConfig>>
) => {
  const { selectedLanguage, selectedSeries, selectedCharacter, selectedModel } = config.voiceLibrary
  let candidates = flattenCharacters(library).filter((character) => {
    if (selectedLanguage && character.language !== selectedLanguage) {
      return false
    }

    if (selectedSeries && selectedSeries !== '__ALL__' && character.series !== selectedSeries) {
      return false
    }

    if (selectedCharacter && selectedCharacter !== '__ALL__' && character.key !== selectedCharacter && character.name !== selectedCharacter) {
      return false
    }

    return true
  })

  candidates = candidates.filter((character) => character.referenceAudios.length > 0)

  if (!config.gptSovits.randomModelEnabled) {
    if (selectedModel) {
      const modelOwner = candidates.find((character) => character.models.some((model) => model.key === selectedModel))
      if (modelOwner) {
        return [modelOwner]
      }
    }

    if (selectedCharacter && selectedCharacter !== '__ALL__') {
      const named = candidates.filter((character) => character.key === selectedCharacter || character.name === selectedCharacter)
      if (named.length > 0) {
        return named
      }
    }
  }

  return candidates
}

const getCharacterWeight = (config: Awaited<ReturnType<typeof loadConfig>>, characterKey: string) => {
  const value = config.voiceLibrary.characterWeights?.[characterKey]
  return typeof value === 'number' && Number.isFinite(value) ? value : 1
}

const getWeightedCharacter = (
  candidates: CharacterLibraryItem[],
  config: Awaited<ReturnType<typeof loadConfig>>
) => (config.gptSovits.randomModelEnabled ? weightedPick(candidates, (candidate) => getCharacterWeight(config, candidate.key)) : candidates[0])

const pickModelForCharacter = (
  character: CharacterLibraryItem,
  config: Awaited<ReturnType<typeof loadConfig>>
): ModelBundleItem | null => {
  const weightedCandidates = character.models.filter((model) => Boolean(model.ckptPath || model.pthPath))
  const candidates = weightedCandidates.length > 0 ? weightedCandidates : character.models

  if (candidates.length === 0) {
    return null
  }

  if (!config.gptSovits.randomModelEnabled) {
    return candidates.find((model) => model.key === config.voiceLibrary.selectedModel) || candidates[0]
  }

  return randomPick(candidates)
}

const pickReferenceForCharacter = (
  character: CharacterLibraryItem,
  config: Awaited<ReturnType<typeof loadConfig>>
): ReferenceAudioItem | null => {
  if (character.referenceAudios.length === 0) {
    return null
  }

  const desiredEmotion = config.voiceLibrary.selectedEmotion || config.gptSovits.referenceAudioEmotion || 'neutral'
  const matchingEmotion = character.referenceAudios.filter((item) => item.emotion === desiredEmotion)
  const candidates = matchingEmotion.length > 0 ? matchingEmotion : character.referenceAudios

  if (!config.gptSovits.randomReferenceEnabled) {
    return (
      candidates.find((item) => item.key === config.voiceLibrary.selectedReferenceAudio) ||
      character.referenceAudios.find((item) => item.key === config.voiceLibrary.selectedReferenceAudio) ||
      candidates[0]
    )
  }

  return randomPick(candidates)
}

const chooseCharacterAndModel = async (
  item: GenerationTaskItem,
  candidates: CharacterLibraryItem[],
  config: Awaited<ReturnType<typeof loadConfig>>
) => {
  if (!config.ai.enabledModelSelection) {
    const character = getWeightedCharacter(candidates, config)
    return {
      character,
      model: pickModelForCharacter(character, config),
      reason: 'fallback'
    }
  }

  try {
    const aiChoice = await chooseVoiceByAi({
      text: item.text,
      rolePrompt: config.ai.rolePrompt,
      candidates
    })
    const character = candidates.find((candidate) => candidate.key === aiChoice.characterKey) || getWeightedCharacter(candidates, config)
    const model =
      character.models.find((candidateModel) => candidateModel.key === aiChoice.modelKey) ||
      pickModelForCharacter(character, config)

    return {
      character,
      model,
      reason: aiChoice.reason || 'ai'
    }
  } catch {
    const character = getWeightedCharacter(candidates, config)
    return {
      character,
      model: pickModelForCharacter(character, config),
      reason: 'ai-fallback'
    }
  }
}

const chooseReferenceForItem = async (
  item: GenerationTaskItem,
  character: CharacterLibraryItem,
  config: Awaited<ReturnType<typeof loadConfig>>
) => {
  if (!config.ai.enabledReferenceSelection) {
    const reference = pickReferenceForCharacter(character, config)
    return {
      reference,
      emotion: reference?.emotion || config.voiceLibrary.selectedEmotion || config.gptSovits.referenceAudioEmotion || 'neutral',
      reason: 'fallback'
    }
  }

  try {
    const aiChoice = await chooseReferenceByAi({
      text: item.text,
      referencePrompt: config.ai.referencePrompt,
      character,
      references: character.referenceAudios
    })
    const sameEmotion = aiChoice.emotion ? character.referenceAudios.filter((candidate) => candidate.emotion === aiChoice.emotion) : []
    const reference =
      character.referenceAudios.find((candidate) => candidate.key === aiChoice.referenceKey) ||
      sameEmotion[0] ||
      pickReferenceForCharacter(character, config)

    return {
      reference,
      emotion: aiChoice.emotion || reference?.emotion || 'neutral',
      reason: aiChoice.reason || 'ai'
    }
  } catch {
    const reference = pickReferenceForCharacter(character, config)
    return {
      reference,
      emotion: reference?.emotion || config.voiceLibrary.selectedEmotion || config.gptSovits.referenceAudioEmotion || 'neutral',
      reason: 'ai-fallback'
    }
  }
}

const assignVoices = async (items: GenerationTaskItem[], config: Awaited<ReturnType<typeof loadConfig>>) => {
  const library = await scanGptSovitsLibrary(config.gptSovits.rootDir)
  const candidates = filterCharacterCandidates(library, config)

  if (candidates.length === 0) {
    throw new Error('当前筛选条件下没有可用角色，请先在模型库页面选择可用语言/作品/角色。')
  }

  const groups = new Map<string, ExecutionGroup>()

  for (const item of items) {
    const { character, model, reason: modelReason } = await chooseCharacterAndModel(item, candidates, config)
    const { reference, emotion, reason: referenceReason } = await chooseReferenceForItem(item, character, config)

    if (!reference) {
      throw new Error(`角色 ${character.name} 没有可用参考音频。`)
    }

    item.assignedCharacterKey = character.key
    item.assignedCharacterName = character.name
    item.assignedModelKey = model?.key || ''
    item.assignedModelName = model?.displayName || character.name
    item.assignedReferenceKey = reference.key
    item.assignedReferenceName = reference.displayName
    item.assignedEmotion = emotion || reference.emotion

    await writeLog('info', 'Assigned voice for item', {
      noteId: item.noteId,
      targetField: item.targetField,
      character: character.name,
      model: model?.displayName || '',
      reference: reference.displayName,
      emotion: item.assignedEmotion,
      modelReason,
      referenceReason
    })

    const groupKey = `${character.key}::${model?.key || 'no-model'}`
    const existingGroup = groups.get(groupKey)
    if (existingGroup) {
      existingGroup.items.push(item)
      continue
    }

    groups.set(groupKey, {
      groupKey,
      character,
      model,
      items: [item]
    })
  }

  return {
    library,
    groups: [...groups.values()]
  }
}

const createPlanGroups = (groups: ExecutionGroup[]): GenerationPlanGroup[] =>
  groups.map((group) => ({
    groupKey: group.groupKey,
    characterKey: group.character.key,
    characterName: group.character.name,
    modelKey: group.model?.key || '',
    modelName: group.model?.displayName || group.character.name,
    itemCount: group.items.length
  }))

const buildRawItems = async (limit: number, config: Awaited<ReturnType<typeof loadConfig>>) => {
  const noteIds = await findNotes({
    deck: config.anki.selectedDeck,
    noteType: config.anki.selectedNoteType,
    url: config.anki.ankiConnectUrl
  })
  const notes = await getNotesInfo(noteIds.slice(0, Math.max(limit * NOTE_FETCH_PADDING, 40)), config.anki.ankiConnectUrl)
  const mode = resolveMappingMode(notes, config.anki)
  const mappingValidationError = validateMappingConfig(config.anki, mode)

  if (mappingValidationError) {
    throw new Error(mappingValidationError)
  }

  const items: GenerationTaskItem[] = []
  let skippedItems = 0

  for (const note of notes) {
    if (items.length >= limit) {
      break
    }

    const expanded = buildItemsForNote(note, config.anki, mode)

    skippedItems += expanded.skipped
    for (const item of expanded.items) {
      items.push(item)
      if (items.length >= limit) {
        break
      }
    }
  }

  return {
    mode,
    items,
    skippedItems
  }
}

const buildExecutionPlan = async (limit: number) => {
  const config = await loadConfig()
  const raw = await buildRawItems(limit, config)
  const assigned = await assignVoices(raw.items, config)

  return {
    config,
    groups: assigned.groups,
    plan: {
      deck: config.anki.selectedDeck,
      noteType: config.anki.selectedNoteType,
      mode: raw.mode,
      totalItems: raw.items.length,
      skippedItems: raw.skippedItems,
      items: raw.items,
      groups: createPlanGroups(assigned.groups)
    } satisfies GenerationPlan,
    library: assigned.library
  }
}

const removeFileIfExists = async (filePath: string) => {
  try {
    await unlink(filePath)
  } catch {
    return
  }
}

export const getCurrentTask = () => currentTask

export const buildGenerationPlan = async (limit = 5): Promise<GenerationPlan> => {
  const executionPlan = await buildExecutionPlan(limit)
  return executionPlan.plan
}

export const startGenerationTask = async (limit = 1) => {
  if (currentTask.phase === 'running') {
    throw new Error('已有任务正在执行，请稍后再试。')
  }

  const executionPlan = await buildExecutionPlan(limit)
  const taskId = `task-${Date.now()}`

  setTaskState({
    id: taskId,
    phase: 'running',
    deck: executionPlan.plan.deck,
    noteType: executionPlan.plan.noteType,
    startedAt: new Date().toISOString(),
    endedAt: undefined,
    total: executionPlan.plan.totalItems,
    processed: 0,
    success: 0,
    failed: 0,
    skipped: executionPlan.plan.skippedItems,
    message: '任务已创建，准备生成',
    planPreview: executionPlan.plan.items,
    errors: []
  })

  void executeGenerationTask(taskId, executionPlan)

  return currentTask
}

const executeGenerationTask = async (
  taskId: string,
  executionPlan: Awaited<ReturnType<typeof buildExecutionPlan>>
) => {
  ensureTmpDirectory()
  const { config, groups, library } = executionPlan

  try {
    await writeLog('info', 'Generation task started', {
      taskId,
      deck: executionPlan.plan.deck,
      total: executionPlan.plan.totalItems,
      groups: executionPlan.plan.groups.length
    })

    for (const group of groups) {
      if (currentTask.id !== taskId) {
        return
      }

      setTaskState({
        message: `切换到角色 ${group.character.name}，批量生成 ${group.items.length} 条`
      })
      await writeLog('info', 'Switching character group', {
        taskId,
        character: group.character.name,
        itemCount: group.items.length,
        modelKey: group.model?.key || ''
      })

      if (group.model && (group.model.ckptPath || group.model.pthPath)) {
        await switchGptSovitsWeights(config.gptSovits.apiEndpoint, {
          ckptPath: group.model.ckptPath ? join(library.characterVoiceRoot, group.model.ckptPath) : '',
          pthPath: group.model.pthPath ? join(library.characterVoiceRoot, group.model.pthPath) : ''
        })
      }

      for (const item of group.items) {
        if (currentTask.id !== taskId) {
          return
        }

        setTaskState({
          message: `正在生成 ${group.character.name} · 笔记 ${item.noteId} · ${item.targetField}`
        })

        const tempFileName = `tts_${item.noteId}_${item.targetField}_${Date.now()}.wav`
        const tempFilePath = join(TMP_DIRECTORY, tempFileName)
        const referencePath = join(library.characterVoiceRoot, item.assignedReferenceKey || '')

        try {
          await synthesizeSpeechToFile({
            endpoint: config.gptSovits.apiEndpoint,
            text: item.text,
            textLanguage: config.gptSovits.textLanguage,
            referenceAudioPath: referencePath,
            promptLanguage: config.gptSovits.promptLanguage,
            promptText: (item.assignedReferenceName || '').replace(/\.[^.]+$/, '') || item.assignedCharacterName || group.character.name,
            outputPath: tempFilePath
          })

          const storedFileName = await storeMediaFile(tempFileName, tempFilePath, config.anki.ankiConnectUrl)
          await updateNoteField(item.noteId, item.targetField, `[sound:${storedFileName}]`, config.anki.ankiConnectUrl)
          await removeFileIfExists(tempFilePath)

          setTaskState({
            processed: currentTask.processed + 1,
            success: currentTask.success + 1,
            message: `已写回 ${group.character.name} · 笔记 ${item.noteId} · ${item.targetField}`
          })
          await writeLog('info', 'Generated and wrote back audio', {
            taskId,
            character: group.character.name,
            noteId: item.noteId,
            targetField: item.targetField,
            reference: item.assignedReferenceName,
            storedFileName
          })
        } catch (error) {
          await removeFileIfExists(tempFilePath)
          const errorMessage = error instanceof Error ? error.message : String(error)

          setTaskState({
            processed: currentTask.processed + 1,
            failed: currentTask.failed + 1,
            errors: [...currentTask.errors, `笔记 ${item.noteId}/${item.targetField}: ${errorMessage}`],
            message: `生成失败：${group.character.name} · 笔记 ${item.noteId} / ${item.targetField}`
          })
          await writeLog('error', 'Generation item failed', {
            taskId,
            character: group.character.name,
            noteId: item.noteId,
            targetField: item.targetField,
            error: errorMessage
          })
        }
      }
    }

    setTaskState({
      phase: 'completed',
      endedAt: new Date().toISOString(),
      message: `任务完成：成功 ${currentTask.success}，失败 ${currentTask.failed}`
    })
    await writeLog('info', 'Generation task completed', {
      taskId,
      success: currentTask.success,
      failed: currentTask.failed
    })
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error)
    setTaskState({
      phase: 'failed',
      endedAt: new Date().toISOString(),
      failed: currentTask.failed + 1,
      message: `任务失败：${errorMessage}`,
      errors: [...currentTask.errors, errorMessage]
    })
    await writeLog('error', 'Generation task failed', { taskId, error: errorMessage })
  }
}
