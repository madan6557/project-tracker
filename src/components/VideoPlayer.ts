import { getDriveEmbedUrl, getDriveOpenUrl, getDriveStreamUrl, getDriveThumbUrl } from '../services/googleDrive';
import { store } from '../state/store';
import type { PlaybackBundle, PlaylistItem } from '../types';
import { escapeHtml } from '../utils/dialogHelpers';

export interface PlayerSyncState {
  mode: 'reel' | 'playlist';
  index: number;
  currentTime: number;
  playbackRate: number;
  useEmbedFallback: boolean;
  wasPlaying: boolean;
}

export interface VideoPlayerOptions {
  bundle: PlaybackBundle;
  initialState?: Partial<PlayerSyncState>;
  fps?: number;
  allowCinemaExpand?: boolean;
  onExpandCinema?: (state: PlayerSyncState) => void;
  onActiveItemChange?: (item: PlaylistItem) => void;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0';
  const m = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(m).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export class VideoPlayer {
  private host: HTMLElement;
  private bundle: PlaybackBundle;
  private fps: number;
  private allowCinemaExpand: boolean;
  private onExpandCinema?: (state: PlayerSyncState) => void;
  private onActiveItemChange?: (item: PlaylistItem) => void;

  private mode: 'reel' | 'playlist';
  private index = 0;
  private useEmbedFallback = false;
  private loopClip = false;
  private playbackRate = 1;
  private muted = false;
  private volume = 1;
  private pendingSeekTime = 0;
  private pendingAutoPlay = false;

  private videoEl: HTMLVideoElement | null = null;
  private fallbackNote = '';

  constructor(host: HTMLElement, opts: VideoPlayerOptions) {
    this.host = host;
    this.bundle = opts.bundle;
    this.fps = opts.fps ?? 60;
    this.allowCinemaExpand = opts.allowCinemaExpand ?? true;
    this.onExpandCinema = opts.onExpandCinema;
    this.onActiveItemChange = opts.onActiveItemChange;

    const hasReel = Boolean(this.bundle.reel);
    const hasList = this.bundle.playlist.length > 0;
    if (opts.initialState?.mode) {
      this.mode = opts.initialState.mode;
      if (this.mode === 'reel' && !hasReel && hasList) this.mode = 'playlist';
      if (this.mode === 'playlist' && !hasList && hasReel) this.mode = 'reel';
    } else {
      this.mode = hasReel ? 'reel' : 'playlist';
    }

    this.index = Math.max(0, Math.min(opts.initialState?.index ?? 0, Math.max(0, this.bundle.playlist.length - 1)));
    this.playbackRate = opts.initialState?.playbackRate ?? 1;
    this.useEmbedFallback = opts.initialState?.useEmbedFallback ?? false;
    this.pendingSeekTime = opts.initialState?.currentTime ?? 0;
    this.pendingAutoPlay = opts.initialState?.wasPlaying ?? false;

    this.render();
  }

  private getActiveItem(): PlaylistItem | null {
    if (this.mode === 'reel' && this.bundle.reel) return this.bundle.reel;
    if (this.bundle.playlist.length > 0) {
      return this.bundle.playlist[this.index] ?? this.bundle.playlist[0];
    }
    return this.bundle.reel ?? null;
  }

  getState(): PlayerSyncState {
    return {
      mode: this.mode,
      index: this.index,
      currentTime: this.videoEl ? this.videoEl.currentTime : 0,
      playbackRate: this.playbackRate,
      useEmbedFallback: this.useEmbedFallback,
      wasPlaying: Boolean(this.videoEl && !this.videoEl.paused && !this.videoEl.ended),
    };
  }

  pause(): void {
    if (this.videoEl && !this.videoEl.paused) {
      this.videoEl.pause();
    }
  }

  destroy(): void {
    this.pause();
    if (this.videoEl) {
      this.videoEl.removeAttribute('src');
      this.videoEl.load();
      this.videoEl = null;
    }
    this.host.innerHTML = '';
  }

  private stepFrames(deltaFrames: number): void {
    if (!this.videoEl) return;
    this.videoEl.pause();
    const dur = Number.isFinite(this.videoEl.duration) ? this.videoEl.duration : 99999;
    const next = Math.max(0, Math.min(dur, this.videoEl.currentTime + deltaFrames / this.fps));
    this.videoEl.currentTime = next;
  }

  private render(): void {
    this.pause();
    this.videoEl = null;

    const activeItem = this.getActiveItem();
    if (!activeItem) {
      this.host.innerHTML = '';
      return;
    }

    const driveCfg = store.getDriveConfig();
    const adminUnlocked = store.isAdminUnlocked();
    const streamUrl = getDriveStreamUrl(activeItem.fileId, driveCfg.apiKey);
    const showEmbed = this.useEmbedFallback || !streamUrl;
    const compactDrivePreview = showEmbed && this.allowCinemaExpand && Boolean(this.onExpandCinema);
    const hasBothModes = Boolean(this.bundle.reel && this.bundle.playlist.length > 0);
    const hasPlaylistNav = this.mode === 'playlist' && this.bundle.playlist.length > 1;

    const modeTabsHtml = hasBothModes
      ? `<div class="vp-mode-tabs" role="tablist" aria-label="Playback source mode">
           <button type="button" role="tab" aria-selected="${this.mode === 'reel'}" class="btn btn-chip ${this.mode === 'reel' ? 'is-active' : ''}" data-vp-mode="reel">
             Full Reel
           </button>
           <button type="button" role="tab" aria-selected="${this.mode === 'playlist'}" class="btn btn-chip ${this.mode === 'playlist' ? 'is-active' : ''}" data-vp-mode="playlist">
             Clip Playlist (${this.bundle.playlist.length})
           </button>
         </div>`
      : '';

    const mediaSurfaceHtml = showEmbed
      ? `<iframe
           class="vp-embed-frame"
           loading="lazy"
           src="${escapeHtml(getDriveEmbedUrl(activeItem.fileId))}"
           width="1280"
           height="720"
           allow="autoplay; fullscreen"
           allowfullscreen
           title="${escapeHtml(activeItem.label)}"
         ></iframe>
         ${compactDrivePreview
           ? `<img class="vp-drive-poster" src="${escapeHtml(getDriveThumbUrl(activeItem.fileId, 640))}"
                  alt="" loading="lazy" decoding="async" />`
           : ''}`
      : `<video
           class="vp-video"
           id="vp-video-el"
           width="1280"
           height="720"
           preload="metadata"
           playsinline
           ${activeItem.posterUrl ? `poster="${escapeHtml(activeItem.posterUrl)}"` : ''}
           src="${escapeHtml(streamUrl)}"
         ></video>
         <button type="button" class="vp-center-play" id="vp-center-play" aria-label="Play video">▶</button>`;

    const customControlsHtml = showEmbed
      ? `<div class="vp-embed-bar">
           <div class="vp-embed-meta">
             <strong>${escapeHtml(activeItem.label)}</strong>
             <span>${escapeHtml(activeItem.sublabel)}</span>
             ${
               adminUnlocked
                 ? !driveCfg.apiKey
                   ? `<span class="vp-hint-tag">Using Drive Preview player (add a Drive Public API Key in Admin for frame-by-frame scrubbing)</span>`
                   : this.fallbackNote
                     ? `<span class="vp-hint-tag">${escapeHtml(this.fallbackNote)}</span>`
                     : ''
                 : ''
             }
           </div>
           <div class="vp-controls-right">
             ${
               hasPlaylistNav
                 ? `<button type="button" class="btn btn-chip" data-vp-prev title="Previous clip">⏮ Prev</button>
                    <button type="button" class="btn btn-chip" data-vp-next title="Next clip">Next ⏭</button>`
                 : ''
             }
             ${
               streamUrl
                 ? `<button type="button" class="btn btn-chip" id="vp-toggle-embed">Custom Player</button>`
                 : ''
             }
             <a class="btn btn-chip" href="${escapeHtml(getDriveOpenUrl(activeItem.fileId))}" target="_blank" rel="noopener noreferrer">Open in Drive ↗</a>
             ${
               this.allowCinemaExpand
                 ? `<button type="button" class="btn btn-primary btn-chip" id="vp-expand-cinema">
                      <span class="vp-cinema-label">⛶ Cinema View</span>
                      ${compactDrivePreview ? '<span class="vp-mobile-cinema-label">▶ Play in Cinema</span>' : ''}
                    </button>`
                 : ''
             }
           </div>
         </div>`
      : `<div class="vp-controls-wrap">
           <div class="vp-scrub-row">
             <input
               type="range"
               class="vp-scrubber"
               id="vp-scrubber"
               min="0"
               max="1000"
               step="1"
               value="0"
               aria-label="Video timeline"
             />
           </div>
           <div class="vp-controls-bar">
             <div class="vp-controls-left">
               <button type="button" class="vp-btn vp-play-btn" id="vp-play-toggle" aria-label="Play or pause">▶</button>
               ${
                 hasPlaylistNav
                   ? `<button type="button" class="vp-btn" data-vp-prev aria-label="Previous clip" title="Previous clip">⏮</button>
                      <button type="button" class="vp-btn" data-vp-next aria-label="Next clip" title="Next clip">⏭</button>`
                   : ''
               }
               <button type="button" class="vp-btn vp-step-btn" id="vp-step-back" title="Step back 1 frame (,)">◀ 1f</button>
               <button type="button" class="vp-btn vp-step-btn" id="vp-step-fwd" title="Step forward 1 frame (.)">1f ▶</button>
               <span class="vp-timecode" id="vp-timecode">00:00.0 / ${formatSec(activeItem.durationSec ?? 0)}</span>
               <span class="vp-frame-pill" id="vp-frame-readout">F0001</span>
             </div>
             <div class="vp-controls-right">
               <label class="vp-speed-label" title="Playback speed">
                 <select id="vp-speed" class="vp-speed-select" aria-label="Playback speed">
                   <option value="0.25" ${this.playbackRate === 0.25 ? 'selected' : ''}>0.25x</option>
                   <option value="0.5" ${this.playbackRate === 0.5 ? 'selected' : ''}>0.5x</option>
                   <option value="1" ${this.playbackRate === 1 ? 'selected' : ''}>1x</option>
                   <option value="1.5" ${this.playbackRate === 1.5 ? 'selected' : ''}>1.5x</option>
                   <option value="2" ${this.playbackRate === 2 ? 'selected' : ''}>2x</option>
                 </select>
               </label>
               <button type="button" class="vp-btn ${this.loopClip ? 'is-on' : ''}" id="vp-loop-btn" aria-pressed="${this.loopClip}" title="Loop current clip">Loop</button>
               <button type="button" class="vp-btn" id="vp-mute-btn" aria-label="Mute or unmute">${this.muted ? '🔇' : '🔊'}</button>
               <input type="range" class="vp-vol-slider" id="vp-vol-slider" min="0" max="1" step="0.05" value="${this.volume}" aria-label="Volume" />
               <button type="button" class="vp-btn" id="vp-toggle-embed" title="Switch to Google Drive embed player">Drive Embed</button>
               ${
                 this.allowCinemaExpand
                   ? `<button type="button" class="btn btn-primary vp-cinema-btn" id="vp-expand-cinema" title="Expand into Cinema modal">⛶ Cinema View</button>`
                   : ''
               }
               <button type="button" class="vp-btn" id="vp-fullscreen-btn" title="Browser fullscreen (F)">⛶</button>
             </div>
           </div>
         </div>`;

    const playlistHtml =
      this.mode === 'playlist' && this.bundle.playlist.length > 0
        ? `<div class="vp-playlist-strip scroller" aria-label="Available clips queue">
             ${this.bundle.playlist
               .map(
                 (item, i) => `
                   <button
                     type="button"
                     class="vp-queue-item ${i === this.index ? 'is-active' : ''}"
                     data-vp-idx="${i}"
                   >
                     <span class="vp-queue-num">${String(i + 1).padStart(2, '0')}</span>
                     <span class="vp-queue-text">
                       <strong>${escapeHtml(item.label)}</strong>
                       <small>${escapeHtml(item.sublabel)}</small>
                     </span>
                   </button>
                 `,
               )
               .join('')}
           </div>`
        : '';

    this.host.innerHTML = `
      <div class="video-player-shell${compactDrivePreview ? ' vp-compact-drive' : ''}" tabindex="0">
        <div class="vp-top-meta">
          <div class="vp-now-playing">
            <span class="thumb-badge">▶ ${escapeHtml(activeItem.label)}</span>
            <span class="vp-sublabel">${escapeHtml(activeItem.sublabel)}</span>
          </div>
          ${modeTabsHtml}
        </div>
        <div class="vp-stage" id="vp-stage">${mediaSurfaceHtml}</div>
        ${customControlsHtml}
        ${playlistHtml}
      </div>
    `;

    this.wireEvents(activeItem, showEmbed);
    this.onActiveItemChange?.(activeItem);
  }

  private wireEvents(activeItem: PlaylistItem, showEmbed: boolean): void {
    const shell = this.host.querySelector<HTMLElement>('.video-player-shell');
    const stage = this.host.querySelector<HTMLElement>('#vp-stage');
    this.host.querySelector('.vp-drive-poster')?.addEventListener('error', (event) => {
      stage?.classList.add('vp-stage-no-poster');
      (event.currentTarget as HTMLImageElement).remove();
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-vp-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.vpMode as 'reel' | 'playlist';
        if (nextMode !== this.mode) {
          this.mode = nextMode;
          this.pendingSeekTime = 0;
          this.pendingAutoPlay = false;
          this.fallbackNote = '';
          this.render();
        }
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-vp-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextIdx = Number(btn.dataset.vpIdx ?? 0);
        if (Number.isFinite(nextIdx)) {
          this.index = nextIdx;
          this.pendingSeekTime = 0;
          this.pendingAutoPlay = !showEmbed;
          this.fallbackNote = '';
          this.render();
        }
      });
    });

