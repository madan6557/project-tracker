import { FEEDBACK_CONFIG } from '../config/feedbackConfig';
import { CHARACTER_PROFILES, FEEDBACK_TOPICS, PROJECT_OVERVIEW, STORY_ACTS } from '../data/projectLore';
import { store } from '../state/store';
import { escapeHtml, wireModalDialog } from '../utils/dialogHelpers';
import type { CinemaDialog } from './CinemaDialog';
import { renderCosmicSelect, wireCosmicSelect, type CosmicSelectOption } from './CosmicSelect';

type AboutTab = 'overview' | 'characters' | 'story' | 'feedback';

export class AboutDialog {
  private dialog: HTMLDialogElement;
  private content: HTMLElement;
  private cinema: CinemaDialog;
  private onFocusSequence: (sqId: string) => void;
  private onOpenAdminFeedback?: () => void;
  private activeTab: AboutTab = 'overview';

  private fbAnonymous = true;
  private fbReviewer = '';
  private fbTopic = FEEDBACK_CONFIG.topics[0];
  private fbTargetRef = '';
  private fbMessage = '';
  private fbSubmitting = false;
  private fbBanner: { kind: 'success' | 'error'; text: string } | null = null;

  constructor(
    dialog: HTMLDialogElement,
    content: HTMLElement,
    cinema: CinemaDialog,
    onFocusSequence: (sqId: string) => void,
    onOpenAdminFeedback?: () => void,
  ) {
    this.dialog = dialog;
    this.content = content;
    this.cinema = cinema;
    this.onFocusSequence = onFocusSequence;
    this.onOpenAdminFeedback = onOpenAdminFeedback;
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
      const adminUnlocked = store.isAdminUnlocked();
      const doc = store.getDoc();
      const topicSelectOptions: CosmicSelectOption[] = FEEDBACK_CONFIG.topics.map((t) => ({
        value: t,
        label: t,
      }));
      const targetSelectOptions: CosmicSelectOption[] = [
        { value: '', label: 'General / Not shot-specific' },
      ];
      if (doc) {
        for (const seq of doc.sequences) {
          targetSelectOptions.push({
            value: `${seq.id} — ${seq.title}`,
            label: `${seq.id} — ${seq.title}`,
            meta: `${seq.shots.length} shots`,
          });
          for (const sh of seq.shots) {
            targetSelectOptions.push({
              value: `${sh.id} (${seq.title})`,
              label: `${sh.id} · ${seq.title}`,
              meta: sh.timeRange,
            });
          }
        }
      }

      bodyHtml = `
        <div class="feedback-intro-row">
          <p class="about-intro-note" style="margin:0;">
            This tracker is public so Blender artists and technical directors can inspect the film’s progression honestly — including rough blocking proxies and early lighting tests — and share blunt, actionable critique.
          </p>
          ${
            adminUnlocked && this.onOpenAdminFeedback
              ? `<button type="button" class="btn btn-primary btn-chip" id="btn-about-open-inbox">✉ Open Feedback Inbox</button>`
              : ''
          }
        </div>

        <form class="sync-card feedback-form-card" id="public-feedback-form" novalidate>
          <div class="feedback-form-head">
            <div>
              <h3>Send Production Feedback</h3>
              <p class="about-muted-note" style="margin:0;">
                Submitted directly to the TWINkle review form — no login required, completely anonymous by default.
              </p>
            </div>
            <a class="btn btn-chip" href="${escapeHtml(FEEDBACK_CONFIG.formViewUrl)}" target="_blank" rel="noopener noreferrer">Open Google Form ↗</a>
          </div>

          ${
            this.fbBanner
              ? `<div class="feedback-banner ${this.fbBanner.kind === 'error' ? 'is-error' : ''}" role="status">${escapeHtml(this.fbBanner.text)}</div>`
              : ''
          }

          <label class="feedback-anon-toggle">
            <input type="checkbox" id="fb-anonymous-check" ${this.fbAnonymous ? 'checked' : ''} />
            <span>Submit anonymously (no name or account recorded)</span>
          </label>

          <div class="feedback-form-grid">
            ${
              this.fbAnonymous
                ? ''
                : `<label class="form-field feedback-field-full">
                     <span>Your Name / Handle (optional)</span>
                     <input type="text" id="fb-reviewer-input" value="${escapeHtml(this.fbReviewer)}" placeholder="e.g. @handle or display name (leave blank for Anonymous)" maxlength="100" />
                   </label>`
            }
            <div class="form-field">
              <span>Topic / Area</span>
              ${renderCosmicSelect({
                id: 'fb-topic-select',
                value: this.fbTopic,
                options: topicSelectOptions,
                ariaLabel: 'Topic or area',
              })}
            </div>
            <div class="form-field">
              <span>Sequence / Shot (optional)</span>
              ${renderCosmicSelect({
                id: 'fb-target-select',
                value: this.fbTargetRef,
                options: targetSelectOptions,
                searchable: true,
                searchPlaceholder: 'Search SQ01, SH02, Wormhole...',
                ariaLabel: 'Related sequence or shot',
              })}
            </div>
          </div>

          <label class="form-field">
            <span>Feedback / Critique *</span>
            <textarea id="fb-message-input" rows="4" required placeholder="Share blunt, actionable thoughts on framing, timing, Cycles/OptiX tricks, Geometry Nodes, shading, or audio...">${escapeHtml(this.fbMessage)}</textarea>
          </label>

          <div class="dialog-actions" style="justify-content:space-between; align-items:center;">
            <span class="about-muted-note" style="font-size:0.75rem;">
              ${this.fbAnonymous ? 'Mode: Anonymous' : `Mode: Named (${escapeHtml(this.fbReviewer.trim() || 'Anonymous')})`}
            </span>
            <button type="submit" class="btn btn-primary" id="btn-submit-feedback" ${this.fbSubmitting ? 'disabled' : ''}>
              ${this.fbSubmitting ? 'Sending...' : '✦ Send Feedback'}
            </button>
          </div>
        </form>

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

    this.content.querySelector('#btn-about-open-inbox')?.addEventListener('click', () => {
      this.dialog.close();
      this.onOpenAdminFeedback?.();
    });

    this.content.querySelector<HTMLInputElement>('#fb-anonymous-check')?.addEventListener('change', (e) => {
      this.fbAnonymous = (e.target as HTMLInputElement).checked;
      this.fbBanner = null;
      this.render();
    });

    this.content.querySelector<HTMLInputElement>('#fb-reviewer-input')?.addEventListener('input', (e) => {
      this.fbReviewer = (e.target as HTMLInputElement).value;
    });

    wireCosmicSelect(this.content, 'fb-topic-select', (val) => {
      this.fbTopic = val;
    });

    wireCosmicSelect(this.content, 'fb-target-select', (val) => {
      this.fbTargetRef = val;
    });

    this.content.querySelector<HTMLTextAreaElement>('#fb-message-input')?.addEventListener('input', (e) => {
      this.fbMessage = (e.target as HTMLTextAreaElement).value;
    });

    this.content.querySelector<HTMLFormElement>('#public-feedback-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.fbSubmitting) return;
      const msg = this.fbMessage.trim();
      if (msg.length < 3) {
        this.fbBanner = { kind: 'error', text: 'Please write your feedback or critique before submitting.' };
        this.render();
        return;
      }

      this.fbSubmitting = true;
      this.fbBanner = null;
      this.render();

      try {
        const body = new URLSearchParams();
        body.set(FEEDBACK_CONFIG.fields.reviewer, this.fbAnonymous ? 'Anonymous' : this.fbReviewer.trim() || 'Anonymous');
        body.set(FEEDBACK_CONFIG.fields.topic, this.fbTopic);
        body.set(FEEDBACK_CONFIG.fields.targetRef, this.fbTargetRef);
        body.set(FEEDBACK_CONFIG.fields.message, msg);

        await fetch(FEEDBACK_CONFIG.formResponseUrl, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: body.toString(),
        });

        this.fbMessage = '';
        this.fbTargetRef = '';
        this.fbBanner = {
          kind: 'success',
          text: '✓ Feedback submitted! Thank you for helping shape TWINkle.',
        };
      } catch {
        this.fbBanner = {
          kind: 'error',
          text: 'Could not reach Google Forms directly (blocked by network/extension). Please use the "Open Google Form ↗" button above.',
        };
      } finally {
        this.fbSubmitting = false;
        this.render();
      }
    });
  }
}
