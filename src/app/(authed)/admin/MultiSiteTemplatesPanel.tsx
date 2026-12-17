'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/client/api';
import { ModalPortal } from '@/components/ModalPortal';
import { MultiSiteConfigEditor } from '@/components/MultiSiteConfigEditor';
import {
  MULTI_SITE_DIMENSIONS,
  countMasterDataItems,
  defaultEnabledDimensions,
  emptyMasterData,
  type MultiSiteConfig,
  type MultiSiteTemplateDTO,
} from '@/lib/multiSite';
import { Building2, Pencil, Plus, Trash2, X } from 'lucide-react';

export function MultiSiteTemplatesPanel() {
  const [templates, setTemplates] = useState<MultiSiteTemplateDTO[] | null>(null);
  const [editing, setEditing] = useState<MultiSiteTemplateDTO | 'new' | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [config, setConfig] = useState<MultiSiteConfig>({
    enabled: true,
    templateId: null,
    templateName: '',
    enabledDimensions: defaultEnabledDimensions(),
    masterData: emptyMasterData(),
  });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  async function load() {
    try {
      const list = await api<MultiSiteTemplateDTO[]>('/multi-site-templates');
      setTemplates(list || []);
    } catch {
      setTemplates([]);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function openNew() {
    setName('');
    setDescription('');
    setConfig({
      enabled: true,
      templateId: null,
      templateName: '',
      enabledDimensions: defaultEnabledDimensions(),
      masterData: emptyMasterData(),
    });
    setErr('');
    setEditing('new');
  }

  function openEdit(t: MultiSiteTemplateDTO) {
    setName(t.name);
    setDescription(t.description || '');
    setConfig({
      enabled: true,
      templateId: t.id,
      templateName: t.name,
      enabledDimensions: { ...t.enabledDimensions },
      masterData: t.masterData,
    });
    setErr('');
    setEditing(t);
  }

  async function save() {
    if (!name.trim()) {
      setErr('Template name is required.');
      return;
    }
    setSaving(true);
    setErr('');
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || '',
        enabledDimensions: config.enabledDimensions,
        masterData: config.masterData,
      };
      if (editing === 'new') {
        const created = await api<MultiSiteTemplateDTO>('/multi-site-templates', {
          method: 'POST',
          body: payload,
        });
        setTemplates((prev) => [created, ...(prev || [])]);
      } else if (editing) {
        const updated = await api<MultiSiteTemplateDTO>(`/multi-site-templates/${editing.id}`, {
          method: 'PATCH',
          body: payload,
        });
        setTemplates((prev) => (prev || []).map((t) => (t.id === updated.id ? updated : t)));
      }
      setEditing(null);
    } catch (e: any) {
      setErr(e?.message || 'Could not save template.');
    } finally {
      setSaving(false);
    }
  }

  async function remove(t: MultiSiteTemplateDTO) {
    if (
      !confirm(
        `Delete "${t.name}"? Teams that already copied its options will keep their local master data untouched.`,
      )
    ) {
      return;
    }
    try {
      await api(`/multi-site-templates/${t.id}`, { method: 'DELETE' });
      setTemplates((prev) => (prev || []).filter((x) => x.id !== t.id));
    } catch (e: any) {
      alert(e?.message || 'Could not delete template.');
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 dark:border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Building2 size={15} className="text-blue-600 dark:text-blue-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-800 dark:text-white">
              Multi-Site company templates
            </h2>
            <p className="text-[11px] text-slate-400 dark:text-white/40 truncate">
              Pre-save Sites, Applications, Departments, and Governance lists for any team lead to pick in one click.
            </p>
          </div>
        </div>
        <button onClick={openNew} className="btn-primary text-xs shrink-0 gap-1.5">
          <Plus size={13} /> New template
        </button>
      </div>

      {templates === null ? (
        <div className="p-5 space-y-2">
          <div className="skeleton h-12 w-full rounded-xl" />
          <div className="skeleton h-12 w-full rounded-xl" />
        </div>
      ) : templates.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-slate-400 dark:text-white/40">
          No company-wide Multi-Site templates yet. Create one (e.g. &ldquo;Alembic Multi-Site PM Module&rdquo;) so team leads can select it during team creation.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-white/5">
          {templates.map((t) => {
            const totalOpts = countMasterDataItems(t.masterData, true);
            const activeSummary = MULTI_SITE_DIMENSIONS.filter(
              (d) => t.enabledDimensions[d.key] && (t.masterData[d.key] || []).some((x) => x.active),
            )
              .map(
                (d) =>
                  `${d.label}: ${(t.masterData[d.key] || []).filter((x) => x.active).length}`,
              )
              .join(' · ');

            return (
              <div
                key={t.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-slate-800 dark:text-white/90">
                      {t.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                      {totalOpts} option{totalOpts === 1 ? '' : 's'}
                    </span>
                  </div>
                  {t.description && (
                    <div className="text-xs text-slate-500 dark:text-white/50 mt-0.5">
                      {t.description}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-400 dark:text-white/40 mt-1">
                    {activeSummary || 'No options configured yet'}
                    {t.createdByName ? ` · Created by ${t.createdByName}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(t)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-white/10 text-slate-600 dark:text-white/75 hover:bg-white dark:hover:bg-white/10 transition-colors"
                  >
                    <Pencil size={12} /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(t)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-red-100 dark:border-red-500/20 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-50 overflow-y-auto bg-black/45 overlay-in"
            onClick={() => setEditing(null)}
          >
            <div className="flex min-h-full items-center justify-center p-4">
              <div
                className="bg-white dark:bg-[#262624] rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden modal-in border border-slate-200 dark:border-white/10"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-4 border-b border-slate-100 dark:border-white/10 flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      {editing === 'new' ? 'New Multi-Site company template' : 'Edit Multi-Site template'}
                    </h3>
                    <p className="text-xs text-slate-400 dark:text-white/45 mt-0.5">
                      Available immediately to team leads when creating or configuring teams.
                    </p>
                  </div>
                  <button
                    onClick={() => setEditing(null)}
                    className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white/70"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Template name <span className="text-red-500">*</span>
                      </label>
                      <input
                        className="input"
                        placeholder="e.g. Alembic Multi-Site PM Module"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        autoFocus
                        maxLength={120}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                        Description
                      </label>
                      <input
                        className="input"
                        placeholder="e.g. Standard Alembic sites, apps, and governance fields"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        maxLength={500}
                      />
                    </div>
                  </div>

                  <MultiSiteConfigEditor
                    mode="template"
                    value={config}
                    onChange={setConfig}
                    templates={[]}
                  />

                  {err && (
                    <div className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-lg px-3 py-2">
                      {err}
                    </div>
                  )}
                </div>

                <div className="px-5 py-3 border-t border-slate-100 dark:border-white/10 flex justify-end gap-2">
                  <button onClick={() => setEditing(null)} className="btn-ghost" disabled={saving}>
                    Cancel
                  </button>
                  <button onClick={save} className="btn-primary" disabled={saving || !name.trim()}>
                    {saving ? 'Saving…' : editing === 'new' ? 'Create template' : 'Save changes'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
