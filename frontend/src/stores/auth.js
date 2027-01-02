import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  getAuthChallenge,
  getCurrentUser,
  getStoredToken,
  loginAccount,
  logoutAccount,
  registerAccount,
  sendAuthHeartbeat,
  setStoredToken
} from '@/services/http'
import { canEncryptCredentialInBrowser, encryptAuthCredential } from '@/utils/credentialCrypto'
import { clearEntranceAutoPlaySession } from '@/utils/entranceEffects/entranceAutoPlaySession'
import { isRoutePathMatched } from '@/utils/routeMatch'

const MENU_CACHE_KEY = 'blog-auth-menu-cache'
const HEARTBEAT_INTERVAL_MS = 60 * 1000

function readMenuCache() {
  try {
    return JSON.parse(localStorage.getItem(MENU_CACHE_KEY) || '{}') || {}
  } catch {
    return {}
  }
}

function writeMenuCache(userInfo) {
  if (!userInfo?.id || !userInfo?.permissions) return

  const permissions = userInfo.permissions || {}
  localStorage.setItem(MENU_CACHE_KEY, JSON.stringify({
    userId: userInfo.id,
    cachedAt: Date.now(),
    permissions: {
      menus: permissions.menus || [],
      menuGroups: permissions.menuGroups || permissions.menus || [],
      rootMenus: permissions.rootMenus || permissions.menuGroups || permissions.menus || [],
      flatMenus: permissions.flatMenus || [],
      menuPaths: permissions.menuPaths || []
    }
  }))
}

function clearMenuCache() {
  localStorage.removeItem(MENU_CACHE_KEY)
}

