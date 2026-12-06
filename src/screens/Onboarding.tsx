import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ASSETS, partnerArt } from '../config/assets.config';
import { AssetImage, assetUrl } from '../art/AssetImage';
import { PetSprite, type PetMotion } from '../art/PetSprite';
import { useReducedMotion } from '../lib/env';
import { DEFAULT_PET_NAME } from '../store/reducer';
import { dispatch, useGame } from '../store/store';
import { SPECIES, type Species } from '../store/types';
import { Icon } from '../ui/parts';

// はじめの案内（Figma オンボーディング 6画面）
//   0 タイトル（LPと同じ 落ちてくるキャラと浮かぶ家具）
//   1 パートナーを選ぶ  2 名前をつける  3 しらべる  4 あそぶ  5 ごはんや家具をゲット（動く画面）

const OB = (file: string) => assetUrl(`assets/onboard/${file}`);
const NAME_MAX = 12;
/** シャッフルで出す名前 */
const NAMES = ['もち', 'だいふく', 'きなこ', 'おはぎ', 'みたらし', 'あんこ', 'こむぎ', 'ごま', 'わらび', 'くるみ', 'あずき', 'むぎ', 'ちくわ', 'おこげ', 'ぽてと'];

const PAGES: { title: string; lead?: string }[] = [
  { title: 'パートナーを選ぶ' },
  { title: '名前をつけてあげる' },
  { title: '困ったらすぐしらべよう！', lead: '検索、カメラ、音声入力で調べたい\n漢字をしらべることができます。' },
  { title: '調べた漢字であそぼう！', lead: '指で漢字を書いたり、答えを選択\nしたりして、簡単にあそべます。' },
  { title: 'ごはんや家具をゲット！', lead: 'あそんでゲットしたごはんは\nパートナーに！家具も飾れます。' },
];

/** 決まった大きさの絵を 枠に合わせて縮める倍率 */
function useFit<T extends HTMLElement>(w: number, h?: number) {
  const ref = useRef<T>(null);
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const r = el.getBoundingClientRect();
      if (r.width) setK(h ? Math.min(r.width / w, r.height / h) : r.width / w);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w, h]);
  return [ref, k] as const;
}

