<template>
  <div
    class="weather-scene" aria-hidden="true"
    :class="{ moving: motion, nocturnal: scene.night && !scene.landscape.startsWith('night'), heavy: scene.heavy }"
    :data-landscape="scene.landscape"
  >
    <div class="panorama">
      <img class="photo" alt="" :src="scene.photo" />
      <img v-if="scene.incoming" class="photo entering" alt="" :src="scene.incoming" />
      <div v-if="scene.reflection" class="reflection"></div>
    </div>
    <div v-if="scene.precipitation" class="precipitation" :class="scene.precipitation"></div>
  </div>
</template>

<script setup>
defineProps({ scene: { type: Object, required: true }, motion: Boolean })
</script>

<style scoped>
.weather-scene, .panorama, .precipitation, .photo {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}
.weather-scene {
  z-index: -1;
  border-radius: inherit;
  background: #24486a;
}
.photo { display: block; width: 100%; height: 100%; object-fit: cover; }
.nocturnal .panorama { filter: brightness(.72) saturate(.88); }
[data-landscape="storm"] .panorama { filter: brightness(.66) saturate(.75); }
.reflection {
  position: absolute;
  inset: 80% 30% 0;
  background: url('../../assets/weather/glimmer.webp') repeat center / 270px 55px;
  mask-image: radial-gradient(ellipse, black 4%, transparent 70%);
  opacity: .32;
}
.precipitation { --opacity: .68; --speed: 1.15s; }
.heavy .precipitation { --opacity: 1; }
.snow { --speed: 9s; --texture: url('../../assets/weather/snow.webp'); }
/* 让雨丝方向和下落速度一致，沿平铺纹理的一个完整周期移动，避免循环接缝跳动。 */
.rain { --texture: url('../../assets/weather/rain.webp'); transform: skewX(-17deg); inset-inline: -60px; }
.precipitation::before, .precipitation::after {
  content: '';
  position: absolute;
  inset: -200px -85px 0;
  background: var(--texture) repeat 0 0 / 400px 200px;
  opacity: var(--opacity);
}
.precipitation::after {
  background-position: 76px 40px;
  background-size: 544px 272px;
  top: -272px;
  --drop: 272px;
  opacity: calc(var(--opacity) * .8);
}
.snow::after { filter: blur(.6px); }
/* 仅新照片通过羽化边缘从左向右显现，完成时画面全透，不在照片两侧叠加遮罩。 */
@media (prefers-reduced-motion: no-preference) {
  .entering {
    mask-image: linear-gradient(to right, black 40%, transparent 60%);
    mask-size: 250% 100%;
    mask-repeat: no-repeat;
    animation: reveal 6s ease-in-out both;
  }
  .moving .reflection { animation: shimmer 3.6s ease-in-out infinite alternate; }
  .moving .precipitation::before, .moving .precipitation::after {
    animation: fall var(--speed) linear infinite;
  }
  .moving .precipitation::after { animation-duration: calc(var(--speed) * .76); }
  .moving .snow { animation: breeze 5s ease-in-out infinite alternate; inset-inline: -12px; }
}
@keyframes reveal { from { mask-position: 100% 0; } to { mask-position: 0 0; } }
@keyframes shimmer {
  0% { opacity: .1; transform: translate(-6px, -1px); }
  48% { opacity: .54; }
  100% { opacity: .22; transform: translate(7px, 2px); }
}
@keyframes fall { to { transform: translateY(var(--drop, 200px)); } }
@keyframes breeze { from { transform: translateX(-10px); } to { transform: translateX(10px); } }
</style>