    const goPrev = () => {
      if (this.bundle.playlist.length <= 1) return;
      this.index = (this.index - 1 + this.bundle.playlist.length) % this.bundle.playlist.length;
      this.pendingSeekTime = 0;
      this.pendingAutoPlay = !showEmbed;
      this.fallbackNote = '';
      this.render();
    };
    const goNext = () => {
      if (this.bundle.playlist.length <= 1) return;
      this.index = (this.index + 1) % this.bundle.playlist.length;
      this.pendingSeekTime = 0;
      this.pendingAutoPlay = !showEmbed;
      this.fallbackNote = '';
      this.render();
    };
    this.host.querySelectorAll<HTMLButtonElement>('[data-vp-prev]').forEach((b) => b.addEventListener('click', goPrev));
    this.host.querySelectorAll<HTMLButtonElement>('[data-vp-next]').forEach((b) => b.addEventListener('click', goNext));

    this.host.querySelector('#vp-toggle-embed')?.addEventListener('click', () => {
      this.useEmbedFallback = !this.useEmbedFallback;
      this.fallbackNote = '';
      this.render();
    });

    this.host.querySelector('#vp-expand-cinema')?.addEventListener('click', () => {
      const state = this.getState();
      this.pause();
      this.onExpandCinema?.(state);
    });

