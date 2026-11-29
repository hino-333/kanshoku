# データ・素材の出典とライセンス

## 漢字データ（`src/data/words.ts` と `src/data/words.more.ts`）

大学・バイト・仕事・くらしの場面でよく使う **322語** を収録しています。外部の辞書には接続していません（すべて端末の中で検索します）。

- `src/data/words.ts`：はじめに手で作った49語
- `src/data/words.more.ts`：追加の273語。`data-src/words-more.tsv` を直して `scripts/build-words.mjs` で作り直します（手で直さない）

| 項目 | 内容 | 確認方法 |
|---|---|---|
| 見出し語・読み | **全322語の「見出し＋読み」の組み合わせが JMdict にあることをプログラムで確認**（ない組み合わせがあると作り直しが止まる） | JMdict（EDRDG） |
| 意味 | このアプリのために書き下ろした短い要約。辞書の本文は転載していません | 国語辞典の語義と照らし合わせて確認できます |
| 例文 | このアプリのための作例（大学生活・バイト・仕事・くらしを想定）。見出し語が必ず入っていることを自動テストで確認 | — |
| 読みまちがいの選択肢 | 手作りの49語：よくある誤読（例：雰囲気→ふいんき）。追加の語：KANJIDIC2 の音読み・訓読みから自動で作ったもの（ほかの音読み・にごる／にごらない・のばす音など）。JMdict にある正しい読みは選択肢に入れません | — |
| 画数 | 手作りの49語の字：Unicode Unihan の `kTotalStrokes`。追加の字：KANJIDIC2 の画数 | https://www.unicode.org/charts/unihan.html ／ KANJIDIC2 |
| 部首 | 手作りの49語の字：Unihan の `kRSUnicode`（部首の分類が辞書によって分かれる字「当」は空欄）。追加の字：KanjiVG の部首の印（`kvg:radical="general"`）。部首の呼び名は よく使われる名前だけを入れ「月（つき・にくづき）」のように分かれるものは字だけ表示 | KanjiVG |
| ヒントの部品 | 手作りの49語の字：手で選んだ部品。追加の字：KanjiVG で いちばん外側が左右か上下の2つに分かれる字だけ | KanjiVG |
| 書き順 | **全472字**。KanjiVG の線と番号から作った絵（`public/strokes/<16進>.svg`）。1画ずつ書かれていくように色と動きをつけています | KanjiVG |

**注意**：意味と例文は制作者（AIを含む）が書いたものです。読みは JMdict と、画数・部首・書き順は KANJIDIC2・KanjiVG と機械的に照合していますが、意味と例文の全件を人が確認したわけではありません。

### データのライセンス

- **JMdict・KANJIDIC2**：Electronic Dictionary Research and Development Group（EDRDG）、CC BY-SA 4.0。https://www.edrdg.org/edrdg/licence.html
- **KanjiVG**：Copyright (C) 2009-2026 Ulrich Apel、CC BY-SA 3.0。https://kanjivg.tagaini.net
- これらから作ったデータ（`src/data/words.more.ts` と `public/strokes/`）は、同じ条件（CC BY-SA）で配布します。アプリの中では 調べる画面の収録語一覧と 書き順の画面に出典を表示しています

### データを作り直す

```bash
node scripts/build-words.mjs JMdict_e.gz kanjidic2.xml.gz kanjivg/kanji
```

- JMdict_e.gz：http://ftp.edrdg.org/pub/Nihongo/JMdict_e.gz
- kanjidic2.xml.gz：http://www.edrdg.org/kanjidic/kanjidic2.xml.gz
- KanjiVG：https://github.com/KanjiVG/kanjivg/releases の `kanjivg-*-main.zip` を展開した `kanji` フォルダ

### 将来の辞書接続

検索は `src/dictionary/provider.ts` の `DictionaryProvider` を通しています。外部の辞書APIに接続するときは、この部分を差し替えます（画面側の変更は不要です）。

## 文字の読み取り（カメラ）

- ライブラリ：tesseract.js（Apache License 2.0）
- 日本語データ：tessdata（Apache License 2.0）。初回に cdn.jsdelivr.net から取得します（約6MB）
- 画像は端末内で処理し、外部へ送信しません

## 音声入力

- ブラウザ標準の Web Speech API（SpeechRecognition）を使います
- Google Chrome などでは、音声がブラウザの提供元のサーバーに送られて文字になります。アプリ側では音声を保存・送信しません

## フォント

- LINE Seed JP（SIL Open Font License 1.1）— すべての文字（見出し・本文・ボタン・漢字の見本）
- Google Fonts から読み込みます。読み込めない場合は端末の日本語フォントで表示します

## アイコン

- Fluent UI System Icons の Filled 版（Microsoft・MIT License・https://github.com/microsoft/fluentui-system-icons）の形を `src/ui/icons.ts` に収録

## イラスト

- `public/assets/` の画像は、すべてこのMVPのために作った仮素材（SVG図形）です
- 参考画像に含まれるキャラクター・ロゴ・文章は使用していません
