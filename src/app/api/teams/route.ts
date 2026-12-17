import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { connectDB } from '@/lib/db';
import { Team } from '@/models/Team';
import { Project } from '@/models/Project';
import { isLead, requireUser } from '@/lib/auth';
import { can } from '@/lib/permissions';
import { handleError, readBody } from '@/lib/http';
import { team as teamS } from '@/lib/serialize';
import { User } from '@/models/User';
import { TeamFunctionEnum, TeamModulesSchema } from '@/lib/validations';
import { logOperation } from '@/lib/audit';
import { MultiSiteTemplate } from '@/models/MultiSiteTemplate';
import {
  countMasterDataItems,
  normalizeEnabledDimensions,
  normalizeMasterData,
  normalizeMultiSiteConfig,
} from '@/lib/multiSite';

export const runtime = 'nodejs';

const Create = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  leadId: z.string().optional(),
  memberIds: z.array(z.string()).optional(),
  function: TeamFunctionEnum.optional(),
  modules: TeamModulesSchema.optional(),
});

export async function GET(req: NextRequest) {
  try {
    const { error, user } = await requireUser(req);
    if (error) return error;
    await connectDB();

    // Leads and contributors see only the teams they lead or belong to —
    // membership is their access boundary. Admins hold workspace.view_all
    // and see every team: workspace oversight shouldn't require joining
    // each team one by one.
    const filter = can(user.role, 'workspace.view_all')
      ? {}
      : { $or: [{ leadId: user.sub }, { memberIds: user.sub }] };

    const teams = await Team.find(filter).sort({ name: 1 }).lean();
    const teamIds = teams.map((t: any) => t._id).filter(Boolean);
    const [adminUsers, counts] = await Promise.all([
      User.find({ role: 'admin' }, '_id').lean(),
      teamIds.length
        ? Project.aggregate([
            { $match: { teamId: { $in: teamIds } } },
            { $group: { _id: '$teamId', c: { $sum: 1 } } },
          ])
        : Promise.resolve([]),
    ]);
    const adminIds = new Set(adminUsers.map((u: any) => String(u._id)));
    const cmap = new Map(counts.map((c) => [String(c._id), c.c]));
    return NextResponse.json(
      teams.map((t) =>
        teamS(t, {
          // Exclude admin accounts from member count — admins are workspace
          // owners, not assignable team contributors.
          memberCount: (t.memberIds || []).filter((id: any) => !adminIds.has(String(id))).length,
          projectCount: cmap.get(String(t._id)) || 0,
        }),
      ),
    );
  } catch (e) {
    return handleError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { error, user } = await requireUser(req);
    if (error) return error;
    if (!isLead(user!.role)) {
      return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
    }
    await connectDB();
    const body = await readBody(req, Create);

    let modulesPayload: any = undefined;
    if (body.modules) {
      const ms = normalizeMultiSiteConfig(body.modules.multiSite);
      if (ms.enabled && ms.templateId) {
        const tpl = await MultiSiteTemplate.findById(ms.templateId).lean();
        if (tpl) {
          if (!ms.templateName) ms.templateName = tpl.name;
          if (countMasterDataItems(ms.masterData) === 0) {
            ms.masterData = normalizeMasterData(tpl.masterData);
            if (!body.modules.multiSite?.enabledDimensions) {
              ms.enabledDimensions = normalizeEnabledDimensions(tpl.enabledDimensions);
            }
          }
        } else {
          ms.templateId = null;
        }
      }
      modulesPayload = {
        qms: { enabled: !!body.modules.qms?.enabled },
        tickets: { enabled: !!body.modules.tickets?.enabled },
        recurring: { enabled: !!body.modules.recurring?.enabled },
        multiSite: ms,
      };
    }

    const team = await Team.create({
      name: body.name,
      description: body.description || '',
      leadId: body.leadId || undefined,
      memberIds: body.memberIds || (body.leadId ? [body.leadId] : []),
      function: body.function || 'general',
      modules: modulesPayload,
    });
    await logOperation({
      action: 'team.create',
      category: 'team',
      actor: user,
      targetType: 'team',
      targetId: String(team._id),
      targetLabel: team.name,
      summary: `Created team ${team.name}`,
    });
    return NextResponse.json(teamS(team));
  } catch (e) {
    return handleError(e);
  }
}
