import type { DriveVideoRef, SequenceDefinition, StageDefinition } from '../types';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const DRIVE_TOKEN_KEY = 'twinkle_drive_oauth_v1';

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleOAuth2Global {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (response: { access_token?: string; expires_in?: number; error?: string; error_description?: string }) => void;
      }) => GoogleTokenClient;
    };
  };
}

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

let gisLoadPromise: Promise<void> | null = null;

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

export function getCachedAdminToken(): string | null {
  try {
    const raw = sessionStorage.getItem(DRIVE_TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: string; expiresAt?: number };
    if (parsed.token && parsed.expiresAt && Date.now() < parsed.expiresAt - 60_000) {
      return parsed.token;
    }
    sessionStorage.removeItem(DRIVE_TOKEN_KEY);
  } catch {
    sessionStorage.removeItem(DRIVE_TOKEN_KEY);
  }
  return null;
}

export function clearAdminToken(): void {
  sessionStorage.removeItem(DRIVE_TOKEN_KEY);
}

function loadGisScript(): Promise<void> {
  if (typeof window !== 'undefined' && (window as unknown as { google?: GoogleOAuth2Global }).google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;
  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Failed to load Google Sign-In script. Check network or content blockers.'));
    };
    document.head.appendChild(script);
  });
  return gisLoadPromise;
}

export async function connectDriveAdmin(clientId: string): Promise<string> {
  const cleanClientId = clientId.trim();
  if (!cleanClientId) {
    throw new Error('Enter a Google OAuth Client ID first in Sync & Drive Settings.');
  }
  await loadGisScript();
  const oauth2 = (window as unknown as { google?: GoogleOAuth2Global }).google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services failed to initialize.');
  }
  return new Promise((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: cleanClientId,
      scope: 'https://www.googleapis.com/auth/drive',
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Google Drive authorization was cancelled.'));
          return;
        }
        const expiresInMs = (resp.expires_in ?? 3500) * 1000;
        sessionStorage.setItem(
          DRIVE_TOKEN_KEY,
          JSON.stringify({ token: resp.access_token, expiresAt: Date.now() + expiresInMs }),
        );
        resolve(resp.access_token);
      },
    });
    tokenClient.requestAccessToken({ prompt: 'consent' });
  });
}

async function listDriveChildren(
  parentId: string,
  auth: { token?: string; apiKey?: string },
  extraQuery?: string,
): Promise<DriveFileRecord[]> {
  const results: DriveFileRecord[] = [];
  let pageToken = '';
  const qParts = [`'${parentId}' in parents`, 'trashed = false'];
  if (extraQuery) qParts.push(extraQuery);
  const q = encodeURIComponent(qParts.join(' and '));

  do {
    const params = new URLSearchParams({
      q,
      fields: 'nextPageToken,files(id,name,mimeType)',
      pageSize: '200',
      orderBy: 'name',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (!auth.token && auth.apiKey) params.set('key', auth.apiKey);
    if (pageToken) params.set('pageToken', pageToken);

    const headers: Record<string, string> = {};
    if (auth.token) headers.Authorization = `Bearer ${auth.token}`;

    const resp = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, { headers, cache: 'no-store' });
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

async function createDriveFolder(token: string, parentId: string, name: string): Promise<string> {
  const resp = await fetch(`${DRIVE_API_BASE}/files?fields=id&supportsAllDrives=true`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    }),
  });
  if (!resp.ok) {
    throw new Error(`Failed to create Drive folder "${name}" (HTTP ${resp.status}).`);
  }
  const data = (await resp.json()) as { id: string };
  return data.id;
}

