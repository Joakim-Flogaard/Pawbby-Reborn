<template>
  <div>
    <button @click="openModal" class="w-full flex items-center justify-between text-white/90 hover:text-white group">
      <div class="flex items-center space-x-4">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 text-pawbby-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
        </svg>
        <span class="font-medium text-lg">{{ $t('oidc.title') }}</span>
      </div>
      <div class="flex items-center space-x-2">
        <span class="text-sm text-pawbby-mutedDark group-hover:text-pawbby-muted transition-colors">{{ config?.enabled ? $t('settings.enabled') : $t('settings.setup') }}</span>
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-pawbby-mutedDark group-hover:text-pawbby-muted transition-colors" viewBox="0 0 20 20" fill="currentColor">
          <path fill-rule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clip-rule="evenodd" />
        </svg>
      </div>
    </button>

    <div v-if="showModal" class="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
      <form @submit.prevent="save" class="bg-pawbby-card rounded-3xl p-6 w-full max-w-sm border border-white/10 relative overflow-hidden animate-fade-in-up max-h-[90vh] overflow-y-auto no-scrollbar">
        <h3 class="text-xl font-bold text-white mb-2">{{ $t('oidc.title') }}</h3>
        <p class="text-xs text-pawbby-muted mb-6">{{ $t('oidc.description') }}</p>
        <div class="space-y-4">
          <label class="flex items-center justify-between text-sm text-white/90 cursor-pointer">
            <span class="font-medium">{{ $t('oidc.enable') }}</span>
            <input type="checkbox" v-model="form.enabled" class="accent-pawbby-primary w-5 h-5 rounded" />
          </label>
          <div>
            <label for="oidc-provider-name" class="block text-sm text-pawbby-muted mb-1">{{ $t('oidc.providerName') }}</label>
            <input id="oidc-provider-name" v-model="form.providerName" type="text" placeholder="SSO"
              class="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-pawbby-primary" />
          </div>
          <div>
            <label for="oidc-issuer" class="block text-sm text-pawbby-muted mb-1">{{ $t('oidc.issuer') }}</label>
            <input id="oidc-issuer" v-model="form.issuer" type="url" required placeholder="https://auth.example.com/application/o/pawbby/"
              class="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-pawbby-primary" />
            <p v-if="form.issuer.startsWith('http://')" class="text-xs text-amber-400 mt-1">{{ $t('oidc.insecureIssuer') }}</p>
          </div>
          <div>
            <label for="oidc-client-id" class="block text-sm text-pawbby-muted mb-1">{{ $t('oidc.clientId') }}</label>
            <input id="oidc-client-id" v-model="form.clientId" type="text" required autocomplete="off"
              class="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-pawbby-primary" />
          </div>
          <div>
            <label for="oidc-client-secret" class="block text-sm text-pawbby-muted mb-1">{{ $t('oidc.clientSecret') }}</label>
            <input id="oidc-client-secret" v-model="form.clientSecret" type="password" :required="!hasSavedSecret" autocomplete="new-password" :placeholder="hasSavedSecret ? $t('oidc.clientSecretSaved') : ''"
              class="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-pawbby-primary" />
          </div>
          <div>
            <label for="oidc-dashboard-url" class="block text-sm text-pawbby-muted mb-1">{{ $t('oidc.dashboardUrl') }}</label>
            <input id="oidc-dashboard-url" v-model="form.dashboardUrl" type="url" required
              class="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-pawbby-primary" />
            <p class="text-xs text-pawbby-muted mt-1">{{ $t('oidc.dashboardUrlHint') }}</p>
          </div>
          <div>
            <p class="text-sm text-pawbby-muted mb-1">{{ $t('oidc.callbackUrl') }}</p>
            <p class="text-xs text-white/90 break-all select-all">{{ callbackUrl }}</p>
          </div>
          <label class="flex items-center justify-between text-sm text-white/90 cursor-pointer">
            <span>
              <span class="font-medium">{{ $t('oidc.autoCreateUsers') }}</span>
              <span class="block text-xs text-pawbby-muted mt-1 pr-4">{{ $t('oidc.autoCreateUsersHint') }}</span>
            </span>
            <input type="checkbox" v-model="form.autoCreateUsers" class="accent-pawbby-primary w-5 h-5 rounded shrink-0" />
          </label>

          <div>
            <label for="oidc-admin-group" class="block text-sm text-pawbby-muted mb-1">{{ $t('oidc.adminGroup') }}</label>
            <input id="oidc-admin-group" v-model="form.adminGroup" type="text"
              class="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-pawbby-primary" />
            <p class="text-xs text-pawbby-muted mt-1">{{ $t('oidc.adminGroupHint') }}</p>
          </div>
          <div>
            <label for="oidc-allowed-group" class="block text-sm text-pawbby-muted mb-1">{{ $t('oidc.allowedGroup') }}</label>
            <input id="oidc-allowed-group" v-model="form.allowedGroup" type="text"
              class="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-pawbby-primary" />
            <p class="text-xs text-pawbby-muted mt-1">{{ $t('oidc.allowedGroupHint') }}</p>
          </div>
          <div>
            <label for="oidc-groups-claim" class="block text-sm text-pawbby-muted mb-1">{{ $t('oidc.groupsClaim') }}</label>
            <input id="oidc-groups-claim" v-model="form.groupsClaim" type="text" placeholder="groups"
              class="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-pawbby-primary" />
          </div>

          <button type="button" @click="testConnection" :disabled="isTesting || !form.issuer"
            class="w-full py-3 bg-pawbby-primary/10 text-[#3D7A41] font-semibold rounded-xl hover:bg-pawbby-primary/20 transition-colors disabled:opacity-50 text-sm">
            {{ isTesting ? $t('oidc.testing') : $t('oidc.testConnection') }}
          </button>
          <p v-if="errorMsg" class="text-[#D84C4C] text-xs break-words">{{ errorMsg }}</p>
          <p v-if="successMsg" class="text-[#3D7A41] text-xs">{{ successMsg }}</p>
        </div>
        <div class="flex space-x-3 mt-6">
          <button type="button" @click="showModal = false"
            class="flex-1 py-3 bg-white/5 text-white font-bold rounded-xl hover:bg-white/10 transition-colors">{{ $t('common.close') }}</button>
          <button type="submit" :disabled="isSaving"
            class="flex-1 py-3 rounded-xl bg-pawbby-primary text-pawbby-bg font-bold hover:bg-pawbby-secondary transition-colors disabled:opacity-50">{{ $t('common.save') }}</button>
        </div>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useI18n } from '#imports'
