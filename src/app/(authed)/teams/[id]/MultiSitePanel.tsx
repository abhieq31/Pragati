'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/client/api';
import { MultiSiteDashboard } from '@/components/MultiSiteDashboard';
import {
  normalizeMultiSiteConfig,
  type MultiSiteConfig,
  type MultiSiteDashboardData,
  type MultiSiteTemplateDTO,
} from '@/lib/multiSite';

export function MultiSitePanel({
  teamId,
  teamName,
  canEditMasterData,
  teamConfig,
  onTeamConfigSaved,
}: {
  teamId: string;
  teamName: string;
  canEditMasterData: boolean;
  teamConfig?: MultiSiteConfig;
  onTeamConfigSaved?: (next: MultiSiteConfig) => void;
}) {
  const [data, setData] = useState<MultiSiteDashboardData | null>(null);
  const [templates, setTemplates] = useState<MultiSiteTemplateDTO[]>([]);
  const [err, setErr] = useState('');

  useEffect(() => {
    let cancelled = false;
    setErr('');
    api<MultiSiteDashboardData>(
      `/multi-site/dashboard?lockedTeamId=${encodeURIComponent(teamId)}`,
    )
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((e: any) => {
        if (!cancelled) setErr(e?.message || 'Could not load Multi-Site dashboard.');
      });

    if (canEditMasterData) {
      api<MultiSiteTemplateDTO[]>('/multi-site-templates')
        .then((list) => {
          if (!cancelled) setTemplates(list || []);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [teamId, canEditMasterData]);

  if (err) {
    return (
      <div className="card p-6 text-sm text-red-600 dark:text-red-400">
        {err}
      </div>
    );
  }

  if (!data) {
    return <div className="h-64 skeleton rounded-2xl" />;
  }

  return (
    <MultiSiteDashboard
      initialData={data}
      lockedTeamId={teamId}
      lockedTeamName={teamName}
      canEditMasterData={canEditMasterData}
      teamConfig={normalizeMultiSiteConfig(teamConfig)}
      onTeamConfigSaved={onTeamConfigSaved}
      templates={templates}
      onTemplateSaved={(tpl) => setTemplates((prev) => [tpl, ...prev])}
    />
  );
}
