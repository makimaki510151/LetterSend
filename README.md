# LetterSend

手紙の本文をサーバーに保存せず、URL の `#` 以降に埋め込んで共有する仕組みです。

## URL 構成

| 用途 | URL 例 |
|------|--------|
| **手紙を書く**（執筆） | `https://makimaki510151.github.io/LetterSend/` |
| **共有・閲覧**（受け取り手） | `https://makimaki510151.github.io/LetterSend/view/#v2.xxxxx` |

執筆ページと共有 URL は **階層を分けています**。共有 URL だけを相手に送り、執筆ページの URL は送り手が使います。

```
[執筆]  /LetterSend/
            ↓ 共有 URL を生成
[閲覧]  /LetterSend/view/#v2.xxxxx
            ↓ 相手が開く
       封筒アニメーションで手紙を読む
```

## GitHub Pages の有効化

このリポジトリには GitHub Actions によるデプロイ設定（`.github/workflows/pages.yml`）が含まれています。

1. 変更を `main` ブランチに push
2. GitHub リポジトリ → **Settings → Pages**
3. **Build and deployment → Source** を **GitHub Actions** に変更
4. **Actions** タブで `Deploy GitHub Pages` ワークフローが成功するまで待つ（数分）
5. 公開 URL: `https://makimaki510151.github.io/LetterSend/`

初回は Settings → Pages で GitHub Actions を選ばないとデプロイが走りません。

## 手紙データ形式

### JSON（エンコード前）

```json
{
  "to": "田中太郎",
  "from": "山田花子",
  "pages": ["1ページ目", "2ページ目"]
}
```

`pages` の代わりに `body` 1本でも可。複数ページは `\n---\n` で区切ります。

### ハッシュ形式

| 形式 | 内容 | 用途 |
|------|------|------|
| `v1.{Base64URL}` | UTF-8 JSON をそのまま Base64URL | 短文 |
| `v2.{Base64URL}` | UTF-8 JSON を **deflate-raw** 圧縮して Base64URL | 長文（自動選択） |

- 執筆ページは **180 文字以上**の JSON で自動的に v2 を選びます（圧縮後が長くなる場合は v1 にフォールバック）
- 閲覧ページ（`/view/`）は v1 / v2 両方に対応

### モバイルアプリでの URL 生成

`js/letter-codec.js` と同じロジックを移植してください。

```javascript
const shareUrl = await LetterCodec.buildShareUrl(
  { to: "田中太郎", body: "本文\n\n---\n\n追伸" },
  { viewBaseUrl: "https://makimaki510151.github.io/LetterSend/view/" }
);
// → https://.../LetterSend/view/#v2.xxxxx
```

v2 圧縮（モバイル側の参考実装）:

1. `JSON.stringify(payload)` を UTF-8 バイト列に
2. **deflate-raw**（zlib ラッパなし）で圧縮
3. Base64 → URL 安全化（`+`→`-`, `/`→`_`, 末尾 `=` 削除）
4. 先頭に `v2.` を付与

## ローカルで試す

```powershell
cd C:\Users\nec\mkmk\00_GitHub\LetterSend
python -m http.server 8080
```

| ページ | URL |
|--------|-----|
| 執筆 | http://localhost:8080/ |
| 閲覧 | http://localhost:8080/view/#v1.xxxxx |

## 閲覧操作

| 操作 | 動作 |
|------|------|
| ページ読み込み | 封筒が自動で開き始める（約 0.7 秒後） |
| タップ / 左クリック | 次のページ |
| 右クリック / 右スワイプ | 前のページ |
| 最後のページ後 | 封筒に戻る |

## ファイル構成

```
LetterSend/
├── index.html              … 手紙を書く（ルート）
├── view/
│   └── index.html          … 共有 URL の閲覧専用
├── js/
│   └── letter-codec.js     … エンコード / デコード
└── .github/workflows/
    └── pages.yml           … GitHub Pages デプロイ
```

## 注意

- `#` 以降は **暗号化ではありません**（Base64 は誰でもデコード可能）。機密情報の送信には向きません。
- URL 長には上限があります。長文は v2 圧縮を使い、それでも長い場合は本文を短くしてください。
- 旧 URL（ルート `/#v1.xxx`）で開いた場合、自動的に `/view/#v1.xxx` へリダイレクトされます。
