import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import { MultiSiteTemplate } from '@/models/MultiSiteTemplate';
import { Team } from '@/models/Team';
import { isAdmin, requireRole } from '@/lib/auth';
import { rolesWith } from '@/lib/permissions';
import { handleError, readBody } from '@/lib/http';
import { MultiSiteTemplateUpdateSchema } from '@/lib/validations';
import { normalizeEnabledDimensions, normalizeMasterData } from '@/lib/multiSite';
import { serializeMultiSiteTemplate } from '@/lib/serialize';
import { logOperation } from '@/lib/audit';

export const runtime = 'nodejs';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { error, user } = await requireRole(req, ...rolesWith('teams.manage'));
    if (error) return error;
    await connectDB();

    const doc = await MultiSiteTemplate.findById(params.id);
    if (!doc) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 });
    }

    const isOwner = String(doc.createdBy) === String(user.sub);
    if (!isOwner && !isAdmin(user.role)) {
      return NextResponse.json(
        { error: 'Only the template creator or an admin can edit this template.' },
        { status: 403 },
      );
    }

    const body = await readBody(req, MultiSiteTemplateUpdateSchema);
    if (body.name !== undefined) {
      const safeName = body.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const dup = await MultiSiteTemplate.findOne({
        _id: { $ne: params.id },
        name: { $regex: `^${safeName}$`, $options: 'i' },
      })
        .select('_id')
        .lean();
      if (dup) {
        return NextResponse.json(
          { error: 'Another Multi-Site template with that name already exists.' },
          { status: 409 },
        );
      }
      doc.name = body.name;
    }
    if (body.description !== undefined) {
      doc.description = body.description.trim();
    }
    if (body.enabledDimensions !== undefined) {
      doc.enabledDimensions = normalizeEnabledDimensions({
        ...(doc.enabledDimensions as any),
        ...body.enabledDimensions,
      }) as any;
    }
    if (body.masterData !== undefined) {
      doc.masterData = normalizeMasterData(body.masterData) as any;
    }
    doc.updatedBy = user.sub as any;
    doc.updatedByName = user.name || '';
    await doc.save();

    if (body.name !== undefined) {
      await Team.updateMany(
        { 'modules.multiSite.templateId': params.id },
        { $set: { 'modules.multiSite.templateName': doc.name } },
      );
    }

    await logOperation({
      action: 'multisite.template.update',
      category: 'team',
      actor: user,
      targetType: 'multisite_template',
      targetId: String(doc._id),
      targetLabel: doc.name,
      summary: `Updated Multi-Site template "${doc.name}"`,
    });

    return NextResponse.json(serializeMultiSiteTemplate(doc));
  } catch (e) {
    return handleError(e);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { error, user } = await requireRole(req, ...rolesWith('teams.manage'));
    if (error) return error;
    await connectDB();

    const doc = await MultiSiteTemplate.findById(params.id).lean();
    if (!doc) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 });
    }

    const isOwner = String(doc.createdBy) === String(user.sub);
    if (!isOwner && !isAdmin(user.role)) {
      return NextResponse.json(
        { error: 'Only the template creator or an admin can delete this template.' },
        { status: 403 },
      );
    }

    await MultiSiteTemplate.deleteOne({ _id: params.id });
    // Detach dangling template references without wiping any team's local master data.
    await Team.updateMany(
      { 'modules.multiSite.templateId': params.id },
      { $set: { 'modules.multiSite.templateId': null } },
    );

    await logOperation({
      action: 'multisite.template.delete',
      category: 'team',
      actor: user,
      targetType: 'multisite_template',
      targetId: params.id,
      targetLabel: doc.name,
      summary: `Deleted Multi-Site template "${doc.name}"`,
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    return handleError(e);
  }
}
