import { connectDB } from '@/lib/db';
import { Project } from '@/models/Project';
import { Task } from '@/models/Task';
import { Team } from '@/models/Team';
import { User } from '@/models/User';
import { project as projectS, date as toIso } from '@/lib/serialize';
import { LIFECYCLES } from '@/lib/lifecycles';
import { getLeadScope, projectsVisibleFilter } from '@/lib/leadScope';
import { normalizeMultiSiteConfig } from '@/lib/multiSite';

function taskForProjectBoard(t: any, extras: any = {}) {
  const subtasks = (t.subtasks || []) as any[];
  return {
    id: String(t._id),
    projectId: t.projectId ? String(t.projectId) : undefined,
    phaseId: t.phaseId ? String(t.phaseId) : undefined,
    title: t.title,
    description: t.description || '',
    assigneeId: t.assigneeId ? String(t.assigneeId) : undefined,
    status: t.status,
    priority: t.priority,
    taskType: t.taskType,
    gxpCritical: !!t.gxpCritical,
    requiresQaSignoff: !!t.requiresQaSignoff,
    startDate: toIso(t.startDate),
    dueDate: toIso(t.dueDate),
    completedAt: toIso(t.completedAt),
    ccNo: t.ccNo || '',
    ccTcd: toIso(t.ccTcd),
    documentNo: t.documentNo || '',
    applicableSite: t.applicableSite || 'na',
    deployStage: t.deployStage || 'na',
    remarks: t.remarks || '',
    pendingWith: t.pendingWith || '',
    lastActivityAt: toIso((t as any).lastActivityAt || t.updatedAt || t.createdAt),
    position: t.position ?? 0,
    createdAt: toIso(t.createdAt),
    updatedAt: toIso(t.updatedAt),
    subtaskCount: subtasks.length,
    subtasksDone: subtasks.filter((s) => s.status === 'done').length,
    ...extras,
  };
}

/**
 * Assemble the full project-detail payload for `id`, scoped to the viewer.
 * Single source of truth shared by GET /api/projects/[id] and the
 * server-rendered project page, so the page paints real content on the
 * first byte (no post-hydration fetch waterfall) and both surfaces return
 * byte-identical data. Returns null when the project doesn't exist or the
 * viewer can't see it.
 */
export async function getProjectDetail(id: string, userId: string, role?: string | null) {
  try {
    await connectDB();
    const scope = await getLeadScope(userId, role);
    const p = await Project.findOne({ _id: id, ...projectsVisibleFilter(scope) }).lean();
    if (!p) return null;

    const [team, owner, tasks] = await Promise.all([
      p.teamId ? Team.findById(p.teamId).lean() : Promise.resolve(null),
      p.ownerId ? User.findById(p.ownerId).lean() : Promise.resolve(null),
      // The board only ever shows summary fields (title, status, dates, counts
      // — see taskForProjectBoard below). Comments and the effort log are
      // per-task detail content that can grow large; excluding them here cuts
      // the payload significantly without losing anything the board renders.
      // (Subtask *documents* stay — their count/done-state feeds the board.)
      Task.find({
        projectId: p._id,
        $or: [
          { privateToUserId: null },
          { privateToUserId: { $exists: false } },
          { privateToUserId: scope.userOid },
        ],
      })
        .select('-comments -effortLog -aiTriage')
        .sort({ position: 1, createdAt: 1 })
        .lean(),
    ]);

    const teamMs = (team as any)?.modules?.multiSite;
    const isMultiSiteTeam = !!teamMs?.enabled;
    const pmId = (p as any).multiSite?.projectManagerId ? String((p as any).multiSite.projectManagerId) : null;
    const teamMemberUserIds = isMultiSiteTeam
      ? Array.from(
          new Set(
            [(team as any).leadId, ...((team as any).memberIds || []), pmId]
              .filter(Boolean)
              .map(String),
          ),
        )
      : pmId
        ? [pmId]
        : [];

    const [assignees, msUsers] = await Promise.all([
      User.find({
        _id: { $in: tasks.map((t) => t.assigneeId).filter(Boolean) },
      })
        .select('_id name')
        .lean(),
      teamMemberUserIds.length
        ? User.find({ _id: { $in: teamMemberUserIds }, active: { $ne: false } })
            .select('_id name role title')
            .sort({ name: 1 })
            .lean()
        : Promise.resolve([]),
    ]);

    const uMap = new Map(assignees.map((u) => [String(u._id), u.name]));
    const msUserMap = new Map(msUsers.map((u: any) => [String(u._id), u]));
    const lc = LIFECYCLES[(p.lifecycle || 'generic') as keyof typeof LIFECYCLES];

    const teamMultiSite = isMultiSiteTeam
      ? normalizeMultiSiteConfig({
          ...teamMs,
          templateId: teamMs.templateId ? String(teamMs.templateId) : null,
        })
      : null;
    const teamRosterIds = new Set(
      [(team as any)?.leadId, ...((team as any)?.memberIds || [])].filter(Boolean).map(String),
    );
    const teamMembers = isMultiSiteTeam
      ? msUsers
          .filter((m: any) => teamRosterIds.has(String(m._id)) && m.role !== 'admin')
          .map((m: any) => ({
            id: String(m._id),
            name: m.name,
            role: m.role === 'pm' ? 'lead' : m.role === 'employee' ? 'contributor' : m.role,
            title: m.title || '',
          }))
      : [];
    const projectManagerName = pmId ? (msUserMap.get(pmId) as any)?.name || null : null;

    return {
      ...projectS(p, {
        teamName: (team as any)?.name || null,
        ownerName: (owner as any)?.name || null,
        projectManagerName,
      }),
      teamMultiSite,
      teamMembers,
      lifecycleMeta: lc
        ? { label: lc.label, description: lc.description, regulatoryRefs: lc.regulatoryRefs }
        : null,
      tasks: tasks.map((t) =>
        taskForProjectBoard(t, {
          assigneeName: t.assigneeId ? uMap.get(String(t.assigneeId)) : null,
        }),
      ),
    };
  } catch (e) {
    // Bad / stale id → CastError → swallow so the page renders the client
    // shell which can refetch + show a proper error, instead of crashing into
    // the global error boundary.
    console.error('[getProjectDetail] failed', e);
    return null;
  }
}
