/**
 * アコーディオン（details）を 高さを変えながら なめらかに開け閉めする
 * 動きを減らす設定のときは ふつうに一瞬で開け閉めする
 * 閉じる途中は data-state="closing" がつくので 矢印はその時点で下を向ける
 */
const anims = new WeakMap<HTMLDetailsElement, Animation>();

function reduceMotion() {
  const m = document.documentElement.dataset.motion;
  if (m === 'reduce') return true;
  if (m === 'full') return false;
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function setupSmoothDetails(selector: string) {
  document.addEventListener('click', (e) => {
    const summary = (e.target as Element | null)?.closest?.('summary');
    const d = summary?.parentElement;
    if (!summary || !(d instanceof HTMLDetailsElement) || !d.matches(selector) || reduceMotion()) return;
    e.preventDefault();

    const from = d.offsetHeight;
    anims.get(d)?.cancel();
    const closing = d.open && d.dataset.state !== 'closing';
    let to: number;
    if (closing) {
      d.dataset.state = 'closing';
      to = summary.offsetHeight + (d.offsetHeight - d.clientHeight);
    } else {
      delete d.dataset.state;
      d.open = true;
      to = d.offsetHeight;
    }
    const a = d.animate({ height: [`${from}px`, `${to}px`] }, { duration: 280, easing: 'cubic-bezier(.4, 0, .2, 1)' });
    anims.set(d, a);
    a.onfinish = () => {
      anims.delete(d);
      if (closing) {
        d.open = false;
        delete d.dataset.state;
      }
    };
  });
}
