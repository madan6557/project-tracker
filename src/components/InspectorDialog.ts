import {
  connectDriveAdmin,
  ensureStageSqFolder,
  extractDriveId,
  getCachedAdminToken,
  uploadFileToDrive,
} from '../services/googleDrive';
import { STATUS_GLYPHS, STATUS_LABELS, STATUS_ORDER, store } from '../state/store';
import type { ProgressStatus, SequenceDefinition, ShotDefinition } from '../types';
import { escapeHtml, wireModalDialog } from '../utils/dialogHelpers';
import type { CinemaDialog } from './CinemaDialog';
import { VideoPlayer } from './VideoPlayer';

type ShotMediaTab = 'video' | 'stage_still' | 'animatic_still';

export class InspectorDialog {
  private dialog: HTMLDialogElement;
  private content: HTMLElement;
  private cinema: CinemaDialog;
  private activePlayer: VideoPlayer | null = null;
  private shotMediaTab: ShotMediaTab = 'stage_still';
  private uploadStatusMsg = '';

  constructor(dialog: HTMLDialogElement, content: HTMLElement, cinema: CinemaDialog) {
    this.dialog = dialog;
    this.content = content;
    this.cinema = cinema;
    wireModalDialog(this.dialog);

    this.dialog.addEventListener('close', () => {
      this.cleanupPlayer();
      this.content.innerHTML = '';
    });
  }

  private cleanupPlayer(): void {
    if (this.activePlayer) {
      this.activePlayer.destroy();
      this.activePlayer = null;
    }
  }

  private async resolveUploadToken(): Promise<{ token: string; rootFolderId: string }> {
    const cfg = store.getDriveConfig();
    const rootFolderId = extractDriveId(cfg.rootFolderId ?? '');
    if (!rootFolderId) {
      throw new Error('Set your Google Drive Root Folder ID in Sync & Drive Settings first.');
    }
    let token = getCachedAdminToken();
    if (!token) {
      if (!cfg.oauthClientId?.trim()) {
        throw new Error('Set your Google OAuth Client ID in Sync & Drive Settings to upload from the browser.');
      }
      token = await connectDriveAdmin(cfg.oauthClientId);
    }
    return { token, rootFolderId };
  }

  openStage(stageId: string): void {
    this.uploadStatusMsg = '';
    this.renderStageModal(stageId);
    if (!this.dialog.open) this.dialog.showModal();
  }

  openSequence(seq: SequenceDefinition): void {
    this.uploadStatusMsg = '';
    this.renderSequenceModal(seq);
    if (!this.dialog.open) this.dialog.showModal();
  }

  openShot(sqId: string, shot: ShotDefinition): void {
    this.uploadStatusMsg = '';
    const stageId = store.getActiveStageId();
    const hasVideo = store.hasShotVideo(stageId, shot.id);
    this.shotMediaTab = hasVideo ? 'video' : 'stage_still';
    this.renderShotModal(sqId, shot);
    if (!this.dialog.open) this.dialog.showModal();
  }

