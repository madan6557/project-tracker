import { CHARACTER_PROFILES, FEEDBACK_TOPICS, PROJECT_OVERVIEW, STORY_ACTS } from '../data/projectLore';
import { escapeHtml, wireModalDialog } from '../utils/dialogHelpers';
import type { CinemaDialog } from './CinemaDialog';

type AboutTab = 'overview' | 'characters' | 'story' | 'feedback';

export class AboutDialog {
  private dialog: HTMLDialogElement;
  private content: HTMLElement;
  private cinema: CinemaDialog;
  private onFocusSequence: (sqId: string) => void;
  private activeTab: AboutTab = 'overview';

  constructor(
    dialog: HTMLDialogElement,
    content: HTMLElement,
    cinema: CinemaDialog,
    onFocusSequence: (sqId: string) => void,
  ) {
    this.dialog = dialog;
    this.content = content;
    this.cinema = cinema;
    this.onFocusSequence = onFocusSequence;
    wireModalDialog(this.dialog);
  }

  open(tab: AboutTab = 'overview'): void {
    this.activeTab = tab;
    this.render();
    if (!this.dialog.open) this.dialog.showModal();
  }

  private render(): void {
    const tabBtns: Array<{ id: AboutTab; label: string }> = [
      { id: 'overview', label: 'Overview & Specs' },
      { id: 'characters', label: 'Characters · Sola & Sora' },
      { id: 'story', label: 'Story & 5-Act Arc' },
      { id: 'feedback', label: 'Feedback Guide' },
    ];

    let bodyHtml = '';
    if (this.activeTab === 'overview') {
      bodyHtml = `
        <div class="about-hero-card">
          <button type="button" class="about-concept-trigger" id="about-concept-zoom" title="Open concept illustration full size">
            <img src="${escapeHtml(PROJECT_OVERVIEW.conceptArtUrl)}" alt="TWINkle opening concept exploration" loading="lazy" decoding="async" />
            <span class="about-zoom-chip">⛶ Enlarge</span>
          </button>
          <div class="about-hero-copy">
            <h3>What is TWINkle?</h3>
            <p>${escapeHtml(PROJECT_OVERVIEW.premise)}</p>
            <p class="about-muted-note"><strong>Title Wordplay:</strong> ${escapeHtml(PROJECT_OVERVIEW.titleMeaning)}</p>
            <p class="about-muted-note"><strong>Visual Direction:</strong> ${escapeHtml(PROJECT_OVERVIEW.visualTone)}</p>
          </div>
        </div>

        <div>
          <h3 class="about-section-heading">Production &amp; Workstation Specs</h3>
          <div class="spec-grid about-specs-grid">
            ${PROJECT_OVERVIEW.techSpecs
              .map(
                (row) => `
                  <div class="spec-box">
                    <span class="spec-label">${escapeHtml(row.label)}</span>
                    <span class="spec-value">${escapeHtml(row.value)}</span>
                  </div>
                `,
              )
              .join('')}
          </div>
        </div>
      `;
    } else if (this.activeTab === 'characters') {
      bodyHtml = `
        <p class="about-intro-note">
          <strong>Jewerlian</strong> twins — cosmic beings formed around crystalline cores who adopt humanoid shapes after leaving the opening wormhole so they can navigate tight structures and currents. Model, rig polish, and transformation transitions are currently in active development.
        </p>
        <div class="character-cards-grid">
          ${CHARACTER_PROFILES.map(
            (ch) => `
              <article class="character-card" style="--char-accent: ${escapeHtml(ch.accentColor)};">
                <button type="button" class="character-portrait-btn" data-zoom-char="${escapeHtml(ch.code)}" title="View ${escapeHtml(ch.name)} full size">
                  <img src="${escapeHtml(ch.imageUrl)}" alt="${escapeHtml(ch.name)} (${escapeHtml(ch.gemstone)})" loading="lazy" decoding="async" />
                  <span class="about-zoom-chip">⛶ Inspect</span>
                </button>
                <div class="character-card-body">
                  <div class="character-card-head">
                    <h3>${escapeHtml(ch.name)}</h3>
                    <span class="version-pill">${escapeHtml(ch.code)} · ${escapeHtml(ch.species)}</span>
                  </div>
                  <div class="character-gem-line">Native Form: <strong>${escapeHtml(ch.gemstone)}</strong></div>
                  <p>${escapeHtml(ch.roleSummary)}</p>
                  <p class="about-muted-note">${escapeHtml(ch.visualNotes)}</p>
                </div>
              </article>
            `,
          ).join('')}
        </div>
      `;
    } else if (this.activeTab === 'story') {
      bodyHtml = `
        <p class="about-intro-note">
          Structured around five musical movements in <strong>Ryan Taubert — Marvel (cut)</strong> (00:00–03:00). Click any sequence pill to jump straight to that cluster on the Star Map.
        </p>
        <div class="story-acts-list">
          ${STORY_ACTS.map(
            (act) => `
              <article class="sync-card story-act-card">
                <div class="story-act-head">
                  <h3>${escapeHtml(act.title)}</h3>
                  <span class="version-pill">${escapeHtml(act.timeRange)}</span>
                </div>
                <p>${escapeHtml(act.summary)}</p>
                <div class="story-act-links">
                  ${act.seqIds
                    .map(
                      (sqId) =>
                        `<button type="button" class="btn btn-chip" data-jump-about-sq="${escapeHtml(sqId)}">${escapeHtml(sqId)} ↗</button>`,
                    )
                    .join('')}
                </div>
              </article>
            `,
          ).join('')}
        </div>
      `;
    } else {
      bodyHtml = `
        <p class="about-intro-note">
          This tracker is public so Blender artists and technical directors can inspect the film’s progression honestly — including rough blocking proxies and early lighting tests — and share blunt, actionable critique.
        </p>
        <div class="story-acts-list">
          ${FEEDBACK_TOPICS.map(
            (topic) => `
              <article class="sync-card">
                <h3>${escapeHtml(topic.area)}</h3>
                <p class="about-muted-note"><strong>Context:</strong> ${escapeHtml(topic.context)}</p>
                <p><strong>What helps most:</strong> ${escapeHtml(topic.questions)}</p>
              </article>
            `,
          ).join('')}
        </div>
      `;
    }

    this.content.innerHTML = `
      <header class="dialog-header">
        <div>
          <h1 class="dialog-title" id="about-title">About TWINkle · Story, Characters &amp; Specs</h1>
          <p class="dialog-subtitle">Powered by Morneven · Twin Sparkle · 3D Short Film in Active Production</p>
        </div>
        <button type="button" class="btn" id="about-close-btn" autofocus>Close</button>
      </header>

      <div class="about-tabs-bar" role="tablist" aria-label="Project documentation sections">
        ${tabBtns
          .map(
            (t) => `
              <button
                type="button"
                role="tab"
                aria-selected="${this.activeTab === t.id}"
                class="btn btn-chip ${this.activeTab === t.id ? 'is-active' : ''}"
                data-about-tab="${t.id}"
              >
                ${escapeHtml(t.label)}
              </button>
            `,
          )
          .join('')}
      </div>

      <div class="about-tab-body">${bodyHtml}</div>
    `;

    this.content.querySelector('#about-close-btn')?.addEventListener('click', () => this.dialog.close());

    this.content.querySelectorAll<HTMLButtonElement>('[data-about-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.aboutTab as AboutTab;
        if (next && next !== this.activeTab) {
          this.activeTab = next;
          this.render();
        }
      });
    });

    this.content.querySelector('#about-concept-zoom')?.addEventListener('click', () => {
      this.cinema.openImage({
        url: PROJECT_OVERVIEW.conceptArtUrl,
        title: 'SQ01-SH01 — Opening Concept Art',
        subtitle: PROJECT_OVERVIEW.conceptArtCaption,
        badge: 'Concept Illustration',
      });
    });

    this.content.querySelectorAll<HTMLButtonElement>('[data-zoom-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ch = CHARACTER_PROFILES.find((c) => c.code === btn.dataset.zoomChar);
        if (!ch) return;
        this.cinema.openImage({
          url: ch.imageUrl,
          title: `${ch.name} (${ch.code}) — Front Character Reference`,
          subtitle: `${ch.species} · Native Form: ${ch.gemstone}`,
          badge: `Character Sheet · ${ch.code}`,
        });
      });
    });

    this.content.querySelectorAll<HTMLButtonElement>('[data-jump-about-sq]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sqId = btn.dataset.jumpAboutSq;
        if (!sqId) return;
        this.dialog.close();
        this.onFocusSequence(sqId);
      });
    });
  }
}
