import { __decorate } from "tslib";
import { LitElement, html, css, nothing } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { ScopedElementsMixin } from '@open-wc/scoped-elements/lit-element.js';
import { OscdOutlinedButton } from '@omicronenergy/oscd-ui/button/OscdOutlinedButton.js';
import { OscdOutlinedIconButton } from '@omicronenergy/oscd-ui/iconbutton/OscdOutlinedIconButton.js';
import { OscdTextButton } from '@omicronenergy/oscd-ui/button/OscdTextButton.js';
import { OscdCheckbox } from '@omicronenergy/oscd-ui/checkbox/OscdCheckbox.js';
import { OscdIcon } from '@omicronenergy/oscd-ui/icon/OscdIcon.js';
import { OscdCircularProgress } from '@omicronenergy/oscd-ui/progress/OscdCircularProgress.js';
class ValidationActions extends ScopedElementsMixin(LitElement) {
    constructor() {
        super(...arguments);
        /** Validators the user can choose from. */
        this.validators = [];
        /** IDs of the validators a run will use. */
        this.selected = [];
        this.running = false;
        this.disabled = false;
        this.findingCount = 0;
        /** Info notes of the latest run; when valid, they stay reachable. */
        this.noteCount = 0;
        this.menuOpen = false;
        this.handleOutsideClick = (e) => {
            if (!e.composedPath().includes(this)) {
                this.menuOpen = false;
            }
        };
    }
    connectedCallback() {
        super.connectedCallback();
        document.addEventListener('click', this.handleOutsideClick);
    }
    async updated(changedProps) {
        if (changedProps.has('menuOpen') && this.menuOpen && this.firstCheck !== undefined) {
            // The checkbox can only take focus once it has rendered its own input.
            await this.firstCheck.updateComplete;
            this.firstCheck.focus();
        }
    }
    disconnectedCallback() {
        document.removeEventListener('click', this.handleOutsideClick);
        super.disconnectedCallback();
    }
    handleValidate() {
        this.dispatchEvent(new CustomEvent('validate', { bubbles: true, composed: true }));
    }
    handleKeydown(e) {
        if (e.key === 'Escape' && this.menuOpen) {
            this.menuOpen = false;
            this.trigger?.focus();
        }
    }
    handleToggleMenu() {
        this.menuOpen = !this.menuOpen;
    }
    handleSelectionChange(id, e) {
        if (!(e.target instanceof OscdCheckbox)) {
            return;
        }
        const { checked } = e.target;
        const selected = this.validators
            .map(validator => validator.id)
            .filter(validatorId => validatorId === id ? checked : this.selected.includes(validatorId));
        this.dispatchEvent(new CustomEvent('validators-change', {
            detail: selected,
            bubbles: true,
            composed: true,
        }));
    }
    handleToggleReport() {
        this.dispatchEvent(new CustomEvent('toggle-report', { bubbles: true, composed: true }));
    }
    renderSummary() {
        switch (this.summary) {
            case 'clean':
                return this.noteCount > 0
                    ? html `<oscd-text-button
              class="summary clean"
              @click=${this.handleToggleReport}
            >
              <oscd-icon slot="icon">check_circle</oscd-icon>
              ${`Valid · ${this.noteCount} ${this.noteCount === 1 ? 'note' : 'notes'}`}
            </oscd-text-button>`
                    : html `<span class="summary clean"
              ><oscd-icon>check_circle</oscd-icon>Valid</span
            >`;
            case 'findings':
                return html `<oscd-text-button
          class="summary error"
          @click=${this.handleToggleReport}
        >
          Errors: ${this.findingCount}
        </oscd-text-button>`;
            case 'failed':
                return html `<oscd-text-button
          class="summary error"
          @click=${this.handleToggleReport}
        >
          Validation failed
        </oscd-text-button>`;
            default:
                return nothing;
        }
    }
    renderChecksMenu() {
        return html `<div
      id="validator-menu"
      class="menu"
      role="group"
      aria-label="Validators"
    >
      ${this.validators.map(validator => html `<label>
          <oscd-checkbox
            .checked=${this.selected.includes(validator.id)}
            @change=${(e) => this.handleSelectionChange(validator.id, e)}
          ></oscd-checkbox>
          ${validator.label}
        </label>`)}
    </div>`;
    }
    render() {
        const hasChecks = this.validators.length > 1;
        return html `
      <div class="split" @keydown=${this.handleKeydown}>
        <oscd-outlined-button
          class=${hasChecks ? 'primary' : ''}
          ?disabled=${this.running ||
            this.disabled ||
            (this.validators.length > 0 && this.selected.length === 0)}
          aria-busy=${this.running ? 'true' : 'false'}
          @click=${this.handleValidate}
        >
          ${this.running
            ? html `<oscd-circular-progress
                slot="icon"
                indeterminate
              ></oscd-circular-progress>`
            : nothing}
          Validate
        </oscd-outlined-button>
        ${hasChecks
            ? html `<oscd-outlined-icon-button
                class="trigger"
                aria-label="Choose validators"
                aria-controls="validator-menu"
                aria-expanded=${this.menuOpen ? 'true' : 'false'}
                ?disabled=${this.running}
                @click=${this.handleToggleMenu}
              >
                <svg viewBox="0 -960 960 960" width="24" height="24">
                  <path d="M480-360 280-560h400L480-360Z" fill="currentColor" />
                </svg>
              </oscd-outlined-icon-button>
              ${this.menuOpen ? this.renderChecksMenu() : nothing}`
            : nothing}
      </div>
      <span class="status" role="status" aria-live="polite">
        ${this.renderSummary()}
      </span>
    `;
    }
}
ValidationActions.scopedElements = {
    'oscd-outlined-button': OscdOutlinedButton,
    'oscd-outlined-icon-button': OscdOutlinedIconButton,
    'oscd-text-button': OscdTextButton,
    'oscd-circular-progress': OscdCircularProgress,
    'oscd-checkbox': OscdCheckbox,
    'oscd-icon': OscdIcon,
};
ValidationActions.styles = css `
    * {
      --md-circular-progress-size: 24px;
      --_error: var(--oscd-validation-error-color, #b3261e);
      --_success: var(--oscd-validation-success-color, #1b6d2f);
    }

    :host {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .split {
      position: relative;
      display: inline-flex;
      align-items: center;
    }

    .primary {
      --md-outlined-button-container-shape-start-end: 0;
      --md-outlined-button-container-shape-end-end: 0;
    }

    .trigger {
      margin-inline-start: -1px;
      --md-outlined-icon-button-container-shape-start-start: 0;
      --md-outlined-icon-button-container-shape-end-start: 0;
    }

    .menu {
      position: absolute;
      z-index: 10;
      top: 100%;
      left: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 4px;
      padding: 8px 12px;
      font-size: 0.875rem;
      white-space: nowrap;
      background: var(--md-sys-color-surface-container, #f3edf7);
      color: var(--md-sys-color-on-surface, #1d1b20);
      border: 1px solid var(--md-sys-color-outline-variant, #c4c7c5);
      border-radius: 4px;
    }

    .menu label {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .summary {
      font-family: var(
        --md-sys-typescale-label-large-font,
        var(--oscd-theme-text-font, sans-serif)
      );
      font-size: 0.875rem;
      font-weight: 500;
      white-space: nowrap;
    }

    .clean {
      color: var(--_success);
    }

    span.clean {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    oscd-text-button.clean {
      --md-text-button-label-text-color: var(--_success);
      --md-text-button-hover-label-text-color: var(--_success);
      --md-text-button-focus-label-text-color: var(--_success);
      --md-text-button-pressed-label-text-color: var(--_success);
    }

    .error {
      --md-text-button-label-text-color: var(--_error);
      --md-text-button-hover-label-text-color: var(--_error);
      --md-text-button-focus-label-text-color: var(--_error);
      --md-text-button-pressed-label-text-color: var(--_error);
    }
  `;
export default ValidationActions;
__decorate([
    property({ attribute: false })
], ValidationActions.prototype, "validators", void 0);
__decorate([
    property({ attribute: false })
], ValidationActions.prototype, "selected", void 0);
__decorate([
    property({ type: Boolean })
], ValidationActions.prototype, "running", void 0);
__decorate([
    property({ type: Boolean })
], ValidationActions.prototype, "disabled", void 0);
__decorate([
    property({ type: String })
], ValidationActions.prototype, "summary", void 0);
__decorate([
    property({ type: Number })
], ValidationActions.prototype, "findingCount", void 0);
__decorate([
    property({ type: Number })
], ValidationActions.prototype, "noteCount", void 0);
__decorate([
    state()
], ValidationActions.prototype, "menuOpen", void 0);
__decorate([
    query('.trigger')
], ValidationActions.prototype, "trigger", void 0);
__decorate([
    query('.menu oscd-checkbox')
], ValidationActions.prototype, "firstCheck", void 0);
//# sourceMappingURL=validation-actions.js.map