import { useApi, type OidcConfig } from '~/composables/useApi'

const { t } = useI18n()
const errorText = useErrorText()
const api = useApi()

const config = ref<OidcConfig | null>(null)
const showModal = ref(false)
const isSaving = ref(false)
const isTesting = ref(false)
const errorMsg = ref('')
const successMsg = ref('')
const EMPTY_CONFIG: OidcConfig = {
  enabled: true,
  providerName: '',
  issuer: '',
  clientId: '',
  clientSecret: '',
  dashboardUrl: '',
  autoCreateUsers: true,
  groupsClaim: '',
  adminGroup: '',
  allowedGroup: ''
}
const form = ref<OidcConfig>({ ...EMPTY_CONFIG })

const callbackUrl = computed(() => `${form.value.dashboardUrl.trim().replace(/\/+$/, '')}/api/auth/oidc/callback`)

// The secret has to be entered again for another provider
const hasSavedSecret = computed(() => config.value?.issuer === form.value.issuer)

const loadConfig = async () => {
  config.value = await api.getOidcConfig()
}

onMounted(() => {
  loadConfig()
})

const openModal = () => {
  form.value = {
    ...(config.value || { ...EMPTY_CONFIG, dashboardUrl: window.location.origin }),
    clientSecret: ''
  }
  errorMsg.value = ''
  successMsg.value = ''
  showModal.value = true
}

const save = async () => {
  isSaving.value = true
  errorMsg.value = ''
  successMsg.value = ''
  try {
    await api.updateOidcConfig(form.value)
    await loadConfig()
    form.value.clientSecret = ''
    successMsg.value = t('oidc.saved')
  } catch (err: any) {
    errorMsg.value = errorText(err, t('common.error'))
  } finally {
    isSaving.value = false
  }
}

const testConnection = async () => {
  isTesting.value = true
  errorMsg.value = ''
  successMsg.value = ''
  try {
    await api.testOidcProvider(form.value.issuer)
    successMsg.value = t('oidc.testSuccess')
  } catch (err: any) {
    errorMsg.value = errorText(err, t('common.error'))
  } finally {
    isTesting.value = false
  }
}
</script>
