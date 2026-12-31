<template>
  <div class="flex flex-col min-h-screen pb-10 px-4 pt-6">
    <header class="flex items-center mb-8">
      <NuxtLink to="/settings" class="text-white hover:text-white/80 transition-colors p-2 -ml-2">
        <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
          <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
      </NuxtLink>
      <h1 class="text-xl font-bold text-white/90 flex-1 text-center pr-8">{{ $t('apiDocs.title') }}</h1>
    </header>

    <div class="space-y-8 text-white/90">
      <section class="bg-black/20 rounded-2xl p-6 border border-white/5">
        <h2 class="text-lg font-bold mb-4 text-pawbby-primary">{{ $t('apiDocs.auth.title') }}</h2>
        <p class="text-sm text-pawbby-muted mb-4">{{ $t('apiDocs.auth.intro') }}</p>
        <p class="text-sm text-pawbby-muted mb-2"><RichText :text="$t('apiDocs.auth.header')" code="bg-white/10 px-1 rounded text-white/90" /></p>
        <div class="bg-black/50 rounded-xl p-4 text-sm font-mono text-white/80 overflow-x-auto">
          Authorization: Bearer YOUR_API_KEY
        </div>
      </section>

      <section class="bg-black/20 rounded-2xl p-6 border border-white/5">
        <h2 class="text-lg font-bold mb-4 text-pawbby-primary">{{ $t('apiDocs.action.title') }}</h2>
        <div class="flex items-center gap-3 mb-4">
          <span class="bg-[#5865F2]/20 text-[#5865F2] px-2 py-1 rounded font-bold text-xs">POST</span>
          <code class="text-sm font-mono">/api/external/action</code>
        </div>
        <p class="text-sm text-pawbby-muted mb-4">{{ $t('apiDocs.action.intro') }}</p>
        
        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.requestBody') }}</h3>
        <div class="bg-black/50 rounded-xl p-4 text-sm font-mono text-white/80 overflow-x-auto mb-4 whitespace-pre">
{
  "deviceId": "YOUR_DEVICE_ID",
  "action": "clean" // "clean", "flatten", "empty", "tare", or "cancel_clean"
}
        </div>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.exampleCurl') }}</h3>
        <div class="bg-black/50 rounded-xl p-4 text-sm font-mono text-white/80 overflow-x-auto whitespace-pre">
curl -X POST http://YOUR_PAWBBY_IP:3333/api/external/action \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"deviceId": "device_id_here", "action": "clean"}'
        </div>
      </section>

      <section class="bg-black/20 rounded-2xl p-6 border border-white/5">
        <h2 class="text-lg font-bold mb-4 text-pawbby-primary">{{ $t('apiDocs.setting.title') }}</h2>
        <div class="flex items-center gap-3 mb-4">
          <span class="bg-[#5865F2]/20 text-[#5865F2] px-2 py-1 rounded font-bold text-xs">POST</span>
          <code class="text-sm font-mono">/api/external/settings</code>
        </div>
        <p class="text-sm text-pawbby-muted mb-4"><RichText :text="$t('apiDocs.setting.intro')" code="text-white/80" /></p>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.requestBody') }}</h3>
        <div class="bg-black/50 rounded-xl p-4 text-sm font-mono text-white/80 overflow-x-auto mb-4 whitespace-pre" v-pre>
{
  "deviceId": "YOUR_DEVICE_ID",
  "setting": "auto_clean_delay",
  "value": 5
}
        </div>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.setting.settings') }}</h3>
        <ul class="list-disc pl-5 text-sm text-pawbby-muted mb-4 space-y-2">
          <li><RichText :text="$t('apiDocs.setting.toggles')" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.setting.delay')" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.setting.window', { windowExample })" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.setting.litterType')" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.setting.deodorant')" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.setting.refresh')" code="text-white/80" /></li>
        </ul>
        <p class="text-xs text-pawbby-muted mb-4">{{ $t('apiDocs.setting.notSettable') }}</p>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.exampleCurl') }}</h3>
        <div class="bg-black/50 rounded-xl p-4 text-sm font-mono text-white/80 overflow-x-auto whitespace-pre" v-pre>
