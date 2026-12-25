<template>
  <section class="gallery-scene" :class="{ 'gallery-scene--preview': preview }" :aria-label="siteTitle">
    <div class="scene-sheet" :class="'scene-sheet--' + layout" :data-layout="layout">
      <header class="scene-brand">
        <SiteLogo class="scene-brand__mark" width="32" height="32" />
        <span>{{ siteTitle }}</span>
      </header>

      <template v-if="layout === 'museum'">
        <div class="museum-type scene-type">
          <p class="scene-category">{{ work.category }}</p>
          <h1>{{ work.title }}</h1>
          <p v-if="work.credit" class="scene-credit">{{ work.credit }}</p>
        </div>
        <figure class="museum-plate">
          <img class="museum-plate__image" :src="work.imageUrl" :alt="work.title">
        </figure>
      </template>
      <template v-else-if="layout === 'orbit'">
        <img class="orbit-sky" :src="work.imageUrl" :alt="work.title">
        <div v-if="showMotion" class="gallery-scene-motion" aria-hidden="true">
          <GalleryMotion :scene="work.sceneKey" :playing="!paused" />
        </div>
        <div class="orbit-type scene-type">
          <p class="scene-category">{{ work.category }}</p>
          <h1>{{ work.title }}</h1>
          <p v-if="work.credit" class="scene-credit">{{ work.credit }}</p>
        </div>
      </template>
      <template v-else-if="layout === 'pixel'">
        <figure class="pixel-landscape">
          <img :src="work.imageUrl" :alt="work.title">
          <div v-if="showMotion" class="gallery-scene-motion" aria-hidden="true">
            <GalleryMotion :scene="work.sceneKey" :playing="!paused" />
          </div>
        </figure>
        <div class="pixel-marquee scene-type">
          <p class="scene-category">{{ work.category }}</p>
          <h1>{{ work.title }}</h1>
          <p v-if="work.credit" class="scene-credit">{{ work.credit }}</p>
        </div>
      </template>
      <template v-else-if="layout === 'print'">
        <figure class="print-block">
          <img :src="work.imageUrl" :alt="work.title">
          <div v-if="showMotion" class="gallery-scene-motion" aria-hidden="true">
            <GalleryMotion :scene="work.sceneKey" :playing="!paused" />
          </div>
        </figure>
        <div class="print-type scene-type">
          <h1 :class="{ 'print-type__vertical': work.title.length <= 9 }">{{ work.title }}</h1>
          <p class="scene-category">{{ work.category }}</p>
          <p v-if="work.credit" class="scene-credit">{{ work.credit }}</p>
        </div>
      </template>
      <template v-else-if="showMotion || work.videoUrl">
        <div class="landscape-stage" aria-hidden="true">
          <picture v-if="work.portraitImageUrl && !preview" class="landscape-cover">
            <source :media="GALLERY_PORTRAIT_MEDIA" :srcset="work.portraitImageUrl">
            <img :src="work.imageUrl" alt="">
          </picture>
          <img v-else :src="work.imageUrl" alt="">
          <GalleryFilm v-if="work.videoUrl" :key="work.videoUrl" :url="work.videoUrl" :paused="paused" />
          <div v-else class="gallery-scene-motion">
            <GalleryMotion :scene="work.sceneKey" :playing="!paused" />
          </div>
        </div>
        <div class="landscape-type scene-type">
          <p class="scene-category">{{ work.category }}</p>
          <h1>{{ work.title }}</h1>
          <p v-if="work.credit" class="scene-credit">{{ work.credit }}
            <template v-if="work.licenseUrl">
              · <a :href="work.licenseUrl" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>
              · <a :href="work.sourceUrl" target="_blank" rel="noopener noreferrer">影片出处</a>
            </template>
          </p>
        </div>
      </template>
      <template v-else>
        <div class="folio-type scene-type">
          <p class="scene-category">{{ work.category }}</p>
          <h1>{{ work.title }}</h1>
          <p v-if="work.credit" class="scene-credit">{{ work.credit }}</p>
        </div>
        <div v-if="work.imageUrl" class="folio-photo"><img :src="work.imageUrl" :alt="work.title"></div>
        <div v-else class="folio-monogram" aria-hidden="true">{{ monogram }}</div>
      </template>

      <nav v-if="$slots.actions || externalLink" class="scene-actions" aria-label="首页入口">
        <slot name="actions" />
        <a v-if="externalLink" class="scene-secondary" :href="work.linkUrl" target="_blank" rel="noopener noreferrer">打开原作 ↗</a>
      </nav>
      <footer v-if="$slots.footer || $slots.controls" class="scene-foot">
        <div class="scene-foot__legal"><slot name="footer" /></div>
        <div v-if="$slots.controls" class="scene-controls"><slot name="controls" /></div>
      </footer>
    </div>
  </section>
</template>

<script setup>
import SiteLogo from '@/components/SiteLogo.vue'
import { computed } from 'vue'
import { GALLERY_PORTRAIT_MEDIA } from '@/utils/homeGalleryCatalog'
import GalleryMotion from './GalleryMotion.vue'
import GalleryFilm from './GalleryFilm.vue'
import './galleryScene.css'

const props = defineProps({
  work: { type: Object, required: true },
  siteTitle: { type: String, default: '' },
  authorName: { type: String, default: '' },
  paused: { type: Boolean, default: false },
  preview: { type: Boolean, default: false }
})

const categoryLayouts = { 名画: 'museum', 绘画: 'museum', 星空: 'orbit', 像素艺术: 'pixel', 生成艺术: 'print', 版画: 'print' }
// 自定义作品可沿用同类构图。只有链接或封面失效时，用扉页排版保留原站入口。
const layout = computed(() => {
  const { layout, category, imageUrl } = props.work
  if (!imageUrl) return 'folio'
  if (layout) return layout
  return Object.hasOwn(categoryLayouts, category) ? categoryLayouts[category] : 'folio'
})
const showMotion = computed(() => Boolean(props.work.sceneKey && props.work.imageUrl))
const externalLink = computed(() => !props.preview && props.work.kind === 'link' && props.work.linkUrl)
const monogram = computed(() => Array.from(props.work.title.trim())[0] || '')
</script>
