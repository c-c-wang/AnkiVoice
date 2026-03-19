export type TaskPhase = 'idle' | 'planning' | 'running' | 'completed' | 'failed'

export interface GenerationTaskItem {
  noteId: number
  noteType: string
  sourceField: string
  targetField: string
  text: string
  assignedCharacterKey?: string
  assignedCharacterName?: string
  assignedModelKey?: string
  assignedModelName?: string
  assignedReferenceKey?: string
  assignedReferenceName?: string
  assignedEmotion?: string
}

export interface GenerationPlanGroup {
  groupKey: string
  characterKey: string
  characterName: string
  modelKey: string
  modelName: string
  itemCount: number
}

export interface GenerationPlan {
  deck: string
  noteType: string
  mode: 'generic-single' | 'generic-prefix' | 'jlpt' | 'greenbook'
  totalItems: number
  skippedItems: number
  items: GenerationTaskItem[]
  groups: GenerationPlanGroup[]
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
