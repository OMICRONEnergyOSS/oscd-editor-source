import { expect } from '@open-wc/testing';
import { runValidator } from './run-validator.js';
describe('runValidator', () => {
    it('turns a thrown error into a failed outcome', async () => {
        const outcome = await runValidator(async () => {
            throw new Error('boom');
        }, '<SCL/>', { docs: {} });
        expect(outcome).to.deep.equal({ status: 'failed', reason: 'boom' });
    });
    it('turns a thrown non-error into a failed outcome', async () => {
        const outcome = await runValidator(() => Promise.reject('nope'), '<SCL/>', {
            docs: {},
        });
        expect(outcome).to.deep.equal({ status: 'failed', reason: 'nope' });
    });
});
//# sourceMappingURL=run-validator.spec.js.map