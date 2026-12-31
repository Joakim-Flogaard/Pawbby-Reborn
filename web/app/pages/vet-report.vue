<template>
  <div class="min-h-screen bg-white text-gray-900 font-sans">
    <main class="max-w-3xl mx-auto p-6 print:p-0 print:max-w-none">
      <div class="flex flex-wrap items-center gap-3 mb-6 pb-4 border-b border-gray-200 print:hidden">
        <NuxtLink to="/profile" class="px-4 py-2 rounded-xl border border-gray-300 hover:bg-gray-100 transition-colors">{{ $t('common.back') }}</NuxtLink>
        <select v-model="days" :aria-label="$t('vetReport.period')" class="px-3 py-2 rounded-xl border border-gray-300 bg-white">
          <option v-for="(months, value) in PERIODS" :key="value" :value="Number(value)">{{ $t('vetReport.months', { n: months }) }}</option>
        </select>
        <button @click="print" :disabled="!report" class="ml-auto px-4 py-2 rounded-xl bg-[#3D7A41] text-white font-semibold hover:bg-[#2f6133] transition-colors disabled:opacity-50">{{ $t('vetReport.print') }}</button>
      </div>

      <p v-if="error" class="text-red-700">{{ error }}</p>
      <p v-else-if="!report" class="text-gray-600">{{ $t('common.loading') }}</p>
      <template v-else>
        <h1 class="text-2xl font-bold">{{ report.pet.name }}</h1>
        <p class="text-gray-600">
          <template v-if="report.pet.birthDate">{{ $t('vetReport.born', { date: formatDate(report.pet.birthDate) }) }} · </template>{{ formatDate(report.from) }} – {{ formatDate(report.to) }}
        </p>

        <h2 class="text-lg font-bold mt-6 mb-2">{{ $t('vetReport.litterBox') }}</h2>
        <p v-if="!report.total.visits" class="text-gray-600">{{ $t('vetReport.noVisits') }}</p>
        <template v-else>
          <div v-if="chartData" class="h-56 mb-4 break-inside-avoid">
            <Scatter :data="chartData" :options="chartOptions" />
          </div>
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b-2 border-gray-300 text-right">
                <th class="py-1 text-left">{{ $t(report.byWeek ? 'vetReport.week' : 'vetReport.month') }}</th>
                <th class="py-1 pl-2">{{ $t('vetReport.visits') }}</th>
                <th class="py-1 pl-2">{{ $t('vetReport.perDay') }}</th>
                <th class="py-1 pl-2">{{ $t('vetReport.weight') }}</th>
                <th class="py-1 pl-2">{{ $t('vetReport.duration') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.label" :class="['border-b border-gray-200 text-right break-inside-avoid', row.isTotal && 'font-bold']">
                <td class="py-1 text-left">{{ row.label }}</td>
                <td class="py-1 pl-2">{{ row.visits }}</td>
                <td class="py-1 pl-2">{{ row.visitsPerDay?.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) ?? '–' }}</td>
                <td class="py-1 pl-2">{{ row.weight ? formatWeight(row.weight) : '–' }}</td>
                <td class="py-1 pl-2">{{ row.duration ? $t('common.seconds', { n: Math.round(row.duration) }) : '–' }}</td>
              </tr>
            </tbody>
          </table>
          <p class="text-xs text-gray-600 mt-2">{{ $t('vetReport.explanation') }}</p>
        </template>

        <h2 class="text-lg font-bold mt-6 mb-2">{{ $t('vetReport.alerts') }}</h2>
        <p v-if="!report.alerts.length" class="text-gray-600 text-sm">{{ $t('vetReport.noAlerts') }}</p>
        <ul v-else class="text-sm">
          <li v-for="(alert, i) in report.alerts" :key="i" class="flex space-x-4 py-1 border-b border-gray-200 break-inside-avoid">
            <span class="shrink-0 text-gray-600">{{ formatDate(alert.date) }}</span>
            <span>{{ describeAlert(alert) }}</span>
          </li>
        </ul>

        <h2 class="text-lg font-bold mt-6 mb-2">{{ $t('vetReport.vetVisits') }}</h2>
        <p v-if="!report.vetVisits.length" class="text-gray-600 text-sm">{{ $t('vetReport.noVetVisits') }}</p>
        <ul v-else class="text-sm">
          <li v-for="visit in report.vetVisits" :key="visit.id" class="py-2 border-b border-gray-200 break-inside-avoid">
            <p class="flex justify-between">
              <span><span class="text-gray-600">{{ formatDate(visit.date) }}</span> <b class="ml-2">{{ visit.reason }}</b></span>
              <span v-if="visit.weight" class="shrink-0 ml-4">{{ formatWeight(visit.weight) }}</span>
            </p>
            <p v-if="visit.notes" class="whitespace-pre-line break-words">{{ visit.notes }}</p>
          </li>
        </ul>
        <p class="text-xs text-gray-600 mt-6">Pawbby Reborn</p>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
import { Scatter } from 'vue-chartjs'
import { Chart as ChartJS, Tooltip, Legend, LinearScale, PointElement, LineElement } from 'chart.js'
import { useApi, type DeviceLog, type VetReport } from '~/composables/useApi'

definePageMeta({ layout: false })
ChartJS.register(Tooltip, Legend, LinearScale, PointElement, LineElement)

const PERIODS = { 91: 3, 182: 6, 365: 12 } // Days and months
const LBS = 2.20462

const api = useApi()
const route = useRoute()
const { t, locale } = useI18n()
const eventText = useEventText()
const report = ref<VetReport | null>(null)
const unit = ref<'kg' | 'lb'>('kg')
const days = ref(182)
const error = ref('')

useHead({ title: () => report.value ? `${report.value.pet.name} – ${report.value.to}` : '' }) // The name of the PDF

const toUnit = (kg: number) => unit.value === 'lb' ? kg * LBS : kg
const formatWeight = (kg: number) => `${toUnit(kg).toFixed(2)} ${unit.value}`
const formatDate = (date: string | number) =>
  new Date(date).toLocaleDateString(locale.value, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' })
const formatPeriod = (date: string) => report.value!.byWeek ? formatDate(date)
  : new Date(date).toLocaleDateString(locale.value, { year: 'numeric', month: 'long', timeZone: 'UTC' })

const rows = computed(() => [
  ...report.value!.periods.map((period) => ({ ...period, label: formatPeriod(period.start), isTotal: false })),
  { ...report.value!.total, label: t('vetReport.total'), isTotal: true }
])

const describeAlert = ({ type, weight, details }: VetReport['alerts'][number]) => eventText({
  type,
  weight: weight ? formatWeight(weight) : undefined,
  details: { ...details, from: details.fromWeight && formatWeight(details.fromWeight) }
} as unknown as DeviceLog, report.value!.pet.name)

const chartData = computed(() => {
  const { from, to, byWeek, periods, vetVisits } = report.value!
  const half = (byWeek ? 3.5 : 15) * 24 * 3600 * 1000 // An average belongs in the middle of its week or month
  const toPoint = (date: string, weight: number) => ({ x: Date.parse(date), y: Number(toUnit(weight).toFixed(2)) })
  const box = periods.flatMap(({ start, weight }) => {
    const middle = Math.min(Math.max(Date.parse(start) + half, Date.parse(from)), Date.parse(to))
    return weight ? [{ ...toPoint(start, weight), x: middle }] : []
  })
  const vet = vetVisits.flatMap(({ date, weight }) => weight && date >= from ? [toPoint(date, weight)] : [])
  if (box.length + vet.length < 2) return null
  return {
    datasets: [
      { label: t('vet.box'), data: box, borderColor: '#2A6372', backgroundColor: '#2A6372', borderWidth: 2, showLine: true },
      ...(vet.length ? [{ label: t('vet.vet'), data: vet, borderColor: '#111827', backgroundColor: '#F9A826', borderWidth: 1, pointStyle: 'rectRot', pointRadius: 7 }] : [])
    ]
  }
})

const chartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: false as const, // Or it can be printed half drawn
  plugins: {
    legend: { position: 'bottom' as const, labels: { color: '#374151', usePointStyle: true } },
    tooltip: { callbacks: { label: ({ raw }: any) => `${formatDate(raw.x)}: ${raw.y} ${unit.value}` } }
  },
  scales: {
    x: { min: Date.parse(report.value!.from), max: Date.parse(report.value!.to), grid: { display: false }, ticks: { color: '#374151', maxTicksLimit: 6, maxRotation: 0, callback: (time: string | number) => formatDate(time) } },
    y: { title: { display: true, text: `${t('vetReport.weight')} (${unit.value})`, color: '#374151' }, grid: { color: '#E5E7EB' }, ticks: { color: '#374151' } }
  }
}))

const load = async () => {
  const wanted = days.value
  error.value = ''
  try {
    const [user, result] = await Promise.all([api.getUser(), api.getVetReport(String(route.query.petId || ''), wanted)])
    if (wanted !== days.value) return // Another period was chosen
    unit.value = user.weightUnit === 'lb' ? 'lb' : 'kg'
    report.value = result
  } catch {
    error.value = t('vetReport.loadFailed')
  }
}
onMounted(load)
watch(days, load)

const print = () => window.print()
</script>

<style>
@page {
  margin: 15mm;
}

@media print {
  body {
    background: white !important;
  }
}
</style>
