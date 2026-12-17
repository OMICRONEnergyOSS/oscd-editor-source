import { expect } from '@open-wc/testing';

import { runValidator, runValidators } from './run-validator.js';

import type { Finding } from './Finding.js';
import type { Validate } from './run-validator.js';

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

describe('runValidators', () => {
  const finding: Finding = {
    validatorId: 'template',
    severity: 'error',
    message: 'A problem',
  };

  it('adds one run-level note while preserving findings, independent locations and failures', async () => {
    const unmapped: Validate = async () => ({
      status: 'completed',
      findings: [finding],
      mappingUnavailable: 'doctype',
    });
    const located = {
      ...finding,
      validatorId: 'schema',
      location: { line: 3, column: 2 },
    };
    const outcome = await runValidators([
      { id: 'template', run: unmapped },
      { id: 'another', run: unmapped },
      {
        id: 'schema',
        run: async () => ({ status: 'completed', findings: [located] }),
      },
      {
        id: 'failed',
        run: async () => {
          throw new Error('Failure');
        },
      },
    ], '<SCL/>', { docs: {} });

    expect(outcome.findings.slice(0, 3)).to.deep.equal([finding, finding, located]);
    expect(outcome.findings).to.have.length(4);
    expect(outcome.findings[3]).to.include({
      validatorId: 'source-mapping',
      severity: 'info',
    });
    expect(outcome.findings[3].message).to.contain('DOCTYPE');
    expect(outcome.findings[3].location).to.equal(undefined);
    expect(outcome.failures).to.deep.equal([
      { validatorId: 'failed', reason: 'Failure' },
    ]);
  });

  it('explains scan disagreement rather than mislabelling it as a DOCTYPE limitation', async () => {
    const outcome = await runValidators([{
      id: 'template',
      run: async () => ({
        status: 'completed',
        findings: [finding],
        mappingUnavailable: 'mismatch',
      }),
    }], '<SCL/>', { docs: {} });

    expect(outcome.findings).to.have.length(2);
    expect(outcome.findings[1].message).to.contain('did not match');
    expect(outcome.findings[1].message).not.to.contain('DOCTYPE');
  });

  it('does not add mapping notes when validators do not report unavailable mapping', async () => {
    const outcome = await runValidators([{
      id: 'schema',
      run: async () => ({ status: 'completed', findings: [finding] }),
    }], '<SCL/>', { docs: {} });

    expect(outcome).to.deep.equal({ findings: [finding], failures: [] });
  });
});