    if (showEmbed) return;

    const video = this.host.querySelector<HTMLVideoElement>('#vp-video-el');
    if (!video) return;
    this.videoEl = video;
    video.playbackRate = this.playbackRate;
    video.loop = this.loopClip;
    video.muted = this.muted;
    video.volume = this.volume;

    const playBtn = this.host.querySelector<HTMLButtonElement>('#vp-play-toggle');
    const centerPlay = this.host.querySelector<HTMLButtonElement>('#vp-center-play');
    const scrubber = this.host.querySelector<HTMLInputElement>('#vp-scrubber');
    const timecodeEl = this.host.querySelector<HTMLElement>('#vp-timecode');
    const frameEl = this.host.querySelector<HTMLElement>('#vp-frame-readout');
    const speedSel = this.host.querySelector<HTMLSelectElement>('#vp-speed');
    const loopBtn = this.host.querySelector<HTMLButtonElement>('#vp-loop-btn');
    const muteBtn = this.host.querySelector<HTMLButtonElement>('#vp-mute-btn');
    const volSlider = this.host.querySelector<HTMLInputElement>('#vp-vol-slider');

    const syncUi = () => {
      const playing = !video.paused && !video.ended;
      if (playBtn) playBtn.textContent = playing ? '❚❚' : '▶';
      if (centerPlay) centerPlay.hidden = playing;
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : activeItem.durationSec ?? 0;
      const cur = video.currentTime || 0;
      if (timecodeEl) timecodeEl.textContent = `${formatSec(cur)} / ${formatSec(dur)}`;
      if (frameEl) {
        const f = Math.max(1, Math.round(cur * this.fps) + 1);
        frameEl.textContent = `F${String(f).padStart(4, '0')}`;
      }
      if (scrubber && dur > 0) {
        const pct = Math.max(0, Math.min(1000, Math.round((cur / dur) * 1000)));
        scrubber.value = String(pct);
        scrubber.style.setProperty('--vp-pct', `${pct / 10}%`);
      }
    };

