<template>
  <section class="tool-panel route-tool">
    <div class="fields">
      <label>起点<a-input v-model:value="from" placeholder="城市和出发地点" allow-clear :maxlength="100" /></label>
      <a-tooltip title="交换起终点">
        <a-button aria-label="交换起终点" @click="swap"><template #icon><ArrowLeftRight :size="16" /></template></a-button>
      </a-tooltip>
      <label>终点<a-input v-model:value="to" placeholder="城市和目的地点" allow-clear :maxlength="100" /></label>
    </div>
    <div class="actions">
      <a-radio-group v-model:value="mode">
        <a-radio-button value="car">驾车</a-radio-button>
        <a-radio-button value="bus">公交</a-radio-button>
        <a-radio-button value="walk">步行</a-radio-button>
        <a-radio-button value="ride">骑行</a-radio-button>
      </a-radio-group>
      <a-button type="primary" :loading="busy" :disabled="from.trim().length < 2 || to.trim().length < 2" @click="resolve">
        查询地点
      </a-button>
    </div>
    <small>查询时将起终点发送至高德，地址不保存。骑行路线需在移动端查看。</small>
    <span v-if="error" role="status">{{ error }}</span>
    <template v-if="points">
      <div v-for="(rows, index) in points" :key="index">
        <strong>{{ index ? '确认终点' : '确认起点' }}</strong>
        <a-radio-group v-model:value="chosen[index]" class="choices">
          <a-radio v-for="(place, n) in rows" :key="n" :value="n">{{ place.name }} · {{ place.level }}</a-radio>
        </a-radio-group>
      </div>
      <a v-if="url" :href="url" rel="noopener noreferrer" target="_blank">在高德地图打开路线 ↗</a>
      <span v-else>起终点坐标相同，请填写更具体的地点。</span>
    </template>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowLeftRight } from '@lucide/vue'
import { getDistricts, findPlaces } from '@/services/location'
import { routeUrl } from '@/components/weather/weather'

const route = useRoute()
const from = ref('')
const to = ref('')
const mode = ref('car')
const chosen = ref([0, 0])
const points = ref(null)
const busy = ref(false)
const error = ref('')
let revision = 0
const url = computed(() => points.value && routeUrl(points.value[0][chosen.value[0]], points.value[1][chosen.value[1]], mode.value))

watch([from, to], () => {
  revision++
  points.value = null
  busy.value = false
  error.value = ''
}, { flush: 'sync' })

watch(() => route.query.city, async city => {
  if (!city) return
  const current = revision
  const cities = await getDistricts().catch(() => [])
  if (revision === current && route.query.city === city) {
    to.value = cities.find(row => row.value === city)?.label.replaceAll(' / ', '') || ''
  }
}, { immediate: true })

function swap() {
  const start = from.value
  from.value = to.value
  to.value = start
}
async function resolve() {
  const id = ++revision
  points.value = null
  error.value = ''
  busy.value = true
  try {
    const rows = await Promise.all([findPlaces(from.value.trim()), findPlaces(to.value.trim())])
    if (id !== revision) return
    if (rows.some(row => !row.length)) {
      error.value = '未能识别' + (rows[0].length ? '终点' : '起点') + '，请补充所在城市及详细地址。'
      return
    }
    chosen.value = [0, 0]
    points.value = rows
  } catch (cause) {
    if (id === revision) error.value = cause.status === 429 ? cause.message : '地点查询暂不可用，请稍后重试。'
  } finally {
    if (id === revision) busy.value = false
  }
}
</script>

<style scoped>
.route-tool, .choices, .fields label { display: grid; gap: 10px; color: var(--console-text); }
.route-tool { gap: 18px; }
.fields { display: grid; grid-template-columns: minmax(0,1fr) auto minmax(0,1fr); align-items: end; gap: 12px; }
.actions { display: flex; gap: 12px; flex-wrap: wrap; }
.choices { margin-top: 8px; }
small { color: var(--console-text-secondary); }
@media (max-width: 760px) {
  .fields { grid-template-columns: 1fr; justify-items: start; }
  .fields label { width: 100%; }
}
</style>
