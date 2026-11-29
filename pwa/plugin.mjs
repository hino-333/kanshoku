// ホーム画面に置いたとき 電波がなくても遊べるように サービスワーカー（sw.js）を書き出す Vite のしかけ
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** public の中で 端末に入れておくファイル（LP は別のページなので入れない） */
function publicFiles(dir, root = dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    const rel = relative(root, p).split(sep).join('/');
    if (name.startsWith('.') || rel === 'lp' || rel.startsWith('lp/')) return [];
    return statSync(p).isDirectory() ? publicFiles(p, root) : [rel];
  });
}

export function serviceWorker() {
  return {
    name: 'kanshoku-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map'));
      const files = [...new Set(['./', ...built, ...publicFiles('public')])].sort();
      const urls = files.map((f) => (f === './' ? f : `./${f.split('/').map(encodeURIComponent).join('/')}`));
      const version = createHash('sha256').update(JSON.stringify(urls)).update(String(Date.now())).digest('hex').slice(0, 12);
      const source = readFileSync('pwa/sw.template.js', 'utf8')
        .replace("'__VERSION__'", JSON.stringify(version))
        .replace('__PRECACHE__', JSON.stringify(urls, null, 2));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}
