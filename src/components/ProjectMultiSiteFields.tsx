'use client';

import { Select } from '@/components/Select';
import type {
  MultiSiteConfig,
  MultiSiteDimensionKey,
  ProjectMultiSiteData,
} from '@/lib/multiSite';
import { Check, Building2 } from 'lucide-react';

interface MemberOption {
  id: string;
  name: string;
  role?: string;
}

const SINGLE_FIELDS: Array<{
  dim: MultiSiteDimensionKey;
  field: keyof Omit<ProjectMultiSiteData, 'sites' | 'projectManagerId'>;
  label: string;
  placeholder: string;
}> = [
  { dim: 'applications', field: 'application', label: 'Application', placeholder: '— Select application —' },
  { dim: 'departments', field: 'department', label: 'Department', placeholder: '— Select department —' },
  { dim: 'categories', field: 'category', label: 'Category', placeholder: '— Select category —' },
  {
    dim: 'classifications',
    field: 'classification',
    label: 'Project Classification',
    placeholder: '— Select classification —',
  },
  { dim: 'sizes', field: 'projectSize', label: 'Project size', placeholder: '— Select size —' },
  {
    dim: 'strategyCategories',
    field: 'strategyCategory',
    label: 'Strategy category',
    placeholder: '— Select strategy —',
  },
];

export function ProjectMultiSiteFields({
  config,
  value,
  onChange,
  members,
  compact = false,
}: {
  config: MultiSiteConfig;
  value: ProjectMultiSiteData;
  onChange: (next: ProjectMultiSiteData) => void;
  members: MemberOption[];
  compact?: boolean;
}) {
  function optionsFor(dim: MultiSiteDimensionKey, currentValue: string) {
    const activeItems = (config.masterData[dim] || []).filter((x) => x.active);
    const opts = activeItems.map((x) => ({ value: x.label, label: x.label }));
    if (currentValue && !opts.some((o) => o.value === currentValue)) {
      opts.push({ value: currentValue, label: `${currentValue} (inactive)` });
    }
    return opts;
  }

  const siteOptions = (() => {
    const active = (config.masterData.sites || []).filter((x) => x.active).map((x) => ({
      label: x.label,
      inactive: false,
    }));
    const set = new Set(active.map((a) => a.label));
    for (const s of value.sites || []) {
      if (s && !set.has(s)) {
        active.push({ label: s, inactive: true });
      }
    }
    return active;
  })();

  function toggleSite(site: string) {
    const exists = value.sites.includes(site);
    onChange({
      ...value,
      sites: exists ? value.sites.filter((s) => s !== site) : [...value.sites, site],
    });
  }

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {config.enabledDimensions.sites && (
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="label mb-0 flex items-center gap-1.5">
              <Building2 size={11} className="text-blue-600 dark:text-blue-400" />
              Applicable Sites
              {value.sites.length > 0 && (
                <span className="normal-case font-semibold text-blue-600 dark:text-blue-400">
                  ({value.sites.length} selected)
                </span>
              )}
            </label>
            {value.sites.length > 0 && (
              <button
                type="button"
                onClick={() => onChange({ ...value, sites: [] })}
                className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-white/70"
              >
                Clear
              </button>
            )}
          </div>
          {siteOptions.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {siteOptions.map((s) => {
                const selected = value.sites.includes(s.label);
                return (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => toggleSite(s.label)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      selected
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white dark:bg-[#262624] text-slate-700 dark:text-white/80 border-slate-200 dark:border-white/10 hover:border-blue-300'
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                        selected ? 'border-white/40 bg-white/20' : 'border-slate-300 dark:border-white/25'
                      }`}
                    >
                      {selected && <Check size={9} />}
                    </span>
                    <span>{s.label}</span>
                    {s.inactive && <span className="text-[10px] opacity-75">(inactive)</span>}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-slate-400 dark:text-white/40 italic">
              No sites configured in this team&rsquo;s Master Data yet.
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="label">Project Manager</label>
          <Select
            value={value.projectManagerId || ''}
            onChange={(v) => onChange({ ...value, projectManagerId: v || null })}
            ariaLabel="Project Manager"
            placeholder="— Unassigned —"
            options={[
              { value: '', label: '— Unassigned —' },
              ...members.map((m) => ({ value: m.id, label: m.name })),
            ]}
          />
        </div>

        {SINGLE_FIELDS.filter((f) => config.enabledDimensions[f.dim]).map((f) => {
          const currentVal = value[f.field] || '';
          const opts = optionsFor(f.dim, currentVal);
          return (
            <div key={f.dim}>
              <label className="label">{f.label}</label>
              <Select
                value={currentVal}
                onChange={(v) => onChange({ ...value, [f.field]: v })}
                ariaLabel={f.label}
                placeholder={f.placeholder}
                options={[{ value: '', label: f.placeholder }, ...opts]}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
