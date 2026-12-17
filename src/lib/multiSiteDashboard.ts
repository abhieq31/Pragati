import mongoose from 'mongoose';
import { connectDB } from '@/lib/db';
import { Team } from '@/models/Team';
import { Project } from '@/models/Project';
import { Task } from '@/models/Task';
import { User } from '@/models/User';
import { can } from '@/lib/permissions';
import { NOT_PERSONAL } from '@/lib/leadScope';
import { date as toIso } from '@/lib/serialize';
import {
  MULTI_SITE_DIMENSIONS,
  PROJECT_STATUS_LABELS,
  classifyProjectSchedule,
  computeMultiSiteKpis,
  defaultEnabledDimensions,
  emptyProjectMultiSite,
  matchesMultiSiteFilters,
  normalizeMultiSiteConfig,
  normalizeProjectMultiSite,
  wholeDayDiff,
  type DeliveryRegisterRow,
  type DeliveryRegisterStatus,
  type MultiSiteBreakdownRow,
  type MultiSiteDashboardData,
  type MultiSiteEnabledDimensions,
  type MultiSiteFilters,
  type MultiSiteProjectItem,
} from '@/lib/multiSite';

function emptyDashboard(hasAccess = false): MultiSiteDashboardData {
  return {
    hasAccess,
    teams: [],
    enabledDimensions: defaultEnabledDimensions(),
    filterOptions: {
      applications: [],
      departments: [],
      sites: [],
      categories: [],
      classifications: [],
      sizes: [],
      strategyCategories: [],
      projectManagers: [],
      owners: [],
      statuses: Object.entries(PROJECT_STATUS_LABELS).map(([value, label]) => ({ value, label })),
    },
    kpis: computeMultiSiteKpis([]),
    projects: [],
    deliveryRegisters: [],
    breakdowns: {
      bySite: [],
      byStatus: [],
      byDepartment: [],
      byApplication: [],
      byClassification: [],
      byManager: [],
    },
  };
}

