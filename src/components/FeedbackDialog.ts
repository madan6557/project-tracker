import {
  FEEDBACK_CONFIG,
  getFeedbackFolderUrl,
  getFeedbackFormResponsesUrl,
  getFeedbackSheetEditUrl,
  getFeedbackSheetPreviewUrl,
} from '../config/feedbackConfig';
import { store } from '../state/store';
import { escapeHtml, wireModalDialog } from '../utils/dialogHelpers';

type InboxTab = 'live_sheet' | 'card_review';

interface FeedbackRow {
  id: string;
  timestamp: string;
  reviewer: string;
  topic: string;
  targetRef: string;
  message: string;
}

const REVIEWED_STORAGE_KEY = 'twinkle_feedback_reviewed_v1';
const CSV_CACHE_STORAGE_KEY = 'twinkle_feedback_csv_cache_v1';

/** RFC-4180 compliant CSV parser handling quoted fields and multiline values. */
function parseCsv(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (raw[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function rowsToFeedbackItems(csvText: string): FeedbackRow[] {
  const table = parseCsv(csvText);
  if (table.length < 2) return [];
  const header = table[0].map((h) => h.trim().toLowerCase());
  const findCol = (patterns: string[], fallback: number): number => {
    const idx = header.findIndex((h) => patterns.some((p) => h.includes(p)));
    return idx >= 0 ? idx : fallback;
  };
  const tsCol = findCol(['timestamp', 'waktu', 'date'], 0);
  const revCol = findCol(['reviewer', 'name', 'alias'], 1);
  const topicCol = findCol(['topic', 'area'], 2);
  const targetCol = findCol(['sequence', 'shot'], 3);
  const msgCol = findCol(['feedback', 'critique', 'message'], 4);

  const items: FeedbackRow[] = [];
  for (let i = 1; i < table.length; i++) {
    const r = table[i];
    const message = (r[msgCol] ?? '').trim();
    if (!message) continue;
    const timestamp = (r[tsCol] ?? '').trim();
    const reviewer = (r[revCol] ?? '').trim() || 'Anonymous';
    const topic = (r[topicCol] ?? '').trim() || 'General / Overall';
    const targetRef = (r[targetCol] ?? '').trim();
    items.push({
      id: `${timestamp}::${reviewer}::${message.slice(0, 48)}`,
      timestamp,
      reviewer,
      topic,
      targetRef,
      message,
    });
  }
  return items.reverse();
}

export class FeedbackDialog {
  private dialog: HTMLDialogElement;
  private content: HTMLElement;
  private activeTab: InboxTab = 'live_sheet';
  private iframeNonce = Date.now();
  private statusMsg = '';
  private topicFilter = 'all';
  private showFilter: 'all' | 'unreviewed' | 'reviewed' = 'all';
  private searchQuery = '';
  private items: FeedbackRow[] = [];
  private reviewedIds = new Set<string>();

  constructor(dialog: HTMLDialogElement, content: HTMLElement) {
    this.dialog = dialog;
    this.content = content;
    wireModalDialog(this.dialog);
    this.loadLocalState();
  }

  private loadLocalState(): void {
    try {
      const savedReviewed = JSON.parse(localStorage.getItem(REVIEWED_STORAGE_KEY) ?? '[]');
      if (Array.isArray(savedReviewed)) {
        this.reviewedIds = new Set(savedReviewed.filter((x) => typeof x === 'string'));
      }
    } catch {
      this.reviewedIds = new Set();
    }
    try {
      const cachedCsv = localStorage.getItem(CSV_CACHE_STORAGE_KEY);
      if (cachedCsv) {
        this.items = rowsToFeedbackItems(cachedCsv);
      }
    } catch {
      this.items = [];
    }
  }

  private saveReviewed(): void {
    try {
      localStorage.setItem(REVIEWED_STORAGE_KEY, JSON.stringify(Array.from(this.reviewedIds)));
    } catch {
      // ignore storage quota issues
    }
  }

  open(): void {
    if (!store.isAdminUnlocked()) return;
    this.statusMsg = '';
    this.iframeNonce = Date.now();
    this.render();
    if (!this.dialog.open) this.dialog.showModal();
  }

  private render(): void {
    const filtered = this.items.filter((it) => {
      if (this.topicFilter !== 'all' && it.topic !== this.topicFilter) return false;
      const isRev = this.reviewedIds.has(it.id);
      if (this.showFilter === 'unreviewed' && isRev) return false;
      if (this.showFilter === 'reviewed' && !isRev) return false;
      if (this.searchQuery.trim()) {
        const q = this.searchQuery.trim().toLowerCase();
        const hay = `${it.reviewer} ${it.topic} ${it.targetRef} ${it.message}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const unreviewedCount = this.items.filter((it) => !this.reviewedIds.has(it.id)).length;
    const sheetPreviewSrc = `${getFeedbackSheetPreviewUrl()}&cb=${this.iframeNonce}`;

    let bodyHtml = '';
    if (this.activeTab === 'live_sheet') {
      bodyHtml = `
        <div class="feedback-sheet-toolbar">
          <p class="about-muted-note" style="margin:0;">
            Embedded from your private Google Sheet (<strong>TWINkle — Feedback Responses</strong>). Only visible to your signed-in Google account.
          </p>
          <button type="button" class="btn btn-chip" id="btn-refresh-sheet">↻ Refresh Sheet</button>
        </div>
        <div class="feedback-sheet-frame-wrap">
          <iframe
            class="feedback-sheet-frame"
            src="${escapeHtml(sheetPreviewSrc)}"
            title="TWINkle Feedback Responses Sheet"
            loading="lazy"
          ></iframe>
        </div>
      `;
    } else {
      const topicOptions = ['all', ...Array.from(new Set([...FEEDBACK_CONFIG.topics, ...this.items.map((i) => i.topic)]))];
      bodyHtml = `
        <div class="sync-card">
          <div class="feedback-import-row">
            <div>
              <h3 style="margin:0 0 4px;">Card Review Inbox</h3>
              <p class="about-muted-note" style="margin:0;">
                Import CSV exported from Google Sheets (<em>File → Download → CSV</em>) to filter, search, and check off reviewed critiques locally.
              </p>
            </div>
            <div class="dialog-actions" style="margin:0;">
              <label class="btn btn-primary btn-chip" style="cursor:pointer;">
                ⬆ Import Responses CSV
                <input type="file" id="input-feedback-csv" accept=".csv,text/csv" hidden />
              </label>
              ${this.items.length > 0 ? `<button type="button" class="btn btn-chip" id="btn-clear-csv">Clear Cache</button>` : ''}
            </div>
          </div>

          ${
            this.items.length > 0
              ? `<div class="feedback-filter-bar">
                   <input type="search" id="feedback-search-input" class="feedback-inline-input" value="${escapeHtml(this.searchQuery)}" placeholder="Search critique, shot, or reviewer..." />
                   <select id="feedback-topic-filter" class="feedback-inline-select" aria-label="Filter by topic">
                     ${topicOptions
                       .map(
                         (t) =>
                           `<option value="${escapeHtml(t)}" ${this.topicFilter === t ? 'selected' : ''}>${t === 'all' ? 'All Topics' : escapeHtml(t)}</option>`,
                       )
                       .join('')}
                   </select>
                   <select id="feedback-state-filter" class="feedback-inline-select" aria-label="Filter by review state">
                     <option value="all" ${this.showFilter === 'all' ? 'selected' : ''}>All (${this.items.length})</option>
                     <option value="unreviewed" ${this.showFilter === 'unreviewed' ? 'selected' : ''}>Unreviewed (${unreviewedCount})</option>
                     <option value="reviewed" ${this.showFilter === 'reviewed' ? 'selected' : ''}>Reviewed (${this.items.length - unreviewedCount})</option>
                   </select>
                 </div>`
              : ''
          }
        </div>

        ${
          this.items.length === 0
            ? `<div class="empty-media-card">
                 <strong>No CSV loaded yet</strong>
                 <p>Use the <strong>Live Sheet</strong> tab to view responses immediately, or download the Sheet as CSV and import it here for card-by-card triage.</p>
               </div>`
            : filtered.length === 0
              ? `<div class="empty-media-card">
                   <strong>No feedback matches current filters</strong>
                   <p>Try clearing the search query or switching the topic/status filter.</p>
                 </div>`
              : `<div class="feedback-cards-list">
                   ${filtered
                     .map((item) => {
                       const isRev = this.reviewedIds.has(item.id);
                       return `
                         <article class="sync-card feedback-item-card ${isRev ? 'is-reviewed' : ''}">
                           <div class="feedback-item-head">
                             <div class="feedback-item-meta">
                               <strong>${escapeHtml(item.reviewer)}</strong>
                               <span class="version-pill">${escapeHtml(item.topic)}</span>
                               ${item.targetRef ? `<span class="version-pill status-finalizing">${escapeHtml(item.targetRef)}</span>` : ''}
                               ${item.timestamp ? `<span class="feedback-item-time">${escapeHtml(item.timestamp)}</span>` : ''}
                             </div>
                             <button type="button" class="btn btn-chip ${isRev ? 'is-active' : ''}" data-toggle-reviewed="${escapeHtml(item.id)}">
                               ${isRev ? '✓ Reviewed' : 'Mark Reviewed'}
                             </button>
                           </div>
                           <p class="feedback-item-body">${escapeHtml(item.message)}</p>
                         </article>
                       `;
                     })
                     .join('')}
                 </div>`
        }
      `;
    }

    this.content.innerHTML = `
      <header class="dialog-header">
        <div>
          <h1 class="dialog-title" id="feedback-dialog-title">Admin Feedback Inbox · TWINkle</h1>
          <p class="dialog-subtitle">Google Form responses stored privately in Drive folder <code>TWINkle / Feedback</code></p>
        </div>
        <div class="dialog-header-actions">
          <a class="btn btn-chip" href="${escapeHtml(getFeedbackSheetEditUrl())}" target="_blank" rel="noopener noreferrer">Open Sheet ↗</a>
          <a class="btn btn-chip" href="${escapeHtml(getFeedbackFormResponsesUrl())}" target="_blank" rel="noopener noreferrer">Form Responses ↗</a>
          <a class="btn btn-chip" href="${escapeHtml(getFeedbackFolderUrl())}" target="_blank" rel="noopener noreferrer">Drive Folder ↗</a>
          <button type="button" class="btn" id="feedback-close-btn" autofocus>Close</button>
        </div>
      </header>

      ${this.statusMsg ? `<div class="feedback-banner" role="status">${escapeHtml(this.statusMsg)}</div>` : ''}

      <div class="about-tabs-bar" role="tablist" aria-label="Feedback inbox views">
        <button type="button" role="tab" aria-selected="${this.activeTab === 'live_sheet'}" class="btn btn-chip ${this.activeTab === 'live_sheet' ? 'is-active' : ''}" data-inbox-tab="live_sheet">
          Live Responses Sheet
        </button>
        <button type="button" role="tab" aria-selected="${this.activeTab === 'card_review'}" class="btn btn-chip ${this.activeTab === 'card_review' ? 'is-active' : ''}" data-inbox-tab="card_review">
          Card Review${this.items.length > 0 ? ` (${unreviewedCount} new)` : ''}
        </button>
      </div>

      <div class="feedback-inbox-body">${bodyHtml}</div>
    `;

    this.content.querySelector('#feedback-close-btn')?.addEventListener('click', () => this.dialog.close());

    this.content.querySelectorAll<HTMLButtonElement>('[data-inbox-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.inboxTab as InboxTab;
        if (next && next !== this.activeTab) {
          this.activeTab = next;
          this.render();
        }
      });
    });

    this.content.querySelector('#btn-refresh-sheet')?.addEventListener('click', () => {
      this.iframeNonce = Date.now();
      this.statusMsg = 'Refreshed embedded Google Sheet.';
      this.render();
    });

    const csvInput = this.content.querySelector<HTMLInputElement>('#input-feedback-csv');
    csvInput?.addEventListener('change', async () => {
      const file = csvInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = rowsToFeedbackItems(text);
        this.items = parsed;
        localStorage.setItem(CSV_CACHE_STORAGE_KEY, text);
        this.statusMsg = `Loaded ${parsed.length} feedback response(s) from ${file.name}.`;
        this.render();
      } catch (err) {
        this.statusMsg = `Failed to parse CSV: ${err instanceof Error ? err.message : String(err)}`;
        this.render();
      }
    });

    this.content.querySelector('#btn-clear-csv')?.addEventListener('click', () => {
      this.items = [];
      localStorage.removeItem(CSV_CACHE_STORAGE_KEY);
      this.statusMsg = 'Cleared local CSV cache.';
      this.render();
    });

    this.content.querySelector<HTMLInputElement>('#feedback-search-input')?.addEventListener('input', (e) => {
      this.searchQuery = (e.target as HTMLInputElement).value;
      this.render();
      const input = this.content.querySelector<HTMLInputElement>('#feedback-search-input');
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    });

    this.content.querySelector<HTMLSelectElement>('#feedback-topic-filter')?.addEventListener('change', (e) => {
      this.topicFilter = (e.target as HTMLSelectElement).value;
      this.render();
    });

    this.content.querySelector<HTMLSelectElement>('#feedback-state-filter')?.addEventListener('change', (e) => {
      this.showFilter = (e.target as HTMLSelectElement).value as 'all' | 'unreviewed' | 'reviewed';
      this.render();
    });

    this.content.querySelectorAll<HTMLButtonElement>('[data-toggle-reviewed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.toggleReviewed;
        if (!id) return;
        if (this.reviewedIds.has(id)) this.reviewedIds.delete(id);
        else this.reviewedIds.add(id);
        this.saveReviewed();
        this.render();
      });
    });
  }
}