export function mergeCachedPermissions(userInfo, cache = readMenuCache()) {
  if (!userInfo?.id) return userInfo

  if (cache.userId !== userInfo.id || !cache.permissions) {
    return userInfo
  }

  if (userInfo.permissions) {
    return userInfo
  }

  return {
    ...userInfo,
    permissions: { ...cache.permissions }
  }
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null)
  const token = ref(getStoredToken())
  const ready = ref(false)
  let heartbeatTimer = null

  const isLoggedIn = computed(() => !!user.value)
  const isSuperAdmin = computed(() => !!user.value?.isSuperAdmin)
  const menuPaths = computed(() => user.value?.permissions?.menuPaths || [])
  const managementMenus = computed(() => {
    return user.value?.permissions?.rootMenus ||
      user.value?.permissions?.menuGroups ||
      user.value?.permissions?.menus ||
      []
  })
  const rootMenus = computed(() => {
    return (managementMenus.value || [])
      .filter((menu) => menu.enabled !== false && !menu.hidden)
      .map((menu) => ({
        ...menu,
        source: menu.source || (menu.id === 'knowledge' || menu.code === 'knowledge.root' ? 'knowledge' : 'rbac'),
        children: (menu.children || []).filter((child) => child.enabled !== false && !child.hidden)
      }))
  })
  const isAdmin = computed(() => {
    return isSuperAdmin.value ||
      menuPaths.value.some((path) => path === '/console' || path.startsWith('/console/manage'))
  })

  function canAccessPath(path) {
    if (!path) return false
    if (isSuperAdmin.value) return true
    if (menuPaths.value.some((menuPath) => isRoutePathMatched(path, menuPath))) {
      return true
    }
    if (path.startsWith('/console/articles/') ||
      path.startsWith('/console/article-directory/') ||
      path.startsWith('/console/categories/') ||
      path.startsWith('/console/tags/')
    ) {
      return isLoggedIn.value
    }


    return false
  }

  async function restoreSession() {
    try {
      const currentUser = await getCurrentUser()
      user.value = mergeCachedPermissions(currentUser)
      writeMenuCache(user.value)
      startHeartbeat()
    } catch {
      clearSession()
    } finally {
      ready.value = true
    }
  }

  async function refreshCurrentUser() {
    const currentUser = await getCurrentUser()
    user.value = currentUser
    writeMenuCache(currentUser)
    return currentUser
  }

  async function register(form) {
    if (!canEncryptCredentialInBrowser()) {
      const result = await registerAccount({
        username: form.username,
        email: form.email,
        password: form.password,
        gender: form.gender || 'unknown',
        permissionRequestReason: form.permissionRequestReason || undefined
      })
      token.value = result.token || ''
      user.value = result.user
      writeMenuCache(user.value)
      setStoredToken(token.value)
      startHeartbeat()
      return
    }

    const challenge = await getAuthChallenge('register')
    const encryptedPayload = await encryptAuthCredential(challenge.publicKey, {
      purpose: 'register',
      challengeId: challenge.challengeId,
      nonce: challenge.nonce,
      password: form.password
    })
    const result = await registerAccount({
      username: form.username,
      email: form.email,
      gender: form.gender || 'unknown',
      permissionRequestReason: form.permissionRequestReason || undefined,
      credential: {
        challengeId: challenge.challengeId,
        payload: encryptedPayload
      }
    })
    token.value = ''
    user.value = result.user
    writeMenuCache(user.value)
    setStoredToken('')
    startHeartbeat()
  }

  async function login(form) {
    if (!canEncryptCredentialInBrowser()) {
      const result = await loginAccount({
        email: form.email,
        password: form.password
      })
      token.value = result.token || ''
      user.value = result.user
      writeMenuCache(user.value)
      setStoredToken(token.value)
      startHeartbeat()
      return
    }

    const challenge = await getAuthChallenge('login')
    const encryptedPayload = await encryptAuthCredential(challenge.publicKey, {
      purpose: 'login',
      challengeId: challenge.challengeId,
      nonce: challenge.nonce,
      password: form.password
    })
    const result = await loginAccount({
      email: form.email,
      credential: {
        challengeId: challenge.challengeId,
        payload: encryptedPayload
      }
    })
    token.value = ''
    user.value = result.user
    writeMenuCache(user.value)
    setStoredToken('')
    startHeartbeat()
  }

  function clearSession(options = {}) {
    stopHeartbeat()
    token.value = ''
    user.value = null
    setStoredToken('')
    clearMenuCache()
    if (options.clearEntranceAutoPlay) {
      clearEntranceAutoPlaySession()
    }
  }

  function stopHeartbeat() {
    if (heartbeatTimer) {
      window.clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
  }

  function startHeartbeat() {
    stopHeartbeat()
    if (!user.value) return

    const heartbeat = async () => {
      const account = user.value
      if (!account) return

      try {
        await sendAuthHeartbeat()
        if (!account || account !== user.value) return
        // 只同步授权与首页，防止较晚返回的请求污染另一账号的菜单。
        const current = await getCurrentUser()
        if (account !== user.value || account.id !== current.id || !current.permissions) return
        const keys = ['permissions', 'roles', 'isSuperAdmin', 'role', 'consoleHomeMenuId']
        if (keys.some(key => JSON.stringify(account[key]) !== JSON.stringify(current[key]))) {
          user.value = { ...account, ...Object.fromEntries(keys.map(key => [key, current[key]])) }
          writeMenuCache(user.value)
        }
      } catch (error) {
        if (account === user.value && (error.status === 401 || error.code === 'UNAUTHORIZED')) {
          clearSession({ clearEntranceAutoPlay: true })
        }
      }
    }

    void sendAuthHeartbeat().catch(() => {})
    heartbeatTimer = window.setInterval(heartbeat, HEARTBEAT_INTERVAL_MS)
  }

  async function logout() {
    try {
      await logoutAccount()
    } finally {
      clearSession({ clearEntranceAutoPlay: true })
    }
  }

  return {
    user,
    token,
    ready,
    isLoggedIn,
    isSuperAdmin,
    isAdmin,
    menuPaths,
    managementMenus,
    rootMenus,
    canAccessPath,
    restoreSession,
    refreshCurrentUser,
    clearSession,
    register,
    login,
    logout
  }
})
