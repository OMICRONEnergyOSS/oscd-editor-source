import { expect } from '@open-wc/testing';

import { createNsdLoader } from './nsd.js';

import type { NsdSources } from './nsd.js';

const valid: NsdSources = { nsd73: '<NS/>', nsd74: '<NS/>', nsd81: '<NS/>' };

async function rejection(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('expected a rejection');
}

describe('createNsdLoader', () => {
  it('imports and parses only once', async () => {
    let imports = 0;
    const load = createNsdLoader(async () => {
      imports += 1;
      return valid;
    });

    const first = await load();
    const second = await load();

    expect(imports).to.equal(1);
    expect(first === second).to.equal(true);
  });

  it('retries after a failed import', async () => {
    let imports = 0;
    const load = createNsdLoader(async () => {
      imports += 1;
      if (imports === 1) {
        throw new Error('chunk failed');
      }
      return valid;
    });

    expect(await rejection(load())).to.equal('chunk failed');
    await load();

    expect(imports).to.equal(2);
  });

  it('rejects an NSD that does not parse', async () => {
    const load = createNsdLoader(async () => ({ ...valid, nsd74: '<NS' }));

    expect(await rejection(load())).to.contain('nsd74');
  });
});