async function ensureAnyoneReader(token: string, fileId: string): Promise<void> {
  // Best-effort share so visitors can read newly uploaded files even in restricted folders
  await fetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}/permissions?supportsAllDrives=true`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ role: 'reader', type: 'anyone' }),
  }).catch(() => undefined);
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

export async function ensureStageSqFolder(opts: {
  token: string;
  rootFolderId: string;
  stageIdx: number;
  stage: StageDefinition;
  sqFolderName?: string;
}): Promise<string> {
  const rootFolders = await listDriveChildren(
    opts.rootFolderId,
    { token: opts.token },
    "mimeType = 'application/vnd.google-apps.folder'",
  );
  let stageFolderId = rootFolders.find((f) => matchStageFolder(f.name, [opts.stage]))?.id;
  if (!stageFolderId) {
    const num = String(opts.stageIdx + 1).padStart(2, '0');
    stageFolderId = await createDriveFolder(opts.token, opts.rootFolderId, `${num}_${opts.stage.shortName}`);
    await ensureAnyoneReader(opts.token, stageFolderId);
  }
  if (!opts.sqFolderName) return stageFolderId;

  const sqFolders = await listDriveChildren(
    stageFolderId,
    { token: opts.token },
    "mimeType = 'application/vnd.google-apps.folder'",
  );
  const sqPrefix = opts.sqFolderName.split('_')[0];
  const valid = new Set([sqPrefix]);
  let sqFolderId =
    sqFolders.find((f) => f.name.toLowerCase() === opts.sqFolderName!.toLowerCase())?.id ??
    sqFolders.find((f) => matchSqId(f.name, valid) === sqPrefix)?.id;

  if (!sqFolderId) {
    sqFolderId = await createDriveFolder(opts.token, stageFolderId, sqPrefix);
    await ensureAnyoneReader(opts.token, sqFolderId);
  }
  return sqFolderId;
}

export async function uploadFileToDrive(opts: {
  token: string;
  parentFolderId: string;
  file: File;
  targetName: string;
  onProgress?: (pct: number) => void;
}): Promise<DriveVideoRef> {
  const safeName = opts.targetName.replaceAll("'", "\\'");
  const existing = await listDriveChildren(opts.parentFolderId, { token: opts.token }, `name = '${safeName}'`);
  const existingFile = existing.find((f) => f.mimeType !== 'application/vnd.google-apps.folder');
  const mimeType = opts.file.type || (opts.targetName.endsWith('.webp') ? 'image/webp' : 'video/mp4');

  const initUrl = existingFile
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existingFile.id)}?uploadType=resumable&supportsAllDrives=true`
    : `${DRIVE_UPLOAD_BASE}/files?uploadType=resumable&supportsAllDrives=true`;

  const initResp = await fetch(initUrl, {
    method: existingFile ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${opts.token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': mimeType,
      'X-Upload-Content-Length': String(opts.file.size),
    },
    body: JSON.stringify(
      existingFile ? { name: opts.targetName } : { name: opts.targetName, parents: [opts.parentFolderId] },
    ),
  });

  if (!initResp.ok) {
    const errText = await initResp.text().catch(() => '');
    throw new Error(`Could not start Drive upload (HTTP ${initResp.status}): ${errText.slice(0, 160)}`);
  }

  const uploadUrl = initResp.headers.get('Location');
  if (!uploadUrl) {
    throw new Error('Google Drive did not return a resumable upload session URL.');
  }

  const uploaded = await new Promise<DriveFileRecord>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', mimeType);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && opts.onProgress) {
        opts.onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText) as DriveFileRecord);
        } catch {
          reject(new Error('Invalid response payload from Google Drive after upload.'));
        }
      } else {
        reject(new Error(`Drive upload failed with HTTP ${xhr.status}.`));
      }
    };
    xhr.onerror = () => reject(new Error('Network error while uploading to Google Drive.'));
    xhr.send(opts.file);
  });

  await ensureAnyoneReader(opts.token, uploaded.id);

  return {
    fileId: uploaded.id,
    name: uploaded.name || opts.targetName,
    mimeType: uploaded.mimeType || mimeType,
    updatedAt: new Date().toISOString(),
  };
}

export async function scanDriveTree(opts: {
  rootFolderId: string;
  apiKey?: string;
  token?: string;
  stages: StageDefinition[];
  sequences: SequenceDefinition[];
}): Promise<DriveScanResult> {
  const auth = { token: opts.token, apiKey: opts.apiKey };
  if (!auth.token && !auth.apiKey) {
    throw new Error('Provide either a Public API Key or sign in with Google (Admin) before scanning.');
  }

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

  const rootItems = await listDriveChildren(opts.rootFolderId, auth);
  for (const item of rootItems) {
    if (item.mimeType !== 'application/vnd.google-apps.folder') continue;
    const matchedStage = matchStageFolder(item.name, opts.stages);
    if (!matchedStage) continue;

    const sid = matchedStage.id;
    res.stageFolders[sid] = item.id;

    const stageChildren = await listDriveChildren(item.id, auth);
    for (const child of stageChildren) {
      if (child.mimeType === 'application/vnd.google-apps.folder') {
        const sqId = matchSqId(child.name, validSqIds);
        if (!sqId) continue;

        const sqFiles = await listDriveChildren(child.id, auth);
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
