import { LitElement, html, css, nothing, type PropertyValueMap } from 'lit';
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
import {
  SCHEMA_VALIDATOR_ID,
  validateSchema,
} from './validation/schema/schema-validator.js';
import {
  TEMPLATE_VALIDATOR_ID,
  validateTemplate,
} from './validation/template/template-validator.js';

import type { EditV2, Transactor } from '@openscd/oscd-api';
import type { AceGlobal } from '@omicronenergy/oscd-ui/ace-editor/OscdAceEditor.js';
import type {
  ValidationSummary,
  ValidatorOption,
} from './validation-actions.js';
import type { Validate } from './validation/run-validator.js';
import type { Finding } from './validation-report.js';

interface ValidationRun {
  /** Editor text the outcomes belong to. */
  text: string;
  documentGeneration: number;
  findings: Finding[];
  /** Reasons of validators that could not complete, kept apart from findings. */
  failures: string[];
}

const VALIDATORS: (ValidatorOption & { run: Validate })[] = [
  { id: SCHEMA_VALIDATOR_ID, label: 'Schema', run: validateSchema },
  { id: TEMPLATE_VALIDATOR_ID, label: 'Templates', run: validateTemplate },
];

/** Stored values naming unknown validators are dropped; unusable ones reset. */
function deserializeSelectedValidators(raw: string): string[] {
  const stored: unknown = JSON.parse(raw);
  if (!Array.isArray(stored)) {
    return [SCHEMA_VALIDATOR_ID];
  }
  const known = VALIDATORS.map(validator => validator.id).filter(id =>
    stored.includes(id),
  );
  // An explicit empty choice is kept; only unusable values reset.
  return known.length > 0 || stored.length === 0 ? known : [SCHEMA_VALIDATOR_ID];
}

export default class OscdEditorSource extends ScopedElementsMixin(LitElement) {
  static scopedElements = {
    'oscd-ace-editor': OscdAceEditor,
    'oscd-filled-split-button': OscdFilledSplitButton,
    'oscd-menu-checkbox-item': OscdMenuCheckboxItem,
    'oscd-warn-dialog': OscdWarnDialog,
    'oscd-validation-actions': ValidationActions,
    'oscd-validation-report': ValidationReport,
  };

  @property({ type: Object })
  editor!: Transactor<EditV2>;

  @property({ type: Object })
  docs!: Record<string, XMLDocument>;

  @property({ type: Object })
  doc?: XMLDocument;

  @property({ type: String })
  docName?: string;

  @property({ attribute: false })
  docVersion?: unknown;

  @property({ type: String })
  locale?: string;

  @property({ type: Number })
  editCount = -1;

  @state()
  xmlText: string = '';

  @state()
  private dirty = false;

  @state()
  private validating = false;

  @state()
  private lastRun?: ValidationRun;

  @state()
  @localstorage<string[]>({
    default: [SCHEMA_VALIDATOR_ID],
    deserializer: deserializeSelectedValidators,
  })
  private selectedValidators: string[] = [SCHEMA_VALIDATOR_ID];

  @state()
  @localstorage<boolean>({
    default: false,
    deserializer: raw => JSON.parse(raw) === true,
  })
  private formatOnApply = false;

  @state()
  private reportOpen = false;

  @query('oscd-ace-editor')
  oscdAceEditor!: OscdAceEditor;

  @query('oscd-warn-dialog')
  warnDialog!: OscdWarnDialog;

  private initialXmlText = '';

  private documentGeneration = 0;

  private annotationSession?: AceGlobal.Ace.EditSession;

  private reportAnnotations: AceGlobal.Ace.Annotation[] = [];

  constructor() {
    super();
    // localstorage keys its entries by host id.
    this.id ||= 'oscd-editor-source';
  }

