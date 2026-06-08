# LetterSend

手紙の本文をサーバーに保存せず、URL の `#` 以降に埋め込んで共有する仕組みです。  
受け取った人が URL を開くと、封筒から手紙が出るアニメーションで読めます。

## 仕組み

```
[送り手アプリ]  手紙を JSON → Base64URL に変換
       ↓
https://your-site.github.io/LetterSend/#v1.xxxxx
       ↓
[閲覧サイト index.html]  # 以降を読み取り、その場で復号・アニメーション再生
```

- **閲覧サイト**（`index.html`）だけを GitHub Pages 等に置きます。手紙の文章はホスティング先に保存しません。
- **手紙データ**は URL フラグメント（`#` 以降）に載せます。サーバーへ本文は送られません。
- **共有**は生成 URL を LINE / SNS 等で送るだけです。

## デプロイ（GitHub Pages）

1. このリポジトリを GitHub に push
2. **Settings → Pages → Build and deployment**
   - Source: **Deploy from a branch**
   - Branch: `main` / **`/ (root)`**
3. 数分後、`https://<ユーザー名>.github.io/LetterSend/` で公開されます

本番で必要なのは **`index.html` 1ファイル**（CSS/JS はすべて同梱）です。  
`compose.html` と `js/letter-codec.js` は開発・モバイルアプリ実装用です。

## 手紙データ形式

### JSON（エンコード前）

```json
{
  "to": "フルー",
  "from": "太郎",
  "pages": [
    "1ページ目の本文",
    "2ページ目の本文"
  ]
}
```

`pages` の代わりに `body` 1本でも可。複数ページは `\n---\n` で区切ります。

```json
{
  "to": "フルー",
  "body": "1ページ目\n\n---\n\n追伸"
}
```

### URL ハッシュ

```
#v1.{Base64URL(JSON)}
```

- バージョン接頭辞: `v1.`
- エンコード: UTF-8 → Base64 → URL 安全化（`+`→`-`, `/`→`_`, 末尾 `=` 削除）
- 例:  
  `https://example.github.io/LetterSend/#v1.eyJ0byI6IuS4gOS4iSIsInBhZ2VzIjpbIuOCteODoeODvOODq-ODvOOCkuS4gOS4iSJdfQ`

### モバイルアプリでの URL 生成

`js/letter-codec.js` と同じ処理をアプリ側に実装してください。

```javascript
import LetterCodec from "./letter-codec"; // またはロジックを移植

const shareUrl = LetterCodec.buildShareUrl(
  "https://your-name.github.io/LetterSend/",
  {
    to: "フルー",
    pages: ["本文1", "追伸"],
  }
);
// → クリップボードにコピーして共有
```

```javascript
// ハッシュだけ欲しい場合
const hash = LetterCodec.encode({ to: "フルー", body: "本文\n\n---\n\n追伸" });
// → "v1.eyJ..."
const url = "https://your-name.github.io/LetterSend/#" + hash;
```

## ローカルで試す

```bash
# 例: Python
python -m http.server 8080
```

1. `http://localhost:8080/compose.html` で手紙を書いて URL 生成
2. 生成 URL を開くと `index.html` でアニメーション再生

## 閲覧操作

| 操作 | 動作 |
|------|------|
| ページ読み込み | 封筒が自動で開き始める（約 0.7 秒後） |
| タップ / 左クリック | 次のページ |
| 右クリック / 右スワイプ | 前のページ |
| 最後のページ後 | 封筒に戻る |

## 注意

- URL 長には上限があります（目安: ハッシュ全体で 2,000 文字以内）。長文はページを分けすぎない・将来圧縮形式を検討してください。
- `#` 以降はブラウザの履歴に残りやすく、**暗号化ではありません**。Base64 は誰でもデコードできます。機密情報の送信には向きません。
- LINE 等で URL が途中で切れないか、実機で必ず確認してください。