curl -X POST http://YOUR_PAWBBY_IP:3333/api/external/settings \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"deviceId": "device_id_here", "setting": "sleep_window", "value": {"start": "22:00", "stop": "07:00"}}'
        </div>
        <p class="text-xs text-pawbby-muted mt-3"><RichText :text="$t('apiDocs.setting.mqtt', { deviceTopic })" code="text-white/80" /></p>
      </section>

      <section class="bg-black/20 rounded-2xl p-6 border border-white/5">
        <h2 class="text-lg font-bold mb-4 text-pawbby-primary">{{ $t('apiDocs.events.title') }}</h2>
        <div class="flex items-center gap-3 mb-4">
          <span class="bg-[#3D7A41]/20 text-[#3D7A41] px-2 py-1 rounded font-bold text-xs">GET</span>
          <code class="text-sm font-mono">/api/external/events</code>
        </div>
        <p class="text-sm text-pawbby-muted mb-4">{{ $t('apiDocs.events.intro') }}</p>
        
        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.queryParameters') }}</h3>
        <ul class="list-disc pl-5 text-sm text-pawbby-muted mb-4 space-y-2">
          <li><RichText :text="$t('apiDocs.events.deviceId')" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.events.limit')" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.events.from')" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.events.to')" code="text-white/80" /></li>
        </ul>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.exampleCurl') }}</h3>
        <div class="bg-black/50 rounded-xl p-4 text-sm font-mono text-white/80 overflow-x-auto whitespace-pre">
curl "http://YOUR_PAWBBY_IP:3333/api/external/events?deviceId=device_id_here&limit=10&from=2023-10-01T00:00:00Z" \
  -H "Authorization: Bearer YOUR_API_KEY"
        </div>
      </section>

      <section class="bg-black/20 rounded-2xl p-6 border border-white/5">
        <h2 class="text-lg font-bold mb-4 text-pawbby-primary">{{ $t('apiDocs.state.title') }}</h2>
        <div class="flex items-center gap-3 mb-4">
          <span class="bg-[#3D7A41]/20 text-[#3D7A41] px-2 py-1 rounded font-bold text-xs">GET</span>
          <code class="text-sm font-mono">/api/external/state</code>
        </div>
        <p class="text-sm text-pawbby-muted mb-4"><RichText :text="$t('apiDocs.state.intro')" code="text-white/80" /></p>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.queryParameters') }}</h3>
        <ul class="list-disc pl-5 text-sm text-pawbby-muted mb-4 space-y-2">
          <li><RichText :text="$t('apiDocs.state.deviceId')" code="text-white/80" /></li>
        </ul>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.state.exampleResponse') }}</h3>
        <div class="bg-black/50 rounded-xl p-4 text-sm font-mono text-white/80 overflow-x-auto mb-4 whitespace-pre" v-pre>
{
  "id": "device_id_here",
  "name": "Litter Box",
  "deviceId": "tuya-abc-123",
  "mode": "local",
  "online": true,
  "status": "Ready",
  "wasteBin": "Normal",
  "litterLevel": "Sufficient",
  "lidOpen": false,
  "binRemoved": false,
  "todayToileted": 3,
  "todayUnknown": 1,
  "latestWeight": 4.15,
  "lastVisitPet": "Milo",
  "lastVisitAt": "2026-07-22T20:21:45.000Z",
  "deodorizerActive": true,
  "deodorizerDaysLeft": 21,
  "lastHeartbeat": "2026-07-22T20:31:45.000Z",
  "settings": {
    "autoClean": true,
    "softClumps": false,
    "sleepEnabled": true,
    "sleepStart": "22:00",
    "sleepStop": "08:30",
    "autoCleanDelayMin": 5,
    "litterType": 0,
    "autoOffScreen": true,
    "childLock": false,
    "weightUnit": "kg",
    "deodorantDays": 21
  },
  "settingsUpdatedAt": "2026-07-22T20:31:45.000Z",
  "pets": [
    {
      "id": "pet_id_here",
      "name": "Milo",
      "profileWeight": 4.2,
      "lastUsedAt": "2026-07-22T20:21:45.000Z",
      "latestWeight": 4.15,
      "lastDuration": 95,
      "visitsToday": 2
    }
  ]
}
        </div>
        <p class="text-xs text-pawbby-muted mb-4"><RichText :text="$t('apiDocs.state.pets')" code="text-white/80" /></p>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.exampleCurl') }}</h3>
        <div class="bg-black/50 rounded-xl p-4 text-sm font-mono text-white/80 overflow-x-auto whitespace-pre">
curl "http://YOUR_PAWBBY_IP:3333/api/external/state?deviceId=device_id_here" \
  -H "Authorization: Bearer YOUR_API_KEY"
        </div>
      </section>

      <section class="bg-black/20 rounded-2xl p-6 border border-white/5">
        <h2 class="text-lg font-bold mb-4 text-pawbby-primary">{{ $t('apiDocs.ha.title') }}</h2>
        <p class="text-sm text-pawbby-muted mb-4"><RichText :text="$t('apiDocs.ha.intro')" code="bg-white/10 px-1 rounded text-white/90" /></p>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.ha.sensors') }}</h3>
        <div class="bg-black/50 rounded-xl p-4 text-sm font-mono text-white/80 overflow-x-auto mb-4 whitespace-pre" v-pre>
