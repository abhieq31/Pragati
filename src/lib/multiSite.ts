/**
 * Shared Multi-Site Governance types, dimension definitions, starter presets,
 * normalizers, KPI calculators, filter matchers, and CSV exporters.
 *
 * Intentionally dependency-free (no DB, no Next.js server APIs) so client
 * components, server components, API routes, and unit tests all share one
 * source of truth.
 */

export const MULTI_SITE_DIMENSIONS = [
  { key: 'applications', label: 'Applications', singular: 'Application' },
  { key: 'departments', label: 'Departments', singular: 'Department' },
  { key: 'sites', label: 'Sites', singular: 'Site' },
  { key: 'categories', label: 'Categories', singular: 'Category' },
  { key: 'classifications', label: 'Project Classification', singular: 'Project Classification' },
  { key: 'sizes', label: 'Project sizes', singular: 'Project size' },
  { key: 'strategyCategories', label: 'Strategy categories', singular: 'Strategy category' },
] as const;

export type MultiSiteDimensionKey = (typeof MULTI_SITE_DIMENSIONS)[number]['key'];

export interface MasterDataItem {
  label: string;
  active: boolean;
}

export type MultiSiteMasterData = Record<MultiSiteDimensionKey, MasterDataItem[]>;
export type MultiSiteEnabledDimensions = Record<MultiSiteDimensionKey, boolean>;

export interface MultiSiteConfig {
  enabled: boolean;
  templateId: string | null;
  templateName: string;
  enabledDimensions: MultiSiteEnabledDimensions;
  masterData: MultiSiteMasterData;
}

export interface ProjectMultiSiteData {
  sites: string[];
  application: string;
  department: string;
  projectManagerId: string | null;
  category: string;
  classification: string;
  projectSize: string;
  strategyCategory: string;
}

