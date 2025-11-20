export enum ProcessingStatus {
  IDLE = 'IDLE',
  ENHANCING = 'ENHANCING',
  ANALYZING = 'ANALYZING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR',
}

export interface ExtractionResult {
  rawText: string;
  confidence?: string;
  timestamp: number;
}

export interface FileData {
  file: File;
  previewUrl: string;
  base64: string;
  mimeType: string;
}

export interface ProcessingProgress {
  currentPage: number;
  totalPages: number;
  statusMessage: string;
}