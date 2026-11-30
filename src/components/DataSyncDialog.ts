import {
  clearAdminToken,
  connectDriveAdmin,
  extractDriveId,
  getCachedAdminToken,
  scanDriveTree,
} from '../services/googleDrive';
import { store } from '../state/store';
import { escapeHtml, wireModalDialog } from '../utils/dialogHelpers';

const GH_TOKEN_STORAGE_KEY = 'twinkle_tracker_gh_token_v1';
const DEFAULT_OWNER = 'madan6557';
const DEFAULT_REPO = 'project-tracker';
const DEFAULT_BRANCH = 'main';
const DEFAULT_FILE_PATH = 'public/data/progress.json';

export class DataSyncDialog {
  private dialog: HTMLDialogElement;
  private content: HTMLElement;
  private statusMsg = '';

  constructor(dialog: HTMLDialogElement, content: HTMLElement) {
    this.dialog = dialog;
    this.content = content;
    wireModalDialog(this.dialog);

    this.dialog.addEventListener('beforetoggle', () => {
      if (this.dialog.open) this.render();
    });
  }

  open(): void {
    this.statusMsg = '';
    this.render();
    if (!this.dialog.open) this.dialog.showModal();
  }

  render(): void {
    const hasDraft = store.getHasDraft();
    const savedGhToken = localStorage.getItem(GH_TOKEN_STORAGE_KEY) ?? '';
    const driveCfg = store.getDriveConfig();
    const driveToken = getCachedAdminToken();

    this.content.innerHTML = `
      <header class="dialog-header">
        <div>
          <h1 class="dialog-title" id="sync-dialog-title">Admin Sync, Google Drive &amp; Publishing</h1>
          <p class="dialog-subtitle">Single source of truth: public/data/progress.json · GitHub Pages Auto-Deploy</p>
        </div>
        <button type="button" class="btn" id="sync-close-btn" autofocus>Close</button>
      </header>

      ${this.statusMsg ? `<div class="feedback-banner" role="status">${escapeHtml(this.statusMsg)}</div>` : ''}

      <div class="sync-card">
        <h3>1. Google Drive Media Storage &amp; Auto-Scan</h3>
        <p>
          Visitors stream videos &amp; thumbnails read-only from your shared Google Drive folder (organized by Stage &amp; Sequence, e.g. <code>01_Blocking/SQ01/SH01.mp4</code>). Admin signs in with Google OAuth to upload files directly or scan updates into <code>progress.json</code>.
        </p>

        <label class="form-field">
          <span>Root Google Drive Folder URL or ID (shared as "Anyone with the link → Viewer")</span>
          <input type="text" id="drive-root-input" value="${escapeHtml(driveCfg.rootFolderId ?? '')}" placeholder="https://drive.google.com/drive/folders/... or Folder ID" />
        </label>

        <label class="form-field">
          <span>Google Drive Public Read-Only API Key (enables HTML5 timeline scrubbing + 60 fps frame stepping for visitors)</span>
          <input type="text" id="drive-apikey-input" value="${escapeHtml(driveCfg.apiKey ?? '')}" placeholder="AIza... (restrict by HTTP referrer in Google Cloud)" />
        </label>

        <label class="form-field">
          <span>Google OAuth 2.0 Web Client ID (Admin Read/Write only — used to upload &amp; manage folders)</span>
          <input type="text" id="drive-clientid-input" value="${escapeHtml(driveCfg.oauthClientId ?? '')}" placeholder="123456-abc.apps.googleusercontent.com" />
        </label>

        <div class="dialog-actions" style="justify-content:flex-start;">
          <button type="button" class="btn btn-primary" id="btn-save-drive-cfg">Save Drive Settings</button>
          <button type="button" class="btn btn-toggle" id="btn-drive-oauth">
            ${driveToken ? '✓ Google Drive Connected (Reconnect)' : '🔑 Sign in with Google (Admin)'}
          </button>
          ${driveToken ? `<button type="button" class="btn" id="btn-drive-signout">Sign Out Drive</button>` : ''}
          <button type="button" class="btn" id="btn-drive-scan">🔍 Auto-Scan Drive Folders</button>
        </div>

        <details class="setup-guide-details">
          <summary>Quick Setup Guide: Google Drive Folder Layout &amp; Cloud Credentials (2 min)</summary>
          <ol class="setup-guide-list">
            <li>Create one root folder in Google Drive (e.g. <code>TWINkle_Tracker_Media</code>), click <strong>Share → Anyone with the link → Viewer</strong>, and paste its link/ID above.</li>
            <li>Inside it, organize by stage &amp; sequence (or let the Admin upload button auto-create them): <code>01_Blocking/SQ01/SH01.mp4</code>, optional sequence reel <code>SQ01_Reel.mp4</code>, and optional stage reel <code>Blocking_Reel.mp4</code> directly in the stage folder.</li>
            <li>For YouTube-style custom scrubbing &amp; frame stepping: enable <strong>Google Drive API</strong> in Google Cloud Console, create an <strong>API Key</strong> restricted to <em>Google Drive API</em> + referrers <code>twinkle.morneven.com/*</code> and <code>madan6557.github.io/*</code>. (Even before setting an API Key, videos still play via Drive’s built-in preview embed!)</li>
            <li>For direct browser uploads: create an <strong>OAuth 2.0 Client ID (Web application)</strong> with Authorized JavaScript Origins <code>http://twinkle.morneven.com</code> and <code>https://twinkle.morneven.com</code>.</li>
          </ol>
        </details>
      </div>

      <div class="sync-card">
        <h3>2. Edit Draft &amp; JSON Backup</h3>
        <p>
          Edits made in Admin Mode (statuses, notes, Drive video links, Drive settings) auto-save to this browser’s <code>localStorage</code> until published or exported.
        </p>
        <div class="dialog-actions" style="justify-content:flex-start;">
          <button type="button" class="btn btn-primary" id="btn-download-json">⬇ Download progress.json</button>
          <button type="button" class="btn" id="btn-copy-json">⧉ Copy JSON</button>
          <label class="btn" style="cursor:pointer;">
            ⬆ Import JSON
            <input type="file" id="input-import-json" accept="application/json,.json" hidden />
          </label>
          ${hasDraft ? `<button type="button" class="btn btn-danger" id="btn-reset-draft">↺ Discard Local Draft</button>` : ''}
        </div>
      </div>

      <div class="sync-card">
        <h3>3. Auto-Sync Local Blender Workspace</h3>
        <p>Run this locally to scan <code>TWINkle_Shot_Plan_v004.docx</code> and active <code>.blend</code> versions without overwriting manual statuses or Drive links:</p>
        <code class="code-block">python "d:\\MiKy LiRa\\Project\\Morneven Project\\Blender Project\\Twinkle\\07_Tools\\Scripts\\sync_twinkle_tracker.py"</code>
      </div>

      <div class="sync-card">
        <h3>4. Direct Publish to GitHub Pages (No Server Required)</h3>
        <p>
          Push updates directly from any browser using a GitHub Fine-Grained Personal Access Token (permission: <em>Contents: Read &amp; Write</em> on <code>${DEFAULT_OWNER}/${DEFAULT_REPO}</code>). Stored only in your local browser.
        </p>
        <label class="form-field">
          <span>GitHub Fine-Grained PAT</span>
          <input type="password" id="gh-pat-input" value="${escapeHtml(savedGhToken)}" placeholder="github_pat_..." autocomplete="off" />
        </label>
        <div class="dialog-actions" style="justify-content:flex-start;">
          <button type="button" class="btn btn-primary" id="btn-gh-publish">☁ Publish to ${DEFAULT_OWNER}/${DEFAULT_REPO}</button>
          ${savedGhToken ? `<button type="button" class="btn" id="btn-gh-clear-token">Clear Saved Token</button>` : ''}
        </div>
      </div>
    `;

    this.content.querySelector('#sync-close-btn')?.addEventListener('click', () => this.dialog.close());

    const readDriveInputs = () => ({
      rootFolderId: extractDriveId((this.content.querySelector('#drive-root-input') as HTMLInputElement).value),
      apiKey: (this.content.querySelector('#drive-apikey-input') as HTMLInputElement).value.trim(),
      oauthClientId: (this.content.querySelector('#drive-clientid-input') as HTMLInputElement).value.trim(),
    });

    this.content.querySelector('#btn-save-drive-cfg')?.addEventListener('click', () => {
      const patch = readDriveInputs();
      store.updateDriveConfig(patch);
      this.statusMsg = 'Google Drive settings saved to local draft. Click Publish to make them live for visitors.';
      this.render();
    });

    this.content.querySelector('#btn-drive-oauth')?.addEventListener('click', async () => {
      const patch = readDriveInputs();
      store.updateDriveConfig(patch);
      try {
        await connectDriveAdmin(patch.oauthClientId);
        this.statusMsg = 'Signed in to Google Drive (Admin Read/Write active for this session).';
      } catch (err) {
        this.statusMsg = err instanceof Error ? err.message : 'Google Drive sign-in failed.';
      }
      this.render();
    });

    this.content.querySelector('#btn-drive-signout')?.addEventListener('click', () => {
      clearAdminToken();
      this.statusMsg = 'Signed out of Google Drive Admin session.';
      this.render();
    });

    this.content.querySelector('#btn-drive-scan')?.addEventListener('click', async () => {
      const doc = store.getDoc();
      if (!doc) return;
      const patch = readDriveInputs();
      store.updateDriveConfig(patch);
      if (!patch.rootFolderId) {
        this.statusMsg = 'Enter a valid Root Google Drive Folder URL or ID first.';
        this.render();
        return;
      }
      this.statusMsg = 'Scanning Google Drive Stage & Sequence folders...';
      this.render();
      try {
        const res = await scanDriveTree({
          rootFolderId: patch.rootFolderId,
          apiKey: patch.apiKey || undefined,
          token: getCachedAdminToken() || undefined,
          stages: doc.stages,
          sequences: doc.sequences,
        });
        store.applyDriveScan(res);
        this.statusMsg = `Scan complete: ${res.counts.stageReels} stage reel(s), ${res.counts.sqReels} sequence reel(s), ${res.counts.shotVideos} shot clip(s), and ${res.counts.shotThumbs} thumbnail(s) linked to draft.`;
      } catch (err) {
        this.statusMsg = err instanceof Error ? err.message : 'Failed to scan Google Drive folders.';
      }
      this.render();
    });

    this.content.querySelector('#btn-download-json')?.addEventListener('click', () => {
      const blob = new Blob([store.exportJsonString()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'progress.json';
      a.click();
      URL.revokeObjectURL(url);
      this.statusMsg = 'Downloaded progress.json.';
      this.render();
    });

    this.content.querySelector('#btn-copy-json')?.addEventListener('click', async () => {
      await navigator.clipboard.writeText(store.exportJsonString());
      this.statusMsg = 'Copied progress.json to clipboard.';
      this.render();
    });

    this.content.querySelector<HTMLInputElement>('#input-import-json')?.addEventListener('change', async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        store.importJsonString(text);
        this.statusMsg = `Imported ${file.name} into active local draft.`;
      } catch (err) {
        this.statusMsg = err instanceof Error ? err.message : 'Failed to parse JSON file.';
      }
      this.render();
    });

    this.content.querySelector('#btn-reset-draft')?.addEventListener('click', () => {
      store.resetDraft();
      this.statusMsg = 'Local draft discarded. Reverted to published progress.json.';
      this.render();
    });

    this.content.querySelector('#btn-gh-clear-token')?.addEventListener('click', () => {
      localStorage.removeItem(GH_TOKEN_STORAGE_KEY);
      this.statusMsg = 'Removed saved GitHub token from this browser.';
      this.render();
    });

    this.content.querySelector('#btn-gh-publish')?.addEventListener('click', async () => {
      const tokenInput = this.content.querySelector<HTMLInputElement>('#gh-pat-input');
      const token = tokenInput?.value.trim() ?? '';
      if (!token) {
        this.statusMsg = 'Enter your GitHub Personal Access Token first.';
        this.render();
        return;
      }

      localStorage.setItem(GH_TOKEN_STORAGE_KEY, token);
      this.statusMsg = 'Publishing updated progress.json to GitHub...';
      this.render();

      try {
        const apiUrl = `https://api.github.com/repos/${DEFAULT_OWNER}/${DEFAULT_REPO}/contents/${DEFAULT_FILE_PATH}`;
        const jsonBytes = new TextEncoder().encode(store.exportJsonString());
        let binary = '';
        for (const byte of jsonBytes) binary += String.fromCharCode(byte);
        const contentBase64 = btoa(binary);

        const pushWithFreshSha = async (): Promise<Response> => {
          const metaResp = await fetch(`${apiUrl}?ref=${DEFAULT_BRANCH}&_t=${Date.now()}`, {
            cache: 'no-store',
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/vnd.github+json',
            },
          });
          if (!metaResp.ok) {
            throw new Error(`Could not fetch current file SHA from GitHub (HTTP ${metaResp.status}). Check token permissions.`);
          }
          const metaJson = (await metaResp.json()) as { sha: string };

          return fetch(apiUrl, {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/vnd.github+json',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: `chore: update TWINkle progress.json (${new Date().toISOString().slice(0, 16)}Z)`,
              content: contentBase64,
              sha: metaJson.sha,
              branch: DEFAULT_BRANCH,
            }),
          });
        };

        let putResp = await pushWithFreshSha();
        if (putResp.status === 409) {
          putResp = await pushWithFreshSha();
        }
        if (!putResp.ok) {
          throw new Error(`GitHub commit failed (HTTP ${putResp.status}).`);
        }

        this.statusMsg = 'Published to GitHub! GitHub Actions will rebuild the live site within ~30 seconds.';
      } catch (err) {
        this.statusMsg = err instanceof Error ? err.message : 'An unexpected error occurred while publishing.';
      }
      this.render();
    });
  }
}
