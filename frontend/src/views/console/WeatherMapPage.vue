<template>
  <section class="weather-map-page">
    <a-tabs v-model:activeKey="activeTab">
      <a-tab-pane key="weather" tab="天气">
        <WeatherPanel
          v-if="activeTab === 'weather'"
          ref="weatherPanel"
          standalone
          :prefs="prefs"
          :report="report"
          :loading="loading"
          :error="error"
          @refresh="load(true)"
        />
        <section v-if="activeTab === 'weather' && favorites.length" class="weather-map-favorites">
          <strong>关注城市</strong>
          <WeatherRow v-for="code in favorites" :key="code" :city="code" @click="weatherPanel?.previewCity(code)" />
        </section>
      </a-tab-pane>
      <a-tab-pane key="route" tab="路线规划">
        <RouteTool />
      </a-tab-pane>
    </a-tabs>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import WeatherPanel from '@/components/weather/WeatherPanel.vue'
import WeatherRow from '@/components/weather/WeatherRow.vue'
import RouteTool from '@/components/weather/RouteTool.vue'
import { useWeather } from '@/components/weather/useWeather'
import { weatherPreferences } from '@/components/weather/weather'

const route = useRoute()
const auth = useAuthStore()
const prefs = computed(() => weatherPreferences(auth.user?.weather))
const weatherPanel = ref(null)
const activeTab = ref(route.query.view === 'route' ? 'route' : 'weather')
const city = computed(() => activeTab.value === 'weather' ? prefs.value.city : '')
const { report, error, loading, load } = useWeather(city)
const favorites = computed(() => prefs.value.favorites.filter(code => code !== city.value))

watch(() => route.query.view, view => {
  activeTab.value = view === 'route' ? 'route' : 'weather'
})
</script>

<style scoped>
.weather-map-page { min-width: 0; min-height: 0; height: 100%; padding: 14px 18px; overflow: auto; background: var(--console-surface); color: var(--console-text); }
.weather-map-favorites { display: grid; gap: 8px; margin-top: 22px; }
.weather-map-favorites > strong { font-size: 14px; color: var(--console-text); }
@media (max-width: 640px) { .weather-map-page { padding: 10px 12px; } }
</style>