rest:
  - resource: "http://YOUR_PAWBBY_IP:3333/api/external/state?deviceId=YOUR_DEVICE_ID"
    scan_interval: 60
    headers:
      Authorization: "Bearer YOUR_API_KEY"
    sensor:
      - name: "Litter Box Status"
        value_template: "{{ value_json.status }}"
      - name: "Litter Box Waste Bin"
        value_template: "{{ value_json.wasteBin }}"
      - name: "Litter Box Litter Level"
        value_template: "{{ value_json.litterLevel }}"
      - name: "Litter Box Visits Today"
        value_template: "{{ value_json.todayToileted }}"
        unit_of_measurement: "visits"
        state_class: total_increasing
      - name: "Litter Box Last Visit Weight"
        value_template: "{{ value_json.latestWeight }}"
        unit_of_measurement: "kg"
        device_class: weight
        state_class: measurement
      - name: "Litter Box Last Visit Pet"
        value_template: "{{ value_json.lastVisitPet }}"
      - name: "Litter Box Deodorizer Days Left"
        value_template: "{{ value_json.deodorizerDaysLeft }}"
        unit_of_measurement: "days"
    binary_sensor:
      - name: "Litter Box Online"
        value_template: "{{ 'on' if value_json.online else 'off' }}"
        device_class: connectivity
      - name: "Litter Box Lid Open"
        value_template: "{{ 'on' if value_json.lidOpen else 'off' }}"
        device_class: opening
      - name: "Litter Box Waste Bin Full"
        value_template: "{{ 'on' if value_json.wasteBin == 'Full' else 'off' }}"
        device_class: problem
        </div>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.ha.buttons') }}</h3>
        <div class="bg-black/50 rounded-xl p-4 text-sm font-mono text-white/80 overflow-x-auto mb-4 whitespace-pre" v-pre>
rest_command:
  pawbby_clean:
    url: "http://YOUR_PAWBBY_IP:3333/api/external/action"
    method: POST
    headers:
      Authorization: "Bearer YOUR_API_KEY"
      Content-Type: "application/json"
    payload: '{"deviceId": "YOUR_DEVICE_ID", "action": "clean"}'
  pawbby_flatten:
    url: "http://YOUR_PAWBBY_IP:3333/api/external/action"
    method: POST
    headers:
      Authorization: "Bearer YOUR_API_KEY"
      Content-Type: "application/json"
    payload: '{"deviceId": "YOUR_DEVICE_ID", "action": "flatten"}'
  pawbby_empty:
    url: "http://YOUR_PAWBBY_IP:3333/api/external/action"
    method: POST
    headers:
      Authorization: "Bearer YOUR_API_KEY"
      Content-Type: "application/json"
    payload: '{"deviceId": "YOUR_DEVICE_ID", "action": "empty"}'
  pawbby_tare:
    url: "http://YOUR_PAWBBY_IP:3333/api/external/action"
    method: POST
    headers:
      Authorization: "Bearer YOUR_API_KEY"
      Content-Type: "application/json"
    payload: '{"deviceId": "YOUR_DEVICE_ID", "action": "tare"}'
  pawbby_cancel_clean:
    url: "http://YOUR_PAWBBY_IP:3333/api/external/action"
    method: POST
    headers:
      Authorization: "Bearer YOUR_API_KEY"
      Content-Type: "application/json"
    payload: '{"deviceId": "YOUR_DEVICE_ID", "action": "cancel_clean"}'
        </div>
        <p class="text-xs text-pawbby-muted"><RichText :text="$t('apiDocs.ha.commands')" code="text-white/80" /></p>
        <p class="text-xs text-pawbby-primary/90 mt-2"><RichText :text="$t('apiDocs.ha.actions')" code="text-white/80" /></p>
      </section>

      <section class="bg-black/20 rounded-2xl p-6 border border-white/5">
        <h2 class="text-lg font-bold mb-4 text-pawbby-primary">{{ $t('apiDocs.mqtt.title') }}</h2>
        <p class="text-sm text-pawbby-muted mb-4"><RichText :text="$t('apiDocs.mqtt.intro')" link="text-pawbby-primary underline" /></p>
        <p class="text-sm text-pawbby-muted mb-4"><RichText :text="$t('apiDocs.mqtt.discovery')" code="bg-white/10 px-1 rounded text-white/90" /></p>

        <h3 class="font-bold text-sm mb-2 text-white/80"><RichText :text="$t('apiDocs.mqtt.eventEntity', { entityName })" code="font-mono text-xs" /></h3>
        <p class="text-sm text-pawbby-muted mb-3">{{ $t('apiDocs.mqtt.eventEntityIntro') }}</p>
        <div class="bg-black/40 rounded-xl p-4 text-xs font-mono text-white/80 mb-4 overflow-x-auto">
          <p class="font-bold text-pawbby-primary mb-2">{{ $t('apiDocs.mqtt.eventTypes') }}</p>
          <ul class="list-disc pl-5 space-y-1 text-white/70">
            <li><RichText :text="$t('apiDocs.mqtt.toileted')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.quickVisit')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.clean')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.cleanCompleted')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.flatten')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.empty')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.deodorizer')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.binFull')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.binRemoved')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.lid')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.drum')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.litter')" code="text-white" /></li>
            <li><RichText :text="$t('apiDocs.mqtt.connection')" code="text-white" /></li>
          </ul>
        </div>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.mqtt.automation') }}</h3>
        <div class="bg-black/50 rounded-xl p-4 text-sm font-mono text-white/80 overflow-x-auto mb-4 whitespace-pre" v-pre>
