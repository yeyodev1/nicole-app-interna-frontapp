import { useRouter } from 'vue-router'

/**
 * Sesión del navegador en un solo lugar (revisión de Diego, 30/11/2026): antes el cierre de sesión
 * estaba copiado en seis pantallas.
 */

/** Usuario guardado al iniciar sesión (`user_info`), o null si no hay o no se puede leer. */
export function getUserInfo<T = any>(): T | null {
  try {
    return JSON.parse(localStorage.getItem('user_info') || 'null') as T | null
  } catch {
    return null
  }
}

/** Borra la sesión guardada en el navegador. */
export function clearSession() {
  localStorage.removeItem('access_token')
  localStorage.removeItem('user_info')
}

/**
 * Cierra sesión y vuelve al login. Con `{ hard: true }` recarga la página completa
 * (pantalla de cocina, donde conviene limpiar todo el estado).
 */
export function useLogout() {
  const router = useRouter()
  return (opts: { hard?: boolean } = {}) => {
    clearSession()
    if (opts.hard) window.location.href = '/login'
    else router.push('/login')
  }
}
