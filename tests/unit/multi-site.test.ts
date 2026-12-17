import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildDeliveryRegisterCsv,
  buildMultiSiteProjectsCsv,
  classifyProjectSchedule,
  computeMultiSiteKpis,
  emptyProjectMultiSite,
  matchesMultiSiteFilters,
  mergeMasterData,
  normalizeMultiSiteConfig,
  parseBulkMasterDataInput,
  type DeliveryRegisterRow,
  type MultiSiteProjectItem,
} from '@/lib/multiSite';

describe('parseBulkMasterDataInput', () => {
  it('splits commas, newlines, tabs, and semicolons, trims, and deduplicates case-insensitively', () => {
    const raw = '  Site A, Site B\nSite C;\tsite a\r\nSite D , , Site b  ';
    assert.deepEqual(parseBulkMasterDataInput(raw), ['Site A', 'Site B', 'Site C', 'Site D']);
  });

  it('returns empty array on blank input', () => {
    assert.deepEqual(parseBulkMasterDataInput('   \n , ; '), []);
  });
});

describe('normalizeMultiSiteConfig & mergeMasterData', () => {
  it('fills safe defaults when raw config is missing', () => {
    const cfg = normalizeMultiSiteConfig(null);
    assert.equal(cfg.enabled, false);
    assert.equal(cfg.templateId, null);
    assert.equal(cfg.templateName, '');
    assert.equal(cfg.enabledDimensions.sites, true);
    assert.deepEqual(cfg.masterData.sites, []);
  });

  it('preserves deactivated items and appends new unique labels non-destructively', () => {
    const existing = normalizeMultiSiteConfig({
      enabled: true,
      masterData: {
        sites: [
          { label: 'Plant 1', active: true },
          { label: 'Legacy Plant', active: false },
        ],
      },
    }).masterData;

    const incoming = normalizeMultiSiteConfig({
      enabled: true,
      masterData: {
        sites: [
          { label: 'legacy plant', active: true },
          { label: 'Plant 2', active: true },
        ],
      },
    }).masterData;

    const merged = mergeMasterData(existing, incoming);
    assert.deepEqual(merged.sites, [
      { label: 'Plant 1', active: true },
      { label: 'Legacy Plant', active: false },
      { label: 'Plant 2', active: true },
    ]);
  });
});

describe('classifyProjectSchedule & computeMultiSiteKpis', () => {
  const now = new Date('2026-06-15T12:00:00Z');

  it('classifies schedule buckets accurately including due today and boundary days', () => {
    assert.equal(classifyProjectSchedule({ status: 'completed', dueDate: '2020-01-01' }, now), 'completed');
    assert.equal(classifyProjectSchedule({ status: 'cancelled', dueDate: '2020-01-01' }, now), 'cancelled');
    assert.equal(classifyProjectSchedule({ status: 'in_progress', dueDate: null }, now), 'unassessed');
    assert.equal(classifyProjectSchedule({ status: 'in_progress', dueDate: '2026-06-14' }, now), 'overdue');
    assert.equal(classifyProjectSchedule({ status: 'in_progress', dueDate: '2026-06-15' }, now), 'due_soon');
    assert.equal(classifyProjectSchedule({ status: 'in_progress', dueDate: '2026-07-15' }, now), 'due_soon');
    assert.equal(classifyProjectSchedule({ status: 'in_progress', dueDate: '2026-07-16' }, now), 'on_track');
  });

  it('computes KPI counters excluding cancelled projects from overdue and unassessed', () => {
    const projects = [
      { status: 'in_progress', dueDate: '2026-06-10' }, // active + overdue
      { status: 'planning', dueDate: '2026-06-25' }, // active + due_soon
      { status: 'on_hold', dueDate: null }, // active + unassessed
      { status: 'completed', dueDate: '2026-06-01' }, // completed
      { status: 'cancelled', dueDate: null }, // cancelled only
      { status: 'in_progress', dueDate: '2026-10-01' }, // active + on_track
    ];
    const kpis = computeMultiSiteKpis(projects, now);
    assert.deepEqual(kpis, {
      active: 4,
      completed: 1,
      overdue: 1,
      dueIn30Days: 1,
      dueDateUnassessed: 1,
      total: 6,
    });
  });
});

