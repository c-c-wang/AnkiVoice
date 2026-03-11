export interface AnkiStatus {
  ok: boolean
  url: string
  version?: number
  error?: string
}

export interface AnkiFieldStat {
  name: string
  nonEmptyCount: number
  sampleValue: string
}

export interface AnkiPreviewSample {
  noteId: number
  modelName: string
  previewText: string
  fields: Record<string, string>
}

export interface AnkiDetectedProfiles {
  jlptCompatible: boolean
  greenBookCompatible: boolean
  suggestedSourceFields: string[]
  suggestedTargetFields: string[]
}

export interface AnkiDeckPreview {
  deck: string
  noteType: string
  totalNotes: number
  previewedNotes: number
  noteTypes: string[]
  fields: string[]
  fieldStats: AnkiFieldStat[]
  detectedProfiles: AnkiDetectedProfiles
  samples: AnkiPreviewSample[]
}