export interface MultiSiteTemplateDTO {
  id: string;
  name: string;
  description: string;
  enabledDimensions: MultiSiteEnabledDimensions;
  masterData: MultiSiteMasterData;
  createdBy: string;
  createdByName: string;
  updatedByName?: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export type MultiSiteDateBasis = 'startDate' | 'dueDate' | 'completedAt';

export interface MultiSiteFilters {
  q?: string;
  dateBasis?: MultiSiteDateBasis;
  from?: string;
  to?: string;
  teamIds?: string[];
  applications?: string[];
  departments?: string[];
  sites?: string[];
  projectManagerIds?: string[];
  ownerIds?: string[];
  statuses?: string[];
  categories?: string[];
  classifications?: string[];
  sizes?: string[];
  strategyCategories?: string[];
}

export interface MultiSiteKpis {
  active: number;
  completed: number;
  overdue: number;
  dueIn30Days: number;
  dueDateUnassessed: number;
  total: number;
}

export type ScheduleBucket =
  | 'completed'
  | 'cancelled'
  | 'overdue'
  | 'due_soon'
  | 'unassessed'
  | 'on_track';

export interface MultiSiteProjectItem {
  id: string;
  code: string;
  ccNo?: string;
  refLabel?: string;
  name: string;
  description?: string;
  status: string;
  priority?: string;
  lifecycle?: string;
  teamId?: string | null;
  teamName?: string | null;
  ownerId?: string | null;
  ownerName?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  completedAt?: string | null;
  taskCount: number;
  tasksDone: number;
  tasksOverdue: number;
  tasksBlocked?: number;
  multiSite: ProjectMultiSiteData;
  projectManagerName?: string | null;
  scheduleBucket?: ScheduleBucket;
  daysUntilDue?: number | null;
}

export interface DeliveryRegisterTaskItem {
  id: string;
  title: string;
  status: string;
  dueDate: string | null;
  assigneeName: string | null;
  gxpCritical: boolean;
}

export type DeliveryRegisterStatus =
  | 'completed'
  | 'overdue'
  | 'blocked'
  | 'in_progress'
  | 'pending'
  | 'unscheduled';

export interface DeliveryRegisterRow {
  id: string;
  projectId: string;
  projectCode: string;
  projectName: string;
  projectStatus: string;
  teamId: string | null;
  teamName: string | null;
  phaseName: string;
  sites: string[];
  application: string;
  department: string;
  ownerName: string | null;
  projectManagerName: string | null;
  taskCount: number;
  tasksDone: number;
  tasksOverdue: number;
  tasksBlocked: number;
  targetDate: string | null;
  status: DeliveryRegisterStatus;
  tasks: DeliveryRegisterTaskItem[];
}

export interface MultiSiteBreakdownRow {
  label: string;
  total: number;
  active: number;
  completed: number;
  overdue: number;
  openTasks?: number;
}

export interface MultiSiteFilterOptions {
  applications: string[];
  departments: string[];
  sites: string[];
  categories: string[];
  classifications: string[];
  sizes: string[];
  strategyCategories: string[];
  projectManagers: Array<{ id: string; name: string }>;
  owners: Array<{ id: string; name: string }>;
  statuses: Array<{ value: string; label: string }>;
}

export interface MultiSiteDashboardData {
  hasAccess: boolean;
  teams: Array<{ id: string; name: string }>;
  enabledDimensions: MultiSiteEnabledDimensions;
  filterOptions: MultiSiteFilterOptions;
  kpis: MultiSiteKpis;
  projects: MultiSiteProjectItem[];
  deliveryRegisters: DeliveryRegisterRow[];
  breakdowns: {
    bySite: MultiSiteBreakdownRow[];
    byStatus: MultiSiteBreakdownRow[];
    byDepartment: MultiSiteBreakdownRow[];
    byApplication: MultiSiteBreakdownRow[];
    byClassification: MultiSiteBreakdownRow[];
    byManager: MultiSiteBreakdownRow[];
  };
}

export const PROJECT_STATUS_LABELS: Record<string, string> = {
  planning: 'Planning',
  in_progress: 'In progress',
  on_hold: 'On hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export interface StarterPreset {
  key: 'pharma_multisite' | 'enterprise_it';
  name: string;
  description: string;
  enabledDimensions: MultiSiteEnabledDimensions;
  masterData: MultiSiteMasterData;
}

function itemsFromStrings(labels: string[]): MasterDataItem[] {
  return labels.map((label) => ({ label, active: true }));
}

export function defaultEnabledDimensions(): MultiSiteEnabledDimensions {
  return {
    applications: true,
    departments: true,
    sites: true,
    categories: true,
    classifications: true,
    sizes: true,
    strategyCategories: true,
  };
}

export function emptyMasterData(): MultiSiteMasterData {
  return {
    applications: [],
    departments: [],
    sites: [],
    categories: [],
    classifications: [],
    sizes: [],
    strategyCategories: [],
  };
}

export const STARTER_PRESETS: StarterPreset[] = [
  {
    key: 'pharma_multisite',
    name: 'Pharma Multi-Site Starter',
    description: 'GxP pharma plants, manufacturing/lab systems, departments, classifications, and sizes.',
    enabledDimensions: defaultEnabledDimensions(),
    masterData: {
      applications: itemsFromStrings([
        'SAP S/4HANA',
        'LIMS',
        'MES',
        'TrackWise QMS',
        'Veeva Vault DMS',
        'Chromatography CDS',
        'ERP / WMS',
      ]),
      departments: itemsFromStrings([
        'Quality Assurance',
        'Quality Control',
        'Manufacturing',
        'IT & CSV',
        'Engineering',
        'Regulatory Affairs',
        'Supply Chain',
      ]),
      sites: itemsFromStrings([
        'Site 1 — Formulation',
        'Site 2 — API Plant',
        'Site 3 — Sterile / Injectable',
        'Corporate / R&D',
        'Central Lab',
      ]),
      categories: itemsFromStrings([
        'New Implementation',
        'System Upgrade',
        'Change Control',
        'Validation / Requalification',
        'Compliance Remediation',
        'Automation',
      ]),
      classifications: itemsFromStrings(['GxP Critical', 'GxP Impact', 'Non-GxP', 'Infrastructure']),
      sizes: itemsFromStrings(['Small (< 1 mo)', 'Medium (1–3 mo)', 'Large (3–6 mo)', 'Major (> 6 mo)']),
      strategyCategories: itemsFromStrings([
        'Run the Business (RTB)',
        'Change the Business (CTB)',
        'Regulatory Mandate',
        'Digital Transformation',
      ]),
    },
  },
  {
    key: 'enterprise_it',
    name: 'Enterprise IT Governance Starter',
    description: 'General multi-office IT applications, departments, delivery sizes, and strategy tracks.',
    enabledDimensions: defaultEnabledDimensions(),
    masterData: {
      applications: itemsFromStrings(['ERP', 'CRM', 'Data Warehouse', 'Identity / SSO', 'HRMS', 'Portal']),
      departments: itemsFromStrings(['Engineering', 'Operations', 'Finance', 'Security', 'People', 'Support']),
      sites: itemsFromStrings(['HQ', 'North Hub', 'South Hub', 'West Plant', 'Remote']),
      categories: itemsFromStrings(['Rollout', 'Migration', 'Integration', 'Security', 'Maintenance']),
      classifications: itemsFromStrings(['Tier 1 Critical', 'Tier 2 Standard', 'Internal Tooling']),
      sizes: itemsFromStrings(['XS', 'Small', 'Medium', 'Large', 'XL']),
      strategyCategories: itemsFromStrings([
        'Run the Business',
        'Growth & Scale',
        'Cost Optimization',
        'Risk & Compliance',
      ]),
    },
  },
];

export function normalizeEnabledDimensions(raw: any): MultiSiteEnabledDimensions {
  const defaults = defaultEnabledDimensions();
  if (!raw || typeof raw !== 'object') return defaults;
  for (const dim of MULTI_SITE_DIMENSIONS) {
    if (typeof raw[dim.key] === 'boolean') {
      defaults[dim.key] = raw[dim.key];
    }
  }
  return defaults;
}

export function normalizeMasterData(raw: any): MultiSiteMasterData {
  const out = emptyMasterData();
  if (!raw || typeof raw !== 'object') return out;
  for (const dim of MULTI_SITE_DIMENSIONS) {
    const arr = Array.isArray(raw[dim.key]) ? raw[dim.key] : [];
    const seen = new Set<string>();
    const normalized: MasterDataItem[] = [];
    for (const entry of arr) {
      const labelRaw = typeof entry === 'string' ? entry : entry?.label;
      const label = typeof labelRaw === 'string' ? labelRaw.trim() : '';
      if (!label) continue;
      const key = label.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const active = typeof entry === 'object' && entry !== null && typeof entry.active === 'boolean'
        ? entry.active
        : true;
      normalized.push({ label: label.slice(0, 120), active });
    }
    out[dim.key] = normalized;
  }
  return out;
}

export function normalizeMultiSiteConfig(raw: any): MultiSiteConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      enabled: false,
      templateId: null,
      templateName: '',
      enabledDimensions: defaultEnabledDimensions(),
      masterData: emptyMasterData(),
    };
  }
  const tid = raw.templateId ? String(raw.templateId) : null;
  return {
    enabled: !!raw.enabled,
    templateId: tid || null,
    templateName: typeof raw.templateName === 'string' ? raw.templateName.trim() : '',
    enabledDimensions: normalizeEnabledDimensions(raw.enabledDimensions),
    masterData: normalizeMasterData(raw.masterData),
  };
}

