import type { DriveVideoRef, SequenceDefinition, StageDefinition } from '../types';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
interface DriveFileRecord {
  id: string;
  name: string;
  mimeType: string;
}

export interface DriveScanResult {
  stageFolders: Record<string, string>;
  stageReels: Record<string, DriveVideoRef>;
  sequenceReels: Record<string, Record<string, DriveVideoRef>>;
  shotVideos: Record<string, Record<string, DriveVideoRef>>;
  shotThumbs: Record<string, Record<string, string>>;
  counts: {
    stageReels: number;
    sqReels: number;
    shotVideos: number;
    shotThumbs: number;
  };
}

/** Extracts a clean Google Drive file or folder ID from a URL or raw ID string. */
export function extractDriveId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const patterns = [
    /\/file\/d\/([a-zA-Z0-9_-]{10,})/,
    /\/folders\/([a-zA-Z0-9_-]{10,})/,
    /[?&]id=([a-zA-Z0-9_-]{10,})/,
    /^([a-zA-Z0-9_-]{15,})$/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1]) return m[1];
  }
  return '';
}

export function getDriveStreamUrl(fileId: string, apiKey?: string): string | null {
  const key = apiKey?.trim();
  if (!key || !fileId) return null;
  return `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media&key=${encodeURIComponent(key)}`;
}

export function getDriveEmbedUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
}

