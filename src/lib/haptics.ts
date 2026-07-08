/**
 * iOS Safari (17.4+) plays a system haptic when a switch-style checkbox is
 * toggled by a user gesture. We keep one hidden switch and click it inside
 * tap handlers — a free, native-feeling tick on iPhone, a no-op elsewhere.
 */
let el: HTMLInputElement | null = null

export function hapticTick(): void {
  try {
    if (!el) {
      el = document.createElement('input')
      el.type = 'checkbox'
      el.setAttribute('switch', '')
      el.style.cssText = 'position:fixed;top:-100px;left:-100px;opacity:0;pointer-events:none'
      el.tabIndex = -1
      el.setAttribute('aria-hidden', 'true')
      document.body.appendChild(el)
    }
    el.click()
  } catch {
    /* no haptics — the tick still has to feel good without them */
  }
}
