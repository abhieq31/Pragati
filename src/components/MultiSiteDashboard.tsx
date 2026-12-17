'use client';

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { api } from '@/lib/client/api';
import { DatePicker } from '@/components/DatePicker';
import { Select } from '@/components/Select';
import { MultiSiteConfigEditor } from '@/components/MultiSiteConfigEditor';
import { useIsLead } from '@/components/CurrentUserContext';
import { ProgressBar, StatusTag, formatDate, formatFullDate, useToast } from '@/components/ui';
import {
  MULTI_SITE_DIMENSIONS,
  PROJECT_STATUS_LABELS,
  classifyProjectSchedule,
  mergeMasterData,
  normalizeMultiSiteConfig,
  toDateOnlyIso,
  wholeDayDiff,
  type MultiSiteBreakdownRow,
  type MultiSiteConfig,
  type MultiSiteDashboardData,
  type MultiSiteDateBasis,
  type MultiSiteProjectItem,
  type MultiSiteTemplateDTO,
} from '@/lib/multiSite';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FolderKanban,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';

type KpiSlice = null | 'active' | 'completed' | 'overdue' | 'due_soon' | 'unassessed';

interface DraftFilters {
  q: string;
  dateBasis: MultiSiteDateBasis;
  from: string;
  to: string;
  teamIds: string[];
  applications: string[];
  departments: string[];
  sites: string[];
  projectManagerIds: string[];
  ownerIds: string[];
  statuses: string[];
  categories: string[];
  classifications: string[];
  sizes: string[];
  strategyCategories: string[];
}

function emptyDraftFilters(lockedTeamId?: string): DraftFilters {
  return {
    q: '',
    dateBasis: 'startDate',
    from: '',
    to: '',
    teamIds: lockedTeamId ? [lockedTeamId] : [],
    applications: [],
    departments: [],
    sites: [],
    projectManagerIds: [],
    ownerIds: [],
    statuses: [],
    categories: [],
    classifications: [],
    sizes: [],
    strategyCategories: [],
  };
}

function buildFilterSearchParams(f: DraftFilters, lockedTeamId?: string): URLSearchParams {
  const sp = new URLSearchParams();
  if (lockedTeamId) sp.set('lockedTeamId', lockedTeamId);
  if (f.q.trim()) sp.set('q', f.q.trim());
  if (f.dateBasis && f.dateBasis !== 'startDate') sp.set('dateBasis', f.dateBasis);
  if (f.from) sp.set('from', f.from);
  if (f.to) sp.set('to', f.to);

  const appendList = (key: string, vals: string[]) => {
    for (const v of vals) {
      if (v) sp.append(key, v);
    }
  };
  if (!lockedTeamId) appendList('teamId', f.teamIds);
  appendList('application', f.applications);
  appendList('department', f.departments);
  appendList('site', f.sites);
  appendList('projectManagerId', f.projectManagerIds);
  appendList('ownerId', f.ownerIds);
  appendList('status', f.statuses);
  appendList('category', f.categories);
  appendList('classification', f.classifications);
  appendList('size', f.sizes);
  appendList('strategyCategory', f.strategyCategories);
  return sp;
}

function hasAnyActiveFilter(f: DraftFilters, lockedTeamId?: string): boolean {
  return !!(
    f.q.trim() ||
    f.from ||
    f.to ||
    (!lockedTeamId && f.teamIds.length > 0) ||
    f.applications.length > 0 ||
    f.departments.length > 0 ||
    f.sites.length > 0 ||
    f.projectManagerIds.length > 0 ||
    f.ownerIds.length > 0 ||
    f.statuses.length > 0 ||
    f.categories.length > 0 ||
    f.classifications.length > 0 ||
    f.sizes.length > 0 ||
    f.strategyCategories.length > 0
  );
}

/* ── Portalled Multi-Select Filter Dropdown ──────────────────────────────── */
function MultiSelectFilter({
  label,
  options,
  selected,
  onChange,
}: {
  label: string;
  options: Array<{ value: string; label: string }>;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [mounted, setMounted] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number; openUp: boolean } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const place = () => {
      const r = btnRef.current!.getBoundingClientRect();
      const POP_W = 248;
      const POP_H = Math.min(options.length * 36 + 88, 320);
      const spaceBelow = window.innerHeight - r.bottom;
      const openUp = spaceBelow < POP_H + 12 && r.top > POP_H + 12;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - POP_W - 8));
      const top = openUp ? r.top - POP_H - 6 : r.bottom + 6;
      setCoords({ top, left, openUp });
    };
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  }, [options, query]);

  const active = selected.length > 0;

  function toggle(val: string) {
    if (selected.includes(val)) onChange(selected.filter((x) => x !== val));
    else onChange([...selected, val]);
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
          active
            ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-400/50'
            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#262624] text-slate-600 dark:text-white/75 hover:border-slate-300 dark:hover:border-white/20'
        }`}
      >
        <span>{label}</span>
        {active && (
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-600 text-white tabular-nums">
            {selected.length}
          </span>
        )}
        <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open &&
        mounted &&
        coords &&
        createPortal(
          <div
            ref={popRef}
            className="fixed z-[90] w-[248px] rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#262624] shadow-xl p-2 space-y-1.5"
            style={{ top: coords.top, left: coords.left }}
          >
            <div className="flex items-center gap-1.5 px-1">
              <Search size={12} className="text-slate-400 shrink-0" />
              <input
                type="text"
                className="w-full bg-transparent text-xs text-slate-800 dark:text-white/90 placeholder:text-slate-400 focus:outline-none py-1"
                placeholder={`Filter ${label.toLowerCase()}…`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X size={11} />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between px-1.5 py-1 border-y border-slate-100 dark:border-white/10 text-[10.5px]">
              <button
                type="button"
                onClick={() => onChange(options.map((o) => o.value))}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Select all
              </button>
              <button
                type="button"
                onClick={() => onChange([])}
                className="font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-white/70"
              >
                Clear
              </button>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-0.5">
              {filtered.length === 0 ? (
                <div className="py-4 text-center text-[11px] text-slate-400">No options</div>
              ) : (
                filtered.map((opt) => {
                  const checked = selected.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => toggle(opt.value)}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-xs transition-colors ${
                        checked
                          ? 'bg-blue-50 text-blue-800 dark:bg-blue-500/15 dark:text-blue-200 font-semibold'
                          : 'text-slate-700 dark:text-white/80 hover:bg-slate-50 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                          checked
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-300 dark:border-white/25'
                        }`}
                      >
                        {checked && <Check size={10} />}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/* ── Breakdown Bar Card ──────────────────────────────────────────────────── */