export function getDriveThumbUrl(fileId: string, width = 960): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${width}`;
}

export function getDriveOpenUrl(fileId: string, isFolder = false): string {
  return isFolder
    ? `https://drive.google.com/drive/folders/${encodeURIComponent(fileId)}`
    : `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;
}

async function listDriveChildren(parentId: string, apiKey: string): Promise<DriveFileRecord[]> {
  const results: DriveFileRecord[] = [];
  let pageToken = '';
  do {
    const params = new URLSearchParams({
      q: `'${parentId}' in parents and trashed = false`,
      key: apiKey,
      fields: 'nextPageToken,files(id,name,mimeType)',
      pageSize: '200',
      orderBy: 'name',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const resp = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, { cache: 'no-store' });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`Google Drive API error (${resp.status}): ${text.slice(0, 180) || resp.statusText}`);
    }
    const json = (await resp.json()) as { nextPageToken?: string; files?: DriveFileRecord[] };
    if (json.files) results.push(...json.files);
    pageToken = json.nextPageToken ?? '';
  } while (pageToken);

  return results;
}

function matchStageFolder(folderName: string, stages: StageDefinition[]): StageDefinition | undefined {
  const lower = folderName.toLowerCase();
  for (let i = 0; i < stages.length; i++) {
    const st = stages[i];
    const numPrefix = String(i + 1).padStart(2, '0');
    if (
      lower === st.id.toLowerCase() ||
      lower === st.shortName.toLowerCase() ||
      lower === `${numPrefix}_${st.shortName.toLowerCase()}` ||
      lower.includes(st.id.toLowerCase()) ||
      lower.includes(st.shortName.toLowerCase())
    ) {
      return st;
    }
  }
  return undefined;
}

function matchSqId(folderName: string, validSqIds: Set<string>): string | null {
  const m = folderName.match(/sq0*(\d+)/i);
  if (!m) return null;
  const normalized = `SQ${String(Number(m[1])).padStart(2, '0')}`;
  return validSqIds.has(normalized) ? normalized : null;
}

function matchShotCode(fileName: string): string | null {
  const m = fileName.match(/sh0*(\d+)/i);
  if (!m) return null;
  return `SH${String(Number(m[1])).padStart(2, '0')}`;
}

function isVideoRecord(rec: DriveFileRecord): boolean {
  return (
    rec.mimeType.startsWith('video/') ||
    /\.(mp4|webm|mov|m4v|mkv)$/i.test(rec.name)
  );
}

function isImageRecord(rec: DriveFileRecord): boolean {
  return (
    rec.mimeType.startsWith('image/') ||
    /\.(webp|png|jpe?g)$/i.test(rec.name)
  );
}

export async function scanDriveTree(opts: {
  rootFolderId: string;
  apiKey?: string;
  stages: StageDefinition[];
  sequences: SequenceDefinition[];
}): Promise<DriveScanResult> {
  const apiKey = opts.apiKey?.trim();
  if (!apiKey) throw new Error('A Google Drive API key is required to scan shared review folders. You can link individual videos without a key.');

  const validSqIds = new Set(opts.sequences.map((s) => s.id));
  const shotsByKey = new Map<string, Set<string>>();
  for (const seq of opts.sequences) {
    shotsByKey.set(seq.id, new Set(seq.shots.map((sh) => sh.id)));
  }

  const res: DriveScanResult = {
    stageFolders: {},
    stageReels: {},
    sequenceReels: {},
    shotVideos: {},
    shotThumbs: {},
    counts: { stageReels: 0, sqReels: 0, shotVideos: 0, shotThumbs: 0 },
  };

  const rootItems = await listDriveChildren(opts.rootFolderId, apiKey);
  for (const item of rootItems) {
    if (item.mimeType !== 'application/vnd.google-apps.folder') continue;
    const matchedStage = matchStageFolder(item.name, opts.stages);
    if (!matchedStage) continue;

    const sid = matchedStage.id;
    res.stageFolders[sid] = item.id;

    const stageChildren = await listDriveChildren(item.id, apiKey);
    for (const child of stageChildren) {
      if (child.mimeType === 'application/vnd.google-apps.folder') {
        const sqId = matchSqId(child.name, validSqIds);
        if (!sqId) continue;

        const sqFiles = await listDriveChildren(child.id, apiKey);
        for (const f of sqFiles) {
          if (f.mimeType === 'application/vnd.google-apps.folder') continue;
          const shCode = matchShotCode(f.name);
          if (isVideoRecord(f)) {
            if (shCode) {
              const shotKey = `${sqId}-${shCode}`;
              if (shotsByKey.get(sqId)?.has(shotKey)) {
                if (!res.shotVideos[sid]) res.shotVideos[sid] = {};
                res.shotVideos[sid][shotKey] = {
                  fileId: f.id,
                  name: f.name,
                  mimeType: f.mimeType,
                  updatedAt: new Date().toISOString(),
                };
                res.counts.shotVideos++;
              }
            } else if (/reel|full|master|all|^sq\d+/i.test(f.name)) {
              if (!res.sequenceReels[sid]) res.sequenceReels[sid] = {};
              res.sequenceReels[sid][sqId] = {
                fileId: f.id,
                name: f.name,
                mimeType: f.mimeType,
                updatedAt: new Date().toISOString(),
              };
              res.counts.sqReels++;
            }
          } else if (isImageRecord(f) && shCode) {
            const shotKey = `${sqId}-${shCode}`;
            if (shotsByKey.get(sqId)?.has(shotKey)) {
              if (!res.shotThumbs[sid]) res.shotThumbs[sid] = {};
              res.shotThumbs[sid][shotKey] = f.id;
              res.counts.shotThumbs++;
            }
          }
        }
      } else if (isVideoRecord(child)) {
        const sqId = matchSqId(child.name, validSqIds);
        const shCode = matchShotCode(child.name);
        if (sqId && shCode) {
          const shotKey = `${sqId}-${shCode}`;
          if (shotsByKey.get(sqId)?.has(shotKey)) {
            if (!res.shotVideos[sid]) res.shotVideos[sid] = {};
            res.shotVideos[sid][shotKey] = {
              fileId: child.id,
              name: child.name,
              mimeType: child.mimeType,
              updatedAt: new Date().toISOString(),
            };
            res.counts.shotVideos++;
          }
        } else if (sqId) {
          if (!res.sequenceReels[sid]) res.sequenceReels[sid] = {};
          res.sequenceReels[sid][sqId] = {
            fileId: child.id,
            name: child.name,
            mimeType: child.mimeType,
            updatedAt: new Date().toISOString(),
          };
          res.counts.sqReels++;
        } else {
          res.stageReels[sid] = {
            fileId: child.id,
            name: child.name,
            mimeType: child.mimeType,
            updatedAt: new Date().toISOString(),
          };
          res.counts.stageReels++;
        }
      }
    }
  }

  return res;
}
