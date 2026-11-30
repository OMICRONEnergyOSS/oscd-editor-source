import { LitElement, html, css, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ScopedElementsMixin } from '@open-wc/scoped-elements/lit-element.js';
import { OscdTextButton } from '@omicronenergy/oscd-ui/button/OscdTextButton.js';

import type { Finding } from './validation/types.js';

const MIN_HEIGHT = 96;
const MIN_SIBLING_HEIGHT = 128;
const KEY_STEP = 16;

export default class ValidationReport extends ScopedElementsMixin(LitElement) {
  static scopedElements = {
    'oscd-text-button': OscdTextButton,
  };

  @property({ attribute: false })
  findings: Finding[] = [];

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

  private renderFinding(finding: Finding) {
    const { location } = finding;
    if (location === undefined) {
      return html`<li class=${finding.severity}>
        <span class="message"
          >[${finding.validatorId}] ${finding.message}</span
        >
      </li>`;
    }
    return html`<li class=${finding.severity}>
      <button
        type="button"
        class="finding"
        aria-label="${finding.message} (go to line ${location.line})"
        @click=${() => this.handleSelectFinding(finding)}
      >
        <span class="message"
          >[${finding.validatorId}] ${finding.message}</span
        >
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
      <ul class="findings">
        ${this.findings.map(finding => this.renderFinding(finding))}
      </ul>`;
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
            ${this.failures.length > 0 && this.findings.length === 0
              ? 'Validation failed'
              : `Errors: ${this.findings.length}`}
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

    .findings {
      flex: 1;
      margin: 0;
      padding: 0;
      overflow: auto;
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

    .message {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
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