  protected async firstUpdated(): Promise<void> {
    // oscd-ui scrolls the toolbar controls and a classic scrollbar makes them taller than our actions, so the two rows no longer line up.
    await this.oscdAceEditor.updateComplete;
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('.toolbar-controls { scrollbar-width: none; }');
    const root = this.oscdAceEditor.shadowRoot;
    if (root !== null) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    }
  }

  protected willUpdate(changedProps: PropertyValueMap<OscdEditorSource>): void {
    if (changedProps.has('doc') || changedProps.has('docName')) {
      this.documentGeneration += 1;
    }
    if (
      changedProps.has('doc') ||
      changedProps.has('docName') ||
      changedProps.has('docVersion') ||
      changedProps.has('editCount')
    ) {
      this.xmlText = this.doc
        ? new XMLSerializer().serializeToString(this.doc)
        : '';
      this.initialXmlText = this.xmlText;
      this.dirty = false;
    }
  }

  protected updated(changedProps: Map<PropertyKey, unknown>): void {
    if (
      changedProps.has('xmlText') ||
      changedProps.has('lastRun') ||
      changedProps.has('doc') ||
      changedProps.has('docName')
    ) {
      this.updateReportAnnotations();
    }
  }

  disconnectedCallback(): void {
    this.annotationSession?.off('changeAnnotation', this.handleAnnotationsChange);
    this.annotationSession?.off('change', this.handleEditorTextChange);
    this.setReportAnnotations([]);
    this.annotationSession = undefined;
    super.disconnectedCallback();
  }

  private handleEditorReady(): void {
    const session = this.oscdAceEditor.editor?.session;
    if (session === undefined || session === this.annotationSession) {
      return;
    }
    this.annotationSession = session;
    session.on('changeAnnotation', this.handleAnnotationsChange);
    session.on('change', this.handleEditorTextChange);
    this.updateReportAnnotations();
  }

  private handleAnnotationsChange = (): void => {
    const session = this.annotationSession;
    if (session === undefined || this.reportAnnotations.length === 0) {
      return;
    }
    const annotations = session.getAnnotations();
    const present = new Set(annotations);
    // Ace's XML worker replaces annotations; restore ours without duplicating them.
    const missing = this.reportAnnotations.filter(item => !present.has(item));
    if (missing.length > 0) {
      session.setAnnotations([...annotations, ...missing]);
    }
  };

  private handleEditorTextChange = (): void => {
    this.updateReportAnnotations(true);
  };

  private handleAceChange(e: CustomEvent<string>): void {
    if (typeof e.detail !== 'string') {
      return;
    }
    this.xmlText = e.detail;
    this.dirty = this.xmlText !== this.initialXmlText;
  }

  private async handleValidate(): Promise<void> {
    if (this.validating) {
      return;
    }

    const text = this.xmlText;
    const run: ValidationRun = {
      text,
      documentGeneration: this.documentGeneration,
      findings: [],
      failures: [],
    };
    const context = { docs: this.docs ?? {} };
    this.validating = true;
    // Let the busy state paint before validators that work synchronously.
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    const selected = VALIDATORS.filter(validator =>
      this.selectedValidators.includes(validator.id),
    );
    const outcomes = await Promise.all(
      selected.map(async validator => ({
        label: validator.label,
        outcome: await runValidator(validator.run, text, context),
      })),
    );
    this.validating = false;

    outcomes.forEach(({ label, outcome }) => {
      if (outcome.status === 'failed') {
        run.failures.push(`${label}: ${outcome.reason}`);
      } else {
        run.findings.push(...outcome.findings);
      }
    });
    this.lastRun = run;
    // Problems and failures need attention; notes alone do not open the panel.
    this.reportOpen = run.failures.length > 0 || run.findings.some(isProblem);
  }

  private handleValidatorsChange(e: CustomEvent<string[]>): void {
    this.selectedValidators = e.detail;
  }

  private handleFormatOnApplyChange(event: Event): void {
    if (event.currentTarget instanceof OscdMenuCheckboxItem) {
      this.formatOnApply = event.currentTarget.checked;
    }
  }

  private handleToggleReport(): void {
    this.reportOpen = !this.reportOpen;
  }

  private handleCloseReport(): void {
    this.reportOpen = false;
  }

  private handleSelectFinding(e: CustomEvent<Finding>): void {
    const editor = this.oscdAceEditor?.editor;
    const location = e.detail.location;
    if (editor === undefined || location === undefined) {
      return;
    }
    editor.gotoLine(location.line, Math.max(0, (location.column ?? 1) - 1), true);
    editor.focus();
  }

  private updateReportAnnotations(textChanged = false): void {
    const run = this.lastRun;
    const labels = this.validatorLabels;
    const stale =
      textChanged ||
      run?.text !== this.xmlText ||
      run?.text !== this.annotationSession?.getValue();
    const findings =
      run !== undefined &&
      run.documentGeneration === this.documentGeneration
        ? mergeFindings(run.findings.filter(isProblem))
        : [];
    this.setReportAnnotations(
      findings.flatMap(({ finding }) => {
        const { location, severity, message, validatorId } = finding;
        return location === undefined
          ? []
          : [{
            row: location.line - 1,
            column: Math.max(0, (location.column ?? 1) - 1),
            type: severity,
            text: `${stale ? 'Out of date: ' : ''}${labels[validatorId] ?? validatorId}: ${message}`,
          }];
      }),
    );
  }

  private setReportAnnotations(annotations: AceGlobal.Ace.Annotation[]): void {
    const session = this.annotationSession;
    const previous = new Set(this.reportAnnotations);
    this.reportAnnotations = annotations;
    if (session !== undefined) {
      const current = session.getAnnotations();
      const combined = [
        ...current.filter(item => !previous.has(item)),
        ...annotations,
      ];
      if (
        combined.length !== current.length ||
        combined.some((item, index) => item !== current[index])
      ) {
        session.setAnnotations(combined);
      }
    }
  }

  private parseXml(text: string): XMLDocument | undefined {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(text, 'application/xml');
    const parseError = parsed.querySelector('parsererror');
    if (parseError) {
      const errorMsg =
        parseError.querySelector('div')?.textContent ||
        'Unknown XML parsing error';

      this.warnDialog?.warning({
        heading: 'Invalid XML',
        message: errorMsg,
        onOk: () => {},
      });
      return undefined;
    }
    return parsed;
  }

  applyChanges(): void {
    if (!this.xmlText || !this.docName) {
      return;
    }

    let parsed = this.parseXml(this.xmlText);
    if (parsed === undefined) {
      return;
    }
    //Notice, we're doing this AFTER already parsing. This is by design.
    //In cases where the previous parseXml() fails to return a document,
    //the XML is malformed and we must NOT touch/format anything until the
    //user corrects this. It unfortunately means we need to re-parse, but
    //thats a lot safer than attempting a format of malformed XML.
    if (this.formatOnApply) {
      this.oscdAceEditor.format();
      parsed = this.parseXml(this.xmlText);
      if (parsed === undefined) {
        return;
      }
    }

    if (this.doc?.documentElement) {
      this.dispatchEvent(
        newEditEventV2(
          [
            { node: this.doc?.documentElement },
            {
              node: parsed?.documentElement,
              parent: this.doc,
              reference: null,
            },
          ],
          {
            title: 'XML Text Edit',
            squash: true,
          },
        ),
      );
      this.dirty = false;
      this.initialXmlText = this.xmlText;
    }
  }

  private get validationSummary(): ValidationSummary | undefined {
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

  private get validatorLabels(): Record<string, string> {
    return Object.fromEntries(
      VALIDATORS.map(validator => [validator.id, validator.label]),
    );
  }

  private renderReport() {
    const run = this.lastRun;
    if (!this.reportOpen || run === undefined) {
      return nothing;
    }
    return html`<oscd-validation-report
      .findings=${run.findings}
      .labels=${this.validatorLabels}
      .failures=${run.failures}
      .stale=${this.lastRun?.text !== this.xmlText}
      @close=${this.handleCloseReport}
      @finding-select=${this.handleSelectFinding}
    ></oscd-validation-report>`;
  }

  render() {
    return html`
      <oscd-ace-editor
        .value=${this.xmlText}
        .toolbar=${true}
        @ready=${this.handleEditorReady}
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

  static styles = css`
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
}
