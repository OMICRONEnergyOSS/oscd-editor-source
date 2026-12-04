import { expect, fixture, html, oneEvent, waitUntil } from '@open-wc/testing';
import ValidationActions from './validation-actions.js';
customElements.define('oscd-validation-actions', ValidationActions);
describe('oscd-validation-actions', () => {
    let actions;
    const button = () => actions.shadowRoot.querySelector('oscd-outlined-button');
    const status = () => actions.shadowRoot.querySelector('.status').textContent.replace('check_circle', '').trim();
    beforeEach(async () => {
        actions = await fixture(html `<oscd-validation-actions></oscd-validation-actions>`);
    });
    it('requests validation from the Validate button', async () => {
        setTimeout(() => button().click());
        await oneEvent(actions, 'validate');
    });
    it('shows a busy, disabled button while running', async () => {
        actions.running = true;
        await actions.updateComplete;
        expect(button().disabled).to.equal(true);
        expect(button().getAttribute('aria-busy')).to.equal('true');
        expect(button().querySelector('oscd-circular-progress')).to.not.equal(null);
    });
    it('summarizes the latest run', async () => {
        expect(status()).to.equal('');
        actions.summary = 'clean';
        await actions.updateComplete;
        expect(status()).to.equal('Valid');
        actions.noteCount = 2;
        await actions.updateComplete;
        expect(status()).to.equal('Valid · 2 notes');
        actions.summary = 'findings';
        actions.findingCount = 3;
        await actions.updateComplete;
        expect(status()).to.equal('Errors: 3');
        actions.summary = 'failed';
        await actions.updateComplete;
        expect(status()).to.equal('Validation failed');
    });
    it('toggles the report from the error summary', async () => {
        actions.summary = 'findings';
        actions.findingCount = 1;
        await actions.updateComplete;
        const summary = actions.shadowRoot.querySelector('.summary');
        setTimeout(() => summary.click());
        await oneEvent(actions, 'toggle-report');
    });
    describe('validator selection', () => {
        beforeEach(async () => {
            actions.validators = [
                { id: 'schema', label: 'Schema' },
                { id: 'template', label: 'Templates' },
            ];
            actions.selected = ['schema'];
            await actions.updateComplete;
        });
        const openMenu = async () => {
            actions.shadowRoot.querySelector('.trigger').click();
            await actions.updateComplete;
        };
        it('shows the checks only while the menu is open', async () => {
            expect(actions.shadowRoot.querySelector('oscd-checkbox')).to.equal(null);
            await openMenu();
            expect(actions.shadowRoot.querySelectorAll('oscd-checkbox').length).to.equal(2);
            await openMenu();
            expect(actions.shadowRoot.querySelector('oscd-checkbox')).to.equal(null);
        });
        it('emits the new selection when a check is toggled', async () => {
            await openMenu();
            const boxes = actions.shadowRoot.querySelectorAll('oscd-checkbox');
            boxes[1].checked = true;
            setTimeout(() => boxes[1].dispatchEvent(new Event('change')));
            const event = await oneEvent(actions, 'validators-change');
            expect(event.detail).to.deep.equal(['schema', 'template']);
        });
        it('disables Validate when no check is selected', async () => {
            actions.selected = [];
            await actions.updateComplete;
            expect(button().disabled).to.equal(true);
        });
        it('moves focus into the checks on open and back to the trigger on Escape', async () => {
            await openMenu();
            const boxes = actions.shadowRoot.querySelectorAll('oscd-checkbox');
            await waitUntil(() => actions.shadowRoot.activeElement === boxes[0], 'focus did not move into the checks');
            boxes[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }));
            await actions.updateComplete;
            expect(actions.shadowRoot.querySelectorAll('oscd-checkbox').length).to.equal(0);
            expect(actions.shadowRoot.activeElement ===
                actions.shadowRoot.querySelector('.trigger')).to.equal(true);
        });
    });
});
//# sourceMappingURL=validation-actions.spec.js.map