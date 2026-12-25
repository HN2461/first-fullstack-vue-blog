export const SITE_ENTRANCE_EFFECT_KEYS = [
  'confetti-fireworks',
  'cyber-broadcast',
  'star-gate',
  'golden-rain'
]

export const SITE_ENTRANCE_TRIGGER_PAGES = ['login', 'register', 'home', 'consoleHome']

export const DEFAULT_SITE_ENTRANCE_EFFECT = {
  enabled: false,
  effectKey: 'confetti-fireworks',
  titleTemplate: '欢迎回来，{username}',
  subtitle: '',
  duration: 4,
  triggerPages: ['consoleHome']
}
