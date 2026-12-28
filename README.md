# Gesture Inject for iOS

Touch gestures for a website's own `<video>` element on iOS — no native
fullscreen, so the gestures stay alive. Built and device-tested by
Shion Works on Gear Browser and Safari (via the Userscripts extension).

## Screenshots

| Portrait | Landscape (pseudo-fullscreen) |
|---|---|
| ![Portrait](portrait.png) | ![Landscape](landscape.png) |

## Gestures

- **Horizontal drag** — seek, with a preview. Moving your finger up while
  dragging makes the seek finer (×0.5 / ×0.25 / ×0.1).
- **Double-tap left / right** — ∓10 seconds.
- **Single tap** — play / pause.
- **Long press** — 2× speed while held.
- **Left-half vertical drag** — brightness.
- **Right-half vertical drag** — playback speed, 0.25–3× in 0.25 steps.
  (Volume is not controllable from JS on iOS WebKit: `video.volume` is
  ignored and Web Audio gain is bypassed for video audio. Use the device
  buttons. Verified on-device.)
- **⛶ button** — pseudo-fullscreen: the video fills the viewport while the
  gesture overlay stays on top. Rotate the device for landscape.
- **🚪 button** — quick exit: pauses and swaps the page for a plain search
  screen. Triple-tap the top-left corner to come back. The address-bar URL
  does not change.

Tap **🎛 OFF → ON** (bottom-left, shown when a large video is on the page)
to enable; tap again to hand control back to the site's own UI. While ON,
the site's controls (quality, subtitles, ad-skip) are under the overlay —
switch OFF for those.

## Install

Get it on Greasy Fork: https://greasyfork.org/scripts/610331-gesture-inject-for-ios


- **Safari (iOS)**: install the free
  [Userscripts](https://apps.apple.com/app/userscripts/id1463298887)
  extension, add this script, enable the extension for the site, reload.
- **Gear Browser (iOS)**: add it in Gear's UserScript manager, enable,
  reopen the tab.

## Limitations

- Top frame only: videos inside embedded (iframe) players are not covered.
- Pseudo-fullscreen moves the `<video>` element out of its container and
  back; some sites may pause or restart playback when that happens.
- Ads that share the main video element also receive gestures.

## 日本語

iOSで、サイト側の `<video>` 要素にそのままジェスチャー操作を重ねる
UserScriptです。ネイティブ全画面を使わないので、操作が消えません。
Gear Browser と Safari（Userscripts拡張）で実機確認しています。

- 横ドラッグ：シーク（指を上にずらすと細かく調整できます）
- 左右ダブルタップ：∓10秒／シングルタップ：再生・停止
- 長押し：押している間2倍速
- 左半分の縦ドラッグ：明るさ／右半分の縦ドラッグ：速度 0.25〜3倍
  （iOSではJSから音量を変えられないため、音量は端末ボタンで）
- ⛶：疑似全画面（横向きにすると大きく表示）
- 🚪：すぐ離脱（検索画面風に切り替え。左上を3回タップで復帰）

🎛ボタンをONにすると有効化、もう一度押すとサイト側の操作に戻ります。
埋め込み（iframe）プレイヤー内の動画には対応していません。

## License

MIT — Shion Works
