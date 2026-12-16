/**
 * Who may change a task's status.
 *
 * Leads and admins (and the owner of a personal project, passed in as
 * isManager) can move any card. A contributor can move only a task
 * assigned to them — the same rule the API enforces.
 */

export function canChangeTaskStatus(opts: {
  isManager: boolean;
  assigneeId?: string | null;
  userId?: string | null;
}): boolean {
  if (opts.isManager) return true;
  if (!opts.userId || !opts.assigneeId) return false;
  return String(opts.assigneeId) === String(opts.userId);
}
