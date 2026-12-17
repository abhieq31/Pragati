import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUserFromCookie } from '@/lib/auth';
import { isLead } from '@/lib/auth';
import { getMultiSiteDashboardData } from '@/lib/multiSiteDashboard';
import { MultiSiteDashboard } from '@/components/MultiSiteDashboard';
import { Building2, ArrowRight } from 'lucide-react';

export const dynamic = 'force-dynamic';

export default async function MultiSiteDashboardPage() {
  const jwt = await getCurrentUserFromCookie();
  if (!jwt) redirect('/login');

  const data = await getMultiSiteDashboardData(jwt.sub, jwt.role);

  if (!data.hasAccess) {
    const leadOrAdmin = isLead(jwt.role);
    return (
      <div className="max-w-xl mx-auto mt-10 card p-8 text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-blue-50 dark:bg-blue-500/15 flex items-center justify-center">
          <Building2 size={22} className="text-blue-600 dark:text-blue-400" />
        </div>
        <h1 className="text-lg font-black text-slate-900 dark:text-white">
          Multi-Site Dashboard is not enabled for your teams
        </h1>
        <p className="text-sm text-slate-500 dark:text-white/50 leading-relaxed">
          {leadOrAdmin
            ? 'Enable the Multi-Site Governance module when creating or editing a team to unlock this operational dashboard and master-data fields.'
            : 'Ask your team lead or workspace administrator to enable the Multi-Site Governance module on your team.'}
        </p>
        <div className="pt-2 flex items-center justify-center gap-2">
          {leadOrAdmin ? (
            <Link href="/teams" className="btn-primary text-xs gap-1.5">
              Go to Teams <ArrowRight size={13} />
            </Link>
          ) : null}
          <Link href="/" className="btn-secondary text-xs">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1440px] pb-12">
      <MultiSiteDashboard initialData={data} />
    </div>
  );
}