export function emptyProjectMultiSite(): ProjectMultiSiteData {
  return {
    sites: [],
    application: '',
    department: '',
    projectManagerId: null,
    category: '',
    classification: '',
    projectSize: '',
    strategyCategory: '',
  };
}

export function normalizeProjectMultiSite(raw: any): ProjectMultiSiteData | null {
  if (!raw || typeof raw !== 'object') return null;
  const seenSites = new Set<string>();
  const sites: string[] = [];
  for (const s of Array.isArray(raw.sites) ? raw.sites : []) {
    const val = typeof s === 'string' ? s.trim() : '';
    if (!val) continue;
    const key = val.toLowerCase();
    if (seenSites.has(key)) continue;
    seenSites.add(key);
    sites.push(val.slice(0, 120));
  }
  const str = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 120) : '');
  const pmId = raw.projectManagerId ? String(raw.projectManagerId).trim() : '';
  return {
    sites,
    application: str(raw.application),
    department: str(raw.department),
    projectManagerId: pmId || null,
    category: str(raw.category),
    classification: str(raw.classification),
    projectSize: str(raw.projectSize),
    strategyCategory: str(raw.strategyCategory),
  };
}

/**
 * Splits bulk-pasted input (Excel column newlines, commas, semicolons, tabs)
 * into clean, unique labels preserving insertion order.
 */
export function parseBulkMasterDataInput(text: string): string[] {
  if (!text || typeof text !== 'string') return [];
  const parts = text.split(/[\r\n,;\t]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of parts) {
    const label = raw.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label.slice(0, 120));
  }
  return out;
}

/**
 * Non-destructive merge: preserves all existing items (and their active flags)
 * and appends any incoming items whose lowercase label is not yet present.
 */
