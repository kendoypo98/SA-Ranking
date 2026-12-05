import { useState } from 'react'
import { GraduationCap, Monitor } from 'lucide-react'
import { KINDS } from '../criteria.js'
import { isoDay } from '../scoring.js'
import { ActivityFeed } from '../ActivityFeed.jsx'
import ProgressList from '../ProgressList.jsx'
import { Detail, Panel, useLeaderboard } from '../leaderboardParts.jsx'
import { PageHeader, Segmented, cx } from '../ui.jsx'

/**
 * What an administrator sees on the Evaluate tab. Administrators do not score, so instead of the scoring list they
 * get the same live panels the evaluators have: leaderboard, who has scored today, and the activity history.
 */
export default function AdminOverview() {
  const today = isoDay()
  const [kind, setKind] = useState(KINDS.student)
  const [all, setAll] = useState(false)
  const board = useLeaderboard(kind, all ? '' : `${today.slice(0, 7)}-01`)
  const [openId, setOpenId] = useState(null)
  const open = board.rows.find((r) => r.id === openId) ?? null

  const controls = (
    <div className="mx-auto mt-3 flex w-fit rounded-full bg-white/10 p-1 text-xs font-semibold" role="group" aria-label="Leaderboard period">
      {[['This month', false], ['All time', true]].map(([label, v]) => (
        <button
          key={label}
          type="button"
          aria-pressed={all === v}
          onClick={() => setAll(v)}
          className={cx('min-h-8 rounded-full px-3.5 transition-colors', all === v ? 'bg-white text-black' : 'text-white/70 hover:text-white')}
        >
          {label}
        </button>
      ))}
    </div>
  )

  return (
    <div>
      <PageHeader title="Overview" subtitle="Administrators don't score. This is how the evaluators are doing. Lists are managed in the Manage tab.">
        <Segmented
          label="List"
          value={kind.id}
          onChange={(id) => setKind(KINDS[id])}
          className="w-full sm:w-auto"
          options={[
            { value: 'student', label: KINDS.student.tab, icon: GraduationCap },
            { value: 'lab', label: KINDS.lab.tab, icon: Monitor },
          ]}
        />
      </PageHeader>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
        <div className="min-w-0 space-y-6">
          <ProgressList day={today} />
          <ActivityFeed limit={10} />
        </div>
        <Panel kind={kind} rows={board.rows} loading={board.status === 'loading'} onOpen={(r) => setOpenId(r.id)} controls={controls} />
      </div>

      {open && <Detail kind={kind} r={open} onClose={() => setOpenId(null)} />}
    </div>
  )
}
