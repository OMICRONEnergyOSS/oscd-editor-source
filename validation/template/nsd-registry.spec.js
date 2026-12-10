import { expect } from '@open-wc/testing';
import { buildNsdRegistry } from './nsd-registry.js';
function parse(xml) {
    return new DOMParser().parseFromString(xml, 'application/xml');
}
const ns = (attributes, root = 'NS') => parse(`<${root} xmlns="http://www.iec.ch/61850/2016/NSD" ${attributes}/>`);
const nsd74 = (revision, release) => ns(`id="IEC 61850-7-4" version="2007" revision="${revision}"${release === undefined ? '' : ` release="${release}"`}`);
describe('buildNsdRegistry', () => {
    it('reads identity from the header, never from the file name', () => {
        const registry = buildNsdRegistry({ 'misleading-name.nsd': nsd74('B', '6') });
        const entry = registry.find('IEC 61850-7-4:2007B');
        expect(entry?.docName).to.equal('misleading-name.nsd');
        expect(entry?.release).to.equal('6');
    });
    it('ignores other extensions silently', () => {
        const registry = buildNsdRegistry({
            'SCL.xsd': parse('<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema"/>'),
            'a.scd': parse('<SCL/>'),
        });
        expect(registry.notes).to.deep.equal([]);
        expect(registry.latest('IEC 61850-7-4')).to.equal(undefined);
    });
    it('accepts .snsd files with a ServiceNS root and no revision', () => {
        const registry = buildNsdRegistry({
            '8-1.snsd': ns('id="IEC 61850-8-1" version="2003"', 'ServiceNS'),
        });
        expect(registry.find('IEC 61850-8-1:2003')?.docName).to.equal('8-1.snsd');
    });
    it('ignores a candidate with another root or no identity, with a note', () => {
        const registry = buildNsdRegistry({
            'a.nsd': ns('id="IEC 61850-7-4" version="2007"', 'Other'),
            'b.nsd': ns('id="IEC 61850-7-4"'),
        });
        expect(registry.notes).to.have.length(2);
        expect(registry.notes[0]).to.contain('a.nsd');
        expect(registry.notes[1]).to.contain('b.nsd');
        expect(registry.latest('IEC 61850-7-4')).to.equal(undefined);
    });
    describe('find', () => {
        const registry = buildNsdRegistry({
            'b4.nsd': nsd74('B', '4'),
            'b10.nsd': nsd74('B', '10'),
            'b5.nsd': nsd74('B', '5'),
            'a3.nsd': nsd74('A', '3'),
        });
        it('returns the exact release when loaded', () => {
            expect(registry.find('IEC 61850-7-4:2007B', '5')?.docName).to.equal('b5.nsd');
        });
        it('returns the latest release, compared numerically, when none is asked for', () => {
            expect(registry.find('IEC 61850-7-4:2007B')?.docName).to.equal('b10.nsd');
        });
        it('returns the latest release when the asked-for one is not loaded', () => {
            expect(registry.find('IEC 61850-7-4:2007B', '7')?.docName).to.equal('b10.nsd');
        });
        it('does not mix namespaces and returns undefined for unknown ones', () => {
            expect(registry.find('IEC 61850-7-4:2007A')?.docName).to.equal('a3.nsd');
            expect(registry.find('IEC 61850-7-4:2003')).to.equal(undefined);
        });
    });
    it('lets the last duplicate in docs order win', () => {
        const registry = buildNsdRegistry({
            'first.nsd': nsd74('B', '5'),
            'second.nsd': nsd74('B', '5'),
        });
        expect(registry.find('IEC 61850-7-4:2007B')?.docName).to.equal('second.nsd');
    });
    describe('latest', () => {
        const id81 = (attributes) => ns(`id="IEC 61850-8-1" ${attributes}`, 'ServiceNS');
        it('orders by version, then revision, then release; none is lowest', () => {
            const registry = buildNsdRegistry({
                'v2003.snsd': id81('version="2003"'),
                'v2003A2.snsd': id81('version="2003" revision="A" release="2"'),
                'v2003A4.snsd': id81('version="2003" revision="A" release="4"'),
                'v2003A3.snsd': id81('version="2003" revision="A" release="3"'),
            });
            expect(registry.latest('IEC 61850-8-1')?.docName).to.equal('v2003A4.snsd');
        });
        it('prefers a revision over none within the same version', () => {
            const registry = buildNsdRegistry({
                'plain.snsd': id81('version="2003"'),
                'a.snsd': id81('version="2003" revision="A"'),
            });
            expect(registry.latest('IEC 61850-8-1')?.docName).to.equal('a.snsd');
        });
    });
});
//# sourceMappingURL=nsd-registry.spec.js.map