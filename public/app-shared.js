export const DEFAULT_UI_LANGUAGE = 'zh-CN'

export const resolveUiLanguage = (config) => config?.app?.uiLanguage || DEFAULT_UI_LANGUAGE

export const getNextUiLanguage = (currentLanguage) => (currentLanguage === 'zh-CN' ? 'en' : 'zh-CN')

export const createAutoSaveScheduler = (saveFn, delayMs = 800) => {
  let timerId = null

  return {
    schedule(reason) {
      if (timerId) {
        clearTimeout(timerId)
      }

      timerId = setTimeout(() => {
        timerId = null
        saveFn(reason)
      }, delayMs)
    },
    cancel() {
      if (timerId) {
        clearTimeout(timerId)
        timerId = null
      }
    }
  }
}
