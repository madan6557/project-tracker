export type ProgressStatus = 'todo' | 'in_progress' | 'review' | 'finalizing' | 'done';

export interface DriveConfig {
  rootFolderId?: string;
  apiKey?: string;
  stageFolders?: Record<string, string>;
}

export interface DriveVideoRef {
  fileId: string;
  name?: string;
  mimeType?: string;
  durationSec?: number;
  updatedAt?: string;
}

export interface MediaGroupEntry {
  reelVideo?: DriveVideoRef;
  note?: string;
  updatedAt?: string;
}

export interface ProjectMeta {
  projectName: string;
  subtitle: string;
  poweredBy: string;
  fps: number;
  animaticFps: number;
  totalSequences: number;
  totalShots: number;
  totalFrames: number;
  totalDurationSec: number;
  sourceShotPlan: string;
  updatedAt: string;
}

export interface StageDefinition {
  id: string;
  name: string;
  shortName: string;
  description: string;
  deliverables?: string[];
  accentColor: string;
}

export interface ShotDefinition {
  id: string; // e.g. "SQ01-SH01"
  no: number;
  code: string; // e.g. "SH01"
  fullCode: string; // e.g. "SQ01 — SH01"
  frames6fps: string;
  frames60fps: string;
  frameCount60fps: number;
  timeRange: string;
  durationSec: number;
  summary: string;
  refThumbnail?: string;
}

export interface SequenceDefinition {
  id: string; // e.g. "SQ01"
  folderName: string;
  title: string;
  timeRange: string;
  durationSec: number;
  totalFrames: number;
  shots: ShotDefinition[];
}

export interface ProgressEntry {
  status: ProgressStatus;
  version?: string;
  note?: string;
  thumbnail?: string;
  thumbDriveId?: string;
  video?: DriveVideoRef;
  referenceVideo?: DriveVideoRef;
  updatedAt?: string;
}

export interface ResolvedThumbnail {
  url: string;
  badge: string;
  isFallback: boolean;
  refUrl?: string;
}

export interface PlaylistItem {
  id: string;
  label: string;
  sublabel: string;
  fileId: string;
  posterUrl?: string;
  sqId?: string;
  shotId?: string;
  durationSec?: number;
  version?: string;
}

export interface PlaybackBundle {
  title: string;
  subtitle: string;
  reel?: PlaylistItem;
  playlist: PlaylistItem[];
}

export interface ProjectProgressDocument {
  schemaVersion: number;
  meta: ProjectMeta;
  drive?: DriveConfig;
  stages: StageDefinition[];
  sequences: SequenceDefinition[];
  stageMedia?: Record<string, MediaGroupEntry>;
  sequenceMedia?: Record<string, Record<string, MediaGroupEntry>>;
  progress: Record<string, Record<string, ProgressEntry>>;
}

export interface SequenceStats {
  total: number;
  done: number;
  review: number;
  finalizing: number;
  inProgress: number;
  todo: number;
  percent: number;
  derivedStatus: ProgressStatus;
}

export interface StageStats {
  total: number;
  done: number;
  review: number;
  finalizing: number;
  inProgress: number;
  todo: number;
  percent: number;
  weightedPercent: number;
}