export function mergeMasterData(
  existing: MultiSiteMasterData,
  incoming: MultiSiteMasterData,
): MultiSiteMasterData {
  const result = emptyMasterData();
  for (const dim of MULTI_SITE_DIMENSIONS) {
    const base = normalizeMasterData({ [dim.key]: existing[dim.key] })[dim.key];
    const add = normalizeMasterData({ [dim.key]: incoming[dim.key] })[dim.key];
    const seen = new Set(base.map((item) => item.label.toLowerCase()));
    const merged = [...base];
    for (const item of add) {
      const k = item.label.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        merged.push({ label: item.label, active: item.active });
      }
    }
    result[dim.key] = merged;
  }
  return result;
}

export function countMasterDataItems(md: MultiSiteMasterData, activeOnly = false): number {
  let total = 0;
  for (const dim of MULTI_SITE_DIMENSIONS) {
    const list = md[dim.key] || [];
    total += activeOnly ? list.filter((x) => x.active).length : list.length;
  }
  return total;
}

function toCalendarDayUtcMs(dateLike: string | Date): number | null {
  if (!dateLike) return null;
  if (typeof dateLike === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00:00(?:\.000)?Z$)/.exec(dateLike.trim());
    if (m) {
      const y = Number(m[1]);
      const mo = Number(m[2]) - 1;
      const d = Number(m[3]);
      const utc = Date.UTC(y, mo, d);
      return Number.isNaN(utc) ? null : utc;
    }
    const parsed = new Date(dateLike);
    if (Number.isNaN(parsed.getTime())) return null;
    return Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }
  if (dateLike instanceof Date) {
    if (Number.isNaN(dateLike.getTime())) return null;
    if (
      dateLike.getUTCHours() === 0 &&
      dateLike.getUTCMinutes() === 0 &&
      dateLike.getUTCSeconds() === 0 &&
      dateLike.getUTCMilliseconds() === 0
    ) {
      return Date.UTC(dateLike.getUTCFullYear(), dateLike.getUTCMonth(), dateLike.getUTCDate());
    }
    return Date.UTC(dateLike.getFullYear(), dateLike.getMonth(), dateLike.getDate());
  }
  return null;
}

export function toDateOnlyIso(dateLike?: string | Date | null): string | null {
  if (!dateLike) return null;
  const ms = toCalendarDayUtcMs(dateLike);
  if (ms === null) return null;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Whole-calendar-day difference (`dueDay - todayDay`).
 * Due today = 0, tomorrow = 1, yesterday = -1.
 */
export function wholeDayDiff(dateLike?: string | Date | null, now = new Date()): number | null {
  if (!dateLike) return null;
  const targetMs = toCalendarDayUtcMs(dateLike);
  const todayMs = toCalendarDayUtcMs(now);
  if (targetMs === null || todayMs === null) return null;
  return Math.round((targetMs - todayMs) / 86_400_000);
}

export function classifyProjectSchedule(
  project: { status: string; dueDate?: string | Date | null },
  now = new Date(),
): ScheduleBucket {
  if (project.status === 'completed') return 'completed';
  if (project.status === 'cancelled') return 'cancelled';
  const diff = wholeDayDiff(project.dueDate, now);
  if (diff === null) return 'unassessed';
  if (diff < 0) return 'overdue';
  if (diff <= 30) return 'due_soon';
  return 'on_track';
}

export function computeMultiSiteKpis(
  projects: Array<{ status: string; dueDate?: string | Date | null }>,
  now = new Date(),
): MultiSiteKpis {
  let active = 0;
  let completed = 0;
  let overdue = 0;
  let dueIn30Days = 0;
  let dueDateUnassessed = 0;

  for (const p of projects) {
    if (p.status === 'planning' || p.status === 'in_progress' || p.status === 'on_hold') {
      active++;
    }
    const bucket = classifyProjectSchedule(p, now);
    if (bucket === 'completed') completed++;
    else if (bucket === 'overdue') overdue++;
    else if (bucket === 'due_soon') dueIn30Days++;
    else if (bucket === 'unassessed') dueDateUnassessed++;
  }

  return {
    active,
    completed,
    overdue,
    dueIn30Days,
    dueDateUnassessed,
    total: projects.length,
  };
}

function inList(selected: string[] | undefined, value: string | null | undefined): boolean {
  if (!selected || selected.length === 0) return true;
  if (!value) return false;
  return selected.includes(value);
}

export function matchesMultiSiteFilters(
  project: MultiSiteProjectItem,
  filters: MultiSiteFilters = {},
): boolean {
  const q = (filters.q || '').trim().toLowerCase();
  if (q) {
    const haystack = [project.code, project.ccNo, project.name, project.description]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(q)) return false;
  }

  const from = (filters.from || '').trim();
  const to = (filters.to || '').trim();
  if (from || to) {
    const basis: MultiSiteDateBasis = filters.dateBasis || 'startDate';
    const rawDate =
      basis === 'dueDate'
        ? project.dueDate
        : basis === 'completedAt'
          ? project.completedAt
          : project.startDate;
    const dateIso = toDateOnlyIso(rawDate);
    if (!dateIso) return false;
    if (from && dateIso < from) return false;
    if (to && dateIso > to) return false;
  }

  if (!inList(filters.teamIds, project.teamId || '')) return false;
  if (!inList(filters.statuses, project.status)) return false;
  if (!inList(filters.ownerIds, project.ownerId || '')) return false;

  const ms = project.multiSite || emptyProjectMultiSite();
  if (!inList(filters.applications, ms.application)) return false;
  if (!inList(filters.departments, ms.department)) return false;
  if (!inList(filters.projectManagerIds, ms.projectManagerId || '')) return false;
  if (!inList(filters.categories, ms.category)) return false;
  if (!inList(filters.classifications, ms.classification)) return false;
  if (!inList(filters.sizes, ms.projectSize)) return false;
  if (!inList(filters.strategyCategories, ms.strategyCategory)) return false;

  if (filters.sites && filters.sites.length > 0) {
    const projSites = ms.sites || [];
    if (!projSites.some((s) => filters.sites!.includes(s))) return false;
  }

  return true;
}

