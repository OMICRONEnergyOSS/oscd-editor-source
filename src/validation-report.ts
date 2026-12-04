import { LitElement, html, css, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ScopedElementsMixin } from '@open-wc/scoped-elements/lit-element.js';
import { OscdTextButton } from '@omicronenergy/oscd-ui/button/OscdTextButton.js';


export interface FindingLocation {
  line: number;
  column?: number;
}

export interface Finding {
  validatorId: string;
  /** `info` is a note about what was not checked; it is not a defect. */
  severity: 'error' | 'warning' | 'info';
  message: string;
  /** Position reported by the validator; not guaranteed to point at the cause. */
  location?: FindingLocation;
  /** The support file the finding was checked against, e.g. an NSD. */
  source?: { nsd: string; docName: string };
  /** Original diagnostic, kept for later enrichment and debugging. */
  raw?: unknown;
}

/** Errors and warnings; notes (`info`) are shown apart and not counted. */
export function isProblem(finding: Finding): boolean {
  return finding.severity !== 'info';
}

type FindingSource = NonNullable<Finding['source']>;

/** A finding that several namespaces share, with the namespaces it was checked against. */
export interface MergedFinding {
  finding: Finding;
  sources: FindingSource[];
}

/** Findings that differ only by source become one, keeping every source. */
export function mergeFindings(findings: Finding[]): MergedFinding[] {
  const merged = new Map<string, MergedFinding>();

  findings.forEach((finding) => {
    const { validatorId, severity, message, location } = finding;
    const key = JSON.stringify([
      validatorId,
      severity,
      message,
      location?.line,
      location?.column,
    ]);
    const entry = merged.get(key) ?? { finding, sources: [] };

    if (
      finding.source !== undefined &&
      !entry.sources.some(source => source.nsd === finding.source?.nsd)
    ) {
      entry.sources.push(finding.source);
    }
    merged.set(key, entry);
  });

  return Array.from(merged.values());
}

const byLocation = (a: MergedFinding, b: MergedFinding): number =>
  (a.finding.location?.line ?? Infinity) -
    (b.finding.location?.line ?? Infinity) ||
  (a.finding.location?.column ?? 0) - (b.finding.location?.column ?? 0);

const MIN_HEIGHT = 96;
const MIN_SIBLING_HEIGHT = 128;
const KEY_STEP = 16;

export default class ValidationReport extends ScopedElementsMixin(LitElement) {
  static scopedElements = {
    'oscd-text-button': OscdTextButton,
  };

  @property({ attribute: false })
  findings: Finding[] = [];

  /** Section titles by validator ID; also fixes the section order. */
  @property({ attribute: false })
  labels: Record<string, string> = {};

  /** One reason per validator that could not complete; shown alongside any findings. */
  @property({ attribute: false })
  failures: string[] = [];

  /** The text has changed since this report was produced. */
  @property({ type: Boolean })
  stale = false;

  @state()
  private height = 200;

  @state()
  private maxHeight = MIN_HEIGHT;

  private dragStart?: { pointerY: number; height: number };

  private readonly resizeObserver = new ResizeObserver(() =>
    this.updateMaxHeight(),
  );

  connectedCallback(): void {
    super.connectedCallback();
    const container = this.container;
    if (container !== null) {
      this.resizeObserver.observe(container);
    }
    this.updateMaxHeight();
  }

  disconnectedCallback(): void {
    this.resizeObserver.disconnect();
    super.disconnectedCallback();
  }

  private handleClose(): void {
    this.dispatchEvent(
      new CustomEvent('close', { bubbles: true, composed: true }),
    );
  }

  private handleSelectFinding(finding: Finding): void {
    this.dispatchEvent(
      new CustomEvent<Finding>('finding-select', {
        detail: finding,
        bubbles: true,
        composed: true,
      }),
    );
  }

