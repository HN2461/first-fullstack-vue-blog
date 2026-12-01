export const HOME_GALLERY_KEY = 'homeGallery'
export const HOME_GALLERY_BUILTINS = ['builtin-wave', 'builtin-orbit', 'builtin-pixel', 'builtin-tide']
export const HOME_GALLERY_BINDING = { targetType: 'home-gallery', targetId: HOME_GALLERY_KEY, field: 'works' }

export function defaultHomeGallery() {
  return {
    mode: 'shuffle', fixedId: HOME_GALLERY_BUILTINS[0], intervalMinutes: 15,
    selectedIds: [...HOME_GALLERY_BUILTINS], works: [], schedules: []
  }
}