function buildBreakdown(
  projects: MultiSiteProjectItem[],
  getKeys: (p: MultiSiteProjectItem) => string[],
  now: Date,
): MultiSiteBreakdownRow[] {
  const map = new Map<string, MultiSiteBreakdownRow>();
  for (const p of projects) {
    const keys = getKeys(p);
    const bucket = p.scheduleBucket || classifyProjectSchedule(p, now);
    const isActive = p.status === 'planning' || p.status === 'in_progress' || p.status === 'on_hold';
    const isCompleted = bucket === 'completed';
    const isOverdue = bucket === 'overdue';
    const openTasks = Math.max(0, (p.taskCount || 0) - (p.tasksDone || 0));

    for (const rawKey of keys) {
      const label = rawKey || 'Unassigned';
      const row = map.get(label) || { label, total: 0, active: 0, completed: 0, overdue: 0, openTasks: 0 };
      row.total += 1;
      if (isActive) row.active += 1;
      if (isCompleted) row.completed += 1;
      if (isOverdue) row.overdue += 1;
      row.openTasks = (row.openTasks || 0) + openTasks;
      map.set(label, row);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
}

export async function getMultiSiteDashboardData(
  userId: string,
  role: string | undefined,
  filters: MultiSiteFilters = {},
  options: { lockedTeamId?: string } = {},
): Promise<MultiSiteDashboardData> {
  await connectDB();

  const userOid = new mongoose.Types.ObjectId(userId);
  const unrestricted = can(role, 'workspace.view_all');
  const teamQuery: any = unrestricted
    ? { 'modules.multiSite.enabled': true }
    : { 'modules.multiSite.enabled': true, $or: [{ leadId: userOid }, { memberIds: userOid }] };

  if (options.lockedTeamId) {
    if (!mongoose.Types.ObjectId.isValid(options.lockedTeamId)) {
      return emptyDashboard(false);
    }
    teamQuery._id = new mongoose.Types.ObjectId(options.lockedTeamId);
  }

  const authorizedTeams = await Team.find(teamQuery)
    .select('_id name modules.multiSite')
    .sort({ name: 1 })
    .lean();

  if (authorizedTeams.length === 0) {
    return emptyDashboard(false);
  }

  const now = new Date();
  const teamNameMap = new Map<string, string>(
    authorizedTeams.map((t: any) => [String(t._id), String(t.name)]),
  );

  const scopedTeams =
    filters.teamIds && filters.teamIds.length > 0
      ? authorizedTeams.filter((t: any) => filters.teamIds!.includes(String(t._id)))
      : authorizedTeams;

  // Determine which dimensions should show in filters/columns (any enabled across scoped teams).
  const dimsSource = scopedTeams.length > 0 ? scopedTeams : authorizedTeams;
  const enabledDimensions: MultiSiteEnabledDimensions = {
    applications: false,
    departments: false,
    sites: false,
    categories: false,
    classifications: false,
    sizes: false,
    strategyCategories: false,
  };
  for (const t of dimsSource as any[]) {
    const cfg = normalizeMultiSiteConfig(t.modules?.multiSite);
    for (const dim of MULTI_SITE_DIMENSIONS) {
      if (cfg.enabledDimensions[dim.key]) {
        enabledDimensions[dim.key] = true;
      }
    }
  }

  const authorizedTeamOids = authorizedTeams.map((t: any) => t._id);
  const projectsRaw = await Project.find({
    teamId: { $in: authorizedTeamOids },
    archived: { $ne: true },
    isSystem: { $ne: true },
    ...NOT_PERSONAL,
  })
    .select(
      '_id code ccNo refLabel name description lifecycle status priority teamId ownerId startDate dueDate completedAt phases multiSite createdAt',
    )
    .sort({ createdAt: -1 })
    .lean();

  const projectIds = projectsRaw.map((p: any) => p._id);
  const tasksRaw = projectIds.length
    ? await Task.find({
        projectId: { $in: projectIds },
        $or: [
          { privateToUserId: null },
          { privateToUserId: { $exists: false } },
          { privateToUserId: userOid },
        ],
      })
        .select('_id projectId phaseId title status dueDate ccTcd assigneeId gxpCritical position')
        .sort({ position: 1, createdAt: 1 })
        .lean()
    : [];

  // Collect all user IDs needed for names across projects and tasks.
  const userIds = new Set<string>();
  for (const p of projectsRaw as any[]) {
    if (p.ownerId) userIds.add(String(p.ownerId));
    if (p.multiSite?.projectManagerId) userIds.add(String(p.multiSite.projectManagerId));
  }
  for (const t of tasksRaw as any[]) {
    if (t.assigneeId) userIds.add(String(t.assigneeId));
  }
  const users = userIds.size
    ? await User.find({ _id: { $in: Array.from(userIds) } })
        .select('_id name')
        .lean()
    : [];
  const userNameMap = new Map<string, string>(users.map((u: any) => [String(u._id), String(u.name)]));

  // Group tasks by projectId for rollups & delivery registers.
  const tasksByProject = new Map<string, any[]>();
  for (const t of tasksRaw as any[]) {
    const pid = String(t.projectId);
    const list = tasksByProject.get(pid) || [];
    list.push(t);
    tasksByProject.set(pid, list);
  }

  const allProjects: MultiSiteProjectItem[] = (projectsRaw as any[]).map((p) => {
    const pid = String(p._id);
    const pTasks = tasksByProject.get(pid) || [];
    let tasksDone = 0;
    let tasksOverdue = 0;
    let tasksBlocked = 0;
    for (const t of pTasks) {
      if (t.status === 'done') tasksDone++;
      else {
        if (t.status === 'blocked') tasksBlocked++;
        const target = t.ccTcd || t.dueDate;
        const diff = wholeDayDiff(target, now);
        if (diff !== null && diff < 0) tasksOverdue++;
      }
    }

    const ms =
      normalizeProjectMultiSite(
        p.multiSite
          ? {
              ...p.multiSite,
              projectManagerId: p.multiSite.projectManagerId ? String(p.multiSite.projectManagerId) : null,
            }
          : null,
      ) || emptyProjectMultiSite();

    const ownerId = p.ownerId ? String(p.ownerId) : null;
    const pmId = ms.projectManagerId || null;
    const item: MultiSiteProjectItem = {
      id: pid,
      code: p.code,
      ccNo: p.ccNo || '',
      refLabel: p.refLabel || '',
      name: p.name,
      description: p.description || '',
      status: p.status,
      priority: p.priority || 'medium',
      lifecycle: p.lifecycle || 'generic',
      teamId: p.teamId ? String(p.teamId) : null,
      teamName: p.teamId ? teamNameMap.get(String(p.teamId)) || null : null,
      ownerId,
      ownerName: ownerId ? userNameMap.get(ownerId) || null : null,
      startDate: toIso(p.startDate),
      dueDate: toIso(p.dueDate),
      completedAt: toIso(p.completedAt),
      taskCount: pTasks.length,
      tasksDone,
      tasksOverdue,
      tasksBlocked,
      multiSite: ms,
      projectManagerName: pmId ? userNameMap.get(pmId) || null : null,
      scheduleBucket: classifyProjectSchedule(p, now),
      daysUntilDue: wholeDayDiff(p.dueDate, now),
    };
    return item;
  });

  // Build filter options from active master data on authorized teams PLUS any
  // values present on visible projects (so legacy/deactivated values remain filterable).
  const optSets = {
    applications: new Set<string>(),
    departments: new Set<string>(),
    sites: new Set<string>(),
    categories: new Set<string>(),
    classifications: new Set<string>(),
    sizes: new Set<string>(),
    strategyCategories: new Set<string>(),
  };
  for (const t of authorizedTeams as any[]) {
    const cfg = normalizeMultiSiteConfig(t.modules?.multiSite);
    for (const dim of MULTI_SITE_DIMENSIONS) {
      for (const item of cfg.masterData[dim.key]) {
        if (item.active) optSets[dim.key].add(item.label);
      }
    }
  }
  const pmMap = new Map<string, string>();
  const ownerMap = new Map<string, string>();
  for (const p of allProjects) {
    const ms = p.multiSite;
    for (const s of ms.sites) if (s) optSets.sites.add(s);
    if (ms.application) optSets.applications.add(ms.application);
    if (ms.department) optSets.departments.add(ms.department);
    if (ms.category) optSets.categories.add(ms.category);
    if (ms.classification) optSets.classifications.add(ms.classification);
    if (ms.projectSize) optSets.sizes.add(ms.projectSize);
    if (ms.strategyCategory) optSets.strategyCategories.add(ms.strategyCategory);
    if (ms.projectManagerId && p.projectManagerName) pmMap.set(ms.projectManagerId, p.projectManagerName);
    if (p.ownerId && p.ownerName) ownerMap.set(p.ownerId, p.ownerName);
  }

  const sortedSet = (s: Set<string>) => Array.from(s).sort((a, b) => a.localeCompare(b));
  const sortedUsers = (m: Map<string, string>) =>
    Array.from(m.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));

  // Filter authorized projects using the user's filter selection.
  const filteredProjects = allProjects.filter((p) => matchesMultiSiteFilters(p, filters));
  const kpis = computeMultiSiteKpis(filteredProjects, now);

  // Build delivery registers (one row per phase for filtered projects).
  const rawProjectMap = new Map<string, any>((projectsRaw as any[]).map((p) => [String(p._id), p]));
  const deliveryRegisters: DeliveryRegisterRow[] = [];

  for (const p of filteredProjects) {
    const raw = rawProjectMap.get(p.id);
    const phases = ([...(raw?.phases || [])] as any[]).sort(
      (a, b) => (a.position ?? 0) - (b.position ?? 0),
    );
    const pTasks = tasksByProject.get(p.id) || [];
    const byPhase = new Map<string, any[]>();
    const orphans: any[] = [];
    const phaseIdSet = new Set(phases.map((ph) => String(ph._id)));

    for (const t of pTasks) {
      const phId = t.phaseId ? String(t.phaseId) : '';
      if (phId && phaseIdSet.has(phId)) {
        const arr = byPhase.get(phId) || [];
        arr.push(t);
        byPhase.set(phId, arr);
      } else {
        orphans.push(t);
      }
    }

    const buckets: Array<{ id: string; name: string; tasks: any[] }> =
      phases.length > 0
        ? [
            ...phases.map((ph) => ({
              id: `${p.id}:${String(ph._id)}`,
              name: ph.name,
              tasks: byPhase.get(String(ph._id)) || [],
            })),
            ...(orphans.length > 0
              ? [{ id: `${p.id}:unphased`, name: 'Unphased', tasks: orphans }]
              : []),
          ]
        : [{ id: `${p.id}:overall`, name: 'Overall Delivery', tasks: pTasks }];

    for (const b of buckets) {
      let done = 0;
      let overdue = 0;
      let blocked = 0;
      let inProg = 0;
      let latestTargetIso: string | null = null;
      let latestTargetMs = -Infinity;

      for (const t of b.tasks) {
        if (t.status === 'done') done++;
        else {
          if (t.status === 'blocked') blocked++;
          if (t.status === 'in_progress' || t.status === 'review') inProg++;
          const diff = wholeDayDiff(t.ccTcd || t.dueDate, now);
          if (diff !== null && diff < 0) overdue++;
        }
        const rawTarget = t.ccTcd || t.dueDate;
        if (rawTarget) {
          const ms = new Date(rawTarget).getTime();
          if (!Number.isNaN(ms) && ms > latestTargetMs) {
            latestTargetMs = ms;
            latestTargetIso = toIso(rawTarget);
          }
        }
      }

      const targetDate = latestTargetIso || p.dueDate || null;
      let rowStatus: DeliveryRegisterStatus = 'pending';
      if (p.status === 'completed' || (b.tasks.length > 0 && done === b.tasks.length)) {
        rowStatus = 'completed';
      } else if (overdue > 0) {
        rowStatus = 'overdue';
      } else if (blocked > 0) {
        rowStatus = 'blocked';
      } else if (inProg > 0) {
        rowStatus = 'in_progress';
      } else if (!targetDate && b.tasks.length === 0) {
        rowStatus = 'unscheduled';
      } else if (targetDate && (wholeDayDiff(targetDate, now) ?? 0) < 0 && p.status !== 'cancelled') {
        rowStatus = 'overdue';
      }

      deliveryRegisters.push({
        id: b.id,
        projectId: p.id,
        projectCode: p.ccNo || p.code,
        projectName: p.name,
        projectStatus: p.status,
        teamId: p.teamId || null,
        teamName: p.teamName || null,
        phaseName: b.name,
        sites: p.multiSite.sites,
        application: p.multiSite.application,
        department: p.multiSite.department,
        ownerName: p.ownerName || null,
        projectManagerName: p.projectManagerName || null,
        taskCount: b.tasks.length,
        tasksDone: done,
        tasksOverdue: overdue,
        tasksBlocked: blocked,
        targetDate,
        status: rowStatus,
        tasks: b.tasks.map((t) => ({
          id: String(t._id),
          title: t.title,
          status: t.status,
          dueDate: toIso(t.ccTcd || t.dueDate),
          assigneeName: t.assigneeId ? userNameMap.get(String(t.assigneeId)) || null : null,
          gxpCritical: !!t.gxpCritical,
        })),
      });
    }
  }

  return {
    hasAccess: true,
    teams: authorizedTeams.map((t: any) => ({ id: String(t._id), name: String(t.name) })),
    enabledDimensions,
    filterOptions: {
      applications: sortedSet(optSets.applications),
      departments: sortedSet(optSets.departments),
      sites: sortedSet(optSets.sites),
      categories: sortedSet(optSets.categories),
      classifications: sortedSet(optSets.classifications),
      sizes: sortedSet(optSets.sizes),
      strategyCategories: sortedSet(optSets.strategyCategories),
      projectManagers: sortedUsers(pmMap),
      owners: sortedUsers(ownerMap),
      statuses: Object.entries(PROJECT_STATUS_LABELS).map(([value, label]) => ({ value, label })),
    },
    kpis,
    projects: filteredProjects,
    deliveryRegisters,
    breakdowns: {
      bySite: buildBreakdown(
        filteredProjects,
        (p) => (p.multiSite.sites.length > 0 ? p.multiSite.sites : ['Unassigned']),
        now,
      ),
      byStatus: buildBreakdown(
        filteredProjects,
        (p) => [PROJECT_STATUS_LABELS[p.status] || p.status],
        now,
      ),
      byDepartment: buildBreakdown(
        filteredProjects,
        (p) => [p.multiSite.department || 'Unassigned'],
        now,
      ),
      byApplication: buildBreakdown(
        filteredProjects,
        (p) => [p.multiSite.application || 'Unassigned'],
        now,
      ),
      byClassification: buildBreakdown(
        filteredProjects,
        (p) => [p.multiSite.classification || 'Unassigned'],
        now,
      ),
      byManager: buildBreakdown(
        filteredProjects,
        (p) => [p.projectManagerName || p.ownerName || 'Unassigned'],
        now,
      ),
    },
  };
}
