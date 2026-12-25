<template>
  <main class="mobile-auth" :class="`theme-${theme}`">
    <section class="mobile-auth__panel">
      <div class="mobile-auth__topbar">
        <router-link class="mobile-auth__brand" to="/">
          <SiteLogo />
          <span>{{ siteStore.siteTitle }}</span>
        </router-link>
        <AuthSettings
          v-model:theme="theme"
          v-model:lang="lang"
          v-model:layout="layout"
          embedded
        />
      </div>

      <div class="mobile-auth__head">
        <h1>{{ lang === 'zh' ? '欢迎回来' : 'Welcome Back' }}</h1>
        <p>{{ lang === 'zh' ? '登录您的账户以继续' : 'Sign in to your account' }}</p>
      </div>

      <form class="mobile-auth__form" novalidate @submit.prevent="submitValidated">
        <div class="mobile-auth__field">
          <a-input v-model:value.trim="form.email" :placeholder="lang === 'zh' ? '请输入邮箱地址' : 'Email address'"
                   name="email" autocomplete="username" inputmode="email" :aria-label="lang === 'zh' ? '邮箱' : 'Email'" :status="fieldStatus('email')"
                   :aria-describedby="fieldStatus('email') ? 'login-email-hint' : undefined" size="large" allow-clear>
            <template #prefix><MailOutlined /></template>
          </a-input>
          <span v-if="fieldStatus('email')" id="login-email-hint" role="alert">{{ validation.email.help.flat()[0] }}</span>
        </div>

        <div class="mobile-auth__field">
          <a-input-password v-model:value="form.password" :placeholder="lang === 'zh' ? '请输入密码' : 'Password'"
                            name="password" :aria-label="lang === 'zh' ? '密码' : 'Password'" :status="fieldStatus('password')"
                            :aria-describedby="fieldStatus('password') ? 'login-password-hint' : undefined" size="large" autocomplete="current-password">
            <template #prefix><LockOutlined /></template>
          </a-input-password>
          <span v-if="fieldStatus('password')" id="login-password-hint" role="alert">{{ validation.password.help.flat()[0] }}</span>
        </div>

        <div class="mobile-auth__field mobile-auth__captcha">
          <SlideCaptcha ref="slideCaptchaRef" :lang="lang" @success="onCaptchaSuccess" />
        </div>

        <div class="mobile-auth__options">
          <a-checkbox v-model:checked="form.remember">{{ lang === 'zh' ? '记住账号' : 'Remember me' }}</a-checkbox>
          <button type="button" @click="openForgotPasswordModal">
            {{ lang === 'zh' ? '忘记密码？' : 'Forgot password?' }}
          </button>
        </div>

        <a-button type="primary" html-type="submit" size="large" block :loading="submitting" :disabled="!captchaVerified">
          {{ lang === 'zh' ? '登录' : 'Sign In' }}
        </a-button>

      </form>


      <div class="mobile-auth__links">
        <router-link v-if="siteStore.profile.registrationEnabled !== false" :to="{ path: '/register', query: route.query.redirect ? { redirect: getReturnPath(route.query.redirect) } : {} }">{{ lang === 'zh' ? '立即注册' : 'Sign Up' }}</router-link>
        <router-link to="/">{{ lang === 'zh' ? '返回首页' : 'Back to Home' }}</router-link>
      </div>

      <SiteBeianLinks tone="auth-card" show-copyright />
    </section>

    <AccountRecoveryModal v-if="forgotPasswordVisible" v-model:open="forgotPasswordVisible" :lang="lang" :theme="theme" />
  </main>
</template>

<script setup>
import SiteLogo from '@/components/SiteLogo.vue'
import { getReturnPath } from '@/utils/authRedirect'
import { afterAuthPath } from '@/utils/consoleHome'
import { computed, defineAsyncComponent, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Form, message } from 'ant-design-vue'
import { LockOutlined, MailOutlined } from '@ant-design/icons-vue'
import AuthSettings from '@/components/AuthSettings.vue'
import SlideCaptcha from '@/components/SlideCaptcha.vue'
import SiteBeianLinks from '@/components/SiteBeianLinks.vue'
import { useAuthPageSettings } from '@/composables/useAuthPageSettings'
import { useAuthStore } from '@/stores/auth'
import { useSiteStore } from '@/stores/site'

// 找回账号由访客主动打开，首次进入登录表单时无需加载弹窗及二维码界面。
const AccountRecoveryModal = defineAsyncComponent(() => import('./AccountRecoveryModal.vue'))
const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const siteStore = useSiteStore()
const { theme, lang, layout } = useAuthPageSettings()
const form = reactive({ email: '', password: '', remember: false })
const submitting = ref(false)
const forgotPasswordVisible = ref(false)
const captchaVerified = ref(false)
const slideCaptchaRef = ref(null)

