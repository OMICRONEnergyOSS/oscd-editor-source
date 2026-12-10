import { expect } from '@open-wc/testing';
import { indexStartTags, locateElements } from './source-index.js';
describe('indexStartTags', () => {
    it('records 1-based line and column per start tag in document order', () => {
        const text = '<a>\n  <b x="1"/>\n  <c></c>\n</a>';
        expect(indexStartTags(text)).to.deep.equal([
            { line: 1, column: 1 },
            { line: 2, column: 3 },
            { line: 3, column: 3 },
        ]);
    });
    it('ignores comments, CDATA, processing instructions, doctype and quoted ">"', () => {
        const text = [
            '<?xml version="1.0"?>',
            '<!DOCTYPE a [<!ELEMENT a ANY>]>',
            '<a title="x > y">',
            '<!-- <fake/> -->',
            '<![CDATA[ <fake/> ]]>',
            '<b/>',
            '</a>',
        ].join('\n');
        expect(indexStartTags(text)).to.deep.equal([
            { line: 3, column: 1 },
            { line: 6, column: 1 },
        ]);
    });
});
describe('locateElements', () => {
    it('maps every element of the parsed text to its start tag', () => {
        const text = '<a>\n <b/>\n</a>';
        const doc = new DOMParser().parseFromString(text, 'application/xml');
        const map = locateElements(text, doc);
        expect(map.get(doc.querySelector('b'))).to.deep.equal({
            line: 2,
            column: 2,
        });
    });
    it('gives up when the scan and the parse disagree', () => {
        const doc = new DOMParser().parseFromString('<a><b/></a>', 'application/xml');
        expect(locateElements('<a></a>', doc)).to.equal(undefined);
    });
});
//# sourceMappingURL=source-index.spec.js.map