import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { lifecycleDisplayLabel } from '../../src/lib/lifecycleDisplay';
import { LIFECYCLES } from '../../src/lib/lifecycles';
import { ProjectLifecycleEnum } from '../../src/lib/validations';

describe('lifecycleDisplayLabel', () => {
  it('gives every offered lifecycle a short chip, and hides generic', () => {
    for (const key of Object.keys(LIFECYCLES)) {
      if (key === 'generic') {
        assert.equal(lifecycleDisplayLabel(key), null);
        continue;
      }
      const label = lifecycleDisplayLabel(key);
      assert.ok(label, `missing chip for ${key}`);
      assert.equal(label!.includes('_'), false);
    }
  });

  it('does not surface a key that is no longer a template', () => {
    assert.equal('personal_job_search' in LIFECYCLES, false);
    assert.equal(ProjectLifecycleEnum.safeParse('personal_job_search').success, false);
    assert.equal(lifecycleDisplayLabel('personal_job_search'), null);
  });

  it('uses the short names the board already showed for the core templates', () => {
    assert.equal(lifecycleDisplayLabel('change_control'), 'Change Control');
    assert.equal(lifecycleDisplayLabel('personal_reading'), 'Reading');
    assert.equal(lifecycleDisplayLabel('regulatory_submission'), 'Submission');
  });
});
