import { expect, fixture, html, oneEvent, waitUntil } from '@open-wc/testing';
import { sendKeys } from '@web/test-runner-commands';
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
        expect(button().querySelector('oscd-circular-progress') !== null).to.equal(true);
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
        let split;
        let menu;
        let primary;
        let trigger;
        let items;
        beforeEach(async () => {
            actions.validators = [
                { id: 'schema', label: 'Schema' },
                { id: 'template', label: 'Templates' },
            ];
            actions.selected = ['schema'];
            await actions.updateComplete;
            split = actions.shadowRoot.querySelector('oscd-outlined-split-button');
            await split.updateComplete;
            menu = split.shadowRoot.querySelector('oscd-menu');
            primary = split.shadowRoot.querySelector('split-primary-button');
            trigger = split.shadowRoot.querySelector('split-menu-button');
            items = split.querySelectorAll('oscd-menu-checkbox-item');
            await Promise.all([
                menu.updateComplete,
                ...Array.from(items, item => item.updateComplete),
            ]);
            menu.quick = true;
        });
        const openMenu = async () => {
            trigger.focus();
            await sendKeys({ press: 'Space' });
            await waitUntil(() => menu.open && items[0].shadowRoot.activeElement !== null, 'focus did not move into the validator menu');
        };
        it('projects named, checked menu items without requesting validation', async () => {
            let requests = 0;
            actions.addEventListener('validate', () => {
                requests += 1;
            });
            expect(menu.open).to.equal(false);
            await openMenu();
            expect(menu.items.length).to.equal(2);
            expect(items[0].textContent.trim()).to.equal('Schema');
            expect(items[1].textContent.trim()).to.equal('Templates');
            expect(items[0].checked).to.equal(true);
            expect(items[1].checked).to.equal(false);
            expect(trigger.getAttribute('aria-label')).to.equal('Choose validators');
            expect(requests).to.equal(0);
        });
        it('requests validation from the split primary and closes the menu', async () => {
            await openMenu();
            const request = oneEvent(actions, 'validate');
            primary.click();
            await request;
            expect(menu.open).to.equal(false);
        });
        it('emits ordered selections while keeping the menu open', async () => {
            await openMenu();
            const changed = oneEvent(actions, 'validators-change');
            items[1].click();
            const event = await changed;
            expect(event.detail).to.deep.equal(['schema', 'template']);
            expect(menu.open).to.equal(true);
            actions.selected = event.detail;
            await actions.updateComplete;
            const removed = oneEvent(actions, 'validators-change');
            items[0].click();
            expect((await removed).detail).to.deep.equal(['template']);
            expect(menu.open).to.equal(true);
        });
        it('keeps choices reachable when no check is selected', async () => {
            actions.selected = [];
            await actions.updateComplete;
            await split.updateComplete;
            expect(primary.disabled).to.equal(true);
            expect(trigger.disabled).to.equal(false);
            await openMenu();
            const changed = oneEvent(actions, 'validators-change');
            await sendKeys({ press: 'Space' });
            expect((await changed).detail).to.deep.equal(['schema']);
        });
        it('keeps choices reachable when the primary is externally disabled', async () => {
            actions.disabled = true;
            await actions.updateComplete;
            await split.updateComplete;
            expect(primary.disabled).to.equal(true);
            expect(trigger.disabled).to.equal(false);
            await openMenu();
            expect(menu.open).to.equal(true);
        });
        it('disables both halves and forwards the progress icon while running', async () => {
            await openMenu();
            actions.running = true;
            await actions.updateComplete;
            await split.updateComplete;
            await waitUntil(() => !menu.open);
            expect(primary.disabled).to.equal(true);
            expect(trigger.disabled).to.equal(true);
            expect(split.getAttribute('aria-busy')).to.equal('true');
            const iconSlot = primary.querySelector('slot[name="icon"]');
            expect(iconSlot.assignedElements({ flatten: true })[0] ===
                split.querySelector('oscd-circular-progress')).to.equal(true);
        });
        it('restores dropdown focus on Escape', async () => {
            await openMenu();
            await sendKeys({ press: 'Escape' });
            await waitUntil(() => !menu.open && trigger.getAttribute('aria-expanded') === 'false');
            expect(split.shadowRoot.activeElement === trigger).to.equal(true);
        });
    });
});
//# sourceMappingURL=validation-actions.spec.js.map