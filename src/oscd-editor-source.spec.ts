import { expect, fixture, html, oneEvent, waitUntil } from '@open-wc/testing';
import { sendKeys } from '@web/test-runner-commands';
import { isInsert, isRemove } from '@openscd/oscd-api/utils.js';

import OscdEditorSource from './oscd-editor-source.js';

import type { EditEventV2 } from '@openscd/oscd-api';
import type ValidationReport from './validation-report.js';

customElements.define('oscd-editor-source', OscdEditorSource);

const sclXmlDocString = `<?xml version="1.0" encoding="UTF-8"?><SCL version="2007" revision="B" xmlns="http://www.iec.ch/61850/2003/SCL" xmlns:ens1="http://example.org/somePreexistingExtensionNamespace">
  <Substation ens1:foo="a" name="A1" desc="test substation"></Substation>
</SCL>`;

describe('oscd-editor-source', () => {
  let plugin: OscdEditorSource;

  async function waitForEditor() {
    await plugin.updateComplete;
    await waitUntil(
      () =>
        plugin.oscdAceEditor?.editor?.getValue() === plugin.xmlText &&
        plugin.oscdAceEditor.editor.selection.isEmpty(),
      'Ace editor did not load the document',
    );
    return plugin.oscdAceEditor.editor!;
  }

  function toolbarAction(label: string): HTMLElement {
    const buttons =
      plugin.oscdAceEditor.shadowRoot!.querySelectorAll<HTMLElement>(
        '.toolbar oscd-outlined-icon-button',
      );
    const button = Array.from(buttons).find(item => item.ariaLabel === label);
    if (button === undefined) {
      throw new Error(`Missing toolbar action: ${label}`);
    }
    return button;
  }

  const applyControl = () =>
    plugin.shadowRoot!.querySelector('oscd-filled-split-button')!;
  const getApplyButton = () =>
    applyControl().shadowRoot!.querySelector<
      HTMLElement & { disabled: boolean }
    >('split-primary-button')!;
  const formatOption = () =>
    applyControl().querySelector('oscd-menu-checkbox-item')!;

  async function openApplyMenu() {
    const split = applyControl();
    await split.updateComplete;
    const menu = split.shadowRoot!.querySelector('oscd-menu')!;
    menu.quick = true;
    const trigger =
      split.shadowRoot!.querySelector<HTMLElement>('split-menu-button')!;
    trigger.focus();
    await sendKeys({ press: 'Space' });
    await waitUntil(
      () => menu.open && formatOption().shadowRoot!.activeElement !== null,
    );
    return menu;
  }

  beforeEach(async () => {
    localStorage.removeItem('oscd-editor-source:formatOnApply');
    const sclDoc = new DOMParser().parseFromString(
      sclXmlDocString,
      'application/xml',
    );
    plugin = await fixture(html`
      <oscd-editor-source
        style="height: 500px; width: 900px"
        .docs=${{ 'test.scd': sclDoc }}
        .doc=${sclDoc}
        .docName=${'test.scd'}
      ></oscd-editor-source>
    `);
  });

  afterEach(() => {
    document.getElementById('ace_settingsmenu')?.remove();
    plugin.remove();
    localStorage.removeItem('oscd-editor-source:formatOnApply');
  });

  it('loads a document supplied after the first render', async () => {
    const doc = plugin.doc;
    plugin.remove();
    plugin = await fixture(html`<oscd-editor-source></oscd-editor-source>`);
    plugin.doc = doc;
    const editor = await waitForEditor();

    expect(editor.getValue()).to.equal(
      new XMLSerializer().serializeToString(plugin.doc!),
    );
    expect(editor.getCursorPosition()).to.deep.equal({ row: 0, column: 0 });
    expect(getApplyButton().disabled).to.equal(true);
  });

  it('enables Apply for typed edits and dispatches a root replacement', async () => {
    const editor = await waitForEditor();
    const originalRoot = plugin.doc!.documentElement;
    editor.focus();
    editor.find('test substation');
    const start = editor.getSelectionRange().start;
    const replacement = 'Edited substation with a longer description';
    await sendKeys({ type: replacement });
    await waitUntil(() =>
      plugin.xmlText.includes(
        'desc="Edited substation with a longer description"',
      ),
    );
    await plugin.updateComplete;
    expect(editor.getCursorPosition()).to.deep.equal({
      row: start.row,
      column: start.column + replacement.length,
    });

    const applyButton = getApplyButton();
    expect(applyButton.disabled).to.equal(false);
    expect(plugin.doc!.documentElement === originalRoot).to.equal(true);

    const editEvent = oneEvent(plugin, 'oscd-edit-v2');
    applyButton.click();
    const event: EditEventV2 = await editEvent;
    expect(event.detail).to.include({ title: 'XML Text Edit', squash: true });
    const edits = event.detail.edit;
    expect(Array.isArray(edits)).to.equal(true);
    if (!Array.isArray(edits)) {
      throw new Error('Expected a root replacement edit array');
    }
    expect(edits.length).to.equal(2);
    const [remove, insert] = edits;
    expect(isRemove(remove) && remove.node === originalRoot).to.equal(true);
    expect(isInsert(insert) && insert.parent === plugin.doc).to.equal(true);
    if (isInsert(insert)) {
      expect(insert.reference).to.equal(null);
      expect(
        insert.node instanceof Element
          ? insert.node.querySelector('Substation')?.getAttribute('desc')
          : null,
      ).to.equal('Edited substation with a longer description');
    }
    await plugin.updateComplete;
    expect(applyButton.disabled).to.equal(true);
  });

  it('disables Apply after undo restores the original text', async () => {
    const editor = await waitForEditor();
    const original = editor.getValue();
    editor.focus();
    editor.find('test substation');
    await sendKeys({ type: 'Changed' });
    await waitUntil(() => plugin.xmlText.includes('desc="Changed"'));
    await plugin.updateComplete;
    const applyButton = getApplyButton();
    expect(applyButton.disabled).to.equal(false);

    toolbarAction('Undo').click();
    await waitUntil(() => plugin.xmlText === original);
    await plugin.updateComplete;
    expect(applyButton.disabled).to.equal(true);
  });

  it('warns without rewriting or applying invalid XML with Format on Apply enabled', async () => {
    const editor = await waitForEditor();
    await openApplyMenu();
    formatOption().click();
    await sendKeys({ press: 'Escape' });
    const original = new XMLSerializer().serializeToString(plugin.doc!);
    const invalidXml = '<SCL></wrong>';
    let editCount = 0;
    plugin.addEventListener('oscd-edit-v2', () => {
      editCount += 1;
    });
    editor.setValue(invalidXml, -1);
    await waitUntil(() => plugin.xmlText === invalidXml);
    await plugin.updateComplete;
    await plugin.warnDialog.updateComplete;
    await plugin.warnDialog.dialog.updateComplete;

    const applyButton = getApplyButton();
    applyButton.click();
    await waitUntil(() => plugin.warnDialog.dialog.open);
    await plugin.warnDialog.updateComplete;

    expect(
      plugin.warnDialog.shadowRoot
        ?.querySelector('[slot="headline"]')
        ?.textContent?.trim(),
    ).to.equal('Invalid XML');
    expect(
      plugin.warnDialog.shadowRoot
        ?.querySelector('[slot="content"]')
        ?.textContent?.trim().length,
    ).to.be.greaterThan(0);
    expect(editCount).to.equal(0);
    expect(new XMLSerializer().serializeToString(plugin.doc!)).to.equal(
      original,
    );
    expect(plugin.xmlText).to.equal(invalidXml);
    expect(applyButton.disabled).to.equal(false);

    plugin.warnDialog.shadowRoot!.querySelector('oscd-filled-button')!.click();
    await waitUntil(() => !plugin.warnDialog.dialog.open);
  });

  it('refreshes for opaque docVersion changes and retains editCount compatibility', async () => {
    const editor = await waitForEditor();
    editor.insert('draft');
    await waitUntil(() => plugin.xmlText.startsWith('draft'));
    plugin.doc!.documentElement.setAttribute('desc', 'external edit');
    plugin.docVersion = {};
    await waitForEditor();

    expect(editor.getValue()).to.include('desc="external edit"');
    expect(editor.getValue()).not.to.include('draft');
    expect(getApplyButton().disabled).to.equal(true);

    editor.insert('draft');
    await waitUntil(() => plugin.xmlText.startsWith('draft'));
    plugin.docVersion = {};
    await waitForEditor();
    expect(editor.getValue()).not.to.include('draft');

    plugin.doc!.documentElement.setAttribute('desc', 'legacy edit');
    plugin.editCount += 1;
    await waitForEditor();
    expect(editor.getValue()).to.include('desc="legacy edit"');
  });

  it('loads a different document and clears the buffer when it closes', async () => {
    await waitForEditor();
    plugin.doc = new DOMParser().parseFromString('<SCL/>', 'application/xml');
    await waitForEditor();
    expect(plugin.oscdAceEditor.editor!.getValue()).to.equal('<SCL/>');

    plugin.doc = undefined;
    await waitForEditor();
    expect(plugin.oscdAceEditor.editor!.getValue()).to.equal('');
  });

  it('formats the buffer and a selection without changing the document', async () => {
    const editor = await waitForEditor();
    const original = new XMLSerializer().serializeToString(plugin.doc!);
    toolbarAction('Format XML').click();
    await waitForEditor();
    expect(editor.getValue()).to.include('\n\t<Substation');
    expect(new XMLSerializer().serializeToString(plugin.doc!)).to.equal(
      original,
    );

    editor.selectAll();
    toolbarAction('Format XML').click();
    await waitUntil(() => plugin.xmlText === editor.getValue());
    expect(editor.getValue()).to.include('\n\t<Substation');
  });

  describe('Format on Apply', () => {
    const compact = '<SCL><Substation name="Changed"/></SCL>';
    const formatted = '<SCL>\n\t<Substation name="Changed"/>\n</SCL>\n';

    async function editBuffer() {
      const editor = await waitForEditor();
      editor.setValue(compact, -1);
      await waitUntil(() => plugin.xmlText === compact);
      await plugin.updateComplete;
      return editor;
    }

    it('defaults off and applies the unformatted buffer unchanged', async () => {
      const editor = await editBuffer();
      expect(formatOption().checked).to.equal(false);
      const applied = oneEvent(plugin, 'oscd-edit-v2');
      getApplyButton().click();
      const event: EditEventV2 = await applied;
      const edits = event.detail.edit;
      if (!Array.isArray(edits)) {
        throw new Error('Expected root replacement edits');
      }
      const insert = edits.find(isInsert);
      if (insert === undefined) {
        throw new Error('Missing inserted root');
      }
      expect(new XMLSerializer().serializeToString(insert.node)).to.equal(
        compact,
      );
      expect(editor.getValue()).to.equal(compact);
      expect(plugin.xmlText).to.equal(compact);
    });

    it('formats the entire buffer before applying, ignoring the current selection', async () => {
      const editor = await editBuffer();
      editor.find('Substation');
      await openApplyMenu();
      formatOption().click();
      const applied = oneEvent(plugin, 'oscd-edit-v2');
      getApplyButton().click();
      const event: EditEventV2 = await applied;
      const edits = event.detail.edit;
      if (!Array.isArray(edits)) {
        throw new Error('Expected root replacement edits');
      }
      const insert = edits.find(isInsert);
      if (insert === undefined) {
        throw new Error('Missing inserted root');
      }
      expect(new XMLSerializer().serializeToString(insert.node)).to.equal(
        formatted.trimEnd(),
      );
      expect(plugin.xmlText).to.equal(formatted);
      expect(editor.getValue()).to.equal(formatted);
      await plugin.updateComplete;
      expect(getApplyButton().disabled).to.equal(true);
      editor.insert(' ');
      await waitUntil(() => plugin.xmlText !== formatted);
      await plugin.updateComplete;
      expect(getApplyButton().disabled).to.equal(false);
    });

    it('keeps preferences reachable while clean and persists the choice across instances', async () => {
      await waitForEditor();
      expect(getApplyButton().disabled).to.equal(true);
      const original = plugin.xmlText;
      let edits = 0;
      plugin.addEventListener('oscd-edit-v2', () => {
        edits += 1;
      });
      const menu = await openApplyMenu();
      expect(menu.items.length).to.equal(1);
      expect(formatOption().textContent!.trim()).to.equal('Format on Apply');
      formatOption().click();
      expect(menu.open).to.equal(true);
      expect(edits).to.equal(0);
      expect(plugin.xmlText).to.equal(original);
      expect(
        JSON.parse(localStorage.getItem('oscd-editor-source:formatOnApply')!),
      ).to.equal(true);

      plugin.remove();
      plugin = await fixture(html`<oscd-editor-source></oscd-editor-source>`);
      await plugin.updateComplete;
      expect(formatOption().checked).to.equal(true);
      await openApplyMenu();
      formatOption().click();
      expect(
        JSON.parse(localStorage.getItem('oscd-editor-source:formatOnApply')!),
      ).to.equal(false);
    });

    it('uses the off default for malformed or non-boolean stored preferences', async () => {
      for (const stored of ['not-json', '"true"']) {
        plugin.remove();
        localStorage.setItem('oscd-editor-source:formatOnApply', stored);
        plugin = await fixture(html`<oscd-editor-source></oscd-editor-source>`);
        await plugin.updateComplete;
        expect(formatOption().checked).to.equal(false);
      }
    });

    it('rejects malformed formatter output instead of applying it', async () => {
      await editBuffer();
      const original = new XMLSerializer().serializeToString(plugin.doc!);
      await openApplyMenu();
      formatOption().click();
      plugin.oscdAceEditor.format = () => {
        plugin.oscdAceEditor.value = '<SCL>';
        plugin.oscdAceEditor.dispatchEvent(
          new CustomEvent('change', {
            detail: plugin.oscdAceEditor.value,
            bubbles: true,
            composed: true,
          }),
        );
      };
      let edits = 0;
      plugin.addEventListener('oscd-edit-v2', () => {
        edits += 1;
      });
      getApplyButton().click();
      await waitUntil(() => plugin.warnDialog.dialog.open);
      expect(edits).to.equal(0);
      expect(new XMLSerializer().serializeToString(plugin.doc!)).to.equal(
        original,
      );
      expect(getApplyButton().disabled).to.equal(false);
      plugin.warnDialog.shadowRoot!.querySelector('oscd-filled-button')!.click();
      await waitUntil(() => !plugin.warnDialog.dialog.open);
    });
  });

  it('folds XML and opens search through the toolbar', async () => {
    const editor = await waitForEditor();
    editor.setValue(
      '<SCL>\n<Substation>\n<VoltageLevel/>\n</Substation>\n</SCL>',
      -1,
    );
    await waitUntil(() => plugin.xmlText === editor.getValue());
    toolbarAction('Collapse all').click();
    expect(editor.session.getAllFolds()).to.have.length(1);
    toolbarAction('Expand all').click();
    expect(editor.session.getAllFolds()).to.have.length(0);

    toolbarAction('Search').click();
    await waitUntil(
      () =>
        Boolean(plugin.oscdAceEditor.shadowRoot?.querySelector('.ace_search')),
      'Ace search did not open',
    );
  });

  it('loads the XML worker and reports syntax errors', async function () {
    this.timeout(10000);
    const editor = await waitForEditor();
    editor.setValue('<root></wrong>', -1);
    await waitUntil(
      () => editor.session.getAnnotations().some(item => item.type === 'error'),
      'XML worker did not report invalid XML',
      { timeout: 6000 },
    );
  });

  describe('validation', () => {
    const validText =
      '<SCL xmlns="http://www.iec.ch/61850/2003/SCL" version="2007" revision="B" release="4"><Header id="x"/></SCL>';
    const invalidText =
      '<SCL xmlns="http://www.iec.ch/61850/2003/SCL" version="2007" revision="B" release="4"><Header/></SCL>';

    let schema: XMLDocument;

    before(async () => {
      const xsd = await fetch('/demo/support/2007B4/SCL.xsd').then(response =>
        response.text(),
      );
      schema = new DOMParser().parseFromString(xsd, 'application/xml');
    });

    beforeEach(() => {
      plugin.docs = { ...plugin.docs, '2007B4/SCL.xsd': schema };
    });

    const actions = () =>
      plugin.shadowRoot!.querySelector('oscd-validation-actions')!;
    const report = () =>
      plugin.shadowRoot!.querySelector<ValidationReport>('oscd-validation-report');
    const summary = () =>
      actions().shadowRoot!.querySelector('.status')!.textContent!.replace('check_circle', '').trim();

    async function validate(text: string) {
      const editor = await waitForEditor();
      editor.setValue(text, -1);
      await waitUntil(() => plugin.xmlText === text);
      actions()
        .shadowRoot!.querySelector('oscd-outlined-split-button')!
        .shadowRoot!.querySelector<HTMLElement>('split-primary-button')!
        .click();
    }

    describe('validator selection persistence', () => {
      afterEach(() => localStorage.removeItem('oscd-editor-source:selectedValidators'));

      it('stores the chosen validators and restores them on a new instance', async () => {
        actions().dispatchEvent(
          new CustomEvent('validators-change', {
            detail: ['schema', 'template'],
            bubbles: true,
            composed: true,
          }),
        );

        const restored = await fixture<OscdEditorSource>(
          html`<oscd-editor-source></oscd-editor-source>`,
        );
        await restored.updateComplete;

        expect(
          JSON.parse(localStorage.getItem('oscd-editor-source:selectedValidators')!),
        ).to.deep.equal(['schema', 'template']);
        expect(
          restored.shadowRoot!.querySelector<
            HTMLElement & { selected: string[] }
          >('oscd-validation-actions')!.selected,
        ).to.deep.equal(['schema', 'template']);
      });

      it('ignores unknown or malformed stored values', async () => {
        localStorage.setItem('oscd-editor-source:selectedValidators', '["nope"]');

        const restored = await fixture<OscdEditorSource>(
          html`<oscd-editor-source></oscd-editor-source>`,
        );

        expect(
          restored.shadowRoot!.querySelector<
            HTMLElement & { selected: string[] }
          >('oscd-validation-actions')!.selected,
        ).to.deep.equal(['schema']);
      });
    });

    it('shows a tick and no report when the text is valid, until it changes', async () => {
      await validate(validText);
      await waitUntil(() => summary() === 'Valid', 'no success summary', {
        timeout: 6000,
      });
      expect(report()).to.equal(null);

      (await waitForEditor()).setValue(validText + '\n', -1);
      await waitUntil(() => summary() === '');
    });

    it('validates unapplied text and keeps the report as the text changes', async () => {
      await validate(invalidText);
      await waitUntil(() => report() !== null, 'no report opened', {
        timeout: 6000,
      });
      expect(summary()).to.match(/^Errors: [1-9]/);
      expect(plugin.doc!.documentElement.querySelector('Header')).to.equal(
        null,
      );
      expect(report()!.shadowRoot!.querySelectorAll('.findings li').length).to.be.above(
        0,
      );

      (await waitForEditor()).setValue(validText, -1);
      await waitUntil(() => plugin.xmlText === validText);
      await plugin.updateComplete;
      expect(report()).to.not.equal(null);
      expect(report()!.shadowRoot!.querySelector('.stale')).to.not.equal(null);

      actions()
        .shadowRoot!.querySelector('oscd-outlined-split-button')!
        .shadowRoot!.querySelector<HTMLElement>('split-primary-button')!
        .click();
      await waitUntil(() => report() === null, 'report did not close', {
        timeout: 6000,
      });
      expect(summary()).to.equal('Valid');
    });

    it('moves the cursor to the line of a clicked finding', async () => {
      const multiline = invalidText.replace('><Header/>', '>\n<Header/>\n');
      await validate(multiline);
      await waitUntil(() => report() !== null, 'no report opened', {
        timeout: 6000,
      });

      const finding = report()!.shadowRoot!.querySelector<HTMLElement>(
        '.finding',
      )!;
      const line = Number(finding.textContent!.match(/line (\d+)/)![1]);
      finding.click();

      const editor = await waitForEditor();
      expect(editor.getCursorPosition().row).to.equal(line - 1);
    });

    it('navigates to mapped UTF-16 columns without expanding tabs', async () => {
      actions().dispatchEvent(
        new CustomEvent('validators-change', {
          detail: ['template'],
          bubbles: true,
          composed: true,
        }),
      );
      await plugin.updateComplete;
      const text = [
        '<SCL xmlns="http://www.iec.ch/61850/2003/SCL">',
        '<DataTypeTemplates>',
        '<LNodeType id="L" lnClass="LLN0">',
        '\t\u{1f600}<DO name="X" type="missing"/>',
        '</LNodeType>',
        '</DataTypeTemplates>',
        '</SCL>',
      ].join('\n');
      await validate(text);
      await waitUntil(() => report() !== null, 'no report opened');

      const finding = report()!.findings.find(f => f.severity === 'error')!;
      expect(finding.location).to.deep.equal({ line: 4, column: 4 });
      report()!.shadowRoot!.querySelector<HTMLElement>('.finding')!.click();

      const editor = await waitForEditor();
      expect(editor.getCursorPosition()).to.deep.equal({ row: 3, column: 3 });
    });

    it('shows one shared mapping note and preserves schema locations for a DOCTYPE', async () => {
      actions().dispatchEvent(
        new CustomEvent('validators-change', {
          detail: ['schema', 'template'],
          bubbles: true,
          composed: true,
        }),
      );
      await plugin.updateComplete;
      await validate(
        '<!DOCTYPE SCL>' +
        invalidText.replace(
          '</SCL>',
          '<DataTypeTemplates><LNodeType id="L" lnClass="LLN0">' +
          '<DO name="X" type="missing"/></LNodeType></DataTypeTemplates></SCL>',
        ),
      );
      await waitUntil(() => report() !== null, 'no report opened', {
        timeout: 6000,
      });
      const result = report()!;
      const notes = result.findings.filter(f => f.validatorId === 'source-mapping');
      expect(notes).to.have.length(1);
      expect(notes[0].severity).to.equal('info');
      expect(result.findings.some(f =>
        f.validatorId === 'schema' && f.location !== undefined,
      )).to.equal(true);
      const templateErrors = result.findings.filter(f =>
        f.validatorId === 'template' && f.severity === 'error',
      );
      expect(templateErrors).to.have.length(1);
      expect(templateErrors[0].location).to.equal(undefined);
      expect(result.shadowRoot!.querySelector('.notes')?.textContent).to.contain(
        'DOCTYPE',
      );
    });

    it('keeps report gutter annotations after edits and preserves updating Ace diagnostics', async () => {
      const editor = await waitForEditor();
      const multiline = invalidText.replace('><Header/>', '>\n<Header/>\n');
      await validate(multiline);
      await waitUntil(() => report() !== null, 'no report opened', {
        timeout: 6000,
      });
      await plugin.updateComplete;

      const annotations = editor.session.getAnnotations();
      const schemaAnnotations = annotations.filter(item =>
        item.text.startsWith('Schema: '),
      );
      expect(schemaAnnotations.length).to.be.greaterThan(0);
      expect(schemaAnnotations[0]).to.include({ row: 1, type: 'error' });
      await waitUntil(
        () =>
          Array.from(editor.container.querySelectorAll('.ace_gutter-cell')).some(
            cell => cell.textContent === '2' && cell.classList.contains('ace_error'),
          ),
        'report finding did not render an error icon in the gutter',
      );

      const nativeDiagnostic = {
        row: 0,
        column: 0,
        type: 'warning',
        text: 'Native XML diagnostic',
      };
      // Simulate the asynchronous XML worker replacing the entire annotation list.
      editor.session.setAnnotations([nativeDiagnostic]);
      expect(editor.session.getAnnotations()).to.deep.equal([
        nativeDiagnostic,
        ...schemaAnnotations,
      ]);
      editor.session.setAnnotations([nativeDiagnostic]);
      expect(editor.session.getAnnotations()).to.have.length(
        schemaAnnotations.length + 1,
      );

      editor.insert(' ');
      const staleAnnotations = schemaAnnotations.map(item => ({
        ...item,
        text: `Out of date: ${item.text}`,
      }));
      expect(editor.session.getAnnotations()).to.deep.equal([
        nativeDiagnostic,
        ...staleAnnotations,
      ]);
      await waitUntil(() => report()!.stale);
      editor.session.setAnnotations([nativeDiagnostic]);
      expect(editor.session.getAnnotations()).to.deep.equal([
        nativeDiagnostic,
        ...staleAnnotations,
      ]);

      await validate(validText);
      await waitUntil(() => summary() === 'Valid', 'no success summary', {
        timeout: 6000,
      });
      expect(
        editor.session.getAnnotations().some(item => item.text.includes('Schema: ')),
      ).to.equal(false);
    });

    it('labels results as out of date when text changes during validation', async () => {
      await validate(invalidText);
      const editor = await waitForEditor();
      editor.setValue(validText, -1);
      await waitUntil(() => report() !== null, 'no stale report opened', {
        timeout: 6000,
      });
      await plugin.updateComplete;

      expect(report()!.stale).to.equal(true);
      expect(
        editor.session.getAnnotations().some(item =>
          item.text.startsWith('Out of date: Schema: '),
        ),
      ).to.equal(true);
    });

    it('clears report markers when switching documents, even with identical text', async () => {
      await validate(invalidText);
      await waitUntil(() => report() !== null, 'no report opened', {
        timeout: 6000,
      });
      await plugin.updateComplete;
      const editor = await waitForEditor();
      expect(editor.session.getAnnotations().length).to.be.greaterThan(0);

      plugin.doc = new DOMParser().parseFromString(invalidText, 'application/xml');
      plugin.docName = 'another.scd';
      await plugin.updateComplete;
      editor.session.setAnnotations([]);
      expect(editor.session.getAnnotations()).to.deep.equal([]);
    });

    it('removes report annotations on disconnect and restores them on reconnect', async () => {
      await validate(invalidText);
      await waitUntil(() => report() !== null, 'no report opened', {
        timeout: 6000,
      });
      await plugin.updateComplete;
      const editor = await waitForEditor();
      const parent = plugin.parentElement!;
      const annotations = editor.session.getAnnotations().filter(item =>
        item.text.startsWith('Schema: '),
      );
      expect(annotations.length).to.be.greaterThan(0);

      plugin.remove();
      expect(editor.session.getAnnotations()).to.not.deep.include(annotations[0]);
      parent.append(plugin);
      await waitUntil(
        () => editor.session.getAnnotations().some(item => item.text.startsWith('Schema: ')),
        'report annotations were not restored',
      );
      editor.session.setAnnotations([]);
      expect(editor.session.getAnnotations()).to.have.length(annotations.length);
    });

    it('reports a version without a loaded schema as a failed run', async () => {
      await validate(validText.replace('release="4"', 'release="9"'));
      await waitUntil(() => report() !== null, 'no report opened', {
        timeout: 6000,
      });

      expect(summary()).to.equal('Validation failed');
      expect(report()!.shadowRoot!.querySelector('.failures') !== null).to.equal(
        true,
      );
    });
  });

  it('persists settings through the wrapper across editor instances', async () => {
    const editor = await waitForEditor();
    const originalFontSize = editor.getOption('fontSize');
    try {
      editor.setOption('fontSize', 21);
      expect(
        JSON.parse(localStorage.getItem('oscd:ace-options')!).fontSize,
      ).to.equal(21);

      plugin.remove();
      plugin = await fixture(html`<oscd-editor-source></oscd-editor-source>`);
      plugin.doc = new DOMParser().parseFromString('<SCL/>', 'application/xml');
      await waitForEditor();
      expect(plugin.oscdAceEditor.editor!.getOption('fontSize')).to.equal(21);
    } finally {
      plugin.oscdAceEditor.editor?.setOption('fontSize', originalFontSize);
    }
  });

  it('opens the Ace settings menu', async () => {
    await waitUntil(
      () => Boolean(plugin.oscdAceEditor?.editor),
      'Ace editor did not initialize',
    );

    toolbarAction('Settings').click();

    await waitUntil(
      () => Boolean(document.getElementById('ace_settingsmenu')),
      'Ace settings menu did not open',
    );

    const settingsMenu = document.getElementById('ace_settingsmenu');
    const themeOptions = Array.from(
      settingsMenu?.querySelectorAll('select#-theme option') ?? [],
    ).map(option => option.textContent?.trim());

    expect(themeOptions).to.include('OpenSCD');
  });
});
