import { __decorate } from "tslib";
import { LitElement, html, css, nothing } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { ScopedElementsMixin } from '@open-wc/scoped-elements/lit-element.js';
import { newEditEventV2 } from '@openscd/oscd-api/utils.js';
import { localstorage } from '@omicronenergy/oscd-ui/decorators/localstorage.js';
import { OscdFilledSplitButton } from '@omicronenergy/oscd-ui/split-button/OscdFilledSplitButton.js';
import { OscdMenuCheckboxItem } from '@omicronenergy/oscd-ui/menu/OscdMenuCheckboxItem.js';
import { OscdAceEditor } from '@omicronenergy/oscd-ui/ace-editor/OscdAceEditor.js';
import { OscdWarnDialog } from '@omicronenergy/oscd-ui/dialog/warning/OscdWarnDialog.js';
import ValidationActions from './validation-actions.js';
import ValidationReport, { isProblem, mergeFindings } from './validation-report.js';
import { runValidator } from './validation/run-validator.js';
import { SCHEMA_VALIDATOR_ID, validateSchema, } from './validation/schema/schema-validator.js';
import { TEMPLATE_VALIDATOR_ID, validateTemplate, } from './validation/template/template-validator.js';
const VALIDATORS = [
    { id: SCHEMA_VALIDATOR_ID, label: 'Schema', run: validateSchema },
    { id: TEMPLATE_VALIDATOR_ID, label: 'Templates', run: validateTemplate },
];
/** Stored values naming unknown validators are dropped; unusable ones reset. */
function deserializeSelectedValidators(raw) {
    const stored = JSON.parse(raw);
    if (!Array.isArray(stored)) {
        return [SCHEMA_VALIDATOR_ID];
    }
    const known = VALIDATORS.map(validator => validator.id).filter(id => stored.includes(id));
    // An explicit empty choice is kept; only unusable values reset.
    return known.length > 0 || stored.length === 0 ? known : [SCHEMA_VALIDATOR_ID];
}
class OscdEditorSource extends ScopedElementsMixin(LitElement) {
    constructor() {
        super();
        this.editCount = -1;
        this.xmlText = '';
        this.dirty = false;
        this.validating = false;
        this.selectedValidators = [SCHEMA_VALIDATOR_ID];
        this.formatOnApply = false;
        this.reportOpen = false;
        this.initialXmlText = '';
        // localstorage keys its entries by host id.
        this.id ||= 'oscd-editor-source';
    }
    async firstUpdated() {
        // oscd-ui scrolls the toolbar controls and a classic scrollbar makes them taller than our actions, so the two rows no longer line up.
        await this.oscdAceEditor.updateComplete;
        const sheet = new CSSStyleSheet();
        sheet.replaceSync('.toolbar-controls { scrollbar-width: none; }');
        const root = this.oscdAceEditor.shadowRoot;
        if (root !== null) {
            root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
        }
    }
    willUpdate(changedProps) {
        if (changedProps.has('doc') ||
            changedProps.has('docName') ||
            changedProps.has('docVersion') ||
            changedProps.has('editCount')) {
            this.xmlText = this.doc
                ? new XMLSerializer().serializeToString(this.doc)
                : '';
            this.initialXmlText = this.xmlText;
            this.dirty = false;
        }
    }
    handleAceChange(e) {
        if (typeof e.detail !== 'string') {
            return;
        }
        this.xmlText = e.detail;
        this.dirty = this.xmlText !== this.initialXmlText;
    }
    async handleValidate() {
        if (this.validating) {
            return;
        }
        const text = this.xmlText;
        const context = { docs: this.docs ?? {} };
        this.validating = true;
        // Let the busy state paint before validators that work synchronously.
        await new Promise((resolve) => {
            setTimeout(resolve, 0);
        });
        const selected = VALIDATORS.filter(validator => this.selectedValidators.includes(validator.id));
        const outcomes = await Promise.all(selected.map(async (validator) => ({
            label: validator.label,
            outcome: await runValidator(validator.run, text, context),
        })));
        this.validating = false;
        const run = { text, findings: [], failures: [] };
        outcomes.forEach(({ label, outcome }) => {
            if (outcome.status === 'failed') {
                run.failures.push(`${label}: ${outcome.reason}`);
            }
            else {
                run.findings.push(...outcome.findings);
            }
        });
        this.lastRun = run;
        // Problems and failures need attention; notes alone do not open the panel.
        this.reportOpen = run.failures.length > 0 || run.findings.some(isProblem);
    }
    handleValidatorsChange(e) {
        this.selectedValidators = e.detail;
    }
    handleFormatOnApplyChange(event) {
        if (event.currentTarget instanceof OscdMenuCheckboxItem) {
            this.formatOnApply = event.currentTarget.checked;
        }
    }
    handleToggleReport() {
        this.reportOpen = !this.reportOpen;
    }
    handleCloseReport() {
        this.reportOpen = false;
    }
    handleSelectFinding(e) {
        const editor = this.oscdAceEditor?.editor;
        const location = e.detail.location;
        if (editor === undefined || location === undefined) {
            return;
        }
        editor.gotoLine(location.line, Math.max(0, (location.column ?? 1) - 1), true);
        editor.focus();
    }
    parseXml(text) {
        const parser = new DOMParser();
        const parsed = parser.parseFromString(text, 'application/xml');
        const parseError = parsed.querySelector('parsererror');
        if (parseError) {
            const errorMsg = parseError.querySelector('div')?.textContent ||
                'Unknown XML parsing error';
            this.warnDialog?.warning({
                heading: 'Invalid XML',
                message: errorMsg,
                onOk: () => { },
            });
            return undefined;
        }
        return parsed;
    }
    applyChanges() {
        if (!this.xmlText || !this.docName) {
            return;
        }
        let parsed = this.parseXml(this.xmlText);
        if (parsed === undefined) {
            return;
        }
        if (this.formatOnApply) {
            this.oscdAceEditor.format();
            parsed = this.parseXml(this.xmlText);
            if (parsed === undefined) {
                return;
            }
        }
        if (this.doc?.documentElement) {
            this.dispatchEvent(newEditEventV2([
                { node: this.doc?.documentElement },
                {
                    node: parsed?.documentElement,
                    parent: this.doc,
                    reference: null,
                },
            ], {
                title: 'XML Text Edit',
                squash: true,
            }));
            this.dirty = false;
            this.initialXmlText = this.xmlText;
        }
    }
    get validationSummary() {
        const run = this.lastRun;
        if (run === undefined) {
            return undefined;
        }
        // A check that could not run outranks findings: the result is incomplete.
        if (run.failures.length > 0) {
            return 'failed';
        }
        if (run.findings.some(isProblem)) {
            return 'findings';
        }
        // A clean result only describes the text that was validated.
        return this.lastRun?.text === this.xmlText ? 'clean' : undefined;
    }
    get validatorLabels() {
        return Object.fromEntries(VALIDATORS.map(validator => [validator.id, validator.label]));
    }
    renderReport() {
        const run = this.lastRun;
        if (!this.reportOpen || run === undefined) {
            return nothing;
        }
        return html `<oscd-validation-report
      .findings=${run.findings}
      .labels=${this.validatorLabels}
      .failures=${run.failures}
      .stale=${this.lastRun?.text !== this.xmlText}
      @close=${this.handleCloseReport}
      @finding-select=${this.handleSelectFinding}
    ></oscd-validation-report>`;
    }
    render() {
        return html `
      <oscd-ace-editor
        .value=${this.xmlText}
        .toolbar=${true}
        @change=${this.handleAceChange}
      >
        <div slot="toolbar-actions" class="toolbar-actions">
          <oscd-validation-actions
            .running=${this.validating}
            .disabled=${this.xmlText === ''}
            .summary=${this.validationSummary}
            .findingCount=${mergeFindings(this.lastRun?.findings.filter(isProblem) ?? []).length}
            .noteCount=${this.lastRun?.findings.filter(finding => !isProblem(finding)).length ?? 0}
            .validators=${VALIDATORS}
            .selected=${this.selectedValidators}
            @validators-change=${this.handleValidatorsChange}
            @validate=${this.handleValidate}
            @toggle-report=${this.handleToggleReport}
          ></oscd-validation-actions>
          <oscd-filled-split-button
            .primaryDisabled=${!this.dirty}
            menu-label="Apply options"
            @action=${this.applyChanges}
          >
            Apply
            <oscd-menu-checkbox-item
              slot="menu-item"
              keep-open
              .checked=${this.formatOnApply}
              @change=${this.handleFormatOnApplyChange}
            >
              <span slot="headline">Format on Apply</span>
            </oscd-menu-checkbox-item>
          </oscd-filled-split-button>
        </div>
      </oscd-ace-editor>
      ${this.renderReport()}
      <oscd-warn-dialog></oscd-warn-dialog>
    `;
    }
}
OscdEditorSource.scopedElements = {
    'oscd-ace-editor': OscdAceEditor,
    'oscd-filled-split-button': OscdFilledSplitButton,
    'oscd-menu-checkbox-item': OscdMenuCheckboxItem,
    'oscd-warn-dialog': OscdWarnDialog,
    'oscd-validation-actions': ValidationActions,
    'oscd-validation-report': ValidationReport,
};
OscdEditorSource.styles = css `
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      overflow: hidden;
    }

    oscd-ace-editor {
      flex: 1 1 0;
      min-height: 0;
    }

    .toolbar-actions {
      display: flex;
      align-items: center;
      gap: 16px;
    }
  `;
