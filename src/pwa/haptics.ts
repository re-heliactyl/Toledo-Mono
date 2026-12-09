/**
 * Light haptic tap.
 *
 * Android exposes `navigator.vibrate`. iOS Safari has no vibration API, but
 * toggling a native `<input type="checkbox" switch>` (iOS 18+) plays the
 * system selection haptic, so a hidden one is clicked instead.
 */

let iosSwitch: HTMLLabelElement | null = null;

function getIosSwitch(): HTMLLabelElement {
  if (iosSwitch) return iosSwitch;
  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.tabIndex = -1;
  label.appendChild(input);
  document.body.appendChild(label);
  iosSwitch = label;
  return label;
}

function isIosTouch(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function haptic(kind: 'light' | 'success' | 'warning' = 'light'): void {
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'light' ? 8 : kind === 'success' ? [10, 40, 10] : [20, 60, 20]);
      return;
    }
    if (isIosTouch()) {
      getIosSwitch().click();
    }
  } catch {
    // Haptics are best effort.
  }
}