  private renderStageModal(stageId: string): void {
    this.cleanupPlayer();
    const doc = store.getDoc();
    if (!doc) return;
    if (store.getActiveStageId() !== stageId) {
      store.setActiveStage(stageId);
    }

    const stageIdx = Math.max(
      0,
      doc.stages.findIndex((s) => s.id === stageId),
    );
    const activeStage = doc.stages[stageIdx];
    const stats = store.getStageStats(activeStage.id);
    const stageMedia = store.getStageMedia(activeStage.id);
    const bundle = store.resolveStagePlayback(activeStage.id);
    const hasPlayable = Boolean(bundle.reel || bundle.playlist.length > 0);
    const editMode = store.isEditMode();

    const deliverablesHtml = (activeStage.deliverables ?? [])
      .map((item) => `<span class="deliverable-chip">${escapeHtml(item)}</span>`)
      .join('');

    const seqCardsHtml = doc.sequences
      .map((seq) => {
        const sqStats = store.getSequenceStats(activeStage.id, seq);
        const hasVid = store.hasSequenceVideo(activeStage.id, seq);
        return `
          <button type="button" class="stage-sq-card status-${sqStats.derivedStatus}" data-open-seq="${escapeHtml(seq.id)}">
            <div class="stage-sq-top">
              <strong>${STATUS_GLYPHS[sqStats.derivedStatus]} ${escapeHtml(seq.id)}</strong>
              <span class="version-pill">${sqStats.done}/${sqStats.total}${hasVid ? ' · ▶' : ''}</span>
            </div>
            <div class="stage-sq-title">${escapeHtml(seq.title)}</div>
            <div class="stage-sq-meta">${escapeHtml(seq.timeRange)} · ${seq.durationSec.toFixed(1)}s</div>
          </button>
        `;
      })
      .join('');

    const adminUnlocked = store.isAdminUnlocked();

    this.content.innerHTML = `
      <header class="dialog-header">
        <div>
          <h1 class="dialog-title" id="inspector-title">Stage ${String(stageIdx + 1).padStart(2, '0')} · ${escapeHtml(activeStage.name)}</h1>
          <p class="dialog-subtitle">${doc.meta.totalSequences} Sequences · ${doc.meta.totalShots} Shots · ${doc.meta.totalDurationSec.toFixed(1)}s runtime</p>
        </div>
        <button type="button" class="btn" id="inspector-close-top" autofocus>Close</button>
      </header>

      ${this.uploadStatusMsg ? `<div class="feedback-banner" role="status">${escapeHtml(this.uploadStatusMsg)}</div>` : ''}

      ${
        hasPlayable
          ? `<div id="stage-video-host"></div>`
          : `<div class="empty-media-card">
               <strong>No Drive video linked for ${escapeHtml(activeStage.shortName)} yet</strong>
               <p>Once a stage reel or sequence/shot clips are uploaded to this stage's Google Drive folder, you can stream the entire stage right here.</p>
             </div>`
      }

      <div class="sync-card">
        <h3>Pipeline Goal &amp; Stage Deliverables</h3>
        <p>${escapeHtml(activeStage.description)}</p>
        ${deliverablesHtml ? `<div class="deliverables-row">${deliverablesHtml}</div>` : ''}
        ${stageMedia.note ? `<p class="stage-note-line"><strong>Lead Note:</strong> ${escapeHtml(stageMedia.note)}</p>` : ''}
      </div>

      <div class="spec-grid">
        <div class="spec-box">
          <span class="spec-label">Completed</span>
          <span class="spec-value status-done">★ ${stats.done} / ${stats.total}</span>
        </div>
        <div class="spec-box">
          <span class="spec-label">Finalizing</span>
          <span class="spec-value status-finalizing">✦ ${stats.finalizing}</span>
        </div>
        <div class="spec-box">
          <span class="spec-label">In Review</span>
          <span class="spec-value status-review">◆ ${stats.review}</span>
        </div>
        <div class="spec-box">
          <span class="spec-label">In Progress</span>
          <span class="spec-value status-in_progress">◐ ${stats.inProgress}</span>
        </div>
        <div class="spec-box">
          <span class="spec-label">Uncharted</span>
          <span class="spec-value">○ ${stats.todo}</span>
        </div>
      </div>

      ${
        editMode
          ? `<div class="editor-panel">
               <div style="font-size:0.84rem; font-weight:600; color:var(--sola-topaz);">
                 Admin: Stage Reel &amp; Media (${escapeHtml(activeStage.shortName)})
               </div>
               <div class="upload-row">
                 <label class="btn btn-primary" style="cursor:pointer;">
                   ⬆ Upload Stage Reel Video to Drive
                   <input type="file" id="stage-video-file" accept="video/*,.mp4,.webm,.mov" hidden />
                 </label>
                 <span class="upload-progress-text" id="stage-upload-progress">Auto-places inside ${String(stageIdx + 1).padStart(2, '0')}_${escapeHtml(activeStage.shortName)}</span>
               </div>
               <label class="form-field">
                 <span>Or paste Stage Reel Google Drive URL / File ID</span>
                 <input type="text" id="stage-reel-id-input" value="${escapeHtml(stageMedia.reelVideo?.fileId ?? '')}" placeholder="https://drive.google.com/file/d/.../view or File ID" />
               </label>
               <label class="form-field">
                 <span>Stage Note (public)</span>
                 <textarea id="stage-note-input" rows="2" placeholder="Optional stage-level review focus for Blender reviewers...">${escapeHtml(stageMedia.note ?? '')}</textarea>
               </label>
               <div class="dialog-actions">
                 <button type="button" class="btn btn-primary" id="save-stage-media">Save Stage Media</button>
               </div>
             </div>`
          : adminUnlocked
            ? `<div class="sync-card">
                 <p>Enable <strong>Edit Mode</strong> to upload a Stage Reel video or attach a Google Drive link for this stage.</p>
                 <div><button type="button" class="btn btn-toggle" id="enable-edit-stage">✎ Enable Edit Mode</button></div>
               </div>`
            : ''
      }

      <div>
        <div style="font-size:0.8rem; font-weight:600; margin-bottom:6px; color:var(--text-secondary);">
          Sequences in ${escapeHtml(activeStage.shortName)} (click any sequence to watch or inspect shots)
        </div>
        <div class="stage-sq-grid">${seqCardsHtml}</div>
      </div>
    `;

    const videoHost = this.content.querySelector<HTMLElement>('#stage-video-host');
    if (videoHost && hasPlayable) {
      this.activePlayer = new VideoPlayer(videoHost, {
        bundle,
        fps: doc.meta.fps,
        onExpandCinema: (state) => {
          this.cinema.openVideo(bundle, state);
        },
      });
    }

    this.content.querySelector('#inspector-close-top')?.addEventListener('click', () => this.dialog.close());
    this.content.querySelector('#enable-edit-stage')?.addEventListener('click', () => {
      if (!store.isEditMode()) store.toggleEditMode();
      this.renderStageModal(stageId);
    });

    this.content.querySelectorAll<HTMLButtonElement>('[data-open-seq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const seq = doc.sequences.find((s) => s.id === btn.dataset.openSeq);
        if (seq) {
          this.uploadStatusMsg = '';
          this.renderSequenceModal(seq);
        }
      });
    });

    if (editMode) {
      this.content.querySelector('#save-stage-media')?.addEventListener('click', () => {
        const rawLink = (this.content.querySelector('#stage-reel-id-input') as HTMLInputElement).value;
        const fileId = extractDriveId(rawLink);
        const note = (this.content.querySelector('#stage-note-input') as HTMLTextAreaElement).value.trim();
        store.updateStageMedia(activeStage.id, {
          reelVideo: fileId
            ? {
                fileId,
                name: stageMedia.reelVideo?.name || `${activeStage.shortName}_Reel`,
                updatedAt: new Date().toISOString(),
              }
            : undefined,
          note,
        });
        this.uploadStatusMsg = 'Saved stage media changes to local draft.';
        this.renderStageModal(stageId);
      });

      this.content.querySelector<HTMLInputElement>('#stage-video-file')?.addEventListener('change', async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;
        const progEl = this.content.querySelector<HTMLElement>('#stage-upload-progress');
        try {
          if (progEl) progEl.textContent = 'Connecting to Google Drive...';
          const { token, rootFolderId } = await this.resolveUploadToken();
          const folderId = await ensureStageSqFolder({
            token,
            rootFolderId,
            stageIdx,
            stage: activeStage,
          });
          const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.')) : '.mp4';
          const targetName = `${activeStage.shortName}_Reel${ext}`;
          const uploaded = await uploadFileToDrive({
            token,
            parentFolderId: folderId,
            file,
            targetName,
            onProgress: (pct) => {
              if (progEl) progEl.textContent = `Uploading ${targetName}: ${pct}%`;
            },
          });
          store.updateStageMedia(activeStage.id, { reelVideo: uploaded });
          this.uploadStatusMsg = `Uploaded ${targetName} to Google Drive and linked it to ${activeStage.shortName}. Remember to Sync & Publish when ready.`;
          this.renderStageModal(stageId);
        } catch (err) {
          this.uploadStatusMsg = err instanceof Error ? err.message : 'Google Drive upload failed.';
          this.renderStageModal(stageId);
        }
      });
    }
  }

  private renderSequenceModal(seq: SequenceDefinition): void {
    this.cleanupPlayer();
    const doc = store.getDoc();
    if (!doc) return;
    const stageIdx = Math.max(
      0,
      doc.stages.findIndex((s) => s.id === store.getActiveStageId()),
    );
    const activeStage = doc.stages[stageIdx] ?? doc.stages[0];
    const sqStats = store.getSequenceStats(activeStage.id, seq);
    const sqMedia = store.getSequenceMedia(activeStage.id, seq.id);
    const bundle = store.resolveSequencePlayback(activeStage.id, seq);
    const hasPlayable = Boolean(bundle.reel || bundle.playlist.length > 0);
    const adminUnlocked = store.isAdminUnlocked();
    const editMode = store.isEditMode();

    const shotThumbs = seq.shots
      .map((sh) => {
        const res = store.resolveShotThumbnail(activeStage.id, sh);
        if (!res) return '';
        const hasVid = store.hasShotVideo(activeStage.id, sh.id);
        return `
          <button type="button" class="sq-thumb-card" data-open-shot="${escapeHtml(sh.id)}">
            <div class="sq-thumb-img-wrap">
              <img src="${escapeHtml(res.url)}" alt="${escapeHtml(sh.code)}" loading="lazy" decoding="async" />
              ${hasVid ? `<span class="sq-thumb-play">▶</span>` : ''}
            </div>
            <span>${escapeHtml(sh.code)}</span>
          </button>
        `;
      })
      .join('');

    const shotRows = seq.shots
      .map((sh) => {
        const entry = store.getShotEntry(activeStage.id, sh.id);
        const hasVid = Boolean(entry.video?.fileId);
        return `
          <li>
            <button type="button" class="tree-shot-btn status-${entry.status}" data-open-shot="${escapeHtml(sh.id)}">
              <span class="status-glyph" aria-hidden="true">${STATUS_GLYPHS[entry.status]}</span>
              <span><strong>${escapeHtml(sh.code)}</strong>${hasVid ? ' ▶' : ''} · ${escapeHtml(sh.frames60fps)} (${sh.durationSec.toFixed(1)}s)</span>
              <span class="version-pill">${escapeHtml(entry.version || STATUS_LABELS[entry.status])}</span>
            </button>
          </li>
        `;
      })
      .join('');

    const bulkBtns = STATUS_ORDER.map(
      (st) => `
        <button type="button" class="status-pick-btn status-${st}" data-bulk-status="${st}">
          <span class="status-glyph" aria-hidden="true">${STATUS_GLYPHS[st]}</span> Set All → ${escapeHtml(STATUS_LABELS[st])}
        </button>
      `,
    ).join('');

    this.content.innerHTML = `
      <header class="dialog-header">
        <div>
          <h1 class="dialog-title" id="inspector-title">${escapeHtml(seq.id)} — ${escapeHtml(seq.title)}</h1>
          <p class="dialog-subtitle">${escapeHtml(seq.folderName)} · Stage: ${escapeHtml(activeStage.name)}</p>
        </div>
        <div class="dialog-header-actions">
          <button type="button" class="btn btn-chip" id="back-to-stage-btn">← ${escapeHtml(activeStage.shortName)}</button>
          <button type="button" class="btn" id="inspector-close-top" autofocus>Close</button>
        </div>
      </header>

      ${this.uploadStatusMsg ? `<div class="feedback-banner" role="status">${escapeHtml(this.uploadStatusMsg)}</div>` : ''}

      ${
        hasPlayable
          ? `<div id="sq-video-host"></div>`
          : `<div class="empty-media-card">
               <strong>No Drive video linked for ${escapeHtml(seq.id)} in ${escapeHtml(activeStage.shortName)} yet</strong>
               <p>Click any shot card below to inspect its storyboard frame and stage still, or upload a sequence reel / shot clip in Admin Mode.</p>
             </div>`
      }

      <div class="spec-grid">
        <div class="spec-box">
          <span class="spec-label">${escapeHtml(activeStage.shortName)} Progress</span>
          <span class="spec-value">${sqStats.done}/${sqStats.total} Shots (${sqStats.percent}%)</span>
        </div>
        <div class="spec-box">
          <span class="spec-label">Timecode Span</span>
          <span class="spec-value">${escapeHtml(seq.timeRange)}</span>
        </div>
        <div class="spec-box">
          <span class="spec-label">Frames (60 fps)</span>
          <span class="spec-value">${seq.totalFrames}f (${seq.durationSec.toFixed(1)}s)</span>
        </div>
      </div>

      ${
        shotThumbs
          ? `<div class="sq-thumb-strip scroller" aria-label="Shot thumbnails for ${escapeHtml(seq.id)}">${shotThumbs}</div>`
          : ''
      }

      ${
        editMode
          ? `<div class="editor-panel">
               <div style="font-size:0.84rem; font-weight:600; color:var(--sola-topaz);">
                 Admin: Sequence Reel &amp; Bulk Status — ${escapeHtml(seq.id)} (${escapeHtml(activeStage.shortName)})
               </div>
               <div class="upload-row">
                 <label class="btn btn-primary" style="cursor:pointer;">
                   ⬆ Upload ${escapeHtml(seq.id)} Reel to Drive
                   <input type="file" id="sq-video-file" accept="video/*,.mp4,.webm,.mov" hidden />
                 </label>
                 <span class="upload-progress-text" id="sq-upload-progress">Folder: ${escapeHtml(activeStage.shortName)}/${escapeHtml(seq.id)}</span>
               </div>
               <div class="inline-save-row">
                 <label class="form-field" style="flex:1;">
                   <span>Sequence Reel Google Drive URL / File ID</span>
                   <input type="text" id="sq-reel-id-input" value="${escapeHtml(sqMedia.reelVideo?.fileId ?? '')}" placeholder="https://drive.google.com/file/d/.../view or File ID" />
                 </label>
                 <button type="button" class="btn btn-primary" id="save-sq-media">Save Link</button>
               </div>
               <div class="status-picker" style="grid-template-columns:repeat(2,minmax(0,1fr));">${bulkBtns}</div>
             </div>`
          : adminUnlocked
            ? `<div class="sync-card">
                 <p>Enable <strong>Edit Mode</strong> to upload a Sequence Reel video or bulk-update all ${seq.shots.length} shots in ${escapeHtml(seq.id)}.</p>
                 <div><button type="button" class="btn btn-toggle" id="enable-edit-sq">✎ Enable Edit Mode</button></div>
               </div>`
            : ''
      }

      <div>
        <div style="font-size:0.8rem; font-weight:600; margin-bottom:6px; color:var(--text-secondary);">
          Shots in ${escapeHtml(seq.id)} (click any shot for frame specs &amp; clip)
        </div>
        <ul class="tree-shots-list" style="padding:0;">${shotRows}</ul>
      </div>
    `;

    const videoHost = this.content.querySelector<HTMLElement>('#sq-video-host');
    if (videoHost && hasPlayable) {
      this.activePlayer = new VideoPlayer(videoHost, {
        bundle,
        fps: doc.meta.fps,
        onExpandCinema: (state) => {
          this.cinema.openVideo(bundle, state);
        },
      });
    }

    this.content.querySelector('#inspector-close-top')?.addEventListener('click', () => this.dialog.close());
    this.content.querySelector('#back-to-stage-btn')?.addEventListener('click', () => {
      this.uploadStatusMsg = '';
      this.renderStageModal(activeStage.id);
    });
    this.content.querySelector('#enable-edit-sq')?.addEventListener('click', () => {
      if (!store.isEditMode()) store.toggleEditMode();
      this.renderSequenceModal(seq);
    });

    this.content.querySelectorAll<HTMLButtonElement>('[data-bulk-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const status = btn.dataset.bulkStatus as ProgressStatus;
        store.updateSequenceStatus(activeStage.id, seq, status);
        this.renderSequenceModal(seq);
      });
    });

    this.content.querySelectorAll<HTMLButtonElement>('[data-open-shot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const shot = seq.shots.find((s) => s.id === btn.dataset.openShot);
        if (shot) this.openShot(seq.id, shot);
      });
    });

    if (editMode) {
      this.content.querySelector('#save-sq-media')?.addEventListener('click', () => {
        const rawLink = (this.content.querySelector('#sq-reel-id-input') as HTMLInputElement).value;
        const fileId = extractDriveId(rawLink);
        store.updateSequenceMedia(activeStage.id, seq.id, {
          reelVideo: fileId
            ? {
                fileId,
                name: sqMedia.reelVideo?.name || `${seq.id}_Reel`,
                updatedAt: new Date().toISOString(),
              }
            : undefined,
        });
        this.uploadStatusMsg = `Updated ${seq.id} reel link in local draft.`;
        this.renderSequenceModal(seq);
      });

      this.content.querySelector<HTMLInputElement>('#sq-video-file')?.addEventListener('change', async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;
        const progEl = this.content.querySelector<HTMLElement>('#sq-upload-progress');
        try {
          if (progEl) progEl.textContent = 'Connecting to Google Drive...';
          const { token, rootFolderId } = await this.resolveUploadToken();
          const folderId = await ensureStageSqFolder({
            token,
            rootFolderId,
            stageIdx,
            stage: activeStage,
            sqFolderName: seq.folderName,
          });
          const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.')) : '.mp4';
          const targetName = `${seq.id}_Reel${ext}`;
          const uploaded = await uploadFileToDrive({
            token,
            parentFolderId: folderId,
            file,
            targetName,
            onProgress: (pct) => {
              if (progEl) progEl.textContent = `Uploading ${targetName}: ${pct}%`;
            },
          });
          store.updateSequenceMedia(activeStage.id, seq.id, { reelVideo: uploaded });
          this.uploadStatusMsg = `Uploaded ${targetName} to Google Drive and linked it to ${seq.id}.`;
          this.renderSequenceModal(seq);
        } catch (err) {
          this.uploadStatusMsg = err instanceof Error ? err.message : 'Google Drive upload failed.';
          this.renderSequenceModal(seq);
        }
      });
    }
  }

  private renderShotModal(sqId: string, shot: ShotDefinition): void {
    this.cleanupPlayer();
    const doc = store.getDoc();
    if (!doc) return;
    const stageIdx = Math.max(
      0,
      doc.stages.findIndex((s) => s.id === store.getActiveStageId()),
    );
    const activeStage = doc.stages[stageIdx] ?? doc.stages[0];
    const seq = doc.sequences.find((s) => s.id === sqId);
    const entry = store.getShotEntry(activeStage.id, shot.id);
    const adminUnlocked = store.isAdminUnlocked();
    const editMode = store.isEditMode();

    const shotVideo = store.resolveShotVideo(activeStage.id, sqId, shot);
    const resolvedThumb = store.resolveShotThumbnail(activeStage.id, shot);

    if (this.shotMediaTab === 'video' && !shotVideo) this.shotMediaTab = 'stage_still';
    if (this.shotMediaTab === 'animatic_still' && !shot.refThumbnail) this.shotMediaTab = 'stage_still';

    const seqShots = seq?.shots ?? [];
    const curShotIdx = seqShots.findIndex((s) => s.id === shot.id);
    const prevShot = curShotIdx > 0 ? seqShots[curShotIdx - 1] : null;
    const nextShot = curShotIdx >= 0 && curShotIdx < seqShots.length - 1 ? seqShots[curShotIdx + 1] : null;

    const mediaTabsHtml = `
      <div class="shot-media-tabs">
        ${shotVideo ? `<button type="button" class="btn btn-chip ${this.shotMediaTab === 'video' ? 'is-active' : ''}" data-media-tab="video">▶ Stage Video</button>` : ''}
        ${resolvedThumb ? `<button type="button" class="btn btn-chip ${this.shotMediaTab === 'stage_still' ? 'is-active' : ''}" data-media-tab="stage_still">🖼 ${escapeHtml(resolvedThumb.badge)}</button>` : ''}
        ${shot.refThumbnail && shot.refThumbnail !== resolvedThumb?.url ? `<button type="button" class="btn btn-chip ${this.shotMediaTab === 'animatic_still' ? 'is-active' : ''}" data-media-tab="animatic_still">🎞 Ref: Animatic</button>` : ''}
      </div>
    `;

    let mediaHtml = '';
    if (this.shotMediaTab === 'video' && shotVideo) {
      mediaHtml = `
        <div class="shot-media-block">
          ${mediaTabsHtml}
          <div id="shot-video-host"></div>
        </div>
      `;
    } else if (resolvedThumb || shot.refThumbnail) {
      const stillUrl =
        this.shotMediaTab === 'animatic_still' && shot.refThumbnail
          ? shot.refThumbnail
          : (resolvedThumb?.url ?? shot.refThumbnail ?? '');
      const stillBadge =
        this.shotMediaTab === 'animatic_still' ? 'Ref: Animatic' : (resolvedThumb?.badge ?? 'Ref: Animatic');
      mediaHtml = `
        <div class="shot-media-block">
          ${shotVideo || (resolvedThumb?.refUrl && resolvedThumb.refUrl !== resolvedThumb.url) ? mediaTabsHtml : ''}
          <figure class="inspector-thumb-wrap">
            <button type="button" class="inspector-thumb-media thumb-zoom-trigger" id="btn-zoom-shot-still" title="Click to enlarge image">
              <img
                src="${escapeHtml(stillUrl)}"
                alt="Preview ${escapeHtml(shot.fullCode)} (${escapeHtml(stillBadge)})"
                loading="lazy"
                decoding="async"
                class="inspector-thumb-img"
              />
            </button>
            <figcaption class="inspector-thumb-bar">
              <span class="thumb-badge ${this.shotMediaTab === 'stage_still' && resolvedThumb?.isFallback ? 'is-fallback' : ''}">${escapeHtml(stillBadge)}</span>
              <button type="button" class="btn thumb-compare-btn" id="btn-cinema-still">⛶ Expand Preview</button>
            </figcaption>
          </figure>
        </div>
      `;
    }

    const crossStageHtml = doc.stages
      .map((st) => {
        const stEntry = store.getShotEntry(st.id, shot.id);
        const stHasVid = Boolean(stEntry.video?.fileId);
        return `
          <button
            type="button"
            class="cross-stage-pill status-${stEntry.status} ${st.id === activeStage.id ? 'is-current' : ''}"
            data-jump-stage="${escapeHtml(st.id)}"
          >
            <span>${escapeHtml(st.shortName)}${stHasVid ? ' ▶' : ''}</span>
            <span class="status-glyph" title="${escapeHtml(STATUS_LABELS[stEntry.status])}">${STATUS_GLYPHS[stEntry.status]}</span>
          </button>
        `;
      })
      .join('');

    const statusBtns = STATUS_ORDER.map(
      (st) => `
        <button
          type="button"
          class="status-pick-btn status-${st} ${entry.status === st ? 'is-selected' : ''}"
          data-pick-status="${st}"
        >
          <span class="status-glyph" aria-hidden="true">${STATUS_GLYPHS[st]}</span> ${escapeHtml(STATUS_LABELS[st])}
        </button>
      `,
    ).join('');

    this.content.innerHTML = `
      <header class="dialog-header">
        <div>
          <h1 class="dialog-title" id="inspector-title">${escapeHtml(shot.fullCode)} · ${escapeHtml(seq?.title ?? '')}</h1>
          <p class="dialog-subtitle">Shot #${String(shot.no).padStart(2, '0')} · Stage: ${escapeHtml(activeStage.name)}</p>
        </div>
        <div class="dialog-header-actions">
          ${seq ? `<button type="button" class="btn btn-chip" id="back-to-seq-btn">← ${escapeHtml(seq.id)}</button>` : ''}
          ${prevShot ? `<button type="button" class="btn btn-chip" id="prev-shot-btn" title="${escapeHtml(prevShot.fullCode)}">◀</button>` : ''}
          ${nextShot ? `<button type="button" class="btn btn-chip" id="next-shot-btn" title="${escapeHtml(nextShot.fullCode)}">▶</button>` : ''}
          <button type="button" class="btn" id="inspector-close-top" autofocus>Close</button>
        </div>
      </header>

      ${this.uploadStatusMsg ? `<div class="feedback-banner" role="status">${escapeHtml(this.uploadStatusMsg)}</div>` : ''}

      ${mediaHtml}

      <div class="spec-grid">
        <div class="spec-box">
          <span class="spec-label">Status (${escapeHtml(activeStage.shortName)})</span>
          <span class="spec-value status-${entry.status}">${STATUS_GLYPHS[entry.status]} ${escapeHtml(STATUS_LABELS[entry.status])}</span>
        </div>
        <div class="spec-box">
          <span class="spec-label">Animatic (6 fps)</span>
          <span class="spec-value">${escapeHtml(shot.frames6fps)}</span>
        </div>
        <div class="spec-box">
          <span class="spec-label">Blender (60 fps)</span>
          <span class="spec-value">${escapeHtml(shot.frames60fps)}</span>
        </div>
        <div class="spec-box">
          <span class="spec-label">Timecode &amp; Duration</span>
          <span class="spec-value">${escapeHtml(shot.timeRange)} (${shot.durationSec.toFixed(1)}s)</span>
        </div>
      </div>

      ${
        shot.summary
          ? `<div class="sync-card">
               <h3>Shot Direction &amp; Action</h3>
               <p>${escapeHtml(shot.summary)}</p>
             </div>`
          : ''
      }

      <div>
        <div style="font-size:0.8rem; font-weight:600; margin-bottom:6px; color:var(--text-secondary);">
          Shot Progress Across All 8 Stages (click to switch stage)
        </div>
        <div class="cross-stage-grid">${crossStageHtml}</div>
      </div>

      ${
        editMode
          ? `<div class="editor-panel">
               <div style="font-size:0.84rem; font-weight:600; color:var(--sola-topaz);">Edit Shot (${escapeHtml(activeStage.shortName)})</div>
               <div class="status-picker">${statusBtns}</div>
               <label class="form-field">
                 <span>File Version / Milestone (e.g. v006, Light_v017)</span>
                 <input type="text" id="shot-version-input" value="${escapeHtml(entry.version ?? '')}" placeholder="v001" />
               </label>
               <label class="form-field">
                 <span>Review / Technical Note</span>
                 <textarea id="shot-note-input" rows="2" placeholder="Camera framing, render budget, or review feedback...">${escapeHtml(entry.note ?? '')}</textarea>
               </label>
               <div class="upload-row">
                 <label class="btn btn-primary" style="cursor:pointer;">
                   ⬆ Upload ${escapeHtml(shot.code)} Video to Drive
                   <input type="file" id="shot-video-file" accept="video/*,.mp4,.webm,.mov" hidden />
                 </label>
                 <label class="btn" style="cursor:pointer;">
                   ⬆ Upload Thumb to Drive
                   <input type="file" id="shot-thumb-file" accept="image/*,.webp,.png,.jpg" hidden />
                 </label>
                 <span class="upload-progress-text" id="shot-upload-progress">${escapeHtml(activeStage.shortName)}/${escapeHtml(sqId)}</span>
               </div>
               <label class="form-field">
                 <span>Google Drive Video URL / File ID (optional)</span>
                 <input type="text" id="shot-video-id-input" value="${escapeHtml(entry.video?.fileId ?? '')}" placeholder="https://drive.google.com/file/d/.../view or File ID" />
               </label>
               <label class="form-field">
                 <span>Stage Thumbnail (Drive Link/ID or ./thumbnails/...)</span>
                 <input type="text" id="shot-thumb-input" value="${escapeHtml(entry.thumbDriveId || entry.thumbnail || '')}" placeholder="./thumbnails/lookdev/${escapeHtml(shot.id)}.webp" />
               </label>
               <div class="dialog-actions">
                 <button type="button" class="btn btn-primary" id="save-shot-edit">Save Changes</button>
               </div>
             </div>`
          : `<div class="sync-card">
               <p><strong>Version:</strong> ${escapeHtml(entry.version || '—')} · <strong>Notes:</strong> ${escapeHtml(entry.note || 'No notes yet.')}</p>
               ${adminUnlocked ? `<div><button type="button" class="btn btn-toggle" id="enable-edit-from-modal">✎ Enable Edit Mode to Update Shot</button></div>` : ''}
             </div>`
      }
    `;

    if (this.shotMediaTab === 'video' && shotVideo) {
      const videoHost = this.content.querySelector<HTMLElement>('#shot-video-host');
      if (videoHost) {
        const bundle = {
          title: `${shot.fullCode} · ${seq?.title ?? ''}`,
          subtitle: `${activeStage.name} · ${shot.timeRange} (${shot.durationSec.toFixed(1)}s)`,
          playlist: [shotVideo],
        };
        this.activePlayer = new VideoPlayer(videoHost, {
          bundle,
          fps: doc.meta.fps,
          onExpandCinema: (state) => {
            this.cinema.openVideo(bundle, state);
          },
        });
      }
    }

    const openStillInCinema = () => {
      const primaryUrl =
        this.shotMediaTab === 'animatic_still' && shot.refThumbnail
          ? shot.refThumbnail
          : (resolvedThumb?.url ?? shot.refThumbnail);
      if (!primaryUrl) return;
      this.cinema.openImage({
        url: primaryUrl,
        title: `${shot.fullCode} · ${seq?.title ?? ''}`,
        subtitle: `${activeStage.name} · ${shot.frames60fps} (${shot.durationSec.toFixed(1)}s)`,
        badge: this.shotMediaTab === 'animatic_still' ? 'Ref: Animatic' : resolvedThumb?.badge,
        altUrl: shot.refThumbnail,
        altLabel: 'Compare Animatic Ref',
      });
    };

    this.content.querySelector('#btn-zoom-shot-still')?.addEventListener('click', openStillInCinema);
    this.content.querySelector('#btn-cinema-still')?.addEventListener('click', openStillInCinema);

    this.content.querySelector('#inspector-close-top')?.addEventListener('click', () => this.dialog.close());
    this.content.querySelector('#back-to-seq-btn')?.addEventListener('click', () => {
      if (seq) this.openSequence(seq);
    });
    this.content.querySelector('#prev-shot-btn')?.addEventListener('click', () => {
      if (prevShot) this.openShot(sqId, prevShot);
    });
    this.content.querySelector('#next-shot-btn')?.addEventListener('click', () => {
      if (nextShot) this.openShot(sqId, nextShot);
    });

    this.content.querySelectorAll<HTMLButtonElement>('[data-media-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.shotMediaTab = btn.dataset.mediaTab as ShotMediaTab;
        this.renderShotModal(sqId, shot);
      });
    });

    this.content.querySelectorAll<HTMLButtonElement>('[data-jump-stage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.jumpStage) {
          store.setActiveStage(btn.dataset.jumpStage);
          this.openShot(sqId, shot);
        }
      });
    });

    this.content.querySelector('#enable-edit-from-modal')?.addEventListener('click', () => {
      if (!store.isEditMode()) store.toggleEditMode();
      this.renderShotModal(sqId, shot);
    });

    if (editMode) {
      let pendingStatus: ProgressStatus = entry.status;
      const pickBtns = this.content.querySelectorAll<HTMLButtonElement>('[data-pick-status]');
      pickBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          pendingStatus = btn.dataset.pickStatus as ProgressStatus;
          pickBtns.forEach((b) => b.classList.toggle('is-selected', b === btn));
        });
      });

      this.content.querySelector('#save-shot-edit')?.addEventListener('click', () => {
        const version = (this.content.querySelector('#shot-version-input') as HTMLInputElement).value.trim();
        const note = (this.content.querySelector('#shot-note-input') as HTMLTextAreaElement).value.trim();
        const rawVideo = (this.content.querySelector('#shot-video-id-input') as HTMLInputElement).value.trim();
        const rawThumb = (this.content.querySelector('#shot-thumb-input') as HTMLInputElement).value.trim();

        const videoId = extractDriveId(rawVideo);
        const thumbDriveId = !rawThumb.startsWith('.') && !rawThumb.startsWith('http') ? extractDriveId(rawThumb) : '';
        const isDriveThumbUrl = rawThumb.includes('drive.google.com') ? extractDriveId(rawThumb) : '';

        store.updateShotEntry(activeStage.id, shot.id, {
          status: pendingStatus,
          version,
          note,
          video: videoId
            ? {
                fileId: videoId,
                name: entry.video?.name || `${shot.code}.mp4`,
                durationSec: shot.durationSec,
                updatedAt: new Date().toISOString(),
              }
            : undefined,
          thumbDriveId: thumbDriveId || isDriveThumbUrl || undefined,
          thumbnail: thumbDriveId || isDriveThumbUrl ? undefined : rawThumb,
        });
        this.uploadStatusMsg = `Saved changes for ${shot.fullCode}.`;
        this.renderShotModal(sqId, shot);
      });

      const handleShotUpload = async (file: File, kind: 'video' | 'thumb') => {
        const progEl = this.content.querySelector<HTMLElement>('#shot-upload-progress');
        try {
          if (progEl) progEl.textContent = 'Connecting to Google Drive...';
          const { token, rootFolderId } = await this.resolveUploadToken();
          const folderId = await ensureStageSqFolder({
            token,
            rootFolderId,
            stageIdx,
            stage: activeStage,
            sqFolderName: seq?.folderName ?? sqId,
          });
          const defaultExt = kind === 'video' ? '.mp4' : '.webp';
          const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.')) : defaultExt;
          const targetName = `${shot.code}${ext}`;
          const uploaded = await uploadFileToDrive({
            token,
            parentFolderId: folderId,
            file,
            targetName,
            onProgress: (pct) => {
              if (progEl) progEl.textContent = `Uploading ${targetName}: ${pct}%`;
            },
          });
          if (kind === 'video') {
            store.updateShotEntry(activeStage.id, shot.id, {
              video: { ...uploaded, durationSec: shot.durationSec },
            });
            this.shotMediaTab = 'video';
          } else {
            store.updateShotEntry(activeStage.id, shot.id, { thumbDriveId: uploaded.fileId });
            this.shotMediaTab = 'stage_still';
          }
          this.uploadStatusMsg = `Uploaded ${targetName} to Google Drive (${activeStage.shortName}/${sqId}).`;
          this.renderShotModal(sqId, shot);
        } catch (err) {
          this.uploadStatusMsg = err instanceof Error ? err.message : 'Google Drive upload failed.';
          this.renderShotModal(sqId, shot);
        }
      };

      this.content.querySelector<HTMLInputElement>('#shot-video-file')?.addEventListener('change', (e) => {
        const f = (e.target as HTMLInputElement).files?.[0];
        if (f) void handleShotUpload(f, 'video');
      });
      this.content.querySelector<HTMLInputElement>('#shot-thumb-file')?.addEventListener('change', (e) => {
        const f = (e.target as HTMLInputElement).files?.[0];
        if (f) void handleShotUpload(f, 'thumb');
      });
    }
  }
}