    const togglePlay = () => {
      if (video.paused || video.ended) {
        void video.play().catch(() => undefined);
      } else {
        video.pause();
      }
    };

    video.addEventListener('loadedmetadata', () => {
      if (this.pendingSeekTime > 0 && Number.isFinite(video.duration)) {
        video.currentTime = Math.min(this.pendingSeekTime, Math.max(0, video.duration - 0.05));
        this.pendingSeekTime = 0;
      }
      if (this.pendingAutoPlay) {
        this.pendingAutoPlay = false;
        void video.play().catch(() => undefined);
      }
      syncUi();
    });

    video.addEventListener('timeupdate', syncUi);
    video.addEventListener('play', syncUi);
    video.addEventListener('pause', syncUi);

    video.addEventListener('ended', () => {
      if (!this.loopClip && this.mode === 'playlist' && this.index < this.bundle.playlist.length - 1) {
        this.index += 1;
        this.pendingSeekTime = 0;
        this.pendingAutoPlay = true;
        this.render();
      } else {
        syncUi();
      }
    });

    video.addEventListener('error', () => {
      if (!this.useEmbedFallback) {
        this.useEmbedFallback = true;
        this.fallbackNote = 'Direct stream unavailable in this browser — switched to Google Drive Preview player.';
        this.render();
      }
    });

