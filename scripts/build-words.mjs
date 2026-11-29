// 収録語のデータを作る
//   node scripts/build-words.mjs <JMdict_e.gz> <kanjidic2.xml.gz> <KanjiVG の kanji フォルダ>
//
// 1. data-src/words-more.tsv（追加の収録語）を読む
// 2. 見出しと読みの組み合わせが JMdict にあるか照らし合わせる（ないものは止める）
// 3. 読みまちがいの選択肢を KANJIDIC2 の音読み・訓読みから作る
// 4. 画数（KANJIDIC2）部首とヒントの部品（KanjiVG）を作る
// 5. src/data/words.more.ts と public/strokes/<16進>.svg（書き順）を書き出す
//
// データのライセンス
//   JMdict・KANJIDIC2：EDRDG（CC BY-SA 4.0） https://www.edrdg.org/edrdg/licence.html
//   KanjiVG：Ulrich Apel（CC BY-SA 3.0） https://kanjivg.tagaini.net

import { gunzipSync } from 'node:zlib';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const [jmdictPath, kanjidicPath, kanjivgDir] = process.argv.slice(2);
if (!jmdictPath || !kanjidicPath || !kanjivgDir) {
  console.error('使い方: node scripts/build-words.mjs <JMdict_e.gz> <kanjidic2.xml.gz> <KanjiVG の kanji フォルダ>');
  process.exit(1);
}

