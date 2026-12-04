import { expect } from '@open-wc/testing';
import { iedOriginalVersion, inferNamespace, sclVersionKey, } from './nsd-namespace-inference.js';
describe('sclVersionKey', () => {
    it('concatenates the parts verbatim and leaves missing ones out', () => {
        expect(sclVersionKey({ version: '2007', revision: 'B', release: '4' })).to.equal('2007B4');
        expect(sclVersionKey({ version: '2007', revision: 'B' })).to.equal('2007B');
        expect(sclVersionKey({})).to.equal('');
    });
});
describe('inferNamespace', () => {
    it('maps the Edition 1 keys to the 2003 namespace', () => {
        for (const key of [
            { version: '2003' },
            { version: '2003', revision: 'A' },
            { version: '2003', revision: 'A', release: '1' },
        ]) {
            expect(inferNamespace(key)).to.equal('IEC 61850-7-4:2003');
        }
    });
    it('maps 2007B to 7-4:2007A and 2007B4 to 7-4:2007B', () => {
        expect(inferNamespace({ version: '2007', revision: 'B' })).to.equal('IEC 61850-7-4:2007A');
        expect(inferNamespace({ version: '2007', revision: 'B', release: '4' })).to.equal('IEC 61850-7-4:2007B');
    });
    it('returns undefined for versions not in the table', () => {
        expect(inferNamespace({ version: '2007', revision: 'C', release: '5' })).to.equal(undefined);
        expect(inferNamespace({})).to.equal(undefined);
    });
});
describe('iedOriginalVersion', () => {
    const root2007B4 = { version: '2007', revision: 'B', release: '4' };
    it('uses the IED attributes when all are present', () => {
        const ied = { version: '2007', revision: 'B', release: '4' };
        expect(iedOriginalVersion(root2007B4, ied)).to.deep.equal(ied);
    });
    it('fills missing attributes from the schema defaults (2007B4, 2007C5)', () => {
        const expected = { version: '2003', revision: 'A' };
        expect(iedOriginalVersion(root2007B4, {})).to.deep.equal(expected);
        expect(iedOriginalVersion({ version: '2007', revision: 'C', release: '5' }, {})).to.deep.equal(expected);
    });
    it('never defaults the release', () => {
        expect(iedOriginalVersion(root2007B4, { version: '2007', revision: 'B' })).to.deep.equal({ version: '2007', revision: 'B' });
        expect(inferNamespace(iedOriginalVersion(root2007B4, { version: '2007', revision: 'B' }) ?? {})).to.equal('IEC 61850-7-4:2007A');
    });
    it('infers the Edition 1 namespace for an IED with no version at all', () => {
        expect(inferNamespace(iedOriginalVersion(root2007B4, {}) ?? {})).to.equal('IEC 61850-7-4:2003');
    });
    it('has no default for 2003, 2007B and unverified schemas', () => {
        expect(iedOriginalVersion({}, {})).to.equal(undefined);
        expect(iedOriginalVersion({ version: '2007', revision: 'B' }, {})).to.equal(undefined);
        expect(iedOriginalVersion({ version: '2007', revision: 'D' }, {})).to.equal(undefined);
    });
});
//# sourceMappingURL=nsd-namespace-inference.spec.js.map