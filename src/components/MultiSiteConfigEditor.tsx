'use client';

import { useState } from 'react';
import { api } from '@/lib/client/api';
import {
  MULTI_SITE_DIMENSIONS,
  STARTER_PRESETS,
  countMasterDataItems,
  defaultEnabledDimensions,
  emptyMasterData,
  mergeMasterData,
  normalizeEnabledDimensions,
  normalizeMasterData,
  parseBulkMasterDataInput,
  type MasterDataItem,
  type MultiSiteConfig,
  type MultiSiteDimensionKey,
  type MultiSiteMasterData,
  type MultiSiteTemplateDTO,
  type StarterPreset,
} from '@/lib/multiSite';
import {
  BookmarkPlus,
  Check,
  Layers,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

const DIM_CHIP_TONES: Record<MultiSiteDimensionKey, string> = {
  sites:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  applications:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
  departments:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  categories:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  classifications:
    'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
  sizes:
    'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  strategyCategories:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
};

const DIM_SHORT_LABELS: Record<MultiSiteDimensionKey, string> = {
  applications: 'Apps',
  departments: 'Depts',
  sites: 'Sites',
  categories: 'Categories',
  classifications: 'Classification',
  sizes: 'Sizes',
  strategyCategories: 'Strategy',
};

export function MultiSiteConfigEditor({
  value,
  onChange,
  templates,
  onTemplateSaved,
  canSaveTemplate = false,
  mode = 'create',
}: {
  value: MultiSiteConfig;
  onChange: (next: MultiSiteConfig) => void;
  templates: MultiSiteTemplateDTO[];
  onTemplateSaved?: (t: MultiSiteTemplateDTO) => void;
  canSaveTemplate?: boolean;
  mode?: 'create' | 'edit' | 'template';
}) {
  const [activeDim, setActiveDim] = useState<MultiSiteDimensionKey>('sites');
  const [draftInput, setDraftInput] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [pendingApply, setPendingApply] = useState<{
    label: string;
    templateId: string | null;
    templateName: string;
    enabledDimensions: MultiSiteConfig['enabledDimensions'];
    masterData: MultiSiteMasterData;
  } | null>(null);

  const [saveOpen, setSaveOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplDesc, setTplDesc] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);
  const [saveErr, setSaveErr] = useState('');

  const dimMeta = MULTI_SITE_DIMENSIONS.find((d) => d.key === activeDim) || MULTI_SITE_DIMENSIONS[0];
  const currentItems = value.masterData[activeDim] || [];
  const totalActiveCount = countMasterDataItems(value.masterData, true);
  const isDimEnabled = value.enabledDimensions[activeDim];

  const suggestedPicks = (
    STARTER_PRESETS[0]?.masterData[activeDim] || []
  ).filter((s) => !currentItems.some((c) => c.label.toLowerCase() === s.label.toLowerCase()));

  function flashStatus(msg: string) {
    setStatusMsg(msg);
  }

  function applySource(
    strategy: 'replace' | 'merge',
    source: {
      label: string;
      templateId: string | null;
      templateName: string;
      enabledDimensions: MultiSiteConfig['enabledDimensions'];
      masterData: MultiSiteMasterData;
    },
  ) {
    const nextMasterData =
      strategy === 'merge'
        ? mergeMasterData(value.masterData, source.masterData)
        : normalizeMasterData(source.masterData);
    const nextDims =
      strategy === 'merge'
        ? (() => {
            const merged = { ...value.enabledDimensions };
            for (const d of MULTI_SITE_DIMENSIONS) {
              if (source.enabledDimensions[d.key]) merged[d.key] = true;
            }
            return merged;
          })()
        : normalizeEnabledDimensions(source.enabledDimensions);

    onChange({
      ...value,
      templateId: source.templateId,
      templateName: source.templateName,
      enabledDimensions: nextDims,
      masterData: nextMasterData,
    });
    setPendingApply(null);
    flashStatus(
      strategy === 'merge'
        ? `Merged options from "${source.label}"`
        : `Applied "${source.label}"`,
    );
  }

  function handleSelectSource(source: {
    label: string;
    templateId: string | null;
    templateName: string;
    enabledDimensions: MultiSiteConfig['enabledDimensions'];
    masterData: MultiSiteMasterData;
  }) {
    const existingCount = countMasterDataItems(value.masterData);
    if (existingCount > 0 && mode === 'edit') {
      setPendingApply(source);
      return;
    }
    applySource('replace', source);
  }

  function handleSelectTemplate(t: MultiSiteTemplateDTO) {
    handleSelectSource({
      label: t.name,
      templateId: t.id,
      templateName: t.name,
      enabledDimensions: t.enabledDimensions,
      masterData: t.masterData,
    });
  }

  function handleSelectPreset(preset: StarterPreset) {
    handleSelectSource({
      label: preset.name,
      templateId: null,
      templateName: '',
      enabledDimensions: preset.enabledDimensions,
      masterData: preset.masterData,
    });
  }

  function clearAllMasterData() {
    onChange({
      ...value,
      templateId: null,
      templateName: '',
      masterData: emptyMasterData(),
      enabledDimensions: defaultEnabledDimensions(),
    });
    setPendingApply(null);
    flashStatus('Cleared all master data options');
  }

  function addLabelsToDim(labels: string[], dim: MultiSiteDimensionKey = activeDim) {
    if (labels.length === 0) return;
    const existing = value.masterData[dim] || [];
    const existingMap = new Map(existing.map((item, idx) => [item.label.toLowerCase(), idx]));
    const nextList = [...existing];
    let added = 0;
    let reactivated = 0;

    for (const label of labels) {
      const k = label.toLowerCase();
      const idx = existingMap.get(k);
      if (idx === undefined) {
        existingMap.set(k, nextList.length);
        nextList.push({ label, active: true });
        added++;
      } else if (!nextList[idx].active) {
        nextList[idx] = { ...nextList[idx], active: true };
        reactivated++;
      }
    }

    if (added > 0 || reactivated > 0) {
      onChange({
        ...value,
        masterData: {
          ...value.masterData,
          [dim]: nextList,
        },
      });
      const parts: string[] = [];
      if (added > 0) parts.push(`Added ${added}`);
      if (reactivated > 0) parts.push(`Restored ${reactivated}`);
      flashStatus(`${parts.join(' · ')} in ${MULTI_SITE_DIMENSIONS.find((d) => d.key === dim)?.label}`);
    } else {
      flashStatus('Already in list');
    }
  }

  function commitDraft(raw = draftInput) {
    const parsed = parseBulkMasterDataInput(raw);
    if (parsed.length > 0) {
      addLabelsToDim(parsed);
    }
    setDraftInput('');
  }

  function toggleOrRemoveItem(item: MasterDataItem) {
    const list = value.masterData[activeDim] || [];
    if (mode === 'edit') {
      // Soft-toggle active state so existing projects retain historical values.
      const nextList = list.map((x) =>
        x.label.toLowerCase() === item.label.toLowerCase() ? { ...x, active: !x.active } : x,
      );
      onChange({
        ...value,
        masterData: { ...value.masterData, [activeDim]: nextList },
      });
      flashStatus(item.active ? `Deactivated "${item.label}"` : `Restored "${item.label}"`);
    } else {
      const nextList = list.filter((x) => x.label.toLowerCase() !== item.label.toLowerCase());
      onChange({
        ...value,
        masterData: { ...value.masterData, [activeDim]: nextList },
      });
    }
  }

  function toggleDimEnabled(dim: MultiSiteDimensionKey) {
    onChange({
      ...value,
      enabledDimensions: {
        ...value.enabledDimensions,
        [dim]: !value.enabledDimensions[dim],
      },
    });
  }

  async function saveAsCompanyTemplate() {
    if (!tplName.trim()) {
      setSaveErr('Template name is required.');
      return;
    }
    setSavingTpl(true);
    setSaveErr('');
    try {
      const saved = await api<MultiSiteTemplateDTO>('/multi-site-templates', {
        method: 'POST',
        body: {
          name: tplName.trim(),
          description: tplDesc.trim() || undefined,
          enabledDimensions: value.enabledDimensions,
          masterData: value.masterData,
        },
      });
      onChange({
        ...value,
        templateId: saved.id,
        templateName: saved.name,
      });
      onTemplateSaved?.(saved);
      setSaveOpen(false);
      setTplName('');
      setTplDesc('');
      flashStatus(`Saved company template "${saved.name}"`);
    } catch (e: any) {
      setSaveErr(e?.message || 'Could not save template.');
    } finally {
      setSavingTpl(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-3.5 space-y-3.5">
      {/* Company-wide saved templates (hidden when editing a template itself) */}
      {mode !== 'template' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-white/50">
              <Layers size={12} className="text-blue-600 dark:text-blue-400" />
              Company-wide templates
              {templates.length > 0 && (
                <span className="rounded-full bg-slate-200/80 dark:bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-white/70">
                  {templates.length}
                </span>
              )}
            </div>
            {value.templateName && (
              <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 truncate max-w-[220px]">
                Using: {value.templateName}
              </span>
            )}
          </div>

          {templates.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {templates.map((t) => {
                const selected = value.templateId === t.id;
                const optCount = countMasterDataItems(t.masterData, true);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTemplate(t)}
                    className={`text-left rounded-xl border px-3 py-2 transition-all ${
                      selected
                        ? 'border-blue-500 bg-blue-50/80 dark:bg-blue-500/15 dark:border-blue-400/50 shadow-sm'
                        : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#262624] hover:border-blue-300 dark:hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800 dark:text-white/90 truncate">
                        {t.name}
                      </span>
                      {selected ? (
                        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white shrink-0">
                          <Check size={10} />
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-slate-400 dark:text-white/40 shrink-0">
                          {optCount} opts
                        </span>
                      )}
                    </div>
                    {t.description && (
                      <div className="text-[10.5px] text-slate-500 dark:text-white/45 line-clamp-1 mt-0.5">
                        {t.description}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-slate-200 dark:border-white/10 bg-white/70 dark:bg-white/[0.02] px-3 py-2 text-[11px] text-slate-500 dark:text-white/45">
              No company templates saved yet. Quick-fill a starter pack or add your lists below, then save it once for any team lead to pick in one click.
            </div>
          )}
        </div>
      )}

      {/* Quick-fill starter presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-white/40 mr-1">
          <Sparkles size={11} className="text-amber-500" />
          Quick fill:
        </span>
        {STARTER_PRESETS.map((preset) => (
          <button
            key={preset.key}
            type="button"
            onClick={() => handleSelectPreset(preset)}
            title={preset.description}
            className="text-[11px] font-semibold px-2.5 py-1 rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-[#262624] text-slate-600 dark:text-white/75 hover:border-blue-300 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
          >
            {preset.name}
          </button>
        ))}
        {countMasterDataItems(value.masterData) > 0 && (
          <button
            type="button"
            onClick={clearAllMasterData}
            className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors px-2 py-1"
          >
            <Trash2 size={11} /> Clear all
          </button>
        )}
      </div>

      {/* Merge vs Replace prompt when applying template/preset onto an existing team */}
      {pendingApply && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/90 dark:bg-blue-500/10 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-700 dark:text-white/85">
            Apply <span className="font-bold">{pendingApply.label}</span> to existing master data?
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => applySource('merge', pendingApply)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-600 text-white hover:bg-blue-700 transition-colors"
            >
              Merge new items
            </button>
            <button
              type="button"
              onClick={() => applySource('replace', pendingApply)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-slate-300 dark:border-white/20 bg-white dark:bg-[#262624] text-slate-700 dark:text-white/80 hover:bg-slate-50 transition-colors"
            >
              Replace all
            </button>
            <button
              type="button"
              onClick={() => setPendingApply(null)}
              className="px-2 py-1 text-[11px] text-slate-500 hover:text-slate-700 dark:text-white/50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Interactive 7-dimension selector pills */}
      <div className="flex flex-wrap gap-1.5">
        {MULTI_SITE_DIMENSIONS.map((dim) => {
          const items = value.masterData[dim.key] || [];
          const activeCount = items.filter((x) => x.active).length;
          const isCurrent = activeDim === dim.key;
          const dimEnabled = value.enabledDimensions[dim.key];
          return (
            <button
              key={dim.key}
              type="button"
              onClick={() => {
                setActiveDim(dim.key);
                setStatusMsg('');
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold border transition-all ${
                isCurrent
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : dimEnabled
                    ? 'bg-white dark:bg-[#262624] text-slate-700 dark:text-white/80 border-slate-200 dark:border-white/10 hover:border-blue-300'
                    : 'bg-slate-100/80 dark:bg-white/[0.03] text-slate-400 dark:text-white/35 border-slate-200/70 dark:border-white/[0.06]'
              }`}
            >
              <span>{DIM_SHORT_LABELS[dim.key]}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  isCurrent
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-white/60'
                }`}
              >
                {activeCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active dimension editor */}
      <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#262624] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm font-bold text-slate-800 dark:text-white/90">{dimMeta.label}</div>
            <div className="text-[11px] text-slate-400 dark:text-white/40">
              Type and press Enter, or paste a whole list from Excel / comma-separated.
            </div>
          </div>
          <button
            type="button"
            onClick={() => toggleDimEnabled(activeDim)}
            className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-white/70"
          >
            <span>Show in forms & filters</span>
            <span
              aria-hidden
              className={`relative inline-flex h-[18px] w-8 items-center rounded-full transition-colors p-0.5 ${
                isDimEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-white/20'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                  isDimEnabled ? 'translate-x-3.5' : 'translate-x-0'
                }`}
              />
            </span>
          </button>
        </div>

        {!isDimEnabled && (
          <div className="rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 px-2.5 py-1.5 text-[11px] text-slate-500 dark:text-white/50">
            This dropdown is hidden in project forms and dashboard filters for this team — toggle back on anytime.
          </div>
        )}

        {/* Smart tag + bulk paste input */}
        <div className="flex gap-2">
          <input
            type="text"
            className="input text-sm flex-1"
            placeholder={`Add ${dimMeta.singular.toLowerCase()} (Enter or paste list)…`}
            value={draftInput}
            onChange={(e) => setDraftInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                commitDraft();
              }
            }}
            onPaste={(e) => {
              const pasted = e.clipboardData?.getData('text') || '';
              if (/[\r\n,;\t]/.test(pasted)) {
                e.preventDefault();
                const parsed = parseBulkMasterDataInput(pasted);
                if (parsed.length > 0) {
                  addLabelsToDim(parsed);
                  setDraftInput('');
                }
              }
            }}
          />
          <button
            type="button"
            onClick={() => commitDraft()}
            disabled={!draftInput.trim()}
            className="btn-secondary text-xs px-3 shrink-0 disabled:opacity-40"
          >
            <Plus size={13} /> Add
          </button>
        </div>

        {/* Chips list */}
        {currentItems.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {currentItems.map((item) => {
              const tone = item.active
                ? DIM_CHIP_TONES[activeDim]
                : 'bg-slate-100 text-slate-400 border-slate-200 line-through dark:bg-white/[0.04] dark:text-white/35 dark:border-white/10';
              return (
                <span
                  key={item.label}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${tone}`}
                >
                  <span>{item.label}</span>
                  <button
                    type="button"
                    onClick={() => toggleOrRemoveItem(item)}
                    title={
                      mode === 'edit'
                        ? item.active
                          ? 'Deactivate (keeps historical projects)'
                          : 'Restore option'
                        : 'Remove option'
                    }
                    className="rounded-full p-0.5 hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                    aria-label={item.active ? `Remove ${item.label}` : `Restore ${item.label}`}
                  >
                    {mode === 'edit' && !item.active ? <RotateCcw size={10} /> : <X size={11} />}
                  </button>
                </span>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2 pt-0.5">
            <div className="text-xs text-slate-400 dark:text-white/40 italic">
              No {dimMeta.label.toLowerCase()} added yet.
            </div>
            {suggestedPicks.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10.5px] font-semibold text-slate-400 dark:text-white/40">
                  Suggestions:
                </span>
                {suggestedPicks.slice(0, 5).map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => addLabelsToDim([s.label])}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border border-dashed border-slate-300 dark:border-white/15 text-slate-600 dark:text-white/65 hover:border-blue-400 hover:text-blue-600 transition-colors"
                  >
                    <Plus size={10} /> {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer status & Save as Company Template */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="text-[11px] text-slate-500 dark:text-white/50 flex items-center gap-2">
          <span className="font-semibold tabular-nums">
            {totalActiveCount} active option{totalActiveCount === 1 ? '' : 's'}
          </span>
          {statusMsg && (
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">· {statusMsg}</span>
          )}
        </div>
        {canSaveTemplate && mode !== 'template' && (
          <button
            type="button"
            onClick={() => {
              setSaveErr('');
              setSaveOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 transition-colors"
          >
            <BookmarkPlus size={13} />
            Save as company template
          </button>
        )}
      </div>

      {/* Save-as-company-template inline dialog */}
      {saveOpen && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-500/30 bg-white dark:bg-[#262624] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-slate-800 dark:text-white/90">
              Save as reusable company template
            </div>
            <button
              type="button"
              onClick={() => setSaveOpen(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-white/70"
            >
              <X size={14} />
            </button>
          </div>
          <input
            type="text"
            className="input text-sm"
            placeholder="e.g. Alembic Multi-Site PM Module"
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            maxLength={120}
          />
          <input
            type="text"
            className="input text-sm"
            placeholder="Description (optional)"
            value={tplDesc}
            onChange={(e) => setTplDesc(e.target.value)}
            maxLength={500}
          />
          {saveErr && <div className="text-xs text-red-600 dark:text-red-400">{saveErr}</div>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSaveOpen(false)} className="btn-ghost text-xs">
              Cancel
            </button>
            <button
              type="button"
              onClick={saveAsCompanyTemplate}
              disabled={savingTpl || !tplName.trim()}
              className="btn-primary text-xs"
            >
              {savingTpl ? 'Saving…' : 'Save template'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
