export type TaskPhase = 'idle' | 'planning' | 'running' | 'completed' | 'failed'

export interface GenerationTaskItem {
  noteId: number
  noteType: string
  sourceField: string
  targetField: string
  text: string
}

export interface GenerationPlan {
  deck: string
  noteType: string
  mode: 'jlpt' | 'greenbook'
  totalItems: number
  skippedItems: number
  items: GenerationTaskItem[]
}

export interface GenerationTaskState {
  id: string
  phase: TaskPhase
  deck: string
  noteType: string
  startedAt?: string
  endedAt?: string
  total: number
  processed: number
  success: number
  failed: number
  skipped: number
  message: string
  planPreview: GenerationTaskItem[]
  errors: string[]
}
