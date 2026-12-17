import type { FindingLocation, MappingUnavailableReason } from './Finding.js';

export type DomToSourceMappingResult =
  | { status: 'mapped'; locations: WeakMap<Element, FindingLocation> }
  | { status: 'unavailable'; reason: MappingUnavailableReason };

interface SourceMismatch {
  check: string;
  offset: number;
  line: number;
  column: number;
  expectedElement: Element | null;
  openParent: Element | null;
  encounteredName?: string;
}

function clipped(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit - 3)}...` : text;
}

function elementSnapshot(element: Element | null) {
  if (element === null) {
    return null;
  }
  return {
    xml: clipped(
      new XMLSerializer().serializeToString(element.cloneNode(false)),
      1024,
    ),
    firstChildName: element.firstElementChild === null
      ? null
      : clipped(element.firstElementChild.tagName, 200),
  };
}

/** Failure-only diagnostics; keep document excerpts local to the console. */
function warnSourceMismatch(text: string, mismatch: SourceMismatch): void {
  const { offset, line, expectedElement, openParent, encounteredName } = mismatch;
  const start = Math.max(0, offset - 2048);
  const end = Math.min(text.length, offset + 2048);
  const lines = text.slice(start, end).split(/\r\n|\r|\n/);
  const currentLine = text.slice(start, offset).split(/\r\n|\r|\n/).length - 1;
  const first = Math.max(0, currentLine - 3);
  const last = Math.min(lines.length, currentLine + 4);

  console.warn('[dom-to-source-mapper] Source/DOM mismatch; no locations returned.', {
    check: mismatch.check,
    offset,
    line,
    column: mismatch.column,
    encounteredName: encounteredName === undefined
      ? undefined
      : clipped(encounteredName, 200),
    expectedElement: elementSnapshot(expectedElement),
    openParent: elementSnapshot(openParent),
    source: {
      firstLine: line - currentLine + first,
      text: lines.slice(first, last).join('\n'),
      truncatedStart: first === 0 && start > 0,
      truncatedEnd: last === lines.length && end < text.length,
    },
  });
}

function isSpace(character: string): boolean {
  return (
    character === ' ' ||
    character === '\t' ||
    character === '\r' ||
    character === '\n'
  );
}

/** Return the index after `>`, allowing it inside quoted attribute values. */
function tagEnd(text: string, from: number): number | undefined {
  let quote: string | undefined;
  for (let i = from; i < text.length; i += 1) {
    const character = text[i];
    if (quote !== undefined) {
      if (character === quote) {
        quote = undefined;
      }
    } else if (character === '"' || character === "'") {
      quote = character;
    } else if (character === '>') {
      return i + 1;
    }
  }
  return undefined;
}

/**
 * Map DOM elements to opening tags in their unchanged document's original text.
 * Structural agreement checks do not prove snapshot identity; the caller owns
 * that contract. A DOCTYPE or any disagreement makes the whole map unavailable.
 * Coordinates are 1-based UTF-16 positions at each opening tag's `<`.
 */
export function locateElements(text: string, doc: Document): DomToSourceMappingResult {
  if (doc.doctype !== null) {
    return { status: 'unavailable', reason: 'doctype' };
  }
  const root = doc.documentElement;
  const locations = new WeakMap<Element, FindingLocation>();
  let parent: Element | null = null;
  let next: Element | null = root;
  let i = 0;
  let line = 1;
  let lineStart = 0;

  const advanceTo = (end: number): void => {
    for (let j = i; j < end; j += 1) {
      const code = text.charCodeAt(j);
      if (code === 13) {
        line += 1;
        lineStart = j + 1;
      } else if (code === 10) {
        if (text.charCodeAt(j - 1) !== 13) {
          line += 1;
        }
        lineStart = j + 1;
      }
    }
    i = end;
  };

  const mismatch = (check: string, encounteredName?: string): DomToSourceMappingResult => {
    warnSourceMismatch(text, {
      check,
      offset: i,
      line,
      column: i - lineStart + 1,
      expectedElement: next,
      openParent: parent,
      encounteredName,
    });
    return { status: 'unavailable', reason: 'mismatch' };
  };
  if (root === null) {
    return mismatch('Document has no root element');
  }

  while (i < text.length) {
    const lt = text.indexOf('<', i);
    if (lt === -1) {
      break;
    }
    advanceTo(lt);

    let delimiter: string | undefined;
    let contentStart = i;
    if (text.startsWith('<!--', i)) {
      delimiter = '-->';
      contentStart += 4;
    } else if (text.startsWith('<![CDATA[', i)) {
      delimiter = ']]>';
      contentStart += 9;
    } else if (text.startsWith('<?', i)) {
      delimiter = '?>';
      contentStart += 2;
    }
    if (delimiter !== undefined) {
      const end = text.indexOf(delimiter, contentStart);
      if (end === -1) {
        return mismatch(`Unterminated construct (expected ${delimiter})`);
      }
      advanceTo(end + delimiter.length);
      continue;
    }
    if (text.startsWith('<!DOCTYPE', i) && isSpace(text[i + 9])) {
      return { status: 'unavailable', reason: 'doctype' };
    }
    if (text.startsWith('<!', i)) {
      return mismatch('Unexpected declaration');
    }

    const closing = text[i + 1] === '/';
    const nameStart = i + (closing ? 2 : 1);
    let nameEnd = nameStart;
    while (
      nameEnd < text.length &&
      !isSpace(text[nameEnd]) &&
      text[nameEnd] !== '/' &&
      text[nameEnd] !== '>'
    ) {
      nameEnd += 1;
    }
    if (nameEnd === nameStart) {
      return mismatch('Missing tag name');
    }
    const name = text.slice(nameStart, nameEnd);
    const end = tagEnd(text, nameEnd);
    if (end === undefined) {
      return mismatch('Unterminated tag', name);
    }

    if (closing) {
      if (parent === null) {
        return mismatch('Closing tag has no open DOM parent', name);
      }
      if (next !== null) {
        return mismatch('Closing tag precedes unvisited DOM children', name);
      }
      if (parent.tagName !== name) {
        return mismatch('Closing tag name differs from DOM parent', name);
      }
      if (text.slice(nameEnd, end - 1).trim() !== '') {
        return mismatch('Unexpected content in closing tag', name);
      }
      next = parent.nextElementSibling;
      parent = parent.parentElement;
    } else {
      if (next === null) {
        return mismatch('Opening tag has no corresponding DOM element', name);
      }
      if (next.tagName !== name) {
        return mismatch('Opening tag name differs from expected DOM element', name);
      }
      const element: Element = next;
      locations.set(element, { line, column: i - lineStart + 1 });
      if (text[end - 2] === '/') {
        if (element.firstElementChild !== null) {
          return mismatch('Self-closing tag has DOM element children', name);
        }
        next = element.nextElementSibling;
      } else {
        parent = element;
        next = element.firstElementChild;
      }
    }
    advanceTo(end);
  }

  if (parent === null && next === null && locations.has(root)) {
    return { status: 'mapped', locations };
  }
  advanceTo(text.length);
  return mismatch('Source ended before DOM traversal completed');
}
