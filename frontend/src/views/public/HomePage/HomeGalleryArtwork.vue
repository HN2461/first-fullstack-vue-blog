<template>
  <figure class="gallery-art" :class="{ 'gallery-art--preview': preview }">
    <img v-if="work.imageUrl" :src="work.imageUrl" :alt="work.title" decoding="async">
    <div v-else class="gallery-art__link-cover" aria-hidden="true">
      <ExternalLink :size="56" :stroke-width="1" />
    </div>
    <figcaption>
      <div class="gallery-art__caption">
        <span>{{ work.category }}</span>
        <strong>{{ work.title }}</strong>
        <small v-if="work.credit">{{ work.credit }}</small>
      </div>
      <a v-if="!preview && work.kind === 'link' && work.linkUrl" :href="work.linkUrl"
         target="_blank" rel="noopener noreferrer" class="gallery-art__open">
        打开作品 <ExternalLink :size="14" aria-hidden="true" />
      </a>
    </figcaption>
  </figure>
</template>

<script setup>
import { ExternalLink } from '@lucide/vue'

defineProps({
  work: { type: Object, required: true },
  preview: { type: Boolean, default: false }
})
</script>

<style scoped>
.gallery-art {
  position: relative;
  isolation: isolate;
  display: grid;
  align-items: end;
  min-width: 0;
  width: 100%;
  height: clamp(300px, 49vh, 560px);
  margin: 0;
  overflow: hidden;
  border-radius: 8px;
  background: #242c31;
  color: #fff;
}
.gallery-art > img, .gallery-art__link-cover {
  position: absolute;
  inset: 0;
  z-index: -1;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.gallery-art__link-cover { display: grid; place-items: center; color: #bdc8cb; }
.gallery-art figcaption {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 12px;
  padding: 44px clamp(14px, 3vw, 32px) 18px;
  background: linear-gradient(transparent, rgb(0 0 0 / 82%));
}
.gallery-art__caption { min-width: 0; display: grid; gap: 3px; overflow-wrap: anywhere; }
.gallery-art__caption span, .gallery-art__caption small { font-size: 13px; }
.gallery-art__caption strong { font-size: clamp(21px, 3vw, 34px); line-height: 1.2; }
.gallery-art__open { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; color: white; text-decoration: underline; }
.gallery-art--preview { height: clamp(130px, 25vh, 240px); }
.gallery-art--preview .gallery-art__caption strong { font-size: 19px; }
@media (max-width: 600px) {
  .gallery-art:not(.gallery-art--preview) { height: clamp(225px, 40vh, 410px); }
  .gallery-art figcaption { flex-wrap: wrap; }
}
</style>