const emailRules = computed(() => [
  { required: true, message: lang.value === 'zh' ? '请输入邮箱地址' : 'Email is required' },
  { type: 'email', message: lang.value === 'zh' ? '请输入有效的邮箱格式' : 'Invalid email format' }
])

const passwordRules = computed(() => [
  { required: true, message: lang.value === 'zh' ? '请输入密码' : 'Password is required' },
  { min: 8, message: lang.value === 'zh' ? '密码至少8个字符' : 'At least 8 characters' }
])

// 手机表单始终单列，复用组件库校验规则，省去每个字段挂载响应式栅格时的布局计算。
const { validate, validateInfos: validation } = Form.useForm(form, computed(() => ({
  email: emailRules.value, password: passwordRules.value
})))
function fieldStatus(key) {
  return validation[key]?.validateStatus === 'error' ? 'error' : undefined
}
async function submitValidated() {
  if (submitting.value) return
  try {
    await validate()
  } catch {
    return
  }
  if (!submitting.value) await handleSubmit()
}

function onCaptchaSuccess() {
  captchaVerified.value = true
}

function openForgotPasswordModal() {
  forgotPasswordVisible.value = true
}

async function handleSubmit() {
  if (!captchaVerified.value) {
    message.warning(lang.value === 'zh' ? '请先完成滑块验证' : 'Please complete the captcha')
    return
  }

  submitting.value = true
  try {
    await authStore.login({ email: form.email, password: form.password })
    if (form.remember) {
      localStorage.setItem('blog-remembered-email', form.email)
    } else {
      localStorage.removeItem('blog-remembered-email')
    }
    message.success(lang.value === 'zh' ? '登录成功，正在跳转...' : 'Login successful!')
    await router.push(afterAuthPath(route.query.redirect, authStore, router))
  } catch (error) {
    message.error(error.message || (lang.value === 'zh' ? '登录失败' : 'Login failed'))
    slideCaptchaRef.value?.reset()
    captchaVerified.value = false
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  if (authStore.isLoggedIn) {
    router.replace(afterAuthPath(route.query.redirect, authStore, router))
    return
  }

  const rememberedEmail = localStorage.getItem('blog-remembered-email')
  if (rememberedEmail) {
    form.email = rememberedEmail
    form.remember = true
  }
})
</script>

<style scoped>
.mobile-auth {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow-x: hidden;
  padding: 22px 16px;
  background: var(--right-bg);
}

.mobile-auth.theme-dark {
  --right-bg: #0d1117;
  --text-primary: #e6edf3;
  --text-secondary: #8b949e;
  --border-color: rgba(255, 255, 255, 0.12);
  --panel-bg: #161b22;
}

.mobile-auth.theme-light {
  --right-bg: #f5f7fb;
  --text-primary: #1a1a1a;
  --text-secondary: #666666;
  --border-color: #e0e0e0;
  --panel-bg: #ffffff;
}

.mobile-auth__panel {
  width: min(100%, 420px);
  display: grid;
  gap: 22px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 22px 18px;
  background: var(--panel-bg);
}

.mobile-auth__brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--text-primary);
  font-weight: 700;
}

.mobile-auth__topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}

.mobile-auth__topbar .mobile-auth__brand {
  min-width: 0;
}

.mobile-auth__brand span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mobile-auth__brand img {
  width: 38px;
  height: 38px;
}

.mobile-auth__head h1 {
  margin: 0 0 8px;
  color: var(--text-primary);
  font-size: 28px;
  line-height: 1.2;
}

.mobile-auth__head p {
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.7;
}

.mobile-auth__form {
  display: grid;
}
.mobile-auth__field { min-width: 0; margin-bottom: 24px; }
.mobile-auth__field [role='alert'] { color: var(--ant-color-error, #cf3434); font-size: 14px; }

.mobile-auth__form :deep(.ant-input-affix-wrapper),
.mobile-auth__form :deep(.ant-btn) {
  min-height: 44px;
}

.mobile-auth__captcha {
  overflow-x: auto;
}

.mobile-auth__options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}

.mobile-auth__options button {
  font-size: 14px;
  min-height: 44px;
  border: 0;
  padding: 0;
  color: #1677ff;
  background: transparent;
}

.mobile-auth__links {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  border-top: 1px solid var(--border-color);
  padding-top: 16px;
}

.mobile-auth__links a {
  min-height: 44px;
  display: inline-flex;
  align-items: center;
  color: #1677ff;
  font-weight: 600;
}

.mobile-auth__reset-tip {
  margin-bottom: 16px;
}

.mobile-auth__reset-form {
  max-height: min(62vh, 430px);
  overflow-y: auto;
}

@media (max-width: 360px) {
  .mobile-auth__panel {
    padding-inline: 14px;
  }

  .mobile-auth__brand img {
    width: 32px;
    height: 32px;
  }

  .mobile-auth__brand span {
    font-size: 14px;
  }
}
</style>
