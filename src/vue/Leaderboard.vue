<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { CRITERIA } from '../criteria.js'
import { monthOptions } from '../periods.js'
import { fetchLeaderboard, onDataChanged } from '../api.js'
import { configured } from '../supabase.js'

const months = monthOptions(12)
const period = ref(months[0].value) // '' = all time
const rows = ref([])
const status = ref('loading') // loading | ready | error
const error = ref('')
const open = ref(null)

let seq = 0
async function load() {
  if (!configured) {
    status.value = 'error'
    error.value = 'The database is not connected yet (see README).'
    return
  }
  const mine = ++seq
  status.value = 'loading'
  try {
    const data = await fetchLeaderboard(period.value)
    if (mine !== seq) return // a newer request superseded this one
    rows.value = data
    status.value = 'ready'
  } catch (e) {
    if (mine !== seq) return
    error.value = e.message
    status.value = 'error'
  }
}

watch(period, () => {
  open.value = null
  load()
})
let off
onMounted(() => {
  load()
  off = onDataChanged(load)
})
onUnmounted(() => off && off())

const pct = (v) => Math.max(0, Math.min(100, (v / 5) * 100))
const medal = (rank) => (rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : '')
const stars = (v) => '★'.repeat(Math.round(v)) + '☆'.repeat(5 - Math.round(v))
const toggle = (id) => (open.value = open.value === id ? null : id)
const periodLabel = computed(() => months.find((m) => m.value === period.value)?.label ?? 'All time')
</script>

<template>
  <div>
    <div class="row between">
      <div>
        <h2>Leaderboard</h2>
        <p class="muted">{{ periodLabel }} · open to everyone for transparency</p>
      </div>
      <label class="field inline">
        <span>Period</span>
        <select v-model="period">
          <option v-for="m in months" :key="m.value" :value="m.value">{{ m.label }}</option>
          <option value="">All time</option>
        </select>
      </label>
    </div>

    <details class="how">
      <summary>How scores are calculated</summary>
      <p>
        Each supervisor rates every criterion from 1 to 5 stars. A supervisor's score is the average of their stars.
        The overall score is the average of all supervisors' scores, so every supervisor counts equally.
        Ties are broken by how many supervisors have rated.
      </p>
      <ul>
        <li v-for="c in CRITERIA" :key="c.key">{{ c.label }}</li>
      </ul>
    </details>

    <p v-if="status === 'loading'" class="muted">Loading…</p>
    <p v-else-if="status === 'error'" class="notice error" role="alert">{{ error }}</p>
    <p v-else-if="rows.length === 0" class="card muted">No ratings for this period yet.</p>

    <ol v-else class="board">
      <li v-for="r in rows" :key="r.studentId" class="rank-card" :class="medal(r.rank)">
        <button type="button" class="rank-head" :aria-expanded="open === r.studentId" @click="toggle(r.studentId)">
          <span class="badge" :aria-label="'Rank ' + r.rank">{{ r.rank }}</span>
          <span class="who">
            <strong>{{ r.name }}</strong>
            <small class="muted">Rated by {{ r.raters }} of {{ r.raterTotal }} supervisors</small>
          </span>
          <span class="score">
            <strong>{{ r.overall.toFixed(2) }}</strong>
            <span class="stars-static" aria-hidden="true">{{ stars(r.overall) }}</span>
          </span>
        </button>

        <div v-if="open === r.studentId" class="breakdown">
          <div v-for="c in CRITERIA" :key="c.key" class="bar-row">
            <span class="bar-label">{{ c.label }}</span>
            <span class="bar" role="img" :aria-label="c.label + ' ' + r.criteria[c.key].toFixed(2) + ' out of 5'">
              <span class="fill" :style="{ width: pct(r.criteria[c.key]) + '%' }"></span>
            </span>
            <span class="bar-val">{{ r.criteria[c.key].toFixed(2) }}</span>
          </div>
        </div>
      </li>
    </ol>
  </div>
</template>
