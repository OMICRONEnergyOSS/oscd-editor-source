import type { FindingLocation } from '../../validation-report.js';

/**
 * Locations of element start tags in document order. DOMParser exposes no
 * source positions, so the validated text is scanned once; the n-th start tag
 * belongs to the n-th element of a pre-order walk.
 */
export function indexStartTags(text: string): FindingLocation[] {
  const locations: FindingLocation[] = [];
  let line = 1;
  let lineStart = 0;
  let i = 0;

  const advanceTo = (end: number): void => {
    for (let j = i; j < end; j += 1) {
      if (text.charCodeAt(j) === 10) {
        line += 1;
        lineStart = j + 1;
      }
    }
    i = end;
  };

  const skipPast = (token: string, from: number): number => {
    const at = text.indexOf(token, from);
    return at === -1 ? text.length : at + token.length;
  };

  while (i < text.length) {
    const lt = text.indexOf('<', i);
    if (lt === -1) {
      break;
    }
    advanceTo(lt);

    if (text.startsWith('<!--', i)) {
      advanceTo(skipPast('-->', i + 4));
    } else if (text.startsWith('<![CDATA[', i)) {
      advanceTo(skipPast(']]>', i + 9));
    } else if (text.startsWith('<?', i)) {
      advanceTo(skipPast('?>', i + 2));
    } else if (text.startsWith('<!', i)) {
      advanceTo(skipDoctype(text, i));
    } else {
      const isStartTag = text[i + 1] !== '/';
      if (isStartTag) {
        locations.push({ line, column: i - lineStart + 1 });
      }
      advanceTo(skipTag(text, i));
    }
  }

  return locations;
}

/** Index just past the `>` closing a tag; quoted values may contain `>`. */
function skipTag(text: string, from: number): number {
  let quote: string | undefined;
  for (let j = from + 1; j < text.length; j += 1) {
    const c = text[j];
    if (quote !== undefined) {
      if (c === quote) {
        quote = undefined;
      }
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '>') {
      return j + 1;
    }
  }
  return text.length;
}

/** A DOCTYPE may carry an internal subset in brackets. */
function skipDoctype(text: string, from: number): number {
  let depth = 0;
  let quote: string | undefined;
  for (let j = from + 2; j < text.length; j += 1) {
    const c = text[j];
    if (quote !== undefined) {
      if (c === quote) {
        quote = undefined;
      }
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '[') {
      depth += 1;
    } else if (c === ']') {
      depth -= 1;
    } else if (c === '>' && depth <= 0) {
      return j + 1;
    }
  }
  return text.length;
}

/** Location per element, or undefined if the scan and the parse disagree. */
export function locateElements(
  text: string,
  doc: Document,
): Map<Element, FindingLocation> | undefined {
  const elements = doc.getElementsByTagName('*');
  const locations = indexStartTags(text);
  if (locations.length !== elements.length) {
    return undefined;
  }
  const map = new Map<Element, FindingLocation>();
  for (let n = 0; n < elements.length; n += 1) {
    map.set(elements[n], locations[n]);
  }
  return map;
}
