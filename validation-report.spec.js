import { expect, fixture, html, oneEvent, waitUntil } from '@open-wc/testing';
import { sendKeys } from '@web/test-runner-commands';
import ValidationReport from './validation-report.js';
customElements.define('oscd-validation-report', ValidationReport);
const findings = [
    {
        validatorId: 'schema',
        severity: 'error',
        message: "Element 'Header': missing attribute 'id'.",
        location: { line: 3 },
    },
    { validatorId: 'schema', severity: 'warning', message: 'No position.' },
];
describe('oscd-validation-report', () => {
    let report;
    const separator = () => report.shadowRoot.querySelector('[role="separator"]');
    const height = () => Number(separator().getAttribute('aria-valuenow'));
    beforeEach(async () => {
        report = await fixture(html `
      <div style="height: 600px">
        <oscd-validation-report .findings=${findings}></oscd-validation-report>
      </div>
    `).then(host => host.querySelector('oscd-validation-report'));
    });
    it('lists findings, showing a line only when one is known', () => {
        const items = report.shadowRoot.querySelectorAll('.findings li');
        expect(items).to.have.length(2);
        expect(items[0].textContent).to.contain("missing attribute 'id'");
        expect(items[0].querySelector('.location')?.textContent).to.equal('line 3');
        expect(items[1].querySelector('.location')).to.equal(null);
    });
    it('shows notes apart from errors, uncounted, and the source as a tooltip', async () => {
        report.findings = [
            {
                ...findings[0],
                source: { nsd: 'IEC 61850-7-4:2007B', docName: '74.nsd' },
            },
            { validatorId: 'template', severity: 'info', message: 'Not checked.' },
        ];
        await report.updateComplete;
        const root = report.shadowRoot;
        expect(root.querySelectorAll('.findings:not(.notes) li')).to.have.length(1);
        expect(root.querySelectorAll('.notes li')).to.have.length(1);
        expect(root.querySelector('.notes li')?.textContent).to.contain('Not checked.');
        expect(root.querySelector('h2')?.textContent?.trim()).to.equal('Errors: 1');
        expect(root.querySelector('.findings:not(.notes) .namespace')?.getAttribute('title')).to.equal('Checked against IEC 61850-7-4:2007B (74.nsd)');
        expect(root.querySelector('.findings:not(.notes) .namespace')?.textContent).to.equal('IEC 61850-7-4:2007B');
        expect(root.querySelectorAll('.notes .namespace')).to.have.length(0);
    });
    it('groups by validator, sorts by line and merges findings across namespaces', async () => {
        const at = (line, nsd) => ({
            validatorId: 'template',
            severity: 'error',
            message: `Problem at ${line}`,
            location: { line },
            ...(nsd === undefined ? {} : { source: { nsd, docName: `${nsd}.nsd` } }),
        });
        report.labels = { schema: 'Schema', template: 'Templates' };
        report.findings = [
            at(9, 'A'),
            at(2, 'A'),
            at(9, 'B'),
            { validatorId: 'schema', severity: 'error', message: 'S', location: { line: 50 } },
            { validatorId: 'template', severity: 'info', message: 'Note.' },
        ];
        await report.updateComplete;
        const root = report.shadowRoot;
        const titles = Array.from(root.querySelectorAll('h3')).map(h => h.textContent?.trim());
        const rows = Array.from(root.querySelectorAll('.findings:not(.notes) li'));
        expect(titles).to.deep.equal(['Schema (1)', 'Templates (2)', 'Notes (1)']);
        expect(rows.map(row => row.querySelector('.location')?.textContent)).to.deep.equal([
            'line 50',
            'line 2',
            'line 9',
        ]);
        expect(rows[2].querySelectorAll('.namespace')).to.have.length(2);
        expect(root.querySelector('h2')?.textContent?.trim()).to.equal('Errors: 3');
    });
    it('selects a finding that has a location, and not one without', async () => {
        const buttons = report.shadowRoot.querySelectorAll('.finding');
        expect(buttons).to.have.length(1);
        setTimeout(() => buttons[0].click());
        const event = await oneEvent(report, 'finding-select');
        expect(event.detail).to.equal(findings[0]);
    });
    it('lists each failure alongside findings when the run failed', async () => {
        report.failures = ['Schema: No bundled schema.', 'Templates: Too old.'];
        await report.updateComplete;
        const failures = report.shadowRoot.querySelectorAll('.failures li');
        expect(Array.from(failures, li => li.textContent)).to.deep.equal([
            'Schema: No bundled schema.',
            'Templates: Too old.',
        ]);
        expect(report.shadowRoot.querySelectorAll('.findings li').length).to.equal(2);
        expect(report.shadowRoot.querySelector('h2')?.textContent?.trim())
            .to.equal('Errors: 2');
    });
    it('shows only the reason when a failed run has no findings', async () => {
        report.findings = [];
        report.failures = ['Schema: No bundled schema.'];
        await report.updateComplete;
        expect(report.shadowRoot.querySelectorAll('.findings li').length).to.equal(0);
        expect(report.shadowRoot.querySelector('h2')?.textContent?.trim())
            .to.equal('Validation failed');
    });
    it('flags a report whose text has since changed', async () => {
        expect(report.shadowRoot.querySelector('.stale')).to.equal(null);
        report.stale = true;
        await report.updateComplete;
        expect(report.shadowRoot.querySelector('.stale')).to.not.equal(null);
    });
    it('asks to be closed', async () => {
        setTimeout(() => report.shadowRoot.querySelector('oscd-text-button').click());
        await oneEvent(report, 'close');
    });
    it('resizes from the keyboard within its bounds', async () => {
        const initial = height();
        separator().focus();
        await sendKeys({ press: 'ArrowUp' });
        await report.updateComplete;
        expect(height()).to.equal(initial + 16);
        await sendKeys({ press: 'Home' });
        await report.updateComplete;
        expect(height()).to.equal(96);
        await sendKeys({ press: 'End' });
        await report.updateComplete;
        expect(height()).to.equal(Number(separator().getAttribute('aria-valuemax')));
        expect(height()).to.be.lessThan(600);
    });
    it('follows the container height without losing the preferred height', async () => {
        const container = report.parentElement;
        const initial = height();
        container.style.height = '250px';
        await waitUntil(() => height() === 250 - 128, 'did not shrink');
        container.style.height = '600px';
        await waitUntil(() => height() === initial, 'did not restore');
    });
    it('resizes by dragging the separator', async () => {
        const initial = height();
        const init = { pointerId: 1, button: 0, bubbles: true };
        separator().dispatchEvent(new PointerEvent('pointerdown', { ...init, clientY: 300 }));
        separator().dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 260 }));
        separator().dispatchEvent(new PointerEvent('pointerup', init));
        separator().dispatchEvent(new PointerEvent('pointermove', { ...init, clientY: 100 }));
        await report.updateComplete;
        expect(height()).to.equal(initial + 40);
    });
});
//# sourceMappingURL=validation-report.spec.js.map