describe('matchesMultiSiteFilters', () => {
  const sample: MultiSiteProjectItem = {
    id: 'p1',
    code: 'CSV-2026-01',
    ccNo: 'CC-404',
    name: 'LIMS Upgrade Plant 2',
    description: 'Upgrade lab system across sites',
    status: 'in_progress',
    teamId: 't1',
    ownerId: 'u-owner',
    startDate: '2026-05-01T00:00:00.000Z',
    dueDate: '2026-07-01T00:00:00.000Z',
    completedAt: null,
    taskCount: 10,
    tasksDone: 4,
    tasksOverdue: 1,
    multiSite: {
      ...emptyProjectMultiSite(),
      sites: ['Plant 1', 'Plant 2'],
      application: 'LIMS',
      department: 'Quality Control',
      projectManagerId: 'u-pm',
      category: 'System Upgrade',
      classification: 'GxP Critical',
      projectSize: 'Large',
      strategyCategory: 'CTB',
    },
  };

  it('matches search, inclusive date range across dateBasis, multi-site overlap, and facets', () => {
    assert.equal(matchesMultiSiteFilters(sample, { q: 'cc-404' }), true);
    assert.equal(matchesMultiSiteFilters(sample, { q: 'missing' }), false);

    assert.equal(
      matchesMultiSiteFilters(sample, {
        dateBasis: 'startDate',
        from: '2026-05-01',
        to: '2026-05-31',
      }),
      true,
    );
    assert.equal(
      matchesMultiSiteFilters(sample, {
        dateBasis: 'dueDate',
        from: '2026-06-01',
        to: '2026-06-30',
      }),
      false,
    );
    assert.equal(
      matchesMultiSiteFilters(sample, {
        dateBasis: 'completedAt',
        from: '2026-01-01',
      }),
      false,
    );

    assert.equal(matchesMultiSiteFilters(sample, { sites: ['Plant 2', 'Plant 9'] }), true);
    assert.equal(matchesMultiSiteFilters(sample, { sites: ['Plant 9'] }), false);
    assert.equal(
      matchesMultiSiteFilters(sample, {
        applications: ['LIMS', 'MES'],
        departments: ['Quality Control'],
        projectManagerIds: ['u-pm'],
        ownerIds: ['u-owner'],
        statuses: ['in_progress'],
      }),
      true,
    );
  });
});

describe('CSV export helpers', () => {
  it('writes UTF-8 BOM, quotes embedded commas/quotes, and neutralizes formula prefixes', () => {
    const project: MultiSiteProjectItem = {
      id: 'p1',
      code: 'PRJ-1',
      ccNo: '=CMD()',
      name: 'Rollout, "Phase 1"',
      status: 'in_progress',
      teamName: 'Governance',
      ownerName: 'Asha',
      projectManagerName: '+Bob',
      startDate: '2026-01-01',
      dueDate: '2026-02-01',
      completedAt: null,
      taskCount: 2,
      tasksDone: 1,
      tasksOverdue: 0,
      multiSite: {
        ...emptyProjectMultiSite(),
        sites: ['Site A', 'Site B'],
        application: '@App',
      },
    };
    const csv = buildMultiSiteProjectsCsv([project]);
    assert.ok(csv.startsWith('\uFEFF'));
    assert.ok(csv.includes("'=CMD()"));
    assert.ok(csv.includes('"Rollout, ""Phase 1"""'));
    assert.ok(csv.includes("'+Bob"));
    assert.ok(csv.includes("'@App"));

    const delRow: DeliveryRegisterRow = {
      id: 'd1',
      projectId: 'p1',
      projectCode: 'PRJ-1',
      projectName: 'Rollout',
      projectStatus: 'in_progress',
      teamId: 't1',
      teamName: 'Governance',
      phaseName: '-Init',
      sites: ['Site A'],
      application: 'LIMS',
      department: 'QA',
      ownerName: 'Asha',
      projectManagerName: 'Bob',
      taskCount: 2,
      tasksDone: 1,
      tasksOverdue: 0,
      tasksBlocked: 0,
      targetDate: '2026-02-01',
      status: 'in_progress',
      tasks: [],
    };
    const delCsv = buildDeliveryRegisterCsv([delRow]);
    assert.ok(delCsv.startsWith('\uFEFF'));
    assert.ok(delCsv.includes("'-Init"));
  });
});
