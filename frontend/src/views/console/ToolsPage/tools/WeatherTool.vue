<template>
  <section class="tool-panel weather-tool">
    <div class="tool-panel__toolbar">
      <CityPicker v-model="city" />
      <a-button :disabled="!city" :loading="loading" @click="load(true)">刷新实况</a-button>
    </div>
    <div v-if="!city">选择城市查看近期天气。关注城市可在个人信息的界面偏好中设置。</div>
    <span v-if="error" role="status">{{ error }}{{ report ? '，当前显示上次结果' : '' }}</span>
    <WeatherReport v-if="report" :report="report" :motion="prefs.motion" :tint="prefs.tint" />
    <template v-if="favorites.length">
      <strong>关注城市</strong>
      <WeatherRow v-for="code in favorites" :key="code" :city="code" @click="city = code" />
    </template>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import CityPicker from '@/components/weather/CityPicker.vue'
import WeatherReport from '@/components/weather/WeatherReport.vue'
import WeatherRow from '@/components/weather/WeatherRow.vue'
import { useWeather } from '@/components/weather/useWeather'
import { weatherPreferences } from '@/components/weather/weather'

const auth = useAuthStore()
const prefs = computed(() => weatherPreferences(auth.user?.weather))
const city = ref(prefs.value.city)
const favorites = computed(() => prefs.value.favorites.filter(code => code !== city.value))
const { report, loading, error, load } = useWeather(city)
</script>

<style scoped>
.weather-tool { display: grid; gap: 16px; color: var(--console-text-secondary); }
.tool-panel__toolbar { display: flex; gap: 10px; }
.weather-tool .city-picker { max-width: 360px; flex: 1; min-width: 140px; }
</style>
