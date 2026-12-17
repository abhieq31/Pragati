import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { handleError } from '@/lib/http';
import { getMultiSiteDashboardData } from '@/lib/multiSiteDashboard';
import {
  buildDeliveryRegisterCsv,
  buildMultiSiteProjectsCsv,
  type MultiSiteDateBasis,
  type MultiSiteFilters,
} from '@/lib/multiSite';

export const runtime = 'nodejs';

function parseDateBasis(v: string | null): MultiSiteDateBasis {
  if (v === 'dueDate' || v === 'completedAt') return v;
  return 'startDate';
}

export async function GET(req: NextRequest) {
  try {
    const { error, user } = await requireUser(req);
    if (error) return error;

    const sp = req.nextUrl.searchParams;
    const lockedTeamId = sp.get('lockedTeamId') || undefined;
    const filters: MultiSiteFilters = {
      q: sp.get('q') || undefined,
      dateBasis: parseDateBasis(sp.get('dateBasis')),
      from: sp.get('from') || undefined,
      to: sp.get('to') || undefined,
      teamIds: sp.getAll('teamId').filter(Boolean),
      applications: sp.getAll('application').filter(Boolean),
      departments: sp.getAll('department').filter(Boolean),
      sites: sp.getAll('site').filter(Boolean),
      projectManagerIds: sp.getAll('projectManagerId').filter(Boolean),
      ownerIds: sp.getAll('ownerId').filter(Boolean),
      statuses: sp.getAll('status').filter(Boolean),
      categories: sp.getAll('category').filter(Boolean),
      classifications: sp.getAll('classification').filter(Boolean),
      sizes: sp.getAll('size').filter(Boolean),
      strategyCategories: sp.getAll('strategyCategory').filter(Boolean),
    };

    const data = await getMultiSiteDashboardData(user.sub, user.role, filters, { lockedTeamId });

    if (sp.get('format') === 'csv') {
      const tab = sp.get('tab') || 'projects';
      const today = new Date().toISOString().slice(0, 10);
      const isDelivery = tab === 'delivery';
      const csv = isDelivery
        ? buildDeliveryRegisterCsv(data.deliveryRegisters)
        : buildMultiSiteProjectsCsv(data.projects);
      const filename = isDelivery
        ? `multi-site-delivery-registers-${today}.csv`
        : `multi-site-projects-${today}.csv`;

      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    return NextResponse.json(data);
  } catch (e) {
    return handleError(e);
  }
}
