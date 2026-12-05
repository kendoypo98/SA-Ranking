// The six rating criteria. `key` matches the database column of the same name.
export const CRITERIA = [
  {
    key: 'punctuality',
    label: 'Punctuality & Attendance',
    hints: { 1: 'Often late or absent without notice', 3: 'Usually on time, informs when absent', 5: 'Always early and fully dependable' },
  },
  {
    key: 'quality',
    label: 'Quality & Accuracy of Work',
    hints: { 1: 'Frequent errors, needs rework', 3: 'Accurate with occasional corrections', 5: 'Consistently accurate and thorough' },
  },
  {
    key: 'initiative',
    label: 'Initiative & Problem Solving',
    hints: { 1: 'Waits to be told every step', 3: 'Acts on routine tasks without prompting', 5: 'Anticipates needs and solves problems alone' },
  },
  {
    key: 'communication',
    label: 'Communication & Courtesy',
    hints: { 1: 'Unclear or discourteous to others', 3: 'Clear and polite in most situations', 5: 'Clear, respectful and proactive with everyone' },
  },
  {
    key: 'teamwork',
    label: 'Teamwork & Cooperation',
    hints: { 1: 'Avoids shared tasks or causes friction', 3: 'Cooperates when asked', 5: 'Actively supports and lifts the team' },
  },
  {
    key: 'reliability',
    label: 'Reliability & Professionalism',
    hints: { 1: 'Misses deadlines, ignores guidelines', 3: 'Meets deadlines and follows guidelines', 5: 'Trusted with sensitive tasks, models good conduct' },
  },
]

export const SCALE = ['Needs improvement', 'Below expectations', 'Meets expectations', 'Exceeds expectations', 'Outstanding']

export const COMMENT_MAX = 300