alias: "Pawbby: Cat Visit Alert"
trigger:
  - platform: state
    entity_id: event.pawbby_litter_box_event
    attribute: event_type
    to: "toileted"
action:
  - service: notify.notify
    data:
      title: "🐾 Litter Box Visit"
      message: >-
        {{ state_attr('event.pawbby_litter_box_event', 'pet') or 'A cat' }}
        used the box ({{ state_attr('event.pawbby_litter_box_event', 'weight') }} kg,
        {{ state_attr('event.pawbby_litter_box_event', 'duration') }}s).
        </div>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.mqtt.topics') }}</h3>
        <div class="bg-black/50 rounded-xl p-4 text-xs font-mono text-white/80 overflow-x-auto mb-4 space-y-3">
          <div>
            <span class="text-pawbby-primary font-bold">{{ $t('apiDocs.mqtt.eventStream') }}</span>
            <p class="text-white/70"><RichText :text="$t('apiDocs.mqtt.eventStreamTopics', { eventTopic })" /></p>
            <p class="text-white/50 text-[11px] mt-1">Payload: <code>{"event_type": "toileted", "deviceId": "...", "deviceName": "...", "pet": "Milo", "weight": 4.15, "duration": 95, "timestamp": "..."}</code></p>
          </div>
          <div>
            <span class="text-pawbby-primary font-bold">{{ $t('apiDocs.mqtt.liveState') }}</span>
            <p class="text-white/70"><RichText :text="$t('apiDocs.mqtt.liveStateTopic', { stateTopic })" /></p>
          </div>
          <div>
            <span class="text-pawbby-primary font-bold">{{ $t('apiDocs.mqtt.catTelemetry') }}</span>
            <p class="text-white/70"><RichText :text="$t('apiDocs.mqtt.catTelemetryTopic', { petTopic })" /></p>
          </div>
          <div>
            <span class="text-pawbby-primary font-bold">{{ $t('apiDocs.mqtt.availability') }}</span>
            <p class="text-white/70"><code>pawbby/status</code> &rarr; <code>online</code> / <code>offline</code></p>
          </div>
          <div>
            <span class="text-pawbby-primary font-bold">{{ $t('apiDocs.mqtt.actionControl') }}</span>
            <p class="text-white/70"><RichText :text="$t('apiDocs.mqtt.actionControlTopic', { commandTopic })" /></p>
            <p class="text-white/50 text-[11px] mt-1"><RichText :text="$t('apiDocs.mqtt.actionPayload')" /></p>
          </div>
        </div>

        <h3 class="font-bold text-sm mb-2 text-white/80">{{ $t('apiDocs.mqtt.entities') }}</h3>
        <ul class="list-disc pl-5 text-sm text-pawbby-muted space-y-1 mb-2">
          <li><RichText :text="$t('apiDocs.mqtt.entityEvent', { deviceEntity })" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.mqtt.entitySensors')" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.mqtt.entityBinary')" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.mqtt.entityButtons')" /></li>
          <li><RichText :text="$t('apiDocs.mqtt.entityCats')" code="text-white/80" /></li>
          <li><RichText :text="$t('apiDocs.mqtt.entityHealth')" code="text-white/80" /></li>
        </ul>
      </section>
    </div>
  </div>
</template>

<script setup>
definePageMeta({
  layout: 'detail'
})
</script>
