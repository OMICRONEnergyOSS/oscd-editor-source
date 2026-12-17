import { expect } from '@open-wc/testing';

import { locateElements } from './dom-to-source-mapper.js';

function parse(text: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  expect(doc.querySelector('parsererror')).to.equal(null);
  return doc;
}

function positions(text: string) {
  const doc = parse(text);
  const result = locateElements(text, doc);
  if (result.status !== 'mapped') {
    throw new Error(`Mapping unavailable: ${result.reason}`);
  }
  return Array.from(doc.getElementsByTagName('*'), element =>
    result.locations.get(element),
  );
}

describe('locateElements', () => {
  let warnings: unknown[][];
  let originalWarn: typeof console.warn;

  beforeEach(() => {
    warnings = [];
    originalWarn = console.warn;
    console.warn = (...data: unknown[]) => {
      warnings.push(data);
    };
  });

  afterEach(() => {
    console.warn = originalWarn;
  });

  it('distinguishes repeated siblings, children and self-closing tags', () => {
    const text = '<r>\n <a/>\n <a><a/></a>\n <a></a>\n</r>';

    expect(positions(text)).to.deep.equal([
      { line: 1, column: 1 },
      { line: 2, column: 2 },
      { line: 3, column: 2 },
      { line: 3, column: 5 },
      { line: 4, column: 2 },
    ]);
    expect(warnings).to.have.length(0);
  });

  it('skips lexical constructs and handles multiline quoted attribute values', () => {
    const text = [
      '<?xml version="1.0"?>',
      '<r title="&lt;fake/> &gt;">',
      '<!-- <fake/> -->',
      '<![CDATA[<fake/>]]>',
      '<?probe <fake/>?>',
      ' <a',
      ' title=\'one > "two"\' other="three > \'four\'"/>',
      ' <b/>',
      '</r>',
    ].join('\n');

    expect(positions(text)).to.deep.equal([
      { line: 2, column: 1 },
      { line: 6, column: 2 },
      { line: 8, column: 2 },
    ]);
  });

  it('handles prefixes, default namespaces and prefix rebinding inside Private', () => {
    const text = [
      '<r xmlns="urn:one" xmlns:p="urn:two">',
      ' <p:a/>',
      ' <Private xmlns:p="urn:three">',
      '  <p:a><a xmlns=""/></p:a>',
      ' </Private>',
      ' <p:a/>',
      '</r>',
    ].join('\n');

    expect(positions(text)).to.deep.equal([
      { line: 1, column: 1 },
      { line: 2, column: 2 },
      { line: 3, column: 2 },
      { line: 4, column: 3 },
      { line: 4, column: 8 },
      { line: 6, column: 2 },
    ]);
  });

  it('counts CR, LF and CRLF once and uses UTF-16 columns without expanding tabs', () => {
    const text = '<r>\t\u{1f600}<x/>\r<y/>\r\n<z/>\n</r>';

    expect(positions(text)).to.deep.equal([
      { line: 1, column: 1 },
      { line: 1, column: 7 },
      { line: 2, column: 1 },
      { line: 3, column: 1 },
    ]);
  });

  it('counts line breaks inside attributes and skipped constructs', () => {
    const text = '<r a="one\r\ntwo">\r<!--\n--><![CDATA[\r]]><?p\n?>\t<x/></r>';

    expect(positions(text)).to.deep.equal([
      { line: 1, column: 1 },
      { line: 6, column: 4 },
    ]);
  });

  it('accepts supplementary-plane XML names and ignores character-reference markup', () => {
    const text = '<r>&lt;a/>&#60;b/>&#xA;<\u{10400}/></r>';

    expect(positions(text)).to.deep.equal([
      { line: 1, column: 1 },
      { line: 1, column: 24 },
    ]);
  });

  for (const text of [
    '<!DOCTYPE r><r/>',
    '<!DOCTYPE r SYSTEM "unfetched.dtd"><r/>',
    '<!DOCTYPE r [<!ENTITY x "<a/>">]><r>&x;<a/></r>',
    '<!DOCTYPE r [<!-- ] > <fake/> --><!ENTITY x "<a/>">]><r>&x;<a/></r>',
  ]) {
    it(`returns no mappings for a DOCTYPE: ${text}`, () => {
      expect(locateElements(text, parse(text))).to.deep.equal({
        status: 'unavailable',
        reason: 'doctype',
      });
      expect(warnings).to.have.length(0);
    });
  }

  it('does not reject declaration-like text in comments, CDATA or instructions', () => {
    const text =
      '<!-- <!DOCTYPE fake> --><r><![CDATA[<!DOCTYPE fake>]]><?p <!DOCTYPE fake>?></r>';

    expect(positions(text)).to.deep.equal([{ line: 1, column: 25 }]);
  });

  for (const [source, dom] of [
    ['<r><a/></r>', '<r><b/></r>'],
    ['<r><a/><b/></r>', '<r><a><b/></a></r>'],
    ['<r><a><b/></a></r>', '<r><a/><b/></r>'],
    ['<r/>', '<r><a/></r>'],
    ['<r><a/></r>', '<r/>'],
    ['<r><a/></r>', '<r><a/><b/></r>'],
    ['<r/>', '<s/>'],
  ]) {
    it(`discards the whole map on disagreement: ${source} versus ${dom}`, () => {
      expect(locateElements(source, parse(dom))).to.deep.equal({
        status: 'unavailable',
        reason: 'mismatch',
      });
      expect(warnings).to.have.length(1);
    });
  }

  it('also detects a source DOCTYPE if supplied a different DOM', () => {
    expect(locateElements('<!DOCTYPE r><r/>', parse('<r/>'))).to.deep.equal({
      status: 'unavailable',
      reason: 'doctype',
    });
    expect(warnings).to.have.length(0);
  });

  for (const text of [
    '<r><a/></wrong>',
    '<r><a/>',
    '<r><!--',
    '<r><![CDATA[',
    '<r><?probe',
    '<r a="unfinished',
    '<r/><!unexpected>',
    '<r/><a/>',
  ]) {
    it(`terminates without exposing partial mappings on scanner disagreement: ${text}`, () => {
      expect(locateElements(text, parse('<r><a/></r>'))).to.deep.equal({
        status: 'unavailable',
        reason: 'mismatch',
      });
      expect(warnings).to.have.length(1);
    });
  }

  it('does not recurse with document depth or modify the DOM', () => {
    const text = '<a>'.repeat(200) + '<b/>' + '</a>'.repeat(200);
    const doc = parse(text);
    const before = new XMLSerializer().serializeToString(doc);
    const result = locateElements(text, doc);
    if (result.status !== 'mapped') {
      throw new Error(`Mapping unavailable: ${result.reason}`);
    }

    expect(result.locations.get(doc.querySelector('b')!)).to.deep.equal({
      line: 1,
      column: 601,
    });
    expect(new XMLSerializer().serializeToString(doc)).to.equal(before);
  });

  for (const newline of ['\n', '\r', '\r\n']) {
    it(`logs the mismatched names and three surrounding lines for ${JSON.stringify(newline)}`, () => {
      const lines = [
        '<r>',
        ' <a/>',
        ' <a/>',
        ' <a/>',
        '  <b/>',
        ' <a/>',
        ' <a/>',
        ' <a/>',
        '</r>',
      ];
      const text = lines.join(newline);
      const doc = parse(text.replace('<b/>', '<a/>'));

      expect(locateElements(text, doc).status).to.equal('unavailable');

      expect(warnings).to.have.length(1);
      expect(warnings[0][1]).to.deep.include({
        check: 'Opening tag name differs from expected DOM element',
        offset: text.indexOf('<b/>'),
        line: 5,
        column: 3,
        encounteredName: 'b',
        expectedElement: { xml: '<a/>', firstChildName: null },
        openParent: { xml: '<r/>', firstChildName: 'a' },
        source: {
          firstLine: 2,
          text: lines.slice(1, 8).join('\n'),
          truncatedStart: false,
          truncatedEnd: false,
        },
      });
    });
  }

  it('identifies a closing-tag mismatch and its open DOM parent', () => {
    locateElements('<r><a/></wrong>', parse('<r><a/></r>'));

    expect(warnings).to.have.length(1);
    expect(warnings[0][1]).to.deep.include({
      check: 'Closing tag name differs from DOM parent',
      encounteredName: 'wrong',
      expectedElement: null,
      openParent: { xml: '<r/>', firstChildName: 'a' },
      offset: 7,
      line: 1,
      column: 8,
    });
  });

  it('logs the actual end-of-source coordinates for an incomplete traversal', () => {
    const text = '<r>\r\n<a/>\r\n';

    locateElements(text, parse('<r><a/></r>'));

    expect(warnings).to.have.length(1);
    expect(warnings[0][1]).to.deep.include({
      check: 'Source ended before DOM traversal completed',
      offset: text.length,
      line: 3,
      column: 1,
      openParent: { xml: '<r/>', firstChildName: 'a' },
    });
  });

  it('bounds long source lines and shallow DOM excerpts without changing the DOM', () => {
    const padding = 'x'.repeat(10000);
    const text = `<r payload="${padding}"><wrong/>${padding}</r>`;
    const doc = parse(text.replace(
      '<wrong/>',
      '<expected><hidden note="do-not-serialize-subtrees"/></expected>',
    ));
    const before = new XMLSerializer().serializeToString(doc);

    expect(locateElements(text, doc)).to.deep.equal({
      status: 'unavailable',
      reason: 'mismatch',
    });

    expect(warnings).to.have.length(1);
    expect(warnings[0][1]).to.deep.include({
      expectedElement: { xml: '<expected/>', firstChildName: 'hidden' },
    });
    const diagnostic = JSON.stringify(warnings[0]);
    expect(diagnostic).not.to.contain('do-not-serialize-subtrees');
    expect(diagnostic).to.contain('"truncatedStart":true');
    expect(diagnostic).to.contain('"truncatedEnd":true');
    expect(diagnostic.length).to.be.lessThan(8000);
    expect(new XMLSerializer().serializeToString(doc)).to.equal(before);
  });
});
