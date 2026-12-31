<template>
  <div class="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4">
    <div class="bg-pawbby-card w-full max-w-sm max-h-full overflow-y-auto rounded-3xl p-6 shadow-2xl border border-white/10">
      <h3 class="text-xl font-bold text-white mb-1">{{ $t('vet.title') }}</h3>
      <p class="text-sm text-pawbby-muted mb-4">{{ petName }}</p>

      <!-- Add or change a visit -->
      <form v-if="form" class="space-y-4" @submit.prevent="save">
        <div class="flex space-x-3">
          <label class="flex-1 min-w-0 text-sm text-pawbby-muted">
            {{ $t('vet.date') }}
            <input v-model="form.date" type="date" required min="1980-01-01" :max="getLocalYMD(new Date())"
              :class="[INPUT, '[&::-webkit-calendar-picker-indicator]:invert-[0.6]']" />
          </label>
          <label class="flex-1 min-w-0 text-sm text-pawbby-muted">
            {{ $t('profile.weight') }} ({{ unit }})
            <input v-model="form.weight" type="number" step="0.01" min="0.01" :max="toUnit(50)" :class="INPUT" />
          </label>
        </div>
        <label class="block text-sm text-pawbby-muted">
          {{ $t('vet.reason') }}
          <input v-model="form.reason" type="text" maxlength="200" :placeholder="$t('vet.reasonPlaceholder')" :class="INPUT" />
        </label>
        <label class="block text-sm text-pawbby-muted">
          {{ $t('vet.notes') }}
          <textarea v-model="form.notes" rows="4" maxlength="5000" :class="INPUT"></textarea>
        </label>
        <p v-if="error" class="text-[#D84C4C] text-sm">{{ error }}</p>
        <div class="flex space-x-3">
          <button type="button" @click="form = null"
            class="flex-1 px-4 py-2 rounded-xl border border-white/10 text-white hover:bg-white/5 transition-colors">{{ $t('common.cancel') }}</button>
          <button type="submit" :disabled="isSaving"
            class="flex-1 px-4 py-2 rounded-xl bg-pawbby-primary text-pawbby-bg font-semibold hover:bg-pawbby-secondary transition-colors disabled:opacity-50">{{ $t('common.save') }}</button>
        </div>
        <button v-if="form.id" type="button" @click="remove" :disabled="isSaving"
          class="w-full text-red-400 hover:text-red-300 transition-colors text-sm font-medium">{{ $t('common.delete') }}</button>
      </form>

      <template v-else>
        <p v-if="error" class="text-[#D84C4C] text-sm mb-4">{{ error }}</p>
        <p v-else-if="!history" class="text-pawbby-muted text-sm mb-4">{{ $t('common.loading') }}</p>
        <template v-else>
          <div v-if="chartData" class="h-48 mb-4">
            <Scatter :data="chartData" :options="chartOptions" />
          </div>
          <p v-if="!history.visits.length" class="text-pawbby-muted text-sm mb-4">{{ $t('vet.empty') }}</p>
          <ul v-else class="mb-4 rounded-xl bg-black/20 border border-white/5 divide-y divide-white/5">
            <li v-for="visit in history.visits" :key="visit.id">
              <button @click="edit(visit)" class="w-full text-left px-4 py-3 hover:bg-white/5 transition-colors">
                <span class="flex justify-between space-x-3 text-sm">
                  <span class="text-pawbby-muted">{{ formatDate(visit.date) }}</span>
                  <span v-if="visit.weight" class="text-white/90 font-medium shrink-0">
                    {{ formatWeight(visit.weight) }} {{ unit }}
                    <span v-if="changes.get(visit.id)" class="text-pawbby-muted font-normal">({{ changes.get(visit.id) }})</span>
                  </span>
                </span>
                <span v-if="visit.reason" class="block text-white/90 font-medium break-words">{{ visit.reason }}</span>
                <span v-if="visit.notes" class="block text-sm text-pawbby-muted whitespace-pre-line break-words">{{ visit.notes }}</span>
              </button>
            </li>
          </ul>
        </template>
        <NuxtLink :to="{ path: '/vet-report', query: { petId } }" class="block mb-4 text-center text-sm font-medium text-pawbby-primary hover:text-pawbby-secondary transition-colors">{{ $t('vetReport.open') }}</NuxtLink>
        <div class="flex space-x-3">
          <button @click="emit('close')"
            class="flex-1 px-4 py-2 rounded-xl border border-white/10 text-white hover:bg-white/5 transition-colors">{{ $t('common.close') }}</button>
          <button @click="add"
            class="flex-1 px-4 py-2 rounded-xl bg-pawbby-primary text-pawbby-bg font-semibold hover:bg-pawbby-secondary transition-colors">{{ $t('vet.add') }}</button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Scatter } from 'vue-chartjs'
