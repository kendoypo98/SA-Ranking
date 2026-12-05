<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { monthOptions } from '../periods.js'
import { listAllStudents, addStudent, setStudentActive, ratingProgress } from '../api.js'
import { getAuth, subscribeAuth } from '../auth.js'

const auth = ref(getAuth())
subscribeAuth(() => {
  auth.value = getAuth()
  if (isAdmin.value) refresh()
})
const isAdmin = computed(() => auth.value.profile?.role === 'admin')

const months = monthOptions(12)
const period = ref(months[0].value)
const students = ref([])
const progress = ref([])
const name = ref('')
const busy = ref(false)
const msg = ref(null)

const activeCount = computed(() => students.value.filter((s) => s.active).length)

async function refresh() {
  try {
    const [s, p] = await Promise.all([listAllStudents(), ratingProgress(period.value)])
    students.value = s
    progress.value = p
  } catch (e) {
    msg.value = { kind: 'error', text: e.message }
  }
}

async function add() {
  busy.value = true
  msg.value = null
  try {
    await addStudent(name.value)
    msg.value = { kind: 'ok', text: `Added ${name.value.trim()}.` }
    name.value = ''
    await refresh()
  } catch (e) {
    msg.value = { kind: 'error', text: e.message }
  } finally {
    busy.value = false
  }
}

async function toggle(s) {
  try {
    await setStudentActive(s.id, !s.active)
    await refresh()
  } catch (e) {
    msg.value = { kind: 'error', text: e.message }
  }
}

watch(period, refresh)
onMounted(() => isAdmin.value && refresh())
</script>

<template>
  <div v-if="!isAdmin" class="card">
    <h2>Administrators only</h2>
    <p class="muted">Sign in with an administrator account in the Evaluate tab.</p>
  </div>

  <div v-else>
    <h2>Manage students</h2>

    <form class="row addrow" @submit.prevent="add">
      <label class="field grow">
        <span>Student assistant full name</span>
        <input v-model="name" type="text" maxlength="80" required autocomplete="off" />
      </label>
      <button class="btn primary" :disabled="busy">Add</button>
    </form>
    <p v-if="msg" class="notice" :class="msg.kind" role="status">{{ msg.text }}</p>

    <ul class="studentlist">
      <li v-for="s in students" :key="s.id" class="student static">
        <span class="avatar" aria-hidden="true">{{ s.full_name.charAt(0).toUpperCase() }}</span>
        <span class="sname" :class="{ off: !s.active }">{{ s.full_name }}</span>
        <button type="button" class="btn ghost small" @click="toggle(s)">{{ s.active ? 'Deactivate' : 'Reactivate' }}</button>
      </li>
    </ul>

    <div class="row between top-gap">
      <h2>Rating progress</h2>
      <label class="field inline">
        <span>Month</span>
        <select v-model="period">
          <option v-for="m in months" :key="m.value" :value="m.value">{{ m.label }}</option>
        </select>
      </label>
    </div>
    <ul class="progress">
      <li v-for="p in progress" :key="p.id">
        <span>{{ p.name }}</span>
        <strong>{{ p.done }} / {{ activeCount }}</strong>
      </li>
      <li v-if="!progress.length" class="muted">No supervisor accounts yet.</li>
    </ul>
  </div>
</template>
