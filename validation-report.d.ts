import { LitElement } from 'lit';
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
    source?: {
        nsd: string;
        docName: string;
    };
    /** Original diagnostic, kept for later enrichment and debugging. */
    raw?: unknown;
}
/** Errors and warnings; notes (`info`) are shown apart and not counted. */
export declare function isProblem(finding: Finding): boolean;
type FindingSource = NonNullable<Finding['source']>;
/** A finding that several namespaces share, with the namespaces it was checked against. */
export interface MergedFinding {
    finding: Finding;
    sources: FindingSource[];
}
/** Findings that differ only by source become one, keeping every source. */
export declare function mergeFindings(findings: Finding[]): MergedFinding[];
declare const ValidationReport_base: typeof LitElement & import("@open-wc/dedupe-mixin").Constructor<import("@open-wc/scoped-elements/types.js").ScopedElementsHost> & import("@open-wc/scoped-elements/types.js").ScopedElementsHostConstructor;
export default class ValidationReport extends ValidationReport_base {
    static scopedElements: {
        'oscd-text-button': typeof OscdTextButton;
    };
    findings: Finding[];
    /** Section titles by validator ID; also fixes the section order. */
    labels: Record<string, string>;
    /** One reason per validator that could not complete; shown alongside any findings. */
    failures: string[];
    /** The text has changed since this report was produced. */
    stale: boolean;
    private height;
    private maxHeight;
    private dragStart?;
    private readonly resizeObserver;
    connectedCallback(): void;
    disconnectedCallback(): void;
    private handleClose;
    private handleSelectFinding;
    private handleSplitterPointerDown;
    private handleSplitterPointerMove;
    private handleSplitterPointerEnd;
    private handleSplitterKeyDown;
    /** The element whose height the report shares with its sibling pane. */
    private get container();
    private updateMaxHeight;
    /** The preferred height kept within the current bounds. */
    private get shownHeight();
    private setHeight;
    private get problems();
    private get notes();
    /** Problems per validator, in the order of `labels`, each sorted by line. */
    private get sections();
    private renderNamespaces;
    private renderFinding;
    private renderBody;
    render(): import("lit-html").TemplateResult<1>;
    static styles: import("lit").CSSResult;
}
export {};