import { Chart as ChartJS, Tooltip, Legend, LinearScale, PointElement, LineElement } from 'chart.js'
import { useApi, type VetHistory, type VetVisit } from '~/composables/useApi'
import { getLocalYMD } from '~/utils/date'

ChartJS.register(Tooltip, Legend, LinearScale, PointElement, LineElement)

const props = defineProps<{ petId: string; petName: string; unit: 'kg' | 'lb' }>()
const emit = defineEmits<{ close: [] }>()

const INPUT = 'mt-1 w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-base text-white focus:outline-none focus:border-pawbby-primary'
const LBS = 2.20462

const api = useApi()
const { t, locale } = useI18n()
const history = ref<VetHistory | null>(null)
const form = ref<{ id?: string; date: string; weight: number | string; reason: string; notes: string } | null>(null)
const error = ref('')
const isSaving = ref(false)

const toUnit = (kg: number) => props.unit === 'lb' ? kg * LBS : kg
const formatWeight = (kg: number) => toUnit(kg).toFixed(2)
const formatDate = (date: string | number) =>
  new Date(date).toLocaleDateString(locale.value, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** The difference with the weight at the visit before, by the id of the visit. */
const changes = computed(() => {
  const weighed = (history.value?.visits || []).filter(({ weight }) => weight)
  return new Map(weighed.slice(0, -1).map(({ id, weight }, i) => {
    const change = toUnit(weight! - weighed[i + 1]!.weight!).toFixed(2)
    return [id, Number(change) > 0 ? `+${change}` : change.replace('-', '−')]
  }))
})

const chartData = computed(() => {
  const toPoint = ({ date, weight }: { date: string; weight: number | null }) => ({ x: Date.parse(date), y: Number(formatWeight(weight!)) })
  const vet = (history.value?.visits || []).filter(({ weight }) => weight).map(toPoint)
  const box = (history.value?.boxWeights || []).map(toPoint)
  if (!vet.length || vet.length + box.length < 2) return null
  return {
    datasets: [
      { label: t('vet.vet'), data: vet, backgroundColor: '#F9A826', borderColor: '#ffffff', borderWidth: 2, pointStyle: 'rectRot', pointRadius: 7, pointHoverRadius: 8 },
      ...(box.length ? [{ label: t('vet.box'), data: box, backgroundColor: '#5FB3C4', borderColor: '#5FB3C4', borderWidth: 2, showLine: true, pointRadius: box.length > 1 ? 0 : 3, pointHitRadius: 10 }] : [])
    ]
  }
})

const chartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { position: 'bottom' as const, labels: { color: '#9CA3AF', usePointStyle: true } },
    tooltip: { callbacks: { label: ({ raw }: any) => `${formatDate(raw.x)}: ${raw.y} ${props.unit}` } }
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: {
        color: '#9CA3AF',
        maxTicksLimit: 4,
        maxRotation: 0,
        callback: (time: string | number) => new Date(time).toLocaleDateString(locale.value, { year: 'numeric', month: 'short', timeZone: 'UTC' })
      }
    },
    y: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#9CA3AF' } }
  }
}))

const load = async () => {
  try {
    history.value = await api.getVetHistory(props.petId)
  } catch {
    error.value = t('vet.loadFailed')
  }
}
onMounted(load)

const add = () => {
  error.value = ''
  form.value = { date: getLocalYMD(new Date()), weight: '', reason: '', notes: '' }
}

const edit = ({ id, date, weight, reason, notes }: VetVisit) => {
  error.value = ''
  form.value = { id, date, weight: weight ? Number(formatWeight(weight)) : '', reason: reason || '', notes: notes || '' }
}

/** Send a change, and return to the list when it worked. */
const submit = async (change: () => Promise<void>, failed: string) => {
  isSaving.value = true
  error.value = ''
  try {
    await change()
    form.value = null
    await load()
  } catch {
    error.value = failed
  } finally {
    isSaving.value = false
  }
}

const save = () => {
  const { weight, ...visit } = form.value!
  const kg = weight === '' ? null : Number((Number(weight) / (props.unit === 'lb' ? LBS : 1)).toFixed(4))
  return submit(() => api.saveVetVisit({ ...visit, petId: props.petId, weight: kg }), t('vet.saveFailed'))
}

const remove = () => {
  const { id } = form.value!
  if (id && confirm(t('vet.confirmDelete'))) return submit(() => api.deleteVetVisit(id), t('vet.deleteFailed'))
}
</script>
