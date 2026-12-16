import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { canChangeTaskStatus } from '../../src/lib/taskMove';

describe('canChangeTaskStatus', () => {
  it('lets a manager move any card, including an unassigned one', () => {
    assert.equal(canChangeTaskStatus({ isManager: true, assigneeId: null, userId: 'me' }), true);
    assert.equal(canChangeTaskStatus({ isManager: true, assigneeId: 'other', userId: 'me' }), true);
  });

  it('lets a contributor move only their own assigned task', () => {
    assert.equal(canChangeTaskStatus({ isManager: false, assigneeId: 'me', userId: 'me' }), true);
    assert.equal(canChangeTaskStatus({ isManager: false, assigneeId: 'other', userId: 'me' }), false);
    assert.equal(canChangeTaskStatus({ isManager: false, assigneeId: null, userId: 'me' }), false);
    assert.equal(canChangeTaskStatus({ isManager: false, assigneeId: 'me', userId: null }), false);
  });

  it('compares ids as strings', () => {
    assert.equal(canChangeTaskStatus({ isManager: false, assigneeId: '42', userId: '42' }), true);
  });
});
