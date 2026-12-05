// Scoring follows the ITO evaluation sheet (ITO_SA_Evaluation_Format.xlsx): each criterion is scored in
// POINTS up to its maximum, and the six maximums add up to 100.
// `key` matches the database column of the same name. `short` is used where space is tight.

export const SA_CRITERIA = [
  { key: 'punctuality', max: 20, short: 'Punctuality', label: 'Punctuality and attendance' },
  { key: 'monitoring', max: 20, short: 'Class monitoring', label: 'Responsibility in monitoring each class' },
  {
    key: 'reporting',
    max: 20,
    short: 'Reports',
    label: 'Accuracy and timely submission of Computer Room Report and Laboratory Status Report',
  },
  { key: 'equipment', max: 15, short: 'Equipment', label: 'Handling of equipment and troubleshooting' },
  { key: 'professionalism', max: 15, short: 'Professionalism', label: 'Professionalism and conduct' },
  { key: 'teamwork', max: 10, short: 'Initiative & teamwork', label: 'Initiative and teamwork' },
]

export const LAB_CRITERIA = [
  { key: 'cleanliness', max: 20, short: 'Cleanliness', label: 'Cleanliness and orderliness' },
  { key: 'equipment_condition', max: 20, short: 'Equipment condition', label: 'Condition and functionality of computers and equipment' },
  { key: 'status_report', max: 20, short: 'Lab Status Report', label: 'Completeness and accuracy of Laboratory Status Report' },
  { key: 'room_report', max: 20, short: 'Computer Room Report', label: 'Completeness and accuracy of Computer Room Report' },
  { key: 'issue_reporting', max: 10, short: 'Issue reporting', label: 'Timely reporting of issues, damages, or missing items' },
  { key: 'safety', max: 10, short: 'Safety & security', label: 'Safety and security' },
]

/**
 * The two things supervisors evaluate. Everything that differs between them lives here so the
 * API, the rating form, the import and the leaderboard can all work on either one.
 */
export const KINDS = {
  student: {
    id: 'student',
    title: 'Best Student Assistant',
    tab: 'Student Assistants',
    singular: 'student assistant',
    plural: 'student assistants',
    criteria: SA_CRITERIA,
    entityTable: 'students',
    nameColumn: 'full_name',
    evalTable: 'evaluations',
    fk: 'student_id',
    rpc: 'leaderboard',
    sheet: /best\s*student\s*assistant/i,
    sheetFallback: 0, // first sheet
  },
  lab: {
    id: 'lab',
    title: 'Best in Laboratory',
    tab: 'Laboratories',
    singular: 'laboratory',
    plural: 'laboratories',
    criteria: LAB_CRITERIA,
    entityTable: 'laboratories',
    nameColumn: 'name',
    evalTable: 'lab_evaluations',
    fk: 'laboratory_id',
    rpc: 'lab_leaderboard',
    sheet: /best\s*in\s*lab/i,
    sheetFallback: 1, // second sheet
  },
}

export const KIND_LIST = [KINDS.student, KINDS.lab]
export const TOTAL_MAX = 100
export const COMMENT_MAX = 300

export const totalOf = (kind, scores) => kind.criteria.reduce((s, c) => s + (Number(scores[c.key]) || 0), 0)

/** Qualitative band for a 0-100 total, used for the label next to the running total. */
export function bandOf(total) {
  if (total >= 90) return 'Outstanding'
  if (total >= 80) return 'Very good'
  if (total >= 70) return 'Good'
  if (total >= 60) return 'Fair'
  return 'Needs improvement'
}
