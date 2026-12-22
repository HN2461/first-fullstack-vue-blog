<template>
  <div class="site-beian-links" :class="`site-beian-links--${tone}`">
    <span v-if="showCopyright" class="site-beian-links__copy">© {{ currentYear }} {{ siteStore.siteTitle }}</span>
    <a
      v-if="icpBeianNumber"
      class="site-beian-links__link"
      href="https://beian.miit.gov.cn/"
      target="_blank"
      rel="noopener noreferrer"
    >
      {{ icpBeianNumber }}
    </a>
    <a
      v-if="policeBeianNumber"
      class="site-beian-links__link site-beian-links__police"
      :href="'https://beian.mps.gov.cn/#/query/webSearch?code=' + policeBeianNumber.replace(/\D/g, '')"
      target="_blank"
      rel="noreferrer"
    >
      <img class="site-beian-links__police-icon" :src="policeBeianIcon" alt="" aria-hidden="true">
      {{ policeBeianNumber }}
    </a>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useSiteStore } from '@/stores/site'

const siteStore = useSiteStore()
const currentYear = computed(() => new Date().getFullYear())

defineProps({
  showCopyright: {
    type: Boolean,
    default: false
  },
  tone: {
    type: String,
    default: 'default'
  }
})

const icpBeianNumber = computed(() => siteStore.profile.icpRegistration)
const policeBeianNumber = computed(() => siteStore.profile.policeRegistration)
const policeBeianIcon = '/beian-police.png'
</script>

<style scoped>
.site-beian-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px 14px;
  min-width: 0;
  color: #667085;
  font-size: 12px;
  line-height: 1.6;
}

.site-beian-links__copy {
  color: inherit;
}

.site-beian-links__link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: inherit;
  text-decoration: none;
}

.site-beian-links__link:hover {
  color: #1668dc;
}

.site-beian-links__police-icon {
  width: 18px;
  height: 20px;
  flex: 0 0 auto;
  object-fit: contain;
}

.site-beian-links--auth {
  justify-content: flex-start;
  color: inherit;
}

.site-beian-links--auth-card {
  border-top: 1px solid var(--border-color);
  padding-top: 14px;
  color: var(--text-secondary);
}

@media (max-width: 760px) {
  .site-beian-links {
    gap: 6px 10px;
    text-align: center;
  }

  .site-beian-links--auth {
    justify-content: center;
  }
}
</style>
