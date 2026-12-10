import { __decorate } from "tslib";
import { LitElement, html, css, nothing } from 'lit';
import { property } from 'lit/decorators.js';
import { ScopedElementsMixin } from '@open-wc/scoped-elements/lit-element.js';
import { OscdOutlinedButton } from '@omicronenergy/oscd-ui/button/OscdOutlinedButton.js';
import { OscdOutlinedSplitButton } from '@omicronenergy/oscd-ui/split-button/OscdOutlinedSplitButton.js';
import { OscdMenuCheckboxItem } from '@omicronenergy/oscd-ui/menu/OscdMenuCheckboxItem.js';
import { OscdTextButton } from '@omicronenergy/oscd-ui/button/OscdTextButton.js';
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
    }
    handleValidate() {
        this.dispatchEvent(new CustomEvent('validate', { bubbles: true, composed: true }));
    }
    handleSelectionChange(id, e) {
        if (!(e.currentTarget instanceof OscdMenuCheckboxItem)) {
            return;
        }
        const { checked } = e.currentTarget;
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
    renderButtonContent() {
        return html `
      ${this.running
            ? html `<oscd-circular-progress
            slot="icon"
            indeterminate
          ></oscd-circular-progress>`
            : nothing}
      Validate
    `;
    }
    render() {
        const hasChecks = this.validators.length > 1;
        const primaryDisabled = this.disabled ||
            (this.validators.length > 0 && this.selected.length === 0);
        return html `
      ${hasChecks
            ? html `<oscd-outlined-split-button
            .disabled=${this.running}
            .primaryDisabled=${primaryDisabled}
            menu-label="Choose validators"
            aria-busy=${this.running ? 'true' : 'false'}
            @action=${this.handleValidate}
          >
            ${this.renderButtonContent()}
            ${this.validators.map(validator => html `<oscd-menu-checkbox-item
                slot="menu-item"
                keep-open
                .checked=${this.selected.includes(validator.id)}
                @change=${(e) => this.handleSelectionChange(validator.id, e)}
              >
                <span slot="headline">${validator.label}</span>
              </oscd-menu-checkbox-item>`)}
          </oscd-outlined-split-button>`
            : html `<oscd-outlined-button
            .disabled=${this.running || primaryDisabled}
            aria-busy=${this.running ? 'true' : 'false'}
            @click=${this.handleValidate}
          >
            ${this.renderButtonContent()}
          </oscd-outlined-button>`}
      <span class="status" role="status" aria-live="polite">
        ${this.renderSummary()}
      </span>
    `;
    }
}
ValidationActions.scopedElements = {
    'oscd-outlined-button': OscdOutlinedButton,
    'oscd-outlined-split-button': OscdOutlinedSplitButton,
    'oscd-menu-checkbox-item': OscdMenuCheckboxItem,
    'oscd-text-button': OscdTextButton,
    'oscd-circular-progress': OscdCircularProgress,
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
//# sourceMappingURL=validation-actions.js.map