const isKanji = (c) => /[㐀-鿿豈-﫿々]/.test(c);
const toHira = (s) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const unent = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// ------------------------------------------------------------ 元からある収録語（words.ts）
const baseSrc = readFileSync('src/data/words.ts', 'utf8');
const baseWords = [...baseSrc.matchAll(/\{ id: '([^']+)', surface: '([^']+)', reading: '([^']+)'/g)].map((m) => ({ id: m[1], surface: m[2], reading: m[3] }));
const baseKanji = new Set([...baseSrc.slice(baseSrc.indexOf('const BASE_KANJI'), baseSrc.indexOf('export const KANJI')).matchAll(/^\s+(\S): \{ strokes/gmu)].map((m) => m[1]));
const baseParts = new Set([...baseSrc.slice(baseSrc.indexOf('const BASE_PARTS'), baseSrc.indexOf('export const PARTS')).matchAll(/(\S): \['/gu)].map((m) => m[1]));

// ------------------------------------------------------------ 追加の収録語（TSV）
const rows = readFileSync('data-src/words-more.tsv', 'utf8')
  .split('\n')
  .filter((l) => l.trim() && !l.startsWith('#'))
  .map((l, i) => {
    const [scene, level, surface, reading, meaning, example] = l.split('\t');
    if (!example) throw new Error(`${i + 1}行目：列が足りない ${l}`);
    return { scene, level: Number(level), surface, reading, meaning, example };
  });

const problems = [];
const seen = new Set(baseWords.map((w) => w.surface));
for (const r of rows) {
  if (!['大学', 'バイト', '仕事', 'くらし'].includes(r.scene)) problems.push(`${r.surface}：場面が変 ${r.scene}`);
  if (![1, 2, 3].includes(r.level)) problems.push(`${r.surface}：難しさが変 ${r.level}`);
  if (!/^[ぁ-ゖー]+$/.test(r.reading)) problems.push(`${r.surface}：読みがひらがなでない ${r.reading}`);
  if (!r.example.includes(r.surface)) problems.push(`${r.surface}：例文に見出しがない`);
  if (/[、。 　]/.test(r.meaning + r.example)) problems.push(`${r.surface}：句読点か空白がある`);
  if (seen.has(r.surface)) problems.push(`${r.surface}：二重に入っている`);
  seen.add(r.surface);
}

// ------------------------------------------------------------ JMdict（見出し → 読み）
console.log('JMdict を読んでいます…');
const jm = gunzipSync(readFileSync(jmdictPath)).toString('utf8');
const readingsOf = new Map();
for (const m of jm.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
  const body = m[1];
  const kebs = [...body.matchAll(/<keb>([^<]+)<\/keb>/g)].map((x) => unent(x[1]));
  if (!kebs.length) continue;
  for (const r of body.matchAll(/<r_ele>([\s\S]*?)<\/r_ele>/g)) {
    const reb = toHira(unent(r[1].match(/<reb>([^<]+)<\/reb>/)[1]));
    if (r[1].includes('<re_nokanji')) continue;
    const restr = [...r[1].matchAll(/<re_restr>([^<]+)<\/re_restr>/g)].map((x) => unent(x[1]));
    for (const k of restr.length ? restr : kebs) {
      if (!readingsOf.has(k)) readingsOf.set(k, new Set());
      readingsOf.get(k).add(reb);
    }
  }
}
const checkJm = (w, label) => {
  const rs = readingsOf.get(w.surface);
  if (!rs) return `${label}${w.surface}：JMdict に見出しがない`;
  if (!rs.has(w.reading)) return `${label}${w.surface}：読み「${w.reading}」が JMdict にない（JMdict：${[...rs].join('／')}）`;
  return null;
};
const baseNotes = baseWords.map((w) => checkJm(w, '（元の語）')).filter(Boolean);
for (const r of rows) {
  const p = checkJm(r, '');
  if (p) problems.push(p);
}

// ------------------------------------------------------------ KANJIDIC2（画数と読み）
console.log('KANJIDIC2 を読んでいます…');
const kd = gunzipSync(readFileSync(kanjidicPath)).toString('utf8');
const kdic = new Map();
for (const m of kd.matchAll(/<character>([\s\S]*?)<\/character>/g)) {
  const c = m[1].match(/<literal>([^<]+)<\/literal>/)[1];
  const strokes = Number(m[1].match(/<stroke_count>(\d+)<\/stroke_count>/)?.[1] ?? 0);
  const on = [...m[1].matchAll(/<reading r_type="ja_on">([^<]+)<\/reading>/g)].map((x) => toHira(x[1]).replace(/-/g, ''));
  const kun = [...m[1].matchAll(/<reading r_type="ja_kun">([^<]+)<\/reading>/g)].flatMap((x) => {
    const s = x[1].replace(/-/g, '');
    const [stem, okuri] = s.split('.');
    if (!okuri) return [stem];
    const out = [stem, stem + okuri];
    const I = { う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り' };
    const last = okuri.at(-1);
    if (I[last]) out.push(stem + okuri.slice(0, -1) + I[last]);
    if (last === 'る' && okuri.length >= 2) out.push(stem + okuri.slice(0, -1));
    return out;
  });
  // まちがいの選択肢に使う訓読み：送りがなのない読みと 2音以上の語幹だけ（「の」「たも」のような切れはしは使わない）
  const kunWord = [...m[1].matchAll(/<reading r_type="ja_kun">([^<]+)<\/reading>/g)]
    .map((x) => x[1].replace(/-/g, ''))
    .map((s) => (s.includes('.') ? s.split('.')[0] : s))
    .filter((s, _, all) => s.length >= 2 || !all.some((t) => t !== s));
  kdic.set(c, { strokes, on: [...new Set(on)], kun: [...new Set(kun)], kunWord: [...new Set(kunWord)].filter((s) => s.length >= 2) });
}

// ------------------------------------------------------------ 読みまちがいの選択肢
const VOICE = { か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ', た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ' };
const HANDAKU = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };
const UNVOICE = Object.fromEntries([...Object.entries(VOICE), ...Object.entries(HANDAKU)].map(([a, b]) => [b, a]));
/** 1字の読みが 語の中で変わった形（連濁・促音） */
function variants(r) {
  const out = new Set([r]);
  if (VOICE[r[0]]) out.add(VOICE[r[0]] + r.slice(1));
  if (HANDAKU[r[0]]) out.add(HANDAKU[r[0]] + r.slice(1));
  if (r.length >= 2 && 'つくちきる'.includes(r.at(-1))) out.add(r.slice(0, -1) + 'っ');
  if (VOICE[r[0]] && r.length >= 2 && 'つくちき'.includes(r.at(-1))) out.add(VOICE[r[0]] + r.slice(1, -1) + 'っ');
  return [...out];
}
/** 見出しの各字に 読みのどこが当たるか（見つからなければ null） */
function segment(surface, reading) {
  const chars = [...surface];
  const memo = new Map();
  const go = (ci, ri) => {
    const key = `${ci},${ri}`;
    if (memo.has(key)) return memo.get(key);
    let res = null;
    if (ci === chars.length) res = ri === reading.length ? [] : null;
    else {
      const c = chars[ci];
      if (!isKanji(c)) {
        const k = toHira(c);
        if (reading.startsWith(k, ri)) {
          const rest = go(ci + 1, ri + k.length);
          if (rest) res = [{ c, r: k, kana: true }, ...rest];
        }
      } else {
        const info = c === '々' ? kdic.get(chars[ci - 1]) : kdic.get(c);
        const cands = info ? [...info.on, ...info.kun].flatMap(variants) : [];
        for (const v of [...new Set(cands)].sort((a, b) => b.length - a.length)) {
          if (!reading.startsWith(v, ri)) continue;
          const rest = go(ci + 1, ri + v.length);
          if (rest) {
            res = [{ c, r: v, kana: false }, ...rest];
            break;
          }
        }
      }
    }
    memo.set(key, res);
    return res;
  };
  return go(0, 0);
}
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function misreadings(surface, reading) {
  const valid = readingsOf.get(surface) ?? new Set([reading]);
  const seg = segment(surface, reading);
  const cands = [];
  const add = (s, rank) => {
    if (s && s !== reading && !valid.has(s) && /^[ぁ-ゖー]{2,}$/.test(s) && /[ぢづ]/.test(s) === /[ぢづ]/.test(reading) && Math.abs(s.length - reading.length) <= 3) cands.push({ s, rank });
  };
  if (seg) {
    const join = (i, r) => seg.map((p, j) => (j === i ? r : p.r)).join('');
    seg.forEach((p, i) => {
      if (p.kana) return;
      const info = kdic.get(p.c === '々' ? seg[i - 1]?.c : p.c);
      if (!info) return;
      const base = UNVOICE[p.r[0]] ? UNVOICE[p.r[0]] + p.r.slice(1) : p.r;
      const other = (r) => r !== p.r && r !== base && !(r.length > 1 && p.r.startsWith(r.slice(0, -1)) && r.length === p.r.length);
      // 1. 同じ字のほかの音読み（出席→すいせき）
      for (const r of info.on) if (other(r)) add(join(i, r), 1);
      // 3. 訓読みと音読みのとりちがえ（店長→てんなが）
      for (const r of info.kunWord) if (other(r)) add(join(i, r), 3);
      for (const r of info.on) if (p.r !== r && info.kun.includes(p.r) && other(r)) add(join(i, r), 1);
      // 2. にごる・にごらない
      if (VOICE[p.r[0]]) add(join(i, VOICE[p.r[0]] + p.r.slice(1)), 2);
      if (UNVOICE[p.r[0]]) add(join(i, UNVOICE[p.r[0]] + p.r.slice(1)), 2);
      // 3. 小さい「っ」を入れない
      if (p.r.endsWith('っ') && info.on.length) {
        const full = info.on.find((o) => o.startsWith(p.r.slice(0, -1)) && o.length === p.r.length);
        if (full) add(join(i, full), 2);
      }
    });
  }
  // 5. 字ごとの音読みをそのままつなげた読み（風邪→ふうじゃ のような まちがい）
  {
    let combos = [''];
    for (const c of [...surface]) {
      const info = isKanji(c) ? kdic.get(c) : null;
      const opts = info ? [...info.on.slice(0, 2), ...info.kunWord.slice(0, 1)] : [toHira(c)];
      combos = combos.flatMap((x) => opts.map((o) => x + o)).slice(0, 24);
    }
    for (const c of combos) add(c, seg ? 5 : 1);
  }
  // 2. のばす音のまちがい（しょう→しょ）
  add(reading.replace(/([ょゅ])う/, '$1'), 2);
  add(reading.replace(/([こそとのほもよろごぞどぼぽ])う/, '$1'), 2);
  // 4. はじめの音をにごらせる
  if (VOICE[reading[0]]) add(VOICE[reading[0]] + reading.slice(1), 4);
  const picked = [];
  for (const { s } of cands.sort((a, b) => a.rank - b.rank || hash(a.s) - hash(b.s))) {
    if (!picked.includes(s)) picked.push(s);
    if (picked.length === 3) break;
  }
  return { picked, segmented: !!seg };
}

// ------------------------------------------------------------ KanjiVG（部首・部品・書き順）
const RADICAL_NAMES = {
  氵: 'さんずい', 扌: 'てへん', 亻: 'にんべん', 彳: 'ぎょうにんべん', 忄: 'りっしんべん', 冫: 'にすい', 犭: 'けものへん', 礻: 'しめすへん', 衤: 'ころもへん',
  宀: 'うかんむり', 艹: 'くさかんむり', '⺮': 'たけかんむり', 冖: 'わかんむり', 亠: 'なべぶた', 癶: 'はつがしら', 耂: 'おいかんむり', 罒: 'あみがしら', 爫: 'つめかんむり',
  广: 'まだれ', 疒: 'やまいだれ', 尸: 'しかばね', 厂: 'がんだれ', 戸: 'とだれ',
  辶: 'しんにょう', 廴: 'えんにょう', 走: 'そうにょう',
  門: 'もんがまえ', 囗: 'くにがまえ', 勹: 'つつみがまえ', 匚: 'はこがまえ', 冂: 'けいがまえ', 行: 'ぎょうがまえ', 气: 'きがまえ', 凵: 'うけばこ',
  刂: 'りっとう', 攵: 'のぶん', 彡: 'さんづくり', 殳: 'るまた', 欠: 'あくび', 斤: 'おのづくり', 隹: 'ふるとり', 頁: 'おおがい', 戈: 'ほこづくり',
  灬: 'れんが', 儿: 'ひとあし', 廾: 'にじゅうあし', 心: 'こころ', 皿: 'さら', 夂: 'ふゆがしら',
  刀: 'かたな', 力: 'ちから', 又: 'また', 寸: 'すん', 几: 'つくえ', 士: 'さむらい', 大: 'だい', 小: 'しょう', 工: 'たくみ', 干: 'かん', 弓: 'ゆみ',
  雨: 'あめかんむり', 穴: 'あなかんむり', 羊: 'ひつじ', 羽: 'はね', 舌: 'した', 色: 'いろ', 血: 'ち', 見: 'みる', 谷: 'たに', 豆: 'まめ', 赤: 'あか', 辛: 'からい', 長: 'ながい', 非: 'あらず', 面: 'めん', 音: 'おと', 風: 'かぜ', 飛: 'とぶ', 香: 'かおり', 高: 'たかい', 黒: 'くろ', 鼻: 'はな', 青: 'あお', 麦: 'むぎ', 鹿: 'しか',
  '⻌': 'しんにょう', '⻏': 'おおざと', '⻖': 'こざとへん', 亅: 'はねぼう', 卩: 'ふしづくり', 厶: 'む', 玄: 'げん', 歯: 'は', 支: 'し',
  一: 'いち', 二: 'に', 八: 'はち', 十: 'じゅう', 卜: 'ぼく', 乙: 'おつ', 入: 'いる', 文: 'ぶん', 斗: 'とます', 方: 'ほう', 毛: 'け', 水: 'みず', 手: 'て', 父: 'ちち', 生: 'うまれる', 用: 'もちいる', 自: 'みずから', 至: 'いたる', 臣: 'しん', 而: 'しかして', 比: 'くらべる', 氏: 'うじ', 皮: 'けがわ', 甘: 'あまい', 鬼: 'おに', 犬: 'いぬ', 人: 'ひと', 止: 'とめる',
};
/** 左にあるときと それ以外で 名前が変わる部首 */
const SIDE_NAMES = {
  言: ['ごんべん', 'げん'], 糸: ['いとへん', 'いと'], 木: ['きへん', 'き'], 日: ['ひへん', 'ひ'], 火: ['ひへん', 'ひ'], 土: ['つちへん', 'つち'], 金: ['かねへん', 'かね'], 石: ['いしへん', 'いし'],
  王: ['おうへん', 'おう'], 玉: ['たまへん', 'たま'], 口: ['くちへん', 'くち'], 女: ['おんなへん', 'おんな'], 子: ['こへん', 'こ'], 貝: ['かいへん', 'かい'], 車: ['くるまへん', 'くるま'], 足: ['あしへん', 'あし'], 目: ['めへん', 'め'],
  田: ['たへん', 'た'], 米: ['こめへん', 'こめ'], 衣: ['ころもへん', 'ころも'], 示: ['しめすへん', 'しめす'], 食: ['しょくへん', 'しょく'], 馬: ['うまへん', 'うま'], 魚: ['うおへん', 'うお'], 山: ['やまへん', 'やま'], 巾: ['はばへん', 'はば'],
  白: ['しろへん', 'しろ'], 立: ['たつへん', 'たつ'], 耳: ['みみへん', 'みみ'], 舟: ['ふねへん', 'ふね'], 虫: ['むしへん', 'むし'], 酉: ['とりへん', 'ひよみのとり'], 里: ['さとへん', 'さと'], 牛: ['うしへん', 'うし'], 矢: ['やへん', 'や'], 禾: ['のぎへん', 'のぎ'],
  革: ['かわへん', 'かくのかわ'], 歹: ['がつへん', 'がつ'], 片: ['かたへん', 'かた'], 骨: ['ほねへん', 'ほね'], 角: ['つのへん', 'つの'], 身: ['みへん', 'み'], 弓: ['ゆみへん', 'ゆみ'], 方: ['ほうへん', 'ほう'], 鳥: ['とりへん', 'とり'],
};
function radicalName(el, pos, original) {
  if (el === '阝') return pos === 'left' ? 'こざとへん' : pos === 'right' ? 'おおざと' : undefined;
  if (el === '月') return undefined; // つき・にくづきで分かれる
  if (el === '竹') return pos === 'top' ? 'たけかんむり' : 'たけ';
  const side = SIDE_NAMES[el] ?? (original ? SIDE_NAMES[original] : undefined);
  if (side) return pos === 'left' ? side[0] : side[1];
  return RADICAL_NAMES[el];
}
/** 部首用の字（CJK部首補助）は ふつうの字に直して見せる（フォントにない字があるため） */
const PLAIN = { '⻌': '辶', '⻍': '辶', '⻏': '阝', '⻖': '阝', '⺮': '竹', '⺡': '氵', '⺅': '亻', '⺘': '扌', '⺖': '忄', '⺌': '小', '⺕': '彐', '⺤': '爫', '⺦': '丬', '⻞': '飠' };
const plain = (c) => PLAIN[c] ?? c;
const hex = (c) => c.codePointAt(0).toString(16).padStart(5, '0');
const attr = (tag, name) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];
function readVg(c) {
  const p = join(kanjivgDir, `${hex(c)}.svg`);
  return existsSync(p) ? readFileSync(p, 'utf8') : null;
}
function vgInfo(c, svg) {
  // 部首：kvg:radical="general" のついた部品
  const tags = [...svg.matchAll(/<g [^>]*>/g)].map((m) => m[0]);
  const rad = tags.find((t) => attr(t, 'kvg:radical') === 'general') ?? tags.find((t) => attr(t, 'kvg:radical') === 'tradit');
  let radical, name;
  if (rad) {
    radical = attr(rad, 'kvg:element');
    name = radicalName(radical, attr(rad, 'kvg:position'), attr(rad, 'kvg:original'));
    radical = plain(radical);
  }
  // ヒントの部品：いちばん外側が きれいに2つ（左右か上下）に分かれる字だけ
  let parts;
  const rootOpen = svg.indexOf(`<g id="kvg:${hex(c)}"`);
  if (rootOpen >= 0) {
    let depth = 0;
    const kids = [];
    let directPath = false;
    const re = /<g [^>]*>|<\/g>|<path [^>]*\/>/g;
    re.lastIndex = svg.indexOf('>', rootOpen) + 1;
    for (let m; (m = re.exec(svg)); ) {
      if (m[0] === '</g>') {
        if (depth === 0) break;
        depth--;
      } else if (m[0].startsWith('<g')) {
        if (depth === 0) kids.push(m[0]);
        depth++;
      } else if (depth === 0) directPath = true;
    }
    const pos = kids.map((k) => attr(k, 'kvg:position'));
    const els = kids.map((k) => attr(k, 'kvg:element'));
    const pairOk = (pos[0] === 'left' && pos[1] === 'right') || (pos[0] === 'top' && pos[1] === 'bottom');
    if (!directPath && kids.length === 2 && pairOk && els[0] && els[1] && !kids.some((k) => attr(k, 'kvg:part'))) parts = [plain(els[0]), plain(els[1])];
  }
  return { radical, name, parts };
}
/** 書き順の絵（1画ずつ順に書かれていく 番号つき） */
function strokeSvg(c, svg) {
  const paths = [...svg.matchAll(/<path [^>]*\sd="([^"]+)"[^>]*\/>/g)].map((m) => m[1]);
  const nums = [...svg.matchAll(/<text transform="([^"]+)">(\d+)<\/text>/g)].map((m) => ({ t: m[1], n: Number(m[2]) }));
  const step = 0.7;
  const ghost = paths.map((d) => `<path d="${d}"/>`).join('');
  const ink = paths.map((d, i) => `<path pathLength="1" style="animation-delay:${(i * step).toFixed(2)}s" d="${d}"/>`).join('');
  const label = nums.map(({ t, n }) => `<text transform="${t}" style="animation-delay:${((n - 1) * step).toFixed(2)}s">${n}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 109 109" role="img" aria-label="${c}の書き順">
<!-- 書き順：KanjiVG（CC BY-SA 3.0）Copyright (C) 2009-2026 Ulrich Apel https://kanjivg.tagaini.net 色と動きは漢食で変更 -->
<style>
.g path{fill:none;stroke:#ece5d8;stroke-width:4;stroke-linecap:round;stroke-linejoin:round}
.s path{fill:none;stroke:#3a3029;stroke-width:4;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;visibility:hidden;animation:d ${step - 0.1}s ease-out forwards}
.n text{font:700 8px sans-serif;fill:#2f86a6;opacity:0;animation:o .2s forwards}
@keyframes d{from{visibility:visible;stroke-dashoffset:1}to{visibility:visible;stroke-dashoffset:0}}
@keyframes o{to{opacity:1}}
@media (prefers-reduced-motion:reduce){.s path{animation:none;stroke-dashoffset:0;visibility:visible}.n text{animation:none;opacity:1}}
</style>
<g class="g">${ghost}</g><g class="s">${ink}</g><g class="n">${label}</g>
</svg>
`;
}

// ------------------------------------------------------------ 組み立て
const ROMA = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko', が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo', た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do', な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo', ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo', ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', を: 'o', ん: 'n',
};
function romaji(s) {
  let out = '';
  const ch = [...s];
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i];
    const next = ch[i + 1];
    if (c === 'っ') {
      const r = ROMA[next] ?? '';
      out += r.startsWith('ch') ? 't' : r[0] ?? '';
      continue;
    }
    if (c === 'ー') continue;
    if ('ゃゅょ'.includes(next ?? '_') && ROMA[c]) {
      const base = ROMA[c];
      const y = { ゃ: 'a', ゅ: 'u', ょ: 'o' }[next];
      out += /^(shi|chi|ji)$/.test(base) ? base.slice(0, -1) + y : base.slice(0, -1) + 'y' + y;
      i++;
      continue;
    }
    if (c === 'ん' && /^[aiueoy]/.test(ROMA[next] ?? '')) {
      out += 'n';
      continue;
    }
    out += ROMA[c] ?? '';
  }
  return out;
}

if (problems.length) {
  console.error(`\n直すところがあります（${problems.length}件）`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}

const ids = new Set(baseWords.map((w) => w.id));
const more = rows.map((r) => {
  let id = `w_${romaji(r.reading)}`;
  for (let n = 2; ids.has(id); n++) id = `w_${romaji(r.reading)}_${n}`;
  ids.add(id);
  const { picked, segmented } = misreadings(r.surface, r.reading);
  return { ...r, id, misreadings: picked, segmented };
});

const allKanji = [...new Set([...baseWords, ...more].flatMap((w) => [...w.surface].filter((c) => isKanji(c) && c !== '々')))].sort();
const kanjiMore = {};
const partsMore = {};
const missing = [];
rmSync('public/strokes', { recursive: true, force: true });
mkdirSync('public/strokes', { recursive: true });
for (const c of allKanji) {
  const svg = readVg(c);
  if (!svg) {
    missing.push(c);
    continue;
  }
  writeFileSync(`public/strokes/${hex(c)}.svg`, strokeSvg(c, svg));
  const { radical, name, parts } = vgInfo(c, svg);
  if (!baseKanji.has(c)) {
    const k = kdic.get(c);
    if (!k?.strokes) missing.push(`${c}（画数）`);
    kanjiMore[c] = { strokes: k?.strokes ?? 0, ...(radical ? { radical } : {}), ...(radical && name ? { radicalName: name } : {}) };
  }
  if (!baseParts.has(c) && parts) partsMore[c] = parts;
}
if (missing.length) {
  console.error(`KanjiVG か KANJIDIC2 にない字：${missing.join(' ')}`);
  process.exit(1);
}

const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const lines = [];
lines.push('// このファイルは scripts/build-words.mjs が作ります（手で直さず data-src/words-more.tsv を直して作り直す）');
lines.push('// ・見出しと読み：JMdict（EDRDG CC BY-SA 4.0）にある組み合わせだけ');
lines.push('// ・読みまちがいの選択肢：KANJIDIC2（EDRDG CC BY-SA 4.0）の音読み・訓読みから自動で作ったもの');
lines.push('// ・画数：KANJIDIC2　部首とヒントの部品：KanjiVG（CC BY-SA 3.0）');
lines.push('// ・意味と例文：このアプリ用に書き下ろしたもの');
lines.push("import type { KanjiInfo, Word } from './words';");
lines.push('');
lines.push('export const WORDS_MORE: Word[] = [');
for (const w of more) {
  const mis = w.misreadings.length ? `, misreadings: [${w.misreadings.map(q).join(', ')}]` : '';
  lines.push(`  { id: ${q(w.id)}, surface: ${q(w.surface)}, reading: ${q(w.reading)}, meaning: ${q(w.meaning)}, example: ${q(w.example)}, scene: ${q(w.scene)}, level: ${w.level}${mis} },`);
}
lines.push('];');
lines.push('');
lines.push('export const KANJI_MORE: Record<string, KanjiInfo> = {');
for (const [c, k] of Object.entries(kanjiMore)) {
  lines.push(`  ${c}: { strokes: ${k.strokes}${k.radical ? `, radical: ${q(k.radical)}` : ''}${k.radicalName ? `, radicalName: ${q(k.radicalName)}` : ''} },`);
}
lines.push('};');
lines.push('');
lines.push('export const PARTS_MORE: Record<string, [string, string]> = {');
for (const [c, p] of Object.entries(partsMore)) lines.push(`  ${c}: [${q(p[0])}, ${q(p[1])}],`);
lines.push('};');
writeFileSync('src/data/words.more.ts', lines.join('\n') + '\n');

const noSeg = more.filter((w) => !w.segmented).map((w) => w.surface);
const fewMis = more.filter((w) => w.misreadings.length < 3).map((w) => `${w.surface}(${w.misreadings.length})`);
console.log(`\n追加 ${more.length}語　合計 ${baseWords.length + more.length}語`);
console.log(`漢字 ${allKanji.length}字（書き順 ${allKanji.length}枚）　ヒントの部品 ${Object.keys(partsMore).length}字ふえた`);
console.log(`部首の名前がない字：${Object.entries(kanjiMore).filter(([, k]) => !k.radicalName).map(([c, k]) => `${c}${k.radical ?? '-'}`).join(' ')}`);
console.log(`読みを字に分けられなかった語：${noSeg.join(' ') || 'なし'}`);
console.log(`読みまちがいが3つに足りない語：${fewMis.join(' ') || 'なし'}`);
if (baseNotes.length) console.log(`元の語で JMdict と合わないもの：\n  ${baseNotes.join('\n  ')}`);