export function Onboarding() {
  const pet = useGame((s) => s.pet);
  const [step, setStep] = useState(0);
  const [species, setSpecies] = useState<Species>(pet.species);
  const [name, setName] = useState(pet.name === DEFAULT_PET_NAME ? '' : pet.name);
  const finish = () => dispatch({ type: 'onboard', name: name.trim() || pet.name, species, at: Date.now() });
  const next = () => (step === PAGES.length ? finish() : setStep((s) => s + 1));

  if (step === 0) return <TitleScene onStart={next} />;

  const page = PAGES[step - 1];
  return (
    <div className="onboard" role="dialog" aria-modal="true" aria-labelledby="ob-title">
      <header className="ob-head">
        <h1 className="ob-head__title" id="ob-title">
          {page.title}
        </h1>
        <div className="ob-head__row">
          <span className="ob-dots" aria-label={`${step} / ${PAGES.length}`}>
            {PAGES.map((_, i) => (
              <span key={i} className={i < step ? 'is-on' : ''} />
            ))}
          </span>
          <button type="button" className="icon-btn ob-back" onClick={() => setStep((s) => s - 1)} aria-label="もどる">
            <Icon name="back" />
          </button>
          {/* 最後の画面はボタンで始めるので スキップは出さない */}
          {step < PAGES.length && (
            <button type="button" className="ob-skip" onClick={finish}>
              スキップ
            </button>
          )}
        </div>
      </header>

      <div className={`ob-body ob-body--${step}`} key={step}>
        {page.lead && <Lead text={page.lead} />}
        {step === 1 && <PickPartner value={species} onChange={setSpecies} />}
        {step === 2 && <NameStep species={species} name={name} onChange={setName} />}
        {step === 3 && (
          <Phone>
            <img className="ob-phone__shot" src={OB('search.webp')} alt="しらべる画面" />
            {/* ヘッダーの小さいパートナーは 選んだ子にする */}
            <div className="ob-phone__headpet" aria-hidden="true">
              <PetSprite state="idle" motion="none" species={species} />
            </div>
          </Phone>
        )}
        {step === 4 && (
          <Phone>
            <img className="ob-phone__shot" src={OB('play.webp')} alt="あそぶ画面" />
          </Phone>
        )}
        {step === 5 && (
          <Phone>
            <FeedDemo species={species} name={name.trim() || pet.name} />
          </Phone>
        )}
      </div>

      <div className="ob-foot">
        <button type="button" className="btn btn--primary btn--lg btn--block" onClick={next}>
          {step === PAGES.length ? '漢食をあそぶ！' : '次へ'}
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------ 0 タイトル */
// 位置は Figma（402×874）の値そのまま。家具の角度も同じ
const CHARS = [
  { id: 'ojisan', x: 137, y: 347, w: 128 },
  { id: 'owl', x: 223, y: 441, w: 128 },
  { id: 'hamster', x: 34, y: 449, w: 128 },
  { id: 'dog', x: 103, y: 413, w: 197 },
];
const FURNI = [
  { id: 'table', cx: 15.7, cy: 320.6, w: 96.7, r: -22.67, d: 0.8, bob: 1.7, dur: 3.4 },
  { id: 'carrot', cx: 101, cy: 294.2, w: 49.6, r: 30.84, d: 0.9, bob: 2.3, dur: 3 },
  { id: 'cushion', cx: 86.7, cy: 388, w: 72.2, r: 28.67, d: 0.84, bob: 2, dur: 3.8 },
  { id: 'clock', cx: 359.3, cy: 290.2, w: 49.5, r: 19, d: 0.94, bob: 1.9, dur: 3.1 },
  { id: 'poster', cx: 387.6, cy: 358.8, w: 57, r: -32.47, d: 0.88, bob: 2.5, dur: 3.6 },
  { id: 'chest', cx: 307, cy: 370.4, w: 48, r: 21.1, d: 0.82, bob: 2.1, dur: 3.4 },
];

function TitleScene({ onStart }: { onStart: () => void }) {
  const [ref, k] = useFit<HTMLDivElement>(402, 874);
  return (
    <div className="onboard ob-title" ref={ref} role="dialog" aria-modal="true" aria-label="漢食へようこそ">
      <div className="ob-title__stage" style={{ '--k': k } as CSSProperties}>
        <div className="ob-title__shake">
          <div className="ob-title__bg" style={{ backgroundImage: `url(${OB('wall.webp')})` }} />
          {CHARS.map((c) => (
            <img key={c.id} className="ob-title__char" src={OB(`${c.id}.webp`)} alt="" style={{ left: c.x, top: c.y, width: c.w }} />
          ))}
          {FURNI.map((f) => (
            <span
              key={f.id}
              className="ob-title__rise ob-title__furni"
              style={{ left: f.cx, top: f.cy, width: f.w, animationDelay: `${f.d}s` }}
              aria-hidden="true"
            >
              <span className="ob-title__bob" style={{ animationDelay: `${f.bob}s`, animationDuration: `${f.dur}s` }}>
                <img src={OB(`${f.id}.webp`)} alt="" style={{ transform: `rotate(${f.r}deg)` }} />
              </span>
            </span>
          ))}
          <h1 className="ob-title__rise ob-title__logo" style={{ animationDelay: '0.86s' }}>
            <img src={assetUrl(ASSETS.logo.src)} alt="漢食 KANSHOKU" width={242} height={208} />
          </h1>
        </div>
        <button type="button" className="btn btn--primary btn--lg ob-title__start" onClick={onStart}>
          あそぶ
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------ 1 パートナーを選ぶ */
function PickPartner({ value, onChange }: { value: Species; onChange: (s: Species) => void }) {
  return (
    <div className="ob-pick" role="radiogroup" aria-label="パートナー">
      {SPECIES.map((s) => (
        <button key={s} type="button" role="radio" aria-checked={value === s} className={`ob-pick__card ${value === s ? 'is-on' : ''}`} onClick={() => onChange(s)}>
          <span className="ob-pick__art">
            <PetSprite state="idle" motion={value === s ? 'idle' : 'none'} species={s} label={partnerArt(s).name} />
          </span>
          <span className="ob-pick__name">{partnerArt(s).name}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------ 2 名前 */
function NameStep({ species, name, onChange }: { species: Species; name: string; onChange: (v: string) => void }) {
  const [spin, setSpin] = useState(0);
  const shuffle = () => {
    const pool = NAMES.filter((n) => n !== name);
    onChange(pool[Math.floor(Math.random() * pool.length)]);
    setSpin((n) => n + 1);
  };
  return (
    <div className="ob-name">
      <div className="ob-name__pet">
        <PetSprite state="idle" motion="cheer" motionKey={spin} species={species} label={partnerArt(species).name} />
      </div>
      <div className="ob-name__field">
        <button type="button" className="ob-name__shuffle" onClick={shuffle} aria-label="名前をシャッフル">
          <ShuffleIcon style={{ rotate: `${spin * 180}deg` }} />
        </button>
        <input
          value={name}
          onChange={(e) => onChange(e.target.value.slice(0, NAME_MAX))}
          maxLength={NAME_MAX}
          placeholder="名前を書いてね！"
          aria-label="パートナーの名前"
          enterKeyHint="done"
        />
        <span className="ob-name__count">
          {name.length}/{NAME_MAX}
        </span>
      </div>
      <p className="ob-name__note">※名前は後からプロフィールで変えられます</p>
      <p className="ob-name__note">
        ※<ShuffleIcon className="ob-name__noteicon" />
        このアイコンを押すと名前をシャッフルして選べます
      </p>
    </div>
  );
}

/** Fluent UI の arrow_sync（塗り・角丸） */
function ShuffleIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" className={`icon ${className ?? ''}`} style={style} fill="currentColor" aria-hidden="true">
      <path d="M16.05 5.03a1 1 0 0 0 .19 1.4A6.98 6.98 0 0 1 19 12a7 7 0 0 1-5.92 6.92l.71-.71a1 1 0 0 0-1.41-1.42l-2.5 2.5a1 1 0 0 0 0 1.42l2.5 2.5a1 1 0 0 0 1.41-1.42l-.84-.84A9 9 0 0 0 17.45 4.84a1 1 0 0 0-1.4.19Zm-1.93-1.74-2.5-2.5a1 1 0 0 0-1.5 1.32l.09.1.84.84A9 9 0 0 0 6.27 18.94a1 1 0 1 0 1.27-1.54A6.98 6.98 0 0 1 5 12a7 7 0 0 1 5.92-6.92l-.71.71a1 1 0 0 0 1.32 1.5l.1-.09 2.5-2.5a1 1 0 0 0 .08-1.32l-.09-.1Z" />
    </svg>
  );
}

/* ------------------------------------------------ 3〜5 */
function Lead({ text }: { text: string }) {
  return (
    <p className="ob-lead">
      <span className="ob-lead__slash" aria-hidden="true" />
      <span className="ob-lead__text">{text}</span>
      <span className="ob-lead__slash ob-lead__slash--r" aria-hidden="true" />
    </p>
  );
}

/** 白い枠のスマホ。中身は 402×874 の画面を縮めて入れる */
function Phone({ children }: { children: ReactNode }) {
  const [ref, k] = useFit<HTMLDivElement>(402);
  return (
    <div className="ob-phone">
      <div className="ob-phone__screen" ref={ref}>
        <div className="ob-phone__device" style={{ '--k': k } as CSSProperties}>
          {children}
          <div className="ob-phone__status" aria-hidden="true">
            <span className="ob-phone__time">10:30</span>
            <span className="ob-phone__island" />
            <svg className="ob-phone__icons" viewBox="0 0 66 14" fill="currentColor">
              <rect x="0" y="9" width="3" height="4" rx="1" />
              <rect x="5" y="6.5" width="3" height="6.5" rx="1" />
              <rect x="10" y="4" width="3" height="9" rx="1" />
              <rect x="15" y="1.5" width="3" height="11.5" rx="1" />
              <path d="M31 3.2c2.3 0 4.4.9 6 2.4l1.2-1.3A10.3 10.3 0 0 0 31 1.4c-2.8 0-5.3 1.1-7.2 2.9l1.2 1.3A8.5 8.5 0 0 1 31 3.2Zm0 3.6c1.3 0 2.5.5 3.4 1.3l1.2-1.3A6.7 6.7 0 0 0 31 5c-1.8 0-3.4.7-4.6 1.8l1.2 1.3c.9-.8 2.1-1.3 3.4-1.3Zm0 3.6c-.4 0-.8.2-1.1.4L31 12.9l1.1-2.1c-.3-.2-.7-.4-1.1-.4Z" />
              <rect x="42.5" y="1.5" width="20" height="11" rx="3.5" fill="none" stroke="currentColor" strokeOpacity=".4" />
              <rect x="44.5" y="3.5" width="16" height="7" rx="2" />
              <rect x="63.5" y="5" width="1.5" height="4" rx=".75" opacity=".4" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------ 5 ごはんや家具をゲット → ドラッグでごはんをあげる */
// 下の画面は 本物のごはんかごを開いた部屋（パートナー・ゲージ・テーブルを消して撮影）
// その上に 選んだパートナーと 動く部品を重ねる。数値は 402×874 の画面での位置
const SPOT = { pet: { x: 157, y: 349, w: 88, h: 87 }, table: { x: 248, y: 442, w: 151 }, card: { x: 40, y: 679, w: 64 } };
/** 1回の長さと 場面の切りかわり（ミリ秒） */
const LOOP = 10400;
const PHASES = [
  { at: 0, p: 'get' }, // ゲットのカード
  { at: 2600, p: 'fly' }, // 家具が部屋へ ごはんがかごへ
  { at: 3700, p: 'hand' }, // 手が出てくる
  { at: 4300, p: 'drag' }, // おにぎりを相棒まで運ぶ
  { at: 5500, p: 'eat' }, // 食べる
  { at: 8200, p: 'happy' }, // ごきげん
  { at: 9800, p: 'out' }, // うすく消えて最初へ
] as const;
type Phase = (typeof PHASES)[number]['p'];

function FeedDemo({ species, name }: { species: Species; name: string }) {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>(reduce ? 'happy' : 'get');
  const [loop, setLoop] = useState(0);

  useEffect(() => {
    if (reduce) {
      setPhase('happy');
      return;
    }
    const timers = PHASES.map(({ at, p }) => window.setTimeout(() => setPhase(p), at));
    timers.push(window.setTimeout(() => setLoop((n) => n + 1), LOOP));
    return () => timers.forEach(clearTimeout);
  }, [reduce, loop]);

  // 画面の高さに合わせて 部屋をどれだけ上にずらすか決める（ごはんかごのカードがボタンに隠れないように）
  // ずらしすぎると まんぷく度が上の時計の所に入るので 250 まで
  const rootRef = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(190);
  useLayoutEffect(() => {
    const fit = () => {
      const el = rootRef.current;
      const screen = el?.closest('.ob-phone__screen');
      const foot = document.querySelector('.ob-foot');
      if (!el || !screen || !foot) return;
      const sr = screen.getBoundingClientRect();
      const k = sr.width / 402;
      const visible = (foot.getBoundingClientRect().top + 8 - sr.top) / k;
      setShift(Math.round(Math.min(250, Math.max(190, SPOT.card.y + SPOT.card.w + 56 - visible))));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const after = (p: Phase) => PHASES.findIndex((x) => x.p === phase) >= PHASES.findIndex((x) => x.p === p);
  const eating = phase === 'eat';
  const motion: PetMotion = eating ? 'eat-chomp' : phase === 'happy' ? 'cheer' : phase === 'drag' ? 'lean' : 'idle';
  const canHold = !!partnerArt(species).eatingByFood.onigiri;

  return (
    <div ref={rootRef} className={`ob-feed is-${phase}`} key={loop} style={{ '--shift': `${shift}px` } as CSSProperties} aria-label={`ごはんと家具をゲットして ${name}にごはんをあげるようす`} role="img">
      <img className="ob-phone__shot" src={OB('feed.webp')} alt="" />

      {/* もらった家具：ゲット後に部屋の自分の場所へ */}
      <img className={`ob-feed__table ${after('fly') ? 'is-placed' : ''}`} src={assetUrl(ASSETS.furniture.table_dots.src)} alt="" style={{ left: SPOT.table.x, top: SPOT.table.y, width: SPOT.table.w }} />

      {/* パートナーとまんぷく度 */}
      <div className="ob-feed__pet" style={{ left: SPOT.pet.x, top: SPOT.pet.y, width: SPOT.pet.w, height: SPOT.pet.h }}>
        <PetSprite state={eating ? 'eating' : phase === 'happy' ? 'happy' : 'idle'} food={eating ? 'onigiri' : null} motion={motion} motionKey={phase} species={species} />
        {eating && !canHold && (
          <span className="ob-feed__bite">
            <AssetImage def={ASSETS.food.onigiri} decorative />
          </span>
        )}
        {(eating || phase === 'happy') && (
          <span className="fx fx--hearts ob-feed__fx">
            {[0, 1, 2].map((i) => (
              <span key={i} className="fx__piece" style={{ '--i': i } as CSSProperties}>
                <AssetImage def={ASSETS.deco.heart} decorative />
              </span>
            ))}
          </span>
        )}
        <div className="fullness" aria-hidden="true">
          <span className="fullness__label">まんぷく度</span>
          <span className="fullness__track">
            <span className="fullness__fill" style={{ width: after('eat') ? '86%' : '48%' }} />
          </span>
        </div>
      </div>

      {/* 運ばれるおにぎりと手 */}
      <div className="ob-feed__carry" style={{ left: SPOT.card.x, top: SPOT.card.y, width: SPOT.card.w, '--tx': `${SPOT.pet.x + SPOT.pet.w * 0.62 - SPOT.card.x - SPOT.card.w / 2}px`, '--ty': `${SPOT.pet.y + SPOT.pet.h * 0.5 - SPOT.card.y - SPOT.card.w / 2}px` } as CSSProperties}>
        <span className="ob-feed__food">
          <AssetImage def={ASSETS.food.onigiri} decorative />
        </span>
        <span className="ob-feed__hand">
          <AssetImage def={ASSETS.deco.hand} decorative />
        </span>
      </div>

      {/* ゲットのカード（あそんだあとのごほうび） */}
      <div className="ob-feed__get">
        <div className="ob-feed__card">
          <p className="ob-feed__head">ゲット！</p>
          <div className="ob-feed__items">
            <span className="ob-feed__item">
              <span className="ob-feed__art">
                <AssetImage def={ASSETS.food.onigiri} decorative />
              </span>
              おにぎり
            </span>
            <span className="ob-feed__item">
              {/* テーブルの絵は右に透明な余白があるので 絵の幅の分だけ右へずらして真ん中に見せる */}
              <span className="ob-feed__art">
                <span className="ob-feed__table-fit">
                  <AssetImage def={ASSETS.furniture.table_dots} decorative />
                </span>
              </span>
              水玉のテーブル
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