export default OscdEditorSource;
__decorate([
    property({ type: Object })
], OscdEditorSource.prototype, "editor", void 0);
__decorate([
    property({ type: Object })
], OscdEditorSource.prototype, "docs", void 0);
__decorate([
    property({ type: Object })
], OscdEditorSource.prototype, "doc", void 0);
__decorate([
    property({ type: String })
], OscdEditorSource.prototype, "docName", void 0);
__decorate([
    property({ attribute: false })
], OscdEditorSource.prototype, "docVersion", void 0);
__decorate([
    property({ type: String })
], OscdEditorSource.prototype, "locale", void 0);
__decorate([
    property({ type: Number })
], OscdEditorSource.prototype, "editCount", void 0);
__decorate([
    state()
], OscdEditorSource.prototype, "xmlText", void 0);
__decorate([
    state()
], OscdEditorSource.prototype, "dirty", void 0);
__decorate([
    state()
], OscdEditorSource.prototype, "validating", void 0);
__decorate([
    state()
], OscdEditorSource.prototype, "lastRun", void 0);
__decorate([
    state(),
    localstorage({
        default: [SCHEMA_VALIDATOR_ID],
        deserializer: deserializeSelectedValidators,
    })
], OscdEditorSource.prototype, "selectedValidators", void 0);
__decorate([
    state(),
    localstorage({
        default: false,
        deserializer: raw => JSON.parse(raw) === true,
    })
], OscdEditorSource.prototype, "formatOnApply", void 0);
__decorate([
    state()
], OscdEditorSource.prototype, "reportOpen", void 0);
__decorate([
    query('oscd-ace-editor')
], OscdEditorSource.prototype, "oscdAceEditor", void 0);
__decorate([
    query('oscd-warn-dialog')
], OscdEditorSource.prototype, "warnDialog", void 0);
//# sourceMappingURL=oscd-editor-source.js.map