const FORMULA_PREFIX = /^[\t\r\n ]*[=+\-@]/;

/**
 * RFC-4180 CSV cell formatter with CWE-1236 spreadsheet formula-injection guard.
 */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (FORMULA_PREFIX.test(s) || s.startsWith('\t') || s.startsWith('\r')) {
    s = `'${s}`;
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function fmtCsvDate(d?: string | Date | null): string {
  return toDateOnlyIso(d) || '';
}

export function buildMultiSiteProjectsCsv(rows: MultiSiteProjectItem[]): string {
  const headers = [
    'Project Code',
    'Ref #',
    'Title',
    'Team',
    'Status',
    'Schedule Health',
    'Sites',
    'Application',
    'Department',
    'Project Manager',
    'Owner',
    'Category',
    'Project Classification',
    'Project Size',
    'Strategy Category',
    'Start Date',
    'Due Date',
    'Completed Date',
    'Tasks Done',
    'Total Tasks',
    'Overdue Tasks',
  ];

  const lines = [headers.map(csvCell).join(',')];
  for (const p of rows) {
    const ms = p.multiSite || emptyProjectMultiSite();
    const bucket = p.scheduleBucket || classifyProjectSchedule(p);
    lines.push(
      [
        p.code,
        p.ccNo || '',
        p.name,
        p.teamName || '',
        PROJECT_STATUS_LABELS[p.status] || p.status,
        bucket.replace(/_/g, ' '),
        (ms.sites || []).join('; '),
        ms.application || '',
        ms.department || '',
        p.projectManagerName || '',
        p.ownerName || '',
        ms.category || '',
        ms.classification || '',
        ms.projectSize || '',
        ms.strategyCategory || '',
        fmtCsvDate(p.startDate),
        fmtCsvDate(p.dueDate),
        fmtCsvDate(p.completedAt),
        p.tasksDone,
        p.taskCount,
        p.tasksOverdue,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}

export function buildDeliveryRegisterCsv(rows: DeliveryRegisterRow[]): string {
  const headers = [
    'Project Code',
    'Project Title',
    'Team',
    'Deliverable / Stage',
    'Status',
    'Target Date',
    'Sites',
    'Application',
    'Department',
    'Project Manager',
    'Owner',
    'Tasks Done',
    'Total Tasks',
    'Overdue Tasks',
    'Blocked Tasks',
  ];

  const lines = [headers.map(csvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.projectCode,
        r.projectName,
        r.teamName || '',
        r.phaseName,
        r.status.replace(/_/g, ' '),
        fmtCsvDate(r.targetDate),
        (r.sites || []).join('; '),
        r.application || '',
        r.department || '',
        r.projectManagerName || '',
        r.ownerName || '',
        r.tasksDone,
        r.taskCount,
        r.tasksOverdue,
        r.tasksBlocked,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}
