import { LitElement, type PropertyValues } from 'lit';
import { OscdOutlinedButton } from '@omicronenergy/oscd-ui/button/OscdOutlinedButton.js';
import { OscdOutlinedIconButton } from '@omicronenergy/oscd-ui/iconbutton/OscdOutlinedIconButton.js';
import { OscdTextButton } from '@omicronenergy/oscd-ui/button/OscdTextButton.js';
import { OscdCheckbox } from '@omicronenergy/oscd-ui/checkbox/OscdCheckbox.js';
import { OscdIcon } from '@omicronenergy/oscd-ui/icon/OscdIcon.js';
import { OscdCircularProgress } from '@omicronenergy/oscd-ui/progress/OscdCircularProgress.js';
export interface ValidatorOption {
    id: string;
    label: string;
}
export type ValidationSummary = 'clean' | 'findings' | 'failed';
declare const ValidationActions_base: typeof LitElement & import("@open-wc/dedupe-mixin").Constructor<import("@open-wc/scoped-elements/types.js").ScopedElementsHost> & import("@open-wc/scoped-elements/types.js").ScopedElementsHostConstructor;
export default class ValidationActions extends ValidationActions_base {
    static scopedElements: {
        'oscd-outlined-button': typeof OscdOutlinedButton;
        'oscd-outlined-icon-button': typeof OscdOutlinedIconButton;
        'oscd-text-button': typeof OscdTextButton;
        'oscd-circular-progress': typeof OscdCircularProgress;
        'oscd-checkbox': typeof OscdCheckbox;
        'oscd-icon': typeof OscdIcon;
    };
    /** Validators the user can choose from. */
    validators: ValidatorOption[];
    /** IDs of the validators a run will use. */
    selected: string[];
    running: boolean;
    disabled: boolean;
    /** Outcome of the latest run; leave undefined while it does not apply. */
    summary?: ValidationSummary;
    findingCount: number;
    /** Info notes of the latest run; when valid, they stay reachable. */
    noteCount: number;
    private menuOpen;
    private trigger?;
    private firstCheck?;
    connectedCallback(): void;
    protected updated(changedProps: PropertyValues): Promise<void>;
    disconnectedCallback(): void;
    private handleValidate;
    private readonly handleOutsideClick;
    private handleKeydown;
    private handleToggleMenu;
    private handleSelectionChange;
    private handleToggleReport;
    private renderSummary;
    private renderChecksMenu;
    render(): import("lit-html").TemplateResult<1>;
    static styles: import("lit").CSSResult;
}
export {};
