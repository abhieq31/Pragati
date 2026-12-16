/**
 * Short chip labels for a lifecycle key. The full template titles in
 * `lifecycles.ts` are too long for a project row ("Computer System
 * Validation (CSV / GAMP 5)"), so the board uses these. Unknown keys
 * — including ones no longer offered — render as nothing, never as
 * the raw snake_case id.
 */
export const LIFECYCLE_LABELS: Record<string, string> = {
  agile_sprint: 'Sprint',
  software_release: 'Release',
  product_launch: 'Launch',
  research: 'Research',
  csv: 'CSV',
  sop: 'SOP',
  deviation: 'Deviation',
  capa: 'CAPA',
  deviation_capa: 'Issue/CAPA',
  change_control: 'Change Control',
  software_change: 'SW Change',
  audit: 'Audit',
  validation: 'Validation',
  data_integrity: 'Data Integrity',
  pharmacovigilance: 'Safety Reporting',
  regulatory_submission: 'Submission',
  computer_system_retirement: 'Retirement',
  incident_management: 'Incident',
  vendor_qualification: 'Vendor',
  training_program: 'Training',
  product_recall: 'Recall',
  discrepancy_qi: 'Discrepancy',
  personal_goal: 'Goal',
  personal_study: 'Study',
  personal_habit: 'Habit',
  personal_side_project: 'Side project',
  personal_event: 'Event',
  personal_career: 'Career',
  personal_fitness: 'Fitness',
  personal_finance: 'Finance',
  personal_reading: 'Reading',
  personal_home_move: 'Move',
  personal_creative: 'Creative',
  personal_wellness: 'Wellness',
  personal_declutter: 'Declutter',
  personal_network: 'Network',
};

/** Chip text, or null when the key should not be shown. */
export function lifecycleDisplayLabel(key?: string | null): string | null {
  if (!key || key === 'generic') return null;
  return LIFECYCLE_LABELS[key] ?? null;
}
