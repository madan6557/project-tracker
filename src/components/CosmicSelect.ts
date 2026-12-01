import { escapeHtml } from '../utils/dialogHelpers';

export interface CosmicSelectOption {
  value: string;
  label: string;
  meta?: string;
}

export interface CosmicSelectProps {
  id: string;
  value: string;
  options: CosmicSelectOption[];
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  ariaLabel?: string;
}

/** Renders HTML for a TWINkle Cosmic-styled custom dropdown. */
export function renderCosmicSelect(props: CosmicSelectProps): string {
  const active = props.options.find((o) => o.value === props.value) ?? props.options[0];
  const displayLabel = active ? active.label : (props.placeholder ?? 'Select...');
  const optionsHtml = props.options
    .map((opt) => {
      const selected = opt.value === props.value;
      return `
        <button
          type="button"
          role="option"
          aria-selected="${selected}"
          class="cselect-option ${selected ? 'is-selected' : ''}"
          data-cselect-value="${escapeHtml(opt.value)}"
          data-cselect-search="${escapeHtml(`${opt.label} ${opt.meta ?? ''}`.toLowerCase())}"
        >
          <span class="cselect-check" aria-hidden="true">${selected ? '✦' : '·'}</span>
          <span class="cselect-opt-text">
            <span class="cselect-opt-label">${escapeHtml(opt.label)}</span>
            ${opt.meta ? `<span class="cselect-opt-meta">${escapeHtml(opt.meta)}</span>` : ''}
          </span>
        </button>
      `;
    })
    .join('');

  return `
    <div class="cselect" data-cselect-id="${escapeHtml(props.id)}">
      <button
        type="button"
        class="cselect-trigger"
        id="${escapeHtml(props.id)}"
        aria-haspopup="listbox"
        aria-expanded="false"
        ${props.ariaLabel ? `aria-label="${escapeHtml(props.ariaLabel)}"` : ''}
      >
        <span class="cselect-value">${escapeHtml(displayLabel)}</span>
        <span class="cselect-chevron" aria-hidden="true">▾</span>
      </button>
      <div class="cselect-menu" role="listbox" hidden>
        ${
          props.searchable
            ? `<div class="cselect-search-wrap">
                 <input
                   type="search"
                   class="cselect-search"
                   placeholder="${escapeHtml(props.searchPlaceholder ?? 'Filter options...')}"
                   autocomplete="off"
                 />
               </div>`
            : ''
        }
        <div class="cselect-list scroller">${optionsHtml}</div>
      </div>
    </div>
  `;
}

/** Wires interactive open/close/search/select behavior for a rendered CosmicSelect. */
export function wireCosmicSelect(
  container: HTMLElement,
  id: string,
  onChange: (value: string) => void,
): void {
  const root = container.querySelector<HTMLElement>(`.cselect[data-cselect-id="${id}"]`);
  if (!root) return;
  const trigger = root.querySelector<HTMLButtonElement>('.cselect-trigger');
  const valueEl = root.querySelector<HTMLElement>('.cselect-value');
  const menu = root.querySelector<HTMLElement>('.cselect-menu');
  const searchInput = root.querySelector<HTMLInputElement>('.cselect-search');
  const options = Array.from(root.querySelectorAll<HTMLButtonElement>('.cselect-option'));
  if (!trigger || !menu) return;

  const closeMenu = () => {
    if (menu.hidden) return;
    menu.hidden = true;
    root.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
  };

  const openMenu = () => {
    // Close any other open CosmicSelect inside the same container
    container.querySelectorAll<HTMLElement>('.cselect.is-open').forEach((other) => {
      if (other !== root) {
        other.classList.remove('is-open');
        const m = other.querySelector<HTMLElement>('.cselect-menu');
        const t = other.querySelector<HTMLElement>('.cselect-trigger');
        if (m) m.hidden = true;
        if (t) t.setAttribute('aria-expanded', 'false');
      }
    });
    menu.hidden = false;
    root.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    if (searchInput) {
      searchInput.value = '';
      options.forEach((opt) => {
        opt.hidden = false;
      });
      requestAnimationFrame(() => searchInput.focus());
    }
    const sel = menu.querySelector<HTMLElement>('.cselect-option.is-selected');
    sel?.scrollIntoView({ block: 'nearest' });
  };

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    if (menu.hidden) openMenu();
    else closeMenu();
  });

  menu.addEventListener('click', (e) => e.stopPropagation());

  searchInput?.addEventListener('input', () => {
    const q = searchInput.value.trim().toLowerCase();
    for (const opt of options) {
      const hay = opt.dataset.cselectSearch ?? '';
      opt.hidden = Boolean(q && !hay.includes(q));
    }
  });

  for (const opt of options) {
    opt.addEventListener('click', () => {
      const val = opt.dataset.cselectValue ?? '';
      const lbl = opt.querySelector('.cselect-opt-label')?.textContent ?? val;
      if (valueEl) valueEl.textContent = lbl;
      options.forEach((o) => {
        const isSel = o === opt;
        o.classList.toggle('is-selected', isSel);
        o.setAttribute('aria-selected', String(isSel));
        const chk = o.querySelector('.cselect-check');
        if (chk) chk.textContent = isSel ? '✦' : '·';
      });
      closeMenu();
      onChange(val);
    });
  }

  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) {
      e.stopPropagation();
      closeMenu();
      trigger.focus();
    }
  });

  const onOutsideClick = (e: MouseEvent) => {
    if (!root.isConnected) {
      document.removeEventListener('click', onOutsideClick);
      return;
    }
    if (!root.contains(e.target as Node)) {
      closeMenu();
    }
  };
  document.addEventListener('click', onOutsideClick);
}
