import type { PlaybackBundle } from '../types';
import { escapeHtml, wireModalDialog } from '../utils/dialogHelpers';
import { VideoPlayer, type PlayerSyncState } from './VideoPlayer';

export interface ImagePreviewOptions {
  url: string;
  title: string;
  subtitle?: string;
  badge?: string;
  altUrl?: string;
  altLabel?: string;
}

export class CinemaDialog {
  private dialog: HTMLDialogElement;
  private content: HTMLElement;
  private activePlayer: VideoPlayer | null = null;
  private onCloseSync?: (state: PlayerSyncState) => void;
  private showAltImage = false;
  private zoomActual = false;

  constructor(dialog: HTMLDialogElement, content: HTMLElement) {
    this.dialog = dialog;
    this.content = content;
    wireModalDialog(this.dialog);

    this.dialog.addEventListener('close', () => {
      if (this.activePlayer) {
        const state = this.activePlayer.getState();
        this.activePlayer.destroy();
        this.activePlayer = null;
        this.onCloseSync?.(state);
        this.onCloseSync = undefined;
      }
      this.content.innerHTML = '';
    });
  }

  openVideo(
    bundle: PlaybackBundle,
    initialState?: Partial<PlayerSyncState>,
    onCloseSync?: (state: PlayerSyncState) => void,
  ): void {
    this.activePlayer?.destroy();
    this.activePlayer = null;
    this.onCloseSync = onCloseSync;

    this.content.innerHTML = `
      <header class="dialog-header">
        <div>
          <h1 class="dialog-title" id="cinema-title">${escapeHtml(bundle.title)}</h1>
          <p class="dialog-subtitle">${escapeHtml(bundle.subtitle)} · Cinema Preview</p>
        </div>
        <button type="button" class="btn" id="cinema-close-btn" autofocus>Close</button>
      </header>
      <div class="cinema-stage-host" id="cinema-player-host"></div>
    `;

    this.content.querySelector('#cinema-close-btn')?.addEventListener('click', () => this.dialog.close());

    const playerHost = this.content.querySelector<HTMLElement>('#cinema-player-host');
    if (playerHost) {
      this.activePlayer = new VideoPlayer(playerHost, {
        bundle,
        initialState,
        allowCinemaExpand: false,
      });
    }

    if (!this.dialog.open) this.dialog.showModal();
  }

  openImage(opts: ImagePreviewOptions): void {
    this.activePlayer?.destroy();
    this.activePlayer = null;
    this.onCloseSync = undefined;
    this.showAltImage = false;
    this.zoomActual = false;
    this.renderImage(opts);
    if (!this.dialog.open) this.dialog.showModal();
  }

  private renderImage(opts: ImagePreviewOptions): void {
    const canToggleAlt = Boolean(opts.altUrl && opts.altUrl !== opts.url);
    const activeUrl = this.showAltImage && opts.altUrl ? opts.altUrl : opts.url;
    const activeBadge = this.showAltImage && canToggleAlt ? (opts.altLabel ?? 'Animatic Reference') : opts.badge;

    this.content.innerHTML = `
      <header class="dialog-header">
        <div>
          <h1 class="dialog-title" id="cinema-title">${escapeHtml(opts.title)}</h1>
          ${opts.subtitle ? `<p class="dialog-subtitle">${escapeHtml(opts.subtitle)}</p>` : ''}
        </div>
        <div class="cinema-header-actions">
          ${
            canToggleAlt
              ? `<button type="button" class="btn btn-chip" id="cinema-alt-btn">
                   ${this.showAltImage ? 'View Primary Image' : escapeHtml(opts.altLabel ?? 'Compare Animatic Ref')}
                 </button>`
              : ''
          }
          <button type="button" class="btn btn-chip" id="cinema-zoom-btn">
            ${this.zoomActual ? 'Fit Window' : 'Zoom 1:1'}
          </button>
          <button type="button" class="btn" id="cinema-close-btn" autofocus>Close</button>
        </div>
      </header>
      <figure class="cinema-image-wrap ${this.zoomActual ? 'is-zoomed' : ''}">
        <img src="${escapeHtml(activeUrl)}" alt="${escapeHtml(opts.title)}" decoding="async" />
        ${
          activeBadge
            ? `<figcaption class="inspector-thumb-bar"><span class="thumb-badge">${escapeHtml(activeBadge)}</span></figcaption>`
            : ''
        }
      </figure>
    `;

    this.content.querySelector('#cinema-close-btn')?.addEventListener('click', () => this.dialog.close());
    this.content.querySelector('#cinema-alt-btn')?.addEventListener('click', () => {
      this.showAltImage = !this.showAltImage;
      this.renderImage(opts);
    });
    this.content.querySelector('#cinema-zoom-btn')?.addEventListener('click', () => {
      this.zoomActual = !this.zoomActual;
      this.renderImage(opts);
    });
  }
}
