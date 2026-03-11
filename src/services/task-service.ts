import { mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  findNotes,
  getNotesInfo,
  storeMediaFile,
  stripHtml,
  updateNoteField,
  type AnkiNoteInfo
} from './anki-service'
import { loadConfig } from './config-service'
import { resolveProjectPath } from '../lib/paths'
import { resolveVoiceSelection, switchGptSovitsWeights, synthesizeSpeechToFile } from './gpt-sovits-service'
import { writeLog } from './log-service'
import type { GenerationPlan, GenerationTaskItem, GenerationTaskState } from '../types/task'

const TMP_DIRECTORY = resolveProjectPath('tmp')
const MAX_JLPT_EXAMPLES = 24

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

const createTaskItem = (note: AnkiNoteInfo, sourceField: string, targetField: string): GenerationTaskItem | null => {
  const sourceValue = note.fields[sourceField]?.value || ''
  const targetValue = note.fields[targetField]?.value?.trim() || ''
  const text = cleanSourceText(sourceValue)

  if (!text) {
    return null
  }

  return {
    noteId: note.noteId,
    noteType: note.modelName,
    sourceField,
    targetField,
    text: `${text}|||${targetValue}`
  }
}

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

export const getCurrentTask = () => currentTask

export const buildGenerationPlan = async (limit = 5): Promise<GenerationPlan> => {
  const config = await loadConfig()
  const noteIds = await findNotes({ deck: config.anki.selectedDeck, noteType: config.anki.selectedNoteType, url: config.anki.ankiConnectUrl })
  const notes = await getNotesInfo(noteIds.slice(0, Math.max(limit * 2, 20)), config.anki.ankiConnectUrl)
  const mode = detectMode(notes, config.anki.selectedNoteType, config.anki.greenBookSourceField)
  const items: GenerationTaskItem[] = []
  let skippedItems = 0

  for (const note of notes) {
    if (items.length >= limit) {
      break
    }

    const expanded =
      mode === 'greenbook'
        ? expandGreenBookItems(note, config.anki.overwriteExistingAudio, config.anki.greenBookSourceField, config.anki.greenBookTargetField)
        : expandJlptItems(note, config.anki.overwriteExistingAudio)

    skippedItems += expanded.skipped
    for (const item of expanded.items) {
      items.push(item)
      if (items.length >= limit) {
        break
      }
    }
  }

  return {
    deck: config.anki.selectedDeck,
    noteType: config.anki.selectedNoteType,
    mode,
    totalItems: items.length,
    skippedItems,
    items
  }
}

const setTaskState = (patch: Partial<GenerationTaskState>) => {
  currentTask = {
    ...currentTask,
    ...patch
  }
}

export const startGenerationTask = async (limit = 1) => {
  if (currentTask.phase === 'running') {
    throw new Error('已有任务正在执行，请稍后再试。')
  }

  const plan = await buildGenerationPlan(limit)
  const taskId = `task-${Date.now()}`

  setTaskState({
    id: taskId,
    phase: 'running',
    deck: plan.deck,
    noteType: plan.noteType,
    startedAt: new Date().toISOString(),
    endedAt: undefined,
    total: plan.totalItems,
    processed: 0,
    success: 0,
    failed: 0,
    skipped: plan.skippedItems,
    message: '任务已创建，准备生成',
    planPreview: plan.items,
    errors: []
  })

  void executeGenerationTask(taskId, plan)

  return currentTask
}

const executeGenerationTask = async (taskId: string, plan: GenerationPlan) => {
  ensureTmpDirectory()
  const config = await loadConfig()

  try {
    await writeLog('info', 'Generation task started', { taskId, deck: plan.deck, total: plan.totalItems })
    const selection = await resolveVoiceSelection({
      rootDir: config.gptSovits.rootDir,
      modelKey: config.voiceLibrary.selectedModel,
      referenceKey: config.voiceLibrary.selectedReferenceAudio,
      language: config.voiceLibrary.selectedLanguage,
      series: config.voiceLibrary.selectedSeries,
      character: config.voiceLibrary.selectedCharacter,
      preferredEmotion: config.voiceLibrary.selectedEmotion || config.gptSovits.referenceAudioEmotion
    })

    if (!selection.referenceAbsolutePath) {
      throw new Error('未找到可用的参考音频，请先在模型库页选择参考音频。')
    }

    if (selection.modelAbsolute && (selection.modelAbsolute.ckptPath || selection.modelAbsolute.pthPath)) {
      setTaskState({ message: '正在切换 GPT-SoVITS 模型...' })
      await writeLog('info', 'Switching GPT-SoVITS weights', { taskId, modelKey: selection.model?.key })
      await switchGptSovitsWeights(config.gptSovits.apiEndpoint, {
        ckptPath: selection.modelAbsolute.ckptPath,
        pthPath: selection.modelAbsolute.pthPath
      })
    }

    for (const item of plan.items) {
      if (currentTask.id !== taskId) {
        return
      }

      setTaskState({
        processed: currentTask.processed,
        message: `正在生成笔记 ${item.noteId} 的 ${item.targetField}`
      })

      const tempFileName = `tts_${item.noteId}_${item.targetField}_${Date.now()}.wav`
      const tempFilePath = join(TMP_DIRECTORY, tempFileName)

      try {
        await synthesizeSpeechToFile({
          endpoint: config.gptSovits.apiEndpoint,
          text: item.text,
          textLanguage: config.gptSovits.textLanguage,
          referenceAudioPath: selection.referenceAbsolutePath,
          promptLanguage: config.gptSovits.promptLanguage,
          promptText: selection.referenceAudio?.displayName.replace(/\.[^.]+$/, '') || config.voiceLibrary.selectedCharacter,
          outputPath: tempFilePath
        })

        const storedFileName = await storeMediaFile(tempFileName, tempFilePath, config.anki.ankiConnectUrl)
        await updateNoteField(item.noteId, item.targetField, `[sound:${storedFileName}]`, config.anki.ankiConnectUrl)

        setTaskState({
          processed: currentTask.processed + 1,
          success: currentTask.success + 1,
          message: `已写回笔记 ${item.noteId} 的 ${item.targetField}`
        })
        await writeLog('info', 'Generated and wrote back audio', {
          taskId,
          noteId: item.noteId,
          targetField: item.targetField,
          storedFileName
        })
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error)
        setTaskState({
          processed: currentTask.processed + 1,
          failed: currentTask.failed + 1,
          errors: [...currentTask.errors, `笔记 ${item.noteId}/${item.targetField}: ${errorMessage}`],
          message: `生成失败：笔记 ${item.noteId} / ${item.targetField}`
        })
        await writeLog('error', 'Generation item failed', {
          taskId,
          noteId: item.noteId,
          targetField: item.targetField,
          error: errorMessage
        })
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
