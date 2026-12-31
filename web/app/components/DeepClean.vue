<template>
  <div class="bg-pawbby-card border border-white/10 rounded-2xl p-5">
    <div class="flex items-center justify-between">
      <div class="flex items-center space-x-4 min-w-0">
        <div class="bg-[#2A6372] p-3 rounded-xl text-white shrink-0">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 3.5s6 6.2 6 10.5a6 6 0 01-12 0c0-4.3 6-10.5 6-10.5z" />
          </svg>
        </div>
        <div class="text-left min-w-0">
          <h4 class="text-white font-semibold">{{ $t('litter.deepClean.title') }}</h4>
          <p class="text-pawbby-muted text-xs mt-0.5">{{ $t('litter.deepClean.description') }}</p>
        </div>
      </div>
      <select :value="device.deepCleanVisits ?? ''" :disabled="isSaving" :aria-label="$t('litter.deepClean.title')" @change="setVisits"
        class="ml-4 bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-pawbby-primary disabled:opacity-50">
        <option value="">{{ $t('settings.disabled') }}</option>
        <option v-for="n in options" :key="n" :value="n">{{ $t('litter.deepClean.visits', { n }) }}</option>
      </select>
    </div>

    <div v-if="device.deepCleanVisits && device.deepCleanCount != null" class="mt-4">
      <div class="h-2 rounded-full bg-white/10 overflow-hidden">
        <div :class="[isDue ? 'bg-amber-400' : 'bg-pawbby-primary', 'h-full rounded-full']"
          :style="{ width: `${Math.min(100, device.deepCleanCount / device.deepCleanVisits * 100)}%` }"></div>
      </div>
      <div class="flex items-center justify-between mt-3">
        <p :class="[isDue ? 'text-amber-400' : 'text-pawbby-muted', 'text-xs']">
          {{ $t('litter.deepClean.progress', { count: device.deepCleanCount, total: device.deepCleanVisits, date: new Date(device.deepCleanedAt!).toLocaleDateString(locale) }) }}
        </p>
        <button @click="markCleaned" :disabled="isSaving"
          class="ml-4 px-4 py-2 bg-white/10 text-white font-semibold rounded-xl hover:bg-white/20 transition-colors disabled:opacity-50 text-sm shrink-0">
          {{ $t('litter.deepClean.done') }}
        </button>
      </div>
    </div>
    <p v-if="error" class="text-[#D84C4C] text-xs mt-3">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { useApi, type Device } from '~/composables/useApi'

const props = defineProps<{ device: Device }>()
const emit = defineEmits<{ changed: [] }>()

const api = useApi()
const { t, locale } = useI18n()
const isSaving = ref(false)
const error = ref('')

const isDue = computed(() => (props.device.deepCleanCount ?? 0) >= (props.device.deepCleanVisits ?? Infinity))
// Another number can be set through the API
const options = computed(() => [...new Set([50, 100, 150, 200, 300, 500, props.device.deepCleanVisits || 50])].sort((a, b) => a - b))

const save = async (change: { deepCleanVisits?: number | null; deepCleaned?: true }) => {
  isSaving.value = true
  error.value = ''
  try {
    await api.updateDevice(props.device.id, change)
    emit('changed')
  } catch {
    error.value = t('litter.deepClean.saveFailed')
  } finally {
    isSaving.value = false
  }
}

const setVisits = (event: Event) => save({ deepCleanVisits: Number((event.target as HTMLSelectElement).value) || null })
const markCleaned = () => {
  if (confirm(t('litter.deepClean.confirm'))) return save({ deepCleaned: true })
}
</script>