function BreakdownCard({
  title,
  rows,
  headerAction,
  emptyLabel = 'No matching data',
}: {
  title: string;
  rows: MultiSiteBreakdownRow[];
  headerAction?: React.ReactNode;
  emptyLabel?: string;
}) {
  const maxTotal = Math.max(1, ...rows.map((r) => r.total));
  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-white/50">
          {title}
        </h3>
        {headerAction}
      </div>
      {rows.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400 dark:text-white/35">{emptyLabel}</div>
      ) : (
        <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
          {rows.slice(0, 12).map((r) => {
            const pctCompleted = r.total ? Math.round((r.completed / maxTotal) * 100) : 0;
            const pctOverdue = r.total ? Math.round((r.overdue / maxTotal) * 100) : 0;
            const pctRest = Math.max(
              0,
              Math.round((r.total / maxTotal) * 100) - pctCompleted - pctOverdue,
            );
            return (
              <div key={r.label} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-white/85 truncate">
                    {r.label}
                  </span>
                  <span className="text-[11px] text-slate-400 dark:text-white/45 shrink-0 tabular-nums">
                    <strong className="text-slate-700 dark:text-white/85">{r.total}</strong> total
                    {r.overdue > 0 && (
                      <span className="text-red-600 dark:text-red-400 font-semibold">
                        {' '}
                        · {r.overdue} overdue
                      </span>
                    )}
                    {r.completed > 0 && (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {' '}
                        · {r.completed} done
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/[0.06] overflow-hidden flex">
                  {pctCompleted > 0 && (
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${pctCompleted}%` }}
                      title={`${r.completed} completed`}
                    />
                  )}
                  {pctRest > 0 && (
                    <div
                      className="h-full bg-blue-500 transition-all"
                      style={{ width: `${pctRest}%` }}
                      title={`${r.active} active`}
                    />
                  )}
                  {pctOverdue > 0 && (
                    <div
                      className="h-full bg-red-500 transition-all"
                      style={{ width: `${pctOverdue}%` }}
                      title={`${r.overdue} overdue`}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Main Multi-Site Operational Dashboard ───────────────────────────────── */
export function MultiSiteDashboard({
  initialData,
  lockedTeamId,
  lockedTeamName,
  canEditMasterData = false,
  teamConfig,
  onTeamConfigSaved,
  templates = [],
  onTemplateSaved,
}: {
  initialData: MultiSiteDashboardData;
  lockedTeamId?: string;
  lockedTeamName?: string;
  canEditMasterData?: boolean;
  teamConfig?: MultiSiteConfig;
  onTeamConfigSaved?: (next: MultiSiteConfig) => void;
  templates?: MultiSiteTemplateDTO[];
  onTemplateSaved?: (t: MultiSiteTemplateDTO) => void;
}) {
  const isLead = useIsLead();
  const { showToast, ToastEl } = useToast();

  const [data, setData] = useState<MultiSiteDashboardData>(initialData);
  const [draft, setDraft] = useState<DraftFilters>(() => emptyDraftFilters(lockedTeamId));
  const [applied, setApplied] = useState<DraftFilters>(() => emptyDraftFilters(lockedTeamId));
  const [loading, setLoading] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);

  const [tab, setTab] = useState<'overview' | 'projects' | 'delivery' | 'master_data'>('overview');
  const [kpiSlice, setKpiSlice] = useState<KpiSlice>(null);
  const [deptOrApp, setDeptOrApp] = useState<'department' | 'application'>('department');
  const [sortBy, setSortBy] = useState<'dueDate' | 'name' | 'progress' | 'overdue'>('dueDate');
  const [deliveryFilter, setDeliveryFilter] = useState<string>('all');
  const [expandedDeliveryIds, setExpandedDeliveryIds] = useState<Set<string>>(new Set());

  // Master data editor state (when mounted inside team detail)
  const [mdDraft, setMdDraft] = useState<MultiSiteConfig>(() =>
    normalizeMultiSiteConfig(teamConfig),
  );
  const [savingMd, setSavingMd] = useState(false);

  useEffect(() => {
    setData(initialData);
  }, [initialData]);

  useEffect(() => {
    if (teamConfig) {
      setMdDraft(normalizeMultiSiteConfig(teamConfig));
    }
  }, [teamConfig]);

  async function runFilterQuery(nextFilters: DraftFilters) {
    setLoading(true);
    try {
      const sp = buildFilterSearchParams(nextFilters, lockedTeamId);
      const fresh = await api<MultiSiteDashboardData>(`/multi-site/dashboard?${sp.toString()}`);
      setData(fresh);
      setApplied(nextFilters);
    } catch (e: any) {
      showToast(e?.message || 'Failed to apply filters', 'err');
    } finally {
      setLoading(false);
    }
  }

  function resetFilters() {
    const empty = emptyDraftFilters(lockedTeamId);
    setDraft(empty);
    setKpiSlice(null);
    void runFilterQuery(empty);
  }

  function downloadCsv() {
    const sp = buildFilterSearchParams(applied, lockedTeamId);
    sp.set('format', 'csv');
    sp.set('tab', tab === 'delivery' ? 'delivery' : 'projects');
    window.location.assign(`/api/multi-site/dashboard?${sp.toString()}`);
  }

  async function downloadExcel() {
    setExportingXlsx(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Pragati';
      wb.created = new Date();

      const headerFill = {
        type: 'pattern' as const,
        pattern: 'solid' as const,
        fgColor: { argb: 'FF1565C0' },
      };
      const headerFont = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };

      // Sheet 1: Summary
      const wsSum = wb.addWorksheet('Summary');
      wsSum.columns = [
        { header: 'Metric', key: 'metric', width: 28 },
        { header: 'Count', key: 'count', width: 16 },
      ];
      wsSum.addRows([
        { metric: 'Active projects', count: data.kpis.active },
        { metric: 'Completed', count: data.kpis.completed },
        { metric: 'Overdue', count: data.kpis.overdue },
        { metric: 'Due in 30 days', count: data.kpis.dueIn30Days },
        { metric: 'Due date unassessed', count: data.kpis.dueDateUnassessed },
        { metric: 'Total matching projects', count: data.kpis.total },
      ]);
      wsSum.getRow(1).eachCell((c) => {
        c.fill = headerFill;
        c.font = headerFont;
      });

      // Sheet 2: Projects
      const wsProj = wb.addWorksheet('Projects');
      wsProj.columns = [
        { header: 'Code', key: 'code', width: 16 },
        { header: 'Ref #', key: 'ccNo', width: 16 },
        { header: 'Project Title', key: 'name', width: 34 },
        { header: 'Team', key: 'team', width: 20 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Schedule', key: 'schedule', width: 16 },
        { header: 'Sites', key: 'sites', width: 26 },
        { header: 'Application', key: 'app', width: 18 },
        { header: 'Department', key: 'dept', width: 18 },
        { header: 'Project Manager', key: 'pm', width: 20 },
        { header: 'Owner', key: 'owner', width: 20 },
        { header: 'Category', key: 'category', width: 18 },
        { header: 'Classification', key: 'classification', width: 18 },
        { header: 'Project Size', key: 'size', width: 16 },
        { header: 'Strategy Category', key: 'strategy', width: 20 },
        { header: 'Start Date', key: 'start', width: 13 },
        { header: 'Due Date', key: 'due', width: 13 },
        { header: 'Tasks Done', key: 'done', width: 12 },
        { header: 'Total Tasks', key: 'total', width: 12 },
      ];
      wsProj.getRow(1).eachCell((c) => {
        c.fill = headerFill;
        c.font = headerFont;
      });
      for (const p of data.projects) {
        const bucket = p.scheduleBucket || classifyProjectSchedule(p);
        wsProj.addRow({
          code: p.code,
          ccNo: p.ccNo || '',
          name: p.name,
          team: p.teamName || '',
          status: PROJECT_STATUS_LABELS[p.status] || p.status,
          schedule: bucket.replace(/_/g, ' '),
          sites: (p.multiSite.sites || []).join(', '),
          app: p.multiSite.application || '',
          dept: p.multiSite.department || '',
          pm: p.projectManagerName || '',
          owner: p.ownerName || '',
          category: p.multiSite.category || '',
          classification: p.multiSite.classification || '',
          size: p.multiSite.projectSize || '',
          strategy: p.multiSite.strategyCategory || '',
          start: toDateOnlyIso(p.startDate) || '',
          due: toDateOnlyIso(p.dueDate) || '',
          done: p.tasksDone,
          total: p.taskCount,
        });
      }

      // Sheet 3: Delivery Registers
      const wsDel = wb.addWorksheet('Delivery Registers');
      wsDel.columns = [
        { header: 'Project Code', key: 'code', width: 16 },
        { header: 'Project Title', key: 'project', width: 32 },
        { header: 'Deliverable / Stage', key: 'stage', width: 26 },
        { header: 'Status', key: 'status', width: 14 },
        { header: 'Target Date', key: 'target', width: 14 },
        { header: 'Sites', key: 'sites', width: 24 },
        { header: 'Application', key: 'app', width: 18 },
        { header: 'Project Manager', key: 'pm', width: 20 },
        { header: 'Tasks Done', key: 'done', width: 12 },
        { header: 'Total Tasks', key: 'total', width: 12 },
        { header: 'Overdue Tasks', key: 'overdue', width: 14 },
        { header: 'Blocked Tasks', key: 'blocked', width: 14 },
      ];
      wsDel.getRow(1).eachCell((c) => {
        c.fill = headerFill;
        c.font = headerFont;
      });
      for (const r of data.deliveryRegisters) {
        wsDel.addRow({
          code: r.projectCode,
          project: r.projectName,
          stage: r.phaseName,
          status: r.status.replace(/_/g, ' '),
          target: toDateOnlyIso(r.targetDate) || '',
          sites: (r.sites || []).join(', '),
          app: r.application || '',
          pm: r.projectManagerName || '',
          done: r.tasksDone,
          total: r.taskCount,
          overdue: r.tasksOverdue,
          blocked: r.tasksBlocked,
        });
      }

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `multi-site-operational-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      showToast(e?.message || 'Could not generate Excel file', 'err');
    } finally {
      setExportingXlsx(false);
    }
  }

  async function saveMasterData() {
    if (!lockedTeamId) return;
    setSavingMd(true);
    try {
      const updated = await api<any>(`/teams/${lockedTeamId}`, {
        method: 'PATCH',
        body: {
          modules: {
            multiSite: mdDraft,
          },
        },
      });
      const savedMs = normalizeMultiSiteConfig(updated?.modules?.multiSite);
      setMdDraft(savedMs);
      onTeamConfigSaved?.(savedMs);
      showToast('Master Data saved');
      void runFilterQuery(applied);
    } catch (e: any) {
      showToast(e?.message || 'Could not save Master Data', 'err');
    } finally {
      setSavingMd(false);
    }
  }

  async function syncFromTemplate() {
    if (!mdDraft.templateId) return;
    const tpl = templates.find((t) => t.id === mdDraft.templateId);
    if (!tpl) {
      showToast('Linked company template is no longer available.', 'err');
      return;
    }
    setMdDraft((prev) => {
      const mergedDims = { ...prev.enabledDimensions };
      for (const d of MULTI_SITE_DIMENSIONS) {
        if (tpl.enabledDimensions[d.key]) mergedDims[d.key] = true;
      }
      return {
        ...prev,
        templateName: tpl.name,
        enabledDimensions: mergedDims,
        masterData: mergeMasterData(prev.masterData, tpl.masterData),
      };
    });
    showToast(`Merged new options from "${tpl.name}" — click Save Master Data to apply.`);
  }

  const displayedProjects = useMemo(() => {
    let list = data.projects;
    if (kpiSlice) {
      list = list.filter((p) => {
        if (kpiSlice === 'active') {
          return p.status === 'planning' || p.status === 'in_progress' || p.status === 'on_hold';
        }
        const bucket = p.scheduleBucket || classifyProjectSchedule(p);
        return bucket === kpiSlice;
      });
    }
    const copy = [...list];
    copy.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'overdue') return (b.tasksOverdue || 0) - (a.tasksOverdue || 0);
      if (sortBy === 'progress') {
        const pa = a.taskCount ? a.tasksDone / a.taskCount : 0;
        const pb = b.taskCount ? b.tasksDone / b.taskCount : 0;
        return pb - pa;
      }
      const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      return da - db;
    });
    return copy;
  }, [data.projects, kpiSlice, sortBy]);

  const watchlistProjects = useMemo(() => {
    return data.projects
      .filter((p) => {
        const b = p.scheduleBucket || classifyProjectSchedule(p);
        return b === 'overdue' || b === 'due_soon';
      })
      .sort((a, b) => (a.daysUntilDue ?? 9999) - (b.daysUntilDue ?? 9999))
      .slice(0, 8);
  }, [data.projects]);

  const filteredDeliveryRows = useMemo(() => {
    if (deliveryFilter === 'all') return data.deliveryRegisters;
    if (deliveryFilter === 'due_soon') {
      return data.deliveryRegisters.filter((r) => {
        if (r.status === 'completed' || !r.targetDate) return false;
        const d = wholeDayDiff(r.targetDate);
        return d !== null && d >= 0 && d <= 30;
      });
    }
    return data.deliveryRegisters.filter((r) => r.status === deliveryFilter);
  }, [data.deliveryRegisters, deliveryFilter]);

  function toggleDeliveryExpand(id: string) {
    setExpandedDeliveryIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const activeFiltersExist = hasAnyActiveFilter(draft, lockedTeamId) || hasAnyActiveFilter(applied, lockedTeamId);

  const scheduleBadge = (p: MultiSiteProjectItem) => {
    const b = p.scheduleBucket || classifyProjectSchedule(p);
    if (b === 'completed') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          Completed
        </span>
      );
    }
    if (b === 'cancelled') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-100 text-slate-500 dark:bg-white/10 dark:text-white/50">
          Cancelled
        </span>
      );
    }
    if (b === 'overdue') {
      const days = Math.abs(p.daysUntilDue ?? 0);
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300">
          {days}d overdue
        </span>
      );
    }
    if (b === 'due_soon') {
      const d = p.daysUntilDue ?? 0;
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
          {d === 0 ? 'Due today' : `Due in ${d}d`}
        </span>
      );
    }
    if (b === 'unassessed') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/55">
          Unassessed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
        On track
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {ToastEl}

      {/* Header (shown on standalone /multi-site page; team detail already has its own team hero) */}
      {!lockedTeamId && (
        <div className="flex items-start justify-between gap-3 flex-wrap pt-1">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-1">
              <Building2 size={12} /> Multi-Site Governance
            </div>
            <h1 className="page-title">Operational Dashboard</h1>
            <p className="text-sm text-slate-500 dark:text-white/45 mt-1">
              Monitor delivery progress, deadlines, workload, and project-level performance.
            </p>
          </div>
          {isLead && (
            <Link href="/projects/new" className="btn-primary gap-1.5 shrink-0">
              <Plus size={14} /> New project
            </Link>
          )}
        </div>
      )}

      {/* Shared dashboard filters */}
      <div className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <SlidersHorizontal size={14} className="text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Shared dashboard filters
              </h2>
              {lockedTeamName && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                  {lockedTeamName}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-white/45 mt-0.5">
              Results are restricted to projects you are authorized to access.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {activeFiltersExist && (
              <button
                type="button"
                onClick={resetFilters}
                disabled={loading}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-white/55 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors"
              >
                <RotateCcw size={12} /> Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => runFilterQuery(draft)}
              disabled={loading}
              className="btn-primary text-xs px-4 py-2 gap-1.5"
            >
              {loading && <RefreshCw size={12} className="animate-spin" />}
              Apply filters
            </button>
          </div>
        </div>

        {/* Row 1: Search + Date basis + From + To */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Search
            </label>
            <div className="relative">
              <Search
                size={13}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                className="input pl-8 text-sm"
                placeholder="Project number or title"
                value={draft.q}
                onChange={(e) => setDraft((d) => ({ ...d, q: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void runFilterQuery(draft);
                  }
                }}
              />
            </div>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Date basis
            </label>
            <Select
              value={draft.dateBasis}
              onChange={(v) => setDraft((d) => ({ ...d, dateBasis: v as MultiSiteDateBasis }))}
              ariaLabel="Date basis"
              options={[
                { value: 'startDate', label: 'Start date' },
                { value: 'dueDate', label: 'Due date' },
                { value: 'completedAt', label: 'Completed date' },
              ]}
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              From
            </label>
            <DatePicker
              block
              placeholder="dd/mm/yyyy"
              value={draft.from || null}
              onChange={(v) => setDraft((d) => ({ ...d, from: v || '' }))}
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              To
            </label>
            <DatePicker
              block
              placeholder="dd/mm/yyyy"
              value={draft.to || null}
              minDate={draft.from ? new Date(draft.from) : undefined}
              onChange={(v) => setDraft((d) => ({ ...d, to: v || '' }))}
            />
          </div>
        </div>

        {/* Row 2: Multi-select facets */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {!lockedTeamId && data.teams.length > 1 && (
            <MultiSelectFilter
              label="Teams"
              options={data.teams.map((t) => ({ value: t.id, label: t.name }))}
              selected={draft.teamIds}
              onChange={(v) => setDraft((d) => ({ ...d, teamIds: v }))}
            />
          )}
          {data.enabledDimensions.applications && (
            <MultiSelectFilter
              label="Applications"
              options={data.filterOptions.applications.map((v) => ({ value: v, label: v }))}
              selected={draft.applications}
              onChange={(v) => setDraft((d) => ({ ...d, applications: v }))}
            />
          )}
          {data.enabledDimensions.departments && (
            <MultiSelectFilter
              label="Departments"
              options={data.filterOptions.departments.map((v) => ({ value: v, label: v }))}
              selected={draft.departments}
              onChange={(v) => setDraft((d) => ({ ...d, departments: v }))}
            />
          )}
          {data.enabledDimensions.sites && (
            <MultiSelectFilter
              label="Sites"
              options={data.filterOptions.sites.map((v) => ({ value: v, label: v }))}
              selected={draft.sites}
              onChange={(v) => setDraft((d) => ({ ...d, sites: v }))}
            />
          )}
          <MultiSelectFilter
            label="Project managers"
            options={data.filterOptions.projectManagers.map((u) => ({ value: u.id, label: u.name }))}
            selected={draft.projectManagerIds}
            onChange={(v) => setDraft((d) => ({ ...d, projectManagerIds: v }))}
          />
          <MultiSelectFilter
            label="Owners"
            options={data.filterOptions.owners.map((u) => ({ value: u.id, label: u.name }))}
            selected={draft.ownerIds}
            onChange={(v) => setDraft((d) => ({ ...d, ownerIds: v }))}
          />
          <MultiSelectFilter
            label="Status"
            options={data.filterOptions.statuses}
            selected={draft.statuses}
            onChange={(v) => setDraft((d) => ({ ...d, statuses: v }))}
          />
          {data.enabledDimensions.categories && (
            <MultiSelectFilter
              label="Categories"
              options={data.filterOptions.categories.map((v) => ({ value: v, label: v }))}
              selected={draft.categories}
              onChange={(v) => setDraft((d) => ({ ...d, categories: v }))}
            />
          )}
          {data.enabledDimensions.classifications && (
            <MultiSelectFilter
              label="Project Classification"
              options={data.filterOptions.classifications.map((v) => ({ value: v, label: v }))}
              selected={draft.classifications}
              onChange={(v) => setDraft((d) => ({ ...d, classifications: v }))}
            />
          )}
          {data.enabledDimensions.sizes && (
            <MultiSelectFilter
              label="Project sizes"
              options={data.filterOptions.sizes.map((v) => ({ value: v, label: v }))}
              selected={draft.sizes}
              onChange={(v) => setDraft((d) => ({ ...d, sizes: v }))}
            />
          )}
          {data.enabledDimensions.strategyCategories && (
            <MultiSelectFilter
              label="Strategy categories"
              options={data.filterOptions.strategyCategories.map((v) => ({ value: v, label: v }))}
              selected={draft.strategyCategories}
              onChange={(v) => setDraft((d) => ({ ...d, strategyCategories: v }))}
            />
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { key: 'overview', label: 'Overview' },
              { key: 'projects', label: `Projects (${data.projects.length})` },
              { key: 'delivery', label: `Delivery registers (${data.deliveryRegisters.length})` },
              ...(lockedTeamId && canEditMasterData
                ? [{ key: 'master_data', label: 'Master Data' }]
                : []),
            ] as Array<{ key: typeof tab; label: string }>
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                tab === t.key
                  ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                  : 'border-transparent text-slate-500 dark:text-white/50 hover:text-slate-800 dark:hover:text-white/80'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Export bar */}
      {tab !== 'master_data' && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-white/45">
            Export follows these filters and the same server-side project scope.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={downloadCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#262624] text-slate-700 dark:text-white/85 font-semibold hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
            >
              <Download size={13} /> Export CSV
            </button>
            <button
              type="button"
              onClick={downloadExcel}
              disabled={exportingXlsx}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors disabled:opacity-50"
            >
              <FileSpreadsheet size={13} /> {exportingXlsx ? 'Preparing…' : 'Export Excel'}
            </button>
          </div>
        </div>
      )}

      {/* ── OVERVIEW TAB ───────────────────────────────────────────────────── */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* 5 KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              {
                key: 'active' as const,
                label: 'Active projects',
                value: data.kpis.active,
                icon: FolderKanban,
                iconBg: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400',
                numTone: 'text-slate-900 dark:text-white',
              },
              {
                key: 'completed' as const,
                label: 'Completed',
                value: data.kpis.completed,
                icon: CheckCircle2,
                iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
                numTone: 'text-slate-900 dark:text-white',
              },
              {
                key: 'overdue' as const,
                label: 'Overdue',
                value: data.kpis.overdue,
                icon: AlertTriangle,
                iconBg: 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400',
                numTone:
                  data.kpis.overdue > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-900 dark:text-white',
              },
              {
                key: 'due_soon' as const,
                label: 'Due in 30 days',
                value: data.kpis.dueIn30Days,
                icon: CalendarClock,
                iconBg: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
                numTone: 'text-slate-900 dark:text-white',
              },
              {
                key: 'unassessed' as const,
                label: 'Due date unassessed',
                value: data.kpis.dueDateUnassessed,
                icon: Calendar,
                iconBg: 'bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400',
                numTone: 'text-slate-900 dark:text-white',
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => {
                    setKpiSlice(card.key);
                    setTab('projects');
                  }}
                  className="card p-4 text-left hover:shadow-md hover:border-blue-300 dark:hover:border-blue-500/40 transition-all group"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${card.iconBg}`}
                    >
                      <Icon size={16} />
                    </span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-white/70 group-hover:text-blue-600 dark:group-hover:text-blue-300 transition-colors leading-tight">
                      {card.label}
                    </span>
                  </div>
                  <div className={`mt-4 text-3xl font-black tabular-nums leading-none ${card.numTone}`}>
                    {card.value}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Breakdowns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <BreakdownCard title="Projects by site" rows={data.breakdowns.bySite} />
            <BreakdownCard title="Projects by status" rows={data.breakdowns.byStatus} />
            <BreakdownCard
              title={deptOrApp === 'department' ? 'By department' : 'By application'}
              rows={
                deptOrApp === 'department'
                  ? data.breakdowns.byDepartment
                  : data.breakdowns.byApplication
              }
              headerAction={
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/10 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setDeptOrApp('department')}
                    className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
                      deptOrApp === 'department'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-500 dark:text-white/55'
                    }`}
                  >
                    Department
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeptOrApp('application')}
                    className={`px-2 py-0.5 rounded-md font-semibold transition-colors ${
                      deptOrApp === 'application'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-500 dark:text-white/55'
                    }`}
                  >
                    Application
                  </button>
                </div>
              }
            />
            <BreakdownCard
              title="Workload by project manager"
              rows={data.breakdowns.byManager}
            />
          </div>

          {/* Attention watchlist */}
          <div className="card overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle size={14} className="text-amber-500" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-white/65">
                  Attention watchlist (overdue & due in 30 days)
                </h3>
              </div>
              {watchlistProjects.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setKpiSlice('overdue');
                    setTab('projects');
                  }}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Inspect in Projects →
                </button>
              )}
            </div>
            {watchlistProjects.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-400 dark:text-white/40">
                No overdue or near-due projects under the current filters.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {watchlistProjects.map((p) => {
                  const pct = p.taskCount ? Math.round((p.tasksDone / p.taskCount) * 100) : 0;
                  return (
                    <Link
                      key={p.id}
                      href={`/projects/${p.id}`}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-mono text-slate-400">{p.ccNo || p.code}</span>
                          <span className="text-sm font-bold text-slate-800 dark:text-white/90 truncate">
                            {p.name}
                          </span>
                          {scheduleBadge(p)}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500 dark:text-white/45">
                          {p.multiSite.sites.length > 0 && (
                            <span>{p.multiSite.sites.join(', ')}</span>
                          )}
                          {p.multiSite.application && <span>· {p.multiSite.application}</span>}
                          {(p.projectManagerName || p.ownerName) && (
                            <span>· PM: {p.projectManagerName || p.ownerName}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="w-24">
                          <div className="flex justify-between text-[10px] text-slate-400 mb-0.5 tabular-nums">
                            <span>
                              {p.tasksDone}/{p.taskCount}
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <ProgressBar value={pct} />
                        </div>
                        <span className="text-xs font-mono text-slate-500 dark:text-white/55 w-20 text-right">
                          {formatDate(p.dueDate)}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── PROJECTS TAB ───────────────────────────────────────────────────── */}
      {tab === 'projects' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              {kpiSlice && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30">
                  Showing: {kpiSlice.replace(/_/g, ' ')}
                  <button
                    type="button"
                    onClick={() => setKpiSlice(null)}
                    className="hover:text-blue-900 dark:hover:text-white"
                  >
                    <X size={12} />
                  </button>
                </span>
              )}
              <span className="text-xs text-slate-500 dark:text-white/45">
                {displayedProjects.length} project{displayedProjects.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Sort</span>
              <Select
                className="w-40"
                value={sortBy}
                onChange={(v) => setSortBy(v as any)}
                ariaLabel="Sort projects"
                options={[
                  { value: 'dueDate', label: 'Due date' },
                  { value: 'name', label: 'Project title' },
                  { value: 'progress', label: 'Progress' },
                  { value: 'overdue', label: 'Overdue tasks' },
                ]}
              />
            </div>
          </div>

          <div className="card overflow-hidden">
            {displayedProjects.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400 dark:text-white/40">
                No projects match the current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-white/[0.03] border-b border-slate-200 dark:border-white/10 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-white/50">
                    <tr>
                      <th className="px-4 py-3">Project</th>
                      <th className="px-3 py-3">Status</th>
                      {data.enabledDimensions.sites && <th className="px-3 py-3">Sites</th>}
                      {data.enabledDimensions.applications && (
                        <th className="px-3 py-3">Application</th>
                      )}
                      {data.enabledDimensions.departments && (
                        <th className="px-3 py-3">Department</th>
                      )}
                      <th className="px-3 py-3">PM / Owner</th>
                      <th className="px-3 py-3">Governance</th>
                      <th className="px-3 py-3">Dates</th>
                      <th className="px-4 py-3 w-32">Progress</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {displayedProjects.map((p) => {
                      const pct = p.taskCount ? Math.round((p.tasksDone / p.taskCount) * 100) : 0;
                      const govTags = [
                        data.enabledDimensions.classifications ? p.multiSite.classification : '',
                        data.enabledDimensions.sizes ? p.multiSite.projectSize : '',
                        data.enabledDimensions.categories ? p.multiSite.category : '',
                        data.enabledDimensions.strategyCategories ? p.multiSite.strategyCategory : '',
                      ].filter(Boolean);

                      return (
                        <tr
                          key={p.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors align-top"
                        >
                          <td className="px-4 py-3 min-w-[200px]">
                            <div className="text-[10.5px] font-mono text-slate-400">
                              {p.ccNo || p.code}
                              {p.teamName ? ` · ${p.teamName}` : ''}
                            </div>
                            <Link
                              href={`/projects/${p.id}`}
                              className="text-sm font-bold text-slate-800 dark:text-white/90 hover:text-blue-600 dark:hover:text-blue-400 transition-colors block mt-0.5"
                            >
                              {p.name}
                            </Link>
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap space-y-1">
                            <div>
                              <StatusTag status={p.status} />
                            </div>
                            <div>{scheduleBadge(p)}</div>
                          </td>
                          {data.enabledDimensions.sites && (
                            <td className="px-3 py-3 min-w-[140px]">
                              {p.multiSite.sites.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {p.multiSite.sites.map((s) => (
                                    <span
                                      key={s}
                                      className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                                    >
                                      {s}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-slate-300 dark:text-white/25">—</span>
                              )}
                            </td>
                          )}
                          {data.enabledDimensions.applications && (
                            <td className="px-3 py-3 whitespace-nowrap text-slate-700 dark:text-white/80">
                              {p.multiSite.application || (
                                <span className="text-slate-300 dark:text-white/25">—</span>
                              )}
                            </td>
                          )}
                          {data.enabledDimensions.departments && (
                            <td className="px-3 py-3 whitespace-nowrap text-slate-700 dark:text-white/80">
                              {p.multiSite.department || (
                                <span className="text-slate-300 dark:text-white/25">—</span>
                              )}
                            </td>
                          )}
                          <td className="px-3 py-3 whitespace-nowrap">
                            <div className="text-slate-700 dark:text-white/80 font-medium">
                              {p.projectManagerName || p.ownerName || '—'}
                            </div>
                            {p.projectManagerName && p.ownerName && p.projectManagerName !== p.ownerName && (
                              <div className="text-[10.5px] text-slate-400">Owner: {p.ownerName}</div>
                            )}
                          </td>
                          <td className="px-3 py-3 min-w-[140px]">
                            {govTags.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {govTags.map((g, idx) => (
                                  <span
                                    key={`${g}-${idx}`}
                                    className="px-1.5 py-0.5 rounded text-[10.5px] bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/70"
                                  >
                                    {g}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-slate-300 dark:text-white/25">—</span>
                            )}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-slate-500 dark:text-white/55">
                            <div>Start: {formatFullDate(p.startDate)}</div>
                            <div>Due: {formatFullDate(p.dueDate)}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-between text-[10.5px] text-slate-500 mb-1 tabular-nums">
                              <span>
                                {p.tasksDone}/{p.taskCount}
                              </span>
                              <span className="font-bold">{pct}%</span>
                            </div>
                            <ProgressBar value={pct} />
                            {p.tasksOverdue > 0 && (
                              <div className="text-[10px] font-semibold text-red-600 dark:text-red-400 mt-1">
                                {p.tasksOverdue} overdue task{p.tasksOverdue === 1 ? '' : 's'}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── DELIVERY REGISTERS TAB ─────────────────────────────────────────── */}
      {tab === 'delivery' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'all', label: 'All' },
              { key: 'overdue', label: 'Overdue' },
              { key: 'due_soon', label: 'Due ≤30d' },
              { key: 'blocked', label: 'Blocked' },
              { key: 'in_progress', label: 'In progress' },
              { key: 'completed', label: 'Completed' },
              { key: 'unscheduled', label: 'Unscheduled' },
            ].map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setDeliveryFilter(pill.key)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                  deliveryFilter === pill.key
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-[#262624] border-slate-200 dark:border-white/10 text-slate-600 dark:text-white/70 hover:border-blue-300'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="card overflow-hidden">
            {filteredDeliveryRows.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-400 dark:text-white/40">
                No delivery register entries match the current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-white/[0.03] border-b border-slate-200 dark:border-white/10 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-white/50">
                    <tr>
                      <th className="px-3 py-3 w-8" />
                      <th className="px-3 py-3">Project</th>
                      <th className="px-3 py-3">Deliverable / Stage</th>
                      <th className="px-3 py-3">Status</th>
                      <th className="px-3 py-3">Target Date</th>
                      <th className="px-3 py-3">Sites / App</th>
                      <th className="px-3 py-3">PM / Owner</th>
                      <th className="px-4 py-3 w-36">Tasks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {filteredDeliveryRows.map((r) => {
                      const expanded = expandedDeliveryIds.has(r.id);
                      const pct = r.taskCount ? Math.round((r.tasksDone / r.taskCount) * 100) : 0;
                      const statusBadge = {
                        completed: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
                        overdue: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
                        blocked: 'bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300',
                        in_progress: 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
                        pending: 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/70',
                        unscheduled: 'bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-white/45',
                      }[r.status];

                      return (
                        <Fragment key={r.id}>
                          <tr className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors">
                            <td className="px-3 py-3">
                              {r.tasks.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => toggleDeliveryExpand(r.id)}
                                  className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-400"
                                  aria-label={expanded ? 'Collapse tasks' : 'Expand tasks'}
                                >
                                  {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                </button>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <div className="text-[10.5px] font-mono text-slate-400">
                                {r.projectCode}
                              </div>
                              <Link
                                href={`/projects/${r.projectId}`}
                                className="font-bold text-slate-800 dark:text-white/90 hover:text-blue-600 dark:hover:text-blue-400"
                              >
                                {r.projectName}
                              </Link>
                            </td>
                            <td className="px-3 py-3 font-semibold text-slate-700 dark:text-white/85">
                              {r.phaseName}
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-bold capitalize ${statusBadge}`}
                              >
                                {r.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap text-slate-600 dark:text-white/65">
                              {formatFullDate(r.targetDate)}
                            </td>
                            <td className="px-3 py-3">
                              <div className="text-slate-700 dark:text-white/80">
                                {r.sites.length > 0 ? r.sites.join(', ') : '—'}
                              </div>
                              {r.application && (
                                <div className="text-[10.5px] text-slate-400">{r.application}</div>
                              )}
                            </td>
                            <td className="px-3 py-3 whitespace-nowrap text-slate-600 dark:text-white/75">
                              {r.projectManagerName || r.ownerName || '—'}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex justify-between text-[10.5px] text-slate-500 mb-1 tabular-nums">
                                <span>
                                  {r.tasksDone}/{r.taskCount}
                                </span>
                                <span>{pct}%</span>
                              </div>
                              <ProgressBar value={pct} />
                              {(r.tasksOverdue > 0 || r.tasksBlocked > 0) && (
                                <div className="flex gap-2 mt-1 text-[10px] font-semibold">
                                  {r.tasksOverdue > 0 && (
                                    <span className="text-red-600 dark:text-red-400">
                                      {r.tasksOverdue} overdue
                                    </span>
                                  )}
                                  {r.tasksBlocked > 0 && (
                                    <span className="text-orange-600 dark:text-orange-400">
                                      {r.tasksBlocked} blocked
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                          {expanded && (
                            <tr className="bg-slate-50/70 dark:bg-white/[0.02]">
                              <td colSpan={8} className="px-8 py-2.5">
                                <div className="divide-y divide-slate-200/70 dark:divide-white/5">
                                  {r.tasks.map((t) => (
                                    <div
                                      key={t.id}
                                      className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                                    >
                                      <div className="flex items-center gap-2 min-w-0">
                                        <Link
                                          href={`/tasks/${t.id}`}
                                          className="font-medium text-slate-700 dark:text-white/85 hover:text-blue-600 dark:hover:text-blue-400 truncate"
                                        >
                                          {t.title}
                                        </Link>
                                        {t.gxpCritical && (
                                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300">
                                            GxP
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-3 shrink-0">
                                        <span className="text-[11px] text-slate-400">
                                          {t.assigneeName || 'Unassigned'}
                                        </span>
                                        <StatusTag status={t.status} />
                                        <span className="text-[11px] font-mono text-slate-400 w-20 text-right">
                                          {formatDate(t.dueDate)}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MASTER DATA TAB (Team detail only, Lead/Admin) ─────────────────── */}
      {tab === 'master_data' && lockedTeamId && canEditMasterData && (
        <div className="card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Team Master Data &amp; Governance Fields
              </h3>
              <p className="text-xs text-slate-500 dark:text-white/45 mt-0.5">
                Pick a saved company template, toggle which fields appear on projects, or paste options in bulk.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {mdDraft.templateId && (
                <button
                  type="button"
                  onClick={syncFromTemplate}
                  className="btn-secondary text-xs gap-1.5"
                >
                  <RefreshCw size={12} /> Sync from company template
                </button>
              )}
              <button
                type="button"
                onClick={saveMasterData}
                disabled={savingMd}
                className="btn-primary text-xs"
              >
                {savingMd ? 'Saving…' : 'Save Master Data'}
              </button>
            </div>
          </div>

          <MultiSiteConfigEditor
            mode="edit"
            value={mdDraft}
            onChange={setMdDraft}
            templates={templates}
            onTemplateSaved={onTemplateSaved}
            canSaveTemplate
          />
        </div>
      )}
    </div>
  );
}