  private handleSplitterPointerDown(e: PointerEvent): void {
    if (e.button !== 0 || !(e.currentTarget instanceof HTMLElement)) {
      return;
    }
    this.dragStart = { pointerY: e.clientY, height: this.shownHeight };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Capture only keeps the drag alive outside the separator; not every pointer source supports it.
    }
  }

  private handleSplitterPointerMove(e: PointerEvent): void {
    if (this.dragStart === undefined) {
      return;
    }
    this.setHeight(this.dragStart.height + this.dragStart.pointerY - e.clientY);
  }

  private handleSplitterPointerEnd(): void {
    this.dragStart = undefined;
  }

  private handleSplitterKeyDown(e: KeyboardEvent): void {
    const steps: Record<string, () => void> = {
      ArrowUp: () => this.setHeight(this.shownHeight + KEY_STEP),
      ArrowDown: () => this.setHeight(this.shownHeight - KEY_STEP),
      Home: () => this.setHeight(MIN_HEIGHT),
      End: () => this.setHeight(this.maxHeight),
    };
    const step = steps[e.key];
    if (step === undefined) {
      return;
    }
    e.preventDefault();
    step();
  }

  /** The element whose height the report shares with its sibling pane. */
  private get container(): Element | null {
    const root = this.getRootNode();
    return root instanceof ShadowRoot ? root.host : this.parentElement;
  }

  private updateMaxHeight(): void {
    const available = this.container?.clientHeight ?? window.innerHeight;
    this.maxHeight = Math.max(MIN_HEIGHT, available - MIN_SIBLING_HEIGHT);
  }

  /** The preferred height kept within the current bounds. */
  private get shownHeight(): number {
    return Math.min(this.maxHeight, Math.max(MIN_HEIGHT, this.height));
  }

  private setHeight(height: number): void {
    this.height = Math.min(this.maxHeight, Math.max(MIN_HEIGHT, height));
  }

  private get problems(): MergedFinding[] {
    return mergeFindings(this.findings.filter(isProblem));
  }

  private get notes(): Finding[] {
    return this.findings.filter(finding => !isProblem(finding));
  }

  /** Problems per validator, in the order of `labels`, each sorted by line. */
  private get sections(): { id: string; items: MergedFinding[] }[] {
    const byValidator = new Map<string, MergedFinding[]>();

    this.problems.forEach((item) => {
      const items = byValidator.get(item.finding.validatorId) ?? [];

      items.push(item);
      byValidator.set(item.finding.validatorId, items);
    });

    const known = Object.keys(this.labels);
    const ids = [
      ...known.filter(id => byValidator.has(id)),
      ...Array.from(byValidator.keys()).filter(id => !known.includes(id)),
    ];

    return ids.map(id => ({
      id,
      items: [...(byValidator.get(id) ?? [])].sort(byLocation),
    }));
  }

  private renderNamespaces(sources: FindingSource[]) {
    return sources.map(
      source => html`<span
        class="namespace"
        title="Checked against ${source.nsd} (${source.docName})"
        >${source.nsd}</span
      >`,
    );
  }

  private renderFinding({ finding, sources }: MergedFinding) {
    const { location } = finding;
    const message = html`<span class="message"
      >[${finding.validatorId}] ${finding.message}</span
    >`;

    if (location === undefined) {
      return html`<li class=${finding.severity}>
        ${message}${this.renderNamespaces(sources)}
      </li>`;
    }
    return html`<li class=${finding.severity}>
      <button
        type="button"
        class="finding"
        aria-label="${finding.message} (go to line ${location.line})"
        @click=${() => this.handleSelectFinding(finding)}
      >
        ${message}${this.renderNamespaces(sources)}
        <span class="location">line ${location.line}</span>
      </button>
    </li>`;
  }

  private renderBody() {
    return html`${this.failures.length > 0
      ? html`<ul class="failures" aria-label="Checks that could not complete">
            ${this.failures.map(failure => html`<li>${failure}</li>`)}
          </ul>`
      : nothing}
      <div class="body">
        ${this.sections.map(
          ({ id, items }) => html`<h3>${this.labels[id] ?? id} (${items.length})</h3>
            <ul class="findings">
              ${items.map(item => this.renderFinding(item))}
            </ul>`,
        )}
        ${this.notes.length > 0
          ? html`<h3>Notes (${this.notes.length})</h3>
              <ul class="findings notes">
                ${this.notes.map(note =>
                  this.renderFinding({ finding: note, sources: [] }),
                )}
              </ul>`
          : nothing}
      </div>`;
  }

  render() {
    return html`
      <div
        class="separator"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize validation report"
        aria-valuemin=${MIN_HEIGHT}
        aria-valuemax=${this.maxHeight}
        aria-valuenow=${this.shownHeight}
        tabindex="0"
        @pointerdown=${this.handleSplitterPointerDown}
        @pointermove=${this.handleSplitterPointerMove}
        @pointerup=${this.handleSplitterPointerEnd}
        @pointercancel=${this.handleSplitterPointerEnd}
        @keydown=${this.handleSplitterKeyDown}
      ></div>
      <section style="height: ${this.shownHeight}px" aria-label="Validation report">
        <header>
          <h2>
            ${this.failures.length > 0 && this.problems.length === 0
              ? 'Validation failed'
              : `Errors: ${this.problems.length}`}
          </h2>
          ${this.stale
            ? html`<span class="stale"
                >Text changed since this run; positions may be off.</span
              >`
            : nothing}
          <oscd-text-button @click=${this.handleClose}>Close</oscd-text-button>
        </header>
        ${this.renderBody()}
      </section>
    `;
  }

  static styles = css`
    * {
      --_border: var(--md-sys-color-outline-variant, #c4c7c5);
      --_error: var(--oscd-validation-error-color, #b3261e);
    }

    :host {
      display: block;
      flex: none;
      background: var(--md-sys-color-surface, #fff);
      color: var(--md-sys-color-on-surface, #1d1b20);
      font-family: var(--oscd-theme-text-font, sans-serif);
    }

    .separator {
      height: 6px;
      cursor: row-resize;
      border-top: 1px solid var(--_border);
      background: var(--md-sys-color-surface-container, #f3edf7);
      touch-action: none;
    }

    .separator:hover,
    .separator:focus-visible {
      background: var(--md-sys-color-primary, #6750a4);
      outline: none;
    }

    section {
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      overflow: hidden;
    }

    header {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 0 8px 0 16px;
      border-bottom: 1px solid var(--_border);
    }

    h2 {
      flex: none;
      margin: 0;
      font: inherit;
      font-weight: 500;
    }

    .stale {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      opacity: 0.7;
    }

    oscd-text-button {
      margin-left: auto;
    }

    .body {
      flex: 1;
      min-height: 0;
      overflow: auto;
    }

    h3 {
      margin: 0;
      padding: 6px 16px;
      background: var(--md-sys-color-surface-container, #f3edf7);
      border-bottom: 1px solid var(--_border);
      font: inherit;
      font-size: 0.8rem;
      font-weight: 500;
    }

    .findings {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .findings li {
      display: flex;
      padding: 6px 16px;
      border-bottom: 1px solid var(--_border);
      font-family: monospace;
      font-size: 0.85rem;
      user-select: text;
    }

    .findings li > .message {
      flex: 1;
    }

    .finding {
      display: flex;
      flex: 1;
      gap: 12px;
      margin: 0;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .finding:hover,
    .finding:focus-visible {
      color: var(--md-sys-color-primary, #6750a4);
    }

    .findings li.error {
      border-left: 3px solid var(--_error);
    }

    .findings li.warning {
      border-left: 3px solid #b26a00;
    }

    .findings li.info {
      border-left: 3px solid var(--_border);
      opacity: 0.8;
    }

    .message {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .namespace {
      flex: none;
      align-self: flex-start;
      padding: 0 8px;
      border-radius: 9999px;
      background: var(--oscd-validation-namespace-color, var(--md-sys-color-secondary-container, #e8def8));
      color: var(--md-sys-color-on-secondary-container, #1d192b);
      font-size: 0.75rem;
      line-height: 1.25rem;
      white-space: nowrap;
    }

    .location {
      flex: none;
      opacity: 0.7;
    }

    .failures {
      flex: none;
      margin: 0;
      padding: 8px 16px;
      list-style: none;
      color: var(--_error);
    }

    .failures li {
      padding: 4px 0;
      overflow-wrap: anywhere;
    }
  `;
}
