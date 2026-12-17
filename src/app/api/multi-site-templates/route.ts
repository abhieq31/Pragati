import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { MultiSiteTemplate } from '@/models/MultiSiteTemplate';
import { requireRole, requireUser } from '@/lib/auth';
import { rolesWith } from '@/lib/permissions';
import { handleError, readBody } from '@/lib/http';
import { MultiSiteTemplateCreateSchema } from '@/lib/validations';
import { normalizeEnabledDimensions, normalizeMasterData } from '@/lib/multiSite';
import { serializeMultiSiteTemplate } from '@/lib/serialize';
import { logOperation } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const { error } = await requireUser(req);
    if (error) return error;
    await connectDB();
    const docs = await MultiSiteTemplate.find().sort({ updatedAt: -1, createdAt: -1 }).lean();
    return NextResponse.json(docs.map(serializeMultiSiteTemplate));
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { error, user } = await requireRole(req, ...rolesWith('teams.manage'));
    if (error) return error;
    await connectDB();

    const body = await readBody(req, MultiSiteTemplateCreateSchema);
    const safeName = body.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const existing = await MultiSiteTemplate.findOne({
      name: { $regex: `^${safeName}$`, $options: 'i' },
    })
      .select('_id')
      .lean();
    if (existing) {
      return NextResponse.json(
        { error: 'A Multi-Site template with that name already exists.' },
        { status: 409 },
      );
    }

    const doc = await MultiSiteTemplate.create({
      name: body.name,
      description: body.description?.trim() || '',
      enabledDimensions: normalizeEnabledDimensions(body.enabledDimensions),
      masterData: normalizeMasterData(body.masterData),
      createdBy: user.sub,
      createdByName: user.name || '',
      updatedBy: user.sub,
      updatedByName: user.name || '',
    });

    await logOperation({
      action: 'multisite.template.create',
      category: 'team',
      actor: user,
      targetType: 'multisite_template',
      targetId: String(doc._id),
      targetLabel: doc.name,
      summary: `Created Multi-Site template "${doc.name}"`,
    });

    return NextResponse.json(serializeMultiSiteTemplate(doc), { status: 201 });
  } catch (e) {
    return handleError(e);
  }
}