    video.addEventListener('click', togglePlay);
    video.addEventListener('dblclick', () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void stage?.requestFullscreen?.();
    });

    playBtn?.addEventListener('click', togglePlay);
    centerPlay?.addEventListener('click', togglePlay);

    this.host.querySelector('#vp-step-back')?.addEventListener('click', () => this.stepFrames(-1));
    this.host.querySelector('#vp-step-fwd')?.addEventListener('click', () => this.stepFrames(1));

    scrubber?.addEventListener('input', () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      if (dur > 0) {
        video.currentTime = (Number(scrubber.value) / 1000) * dur;
        syncUi();
      }
    });

    speedSel?.addEventListener('change', () => {
      this.playbackRate = Number(speedSel.value) || 1;
      video.playbackRate = this.playbackRate;
    });

    loopBtn?.addEventListener('click', () => {
      this.loopClip = !this.loopClip;
      video.loop = this.loopClip;
      loopBtn.classList.toggle('is-on', this.loopClip);
      loopBtn.setAttribute('aria-pressed', String(this.loopClip));
    });

    muteBtn?.addEventListener('click', () => {
      this.muted = !this.muted;
      video.muted = this.muted;
      muteBtn.textContent = this.muted ? '🔇' : '🔊';
    });

    volSlider?.addEventListener('input', () => {
      this.volume = Number(volSlider.value);
      video.volume = this.volume;
      if (this.volume === 0) {
        this.muted = true;
        video.muted = true;
        if (muteBtn) muteBtn.textContent = '🔇';
      } else if (this.muted) {
        this.muted = false;
        video.muted = false;
        if (muteBtn) muteBtn.textContent = '🔊';
      }
    });

    this.host.querySelector('#vp-fullscreen-btn')?.addEventListener('click', () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void stage?.requestFullscreen?.();
    });

    shell?.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === ',') {
        e.preventDefault();
        this.stepFrames(-1);
      } else if (e.key === '.') {
        e.preventDefault();
        this.stepFrames(1);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        muteBtn?.click();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (document.fullscreenElement) void document.exitFullscreen();
        else void stage?.requestFullscreen?.();
      }
    });

    syncUi();
  }
}
