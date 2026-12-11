// ==UserScript==
// @name         Gesture Inject for iOS (ジェスチャー注入)
// @name:ja      ジェスチャー注入 (Gesture Inject for iOS)
// @namespace    shionworks.gesture-player
// @version      1.9.0
// @description  Adds touch gestures (drag seek, double-tap skip, speed/brightness drags, pseudo-fullscreen, quick-exit button) to a site's own <video> on iOS. Tested on Gear Browser and Safari (Userscripts).
// @description:ja サイト側のvideo要素にジェスチャー操作（横ドラッグシーク・ダブルタップスキップ・速度/明るさドラッグ・疑似全画面・離脱ボタン）を重ねる。Gear Browser / Safari (Userscripts) で実機確認。
// @author       Kana (Shion Works)
// @license      MIT
// @match        *://*/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.top !== window) return;

  var video = null;
  var enabled = false;
  var toggleBtn = null;
  var overlay = null;
  var bar = null;
  var pill = null;
  var hideTimer = null;
  var brightness = 1;
  var pseudoFull = false;
  var emergencyEl = null;
  var savedTitle = null;
  var inEmergency = false;

  function emergencyExit() {
    inEmergency = true;
    if (video) { try { video.pause(); } catch (e) { /* noop */ } }
    if (pseudoFull) setPseudoFull(false);
    savedTitle = document.title;
    document.title = 'Search';
    if (overlay) overlay.style.display = 'none';
    if (toggleBtn) toggleBtn.style.display = 'none';
    if (emergencyEl) emergencyEl.style.display = 'block';
  }

  function emergencyRestore() {
    inEmergency = false;
    if (emergencyEl) emergencyEl.style.display = 'none';
    if (savedTitle !== null) { document.title = savedTitle; savedTitle = null; }
    if (toggleBtn) toggleBtn.style.display = video ? 'block' : 'none';
    positionOverlay();
    showBar();
    updateBar();
  }
  var savedVideoStyle = null;

  var videoHome = null; // {parent, next} 擬似全画面から戻す場所
  function setPseudoFull(on) {
    if (!video) return;
    pseudoFull = on;
    if (on) {
      savedVideoStyle = video.style.cssText;
      videoHome = { parent: video.parentNode, next: video.nextSibling };
      document.documentElement.appendChild(video);
      video.style.cssText = savedVideoStyle +
        ';position:fixed !important;left:0 !important;top:0 !important;' +
        'width:100vw !important;height:100vh !important;height:100dvh !important;' +
        'object-fit:contain !important;background:#000 !important;z-index:2147483645 !important;margin:0 !important;';
      try {
        var el = document.documentElement;
        if (el.requestFullscreen) el.requestFullscreen();
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      } catch (e) { /* noop */ }
      showPill('全画面');
    } else {
      video.style.cssText = savedVideoStyle || '';
      savedVideoStyle = null;
      if (videoHome && videoHome.parent) {
        if (videoHome.next && videoHome.next.parentNode === videoHome.parent) {
          videoHome.parent.insertBefore(video, videoHome.next);
        } else {
          videoHome.parent.appendChild(video);
        }
      }
      videoHome = null;
      try {
        if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
      } catch (e) { /* noop */ }
    }
    if (toggleBtn) toggleBtn.style.display = on ? 'none' : (video ? 'block' : 'none');
    requestAnimationFrame(positionOverlay);
    setTimeout(positionOverlay, 300);
  }

  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    var mm = h > 0 ? String(m).padStart(2, '0') : String(m);
    return (h > 0 ? h + ':' : '') + mm + ':' + String(s).padStart(2, '0');
  }

  function findVideo() {
    var best = null;
    var bestScore = 0;
    document.querySelectorAll('video').forEach(function (v) {
      var r = v.getBoundingClientRect();
      if (r.width <= window.innerWidth * 0.5) return;
      // 画面内に見えている面積で競う。画面外・下部のプレビュー動画が
      // 本編より大きくても勝たないようにする（YouTube対策）。
      var visW = Math.max(0, Math.min(r.right, window.innerWidth) - Math.max(r.left, 0));
      var visH = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0));
      var score = visW * visH;
      if (!v.paused && v.readyState > 2) score *= 1.5; // 再生中を優先
      if (v.muted) score *= 0.15; // ミュート自動再生はプレビュー動画の可能性が高い（YouTube対策）
      if (v.duration && v.duration > 60) score *= 1.5; // 長尺は本編の可能性が高い
      if (r.top < 0 || r.top > window.innerHeight * 0.6) score *= 0.5; // 画面上部にある動画を優先
      if (v === video) score *= 1.2; // 対象を頻繁に切り替えない（スクロール中の誤切替防止）
      if (score > bestScore) {
        best = v;
        bestScore = score;
      }
    });
    return best;
  }

  function showPill(text) {
    if (!pill) return;
    pill.textContent = text;
    pill.style.opacity = '1';
    clearTimeout(showPill._t);
    showPill._t = setTimeout(function () { pill.style.opacity = '0'; }, 900);
  }

  function showBar(ms) {
    if (!bar) return;
    bar.style.opacity = '1';
    bar.style.pointerEvents = 'auto';
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      if (video && !video.paused) {
        bar.style.opacity = '0';
        bar.style.pointerEvents = 'none';
      }
    }, ms || 3000);
  }

  function updateBar() {
    if (!bar || !video) return;
    var t = bar.querySelector('[data-time]');
    bar.querySelector('[data-exit]').onclick = function (e) {
      e.stopPropagation();
      emergencyExit();
    };
    var seek = bar.querySelector('[data-seek]');
    var play = bar.querySelector('[data-play]');
    if (t) t.textContent = fmt(video.currentTime) + ' / ' + fmt(video.duration);
    if (seek && document.activeElement !== seek && isFinite(video.duration) && video.duration > 0) {
      seek.value = String(Math.round(video.currentTime / video.duration * 1000));
    }
    if (play) play.textContent = video.paused ? '▶' : '⏸';
  }

  function isRotated() {
    // iOS Safariは向き固定APIが使えないため、縦画面の全画面ではCSSで90度回す
    return pseudoFull && window.innerHeight > window.innerWidth;
  }
  function localPoint(e) {
    if (!isRotated()) return { x: e.clientX, y: e.clientY };
    var cx = window.innerWidth / 2;
    var cy = window.innerHeight / 2;
    return { x: cx + (e.clientY - cy), y: cy - (e.clientX - cx) };
  }

  function applyFullStyle() {
    if (!video || !pseudoFull) return;
    if (video.parentNode !== document.documentElement) {
      document.documentElement.appendChild(video);
    }
    // サイト側JSがvideoのstyleを書き戻すことがあるため、毎tick上書きする。
    // vw/vhが回転に追随しない環境があるので実寸pxで指定する。
    var iw = window.innerWidth;
    var ih = window.innerHeight;
    if (isRotated()) {
      video.style.cssText = (savedVideoStyle || '') +
        ';position:fixed !important;' +
        'left:' + ((iw - ih) / 2) + 'px !important;top:' + ((ih - iw) / 2) + 'px !important;' +
        'width:' + ih + 'px !important;height:' + iw + 'px !important;' +
        'max-width:none !important;max-height:none !important;' +
        'transform:rotate(90deg) !important;' +
        'object-fit:contain !important;background:#000 !important;z-index:2147483645 !important;margin:0 !important;';
    } else {
      var ar = (video.videoWidth && video.videoHeight) ? video.videoHeight / video.videoWidth : ih / iw;
      // contain（切れない）とcover（幅いっぱい）の中間まで拡大する
      var h = ih + Math.max(0, iw * ar - ih) * 0.5;
      var w = h / ar;
      video.style.cssText = (savedVideoStyle || '') +
        ';position:fixed !important;left:' + ((iw - w) / 2) + 'px !important;top:' + ((ih - h) / 2) + 'px !important;' +
        'width:' + w + 'px !important;height:' + h + 'px !important;' +
        'max-width:none !important;max-height:none !important;transform:none !important;' +
        'object-fit:cover !important;background:#000 !important;z-index:2147483645 !important;margin:0 !important;';
    }
  }

  function positionOverlay() {
    if (!overlay || !video) return;
    applyFullStyle();
    if (isRotated()) {
      var iw = window.innerWidth;
      var ih = window.innerHeight;
      overlay.style.left = ((iw - ih) / 2) + 'px';
      overlay.style.top = ((ih - iw) / 2) + 'px';
      overlay.style.width = ih + 'px';
      overlay.style.height = iw + 'px';
      overlay.style.transform = 'rotate(90deg)';
      overlay.style.display = (enabled && !inEmergency) ? 'block' : 'none';
      return;
    }
    overlay.style.transform = 'none';
    if (pseudoFull) {
      overlay.style.left = '0px';
      overlay.style.top = '0px';
      overlay.style.width = window.innerWidth + 'px';
      overlay.style.height = window.innerHeight + 'px';
      overlay.style.display = (enabled && !inEmergency) ? 'block' : 'none';
      return;
    }
    var r = video.getBoundingClientRect();
    overlay.style.left = r.left + 'px';
    overlay.style.top = r.top + 'px';
    overlay.style.width = r.width + 'px';
    overlay.style.height = r.height + 'px';
    overlay.style.display = (enabled && !inEmergency && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight) ? 'block' : 'none';
  }

  function buildUi() {
    if (toggleBtn) return;

    toggleBtn = document.createElement('button');
    toggleBtn.textContent = '🎛 OFF';
    toggleBtn.style.cssText = 'position:fixed;left:14px;bottom:110px;z-index:2147483647;border:none;' +
      'background:rgba(70,70,80,.9);color:#fff;border-radius:999px;padding:12px 16px;font-size:15px;' +
      'font-family:-apple-system,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.4);display:none;';
    toggleBtn.onclick = function () {
      enabled = !enabled;
      toggleBtn.textContent = enabled ? '🎛 ON' : '🎛 OFF';
      toggleBtn.style.background = enabled ? '#0a84ff' : 'rgba(70,70,80,.9)';
      positionOverlay();
      if (enabled) { showBar(8000); updateBar(); }
    };
    document.documentElement.appendChild(toggleBtn);

    overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;z-index:2147483646;display:none;touch-action:none;' +
      'font-family:-apple-system,sans-serif;-webkit-user-select:none;user-select:none;';

    pill = document.createElement('div');
    pill.style.cssText = 'position:absolute;left:50%;top:18%;transform:translateX(-50%);' +
      'background:rgba(20,20,25,.88);color:#fff;padding:10px 20px;border-radius:999px;font-size:20px;' +
      'opacity:0;transition:opacity .2s;pointer-events:none;white-space:nowrap;';
    overlay.appendChild(pill);

    emergencyEl = document.createElement('div');
    emergencyEl.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#fff;display:none;' +
      'font-family:-apple-system,sans-serif;';
    (function () {
      var wrap = document.createElement('div');
      wrap.style.cssText = 'text-align:center;margin-top:32vh;';
      var logo = document.createElement('div');
      logo.style.cssText = 'font-size:44px;font-weight:500;color:#5f6368;letter-spacing:-1px;';
      logo.textContent = 'Search';
      var search = document.createElement('div');
      search.style.cssText = 'margin:26px auto 0;width:82%;max-width:480px;border:1px solid #dfe1e5;border-radius:999px;padding:13px 20px;color:#9aa0a6;font-size:16px;text-align:left;';
      search.textContent = '🔍  検索';
      wrap.appendChild(logo);
      wrap.appendChild(search);
      emergencyEl.appendChild(wrap);
    })();
    var cornerTaps = 0;
    var cornerTimer = null;
    emergencyEl.addEventListener('pointerdown', function (e) {
      // 左上隅を3回タップで復帰
      if (e.clientX < 80 && e.clientY < 120) {
        cornerTaps++;
        clearTimeout(cornerTimer);
        cornerTimer = setTimeout(function () { cornerTaps = 0; }, 1200);
        if (cornerTaps >= 3) { cornerTaps = 0; emergencyRestore(); }
      }
    });
    document.documentElement.appendChild(emergencyEl);

    bar = document.createElement('div');
    bar.style.cssText = 'position:absolute;left:0;right:0;bottom:0;padding:8px 12px 12px;' +
      'background:linear-gradient(transparent,rgba(0,0,0,.75));color:#fff;transition:opacity .25s;';
    (function () {
      var seek = document.createElement('input');
      seek.type = 'range'; seek.min = '0'; seek.max = '1000'; seek.value = '0';
      seek.setAttribute('data-seek', '');
      seek.style.cssText = 'width:100%;margin:0 0 6px;';
      bar.appendChild(seek);
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;gap:10px;white-space:nowrap;';
      function mkBtn(attr, text, style) {
        var b = document.createElement('button');
        b.setAttribute(attr, '');
        b.textContent = text;
        b.style.cssText = style;
        row.appendChild(b);
        return b;
      }
      mkBtn('data-back', '⏪10', 'background:none;border:none;color:#fff;font-size:20px;padding:4px;');
      mkBtn('data-play', '▶', 'background:none;border:none;color:#fff;font-size:24px;padding:4px;');
      mkBtn('data-fwd', '10⏩', 'background:none;border:none;color:#fff;font-size:20px;padding:4px;');
      var time = document.createElement('span');
      time.setAttribute('data-time', '');
      time.textContent = '0:00 / 0:00';
      time.style.cssText = 'font-size:13px;flex:1;white-space:nowrap;';
      row.appendChild(time);
      mkBtn('data-speed', '1.0x', 'background:rgba(255,255,255,.15);border:none;color:#fff;border-radius:8px;padding:6px 10px;font-size:14px;');
      mkBtn('data-full', '⛶', 'background:none;border:none;color:#fff;font-size:20px;padding:4px;');
      mkBtn('data-exit', '🚪離脱', 'background:#ff3b30;border:none;color:#fff;border-radius:8px;padding:7px 10px;font-size:14px;font-weight:600;');
      bar.appendChild(row);
    })();
    overlay.appendChild(bar);
    document.documentElement.appendChild(overlay);

    bar.querySelector('[data-play]').onclick = function (e) {
      e.stopPropagation();
      if (!video) return;
      if (video.paused) video.play(); else video.pause();
      showBar();
    };
    bar.querySelector('[data-back]').onclick = function (e) {
      e.stopPropagation();
      if (video) { video.currentTime = Math.max(0, video.currentTime - 10); showPill('-10秒'); }
      showBar();
    };
    bar.querySelector('[data-fwd]').onclick = function (e) {
      e.stopPropagation();
      if (video) { video.currentTime = Math.min(video.duration || 1e9, video.currentTime + 10); showPill('+10秒'); }
      showBar();
    };
    bar.querySelector('[data-speed]').onclick = function (e) {
      e.stopPropagation();
      if (!video) return;
      var speeds = [1, 1.25, 1.5, 2, 0.75];
      var i = speeds.indexOf(video.playbackRate);
      video.playbackRate = speeds[(i + 1) % speeds.length];
      e.target.textContent = video.playbackRate.toFixed(2).replace(/0$/, '') + 'x';
      showBar();
    };
    bar.querySelector('[data-full]').onclick = function (e) {
      e.stopPropagation();
      if (!video) return;
      setPseudoFull(!pseudoFull);
      showBar();
    };
    bar.querySelector('[data-exit]').onclick = function (e) {
      e.stopPropagation();
      emergencyExit();
    };
    var seek = bar.querySelector('[data-seek]');
    seek.addEventListener('input', function () {
      if (video && isFinite(video.duration)) {
        showPill(fmt(seek.value / 1000 * video.duration));
      }
      showBar();
    });
    seek.addEventListener('change', function () {
      if (video && isFinite(video.duration)) {
        video.currentTime = seek.value / 1000 * video.duration;
      }
    });
    // バー上のタッチはジェスチャー判定に流さない
    bar.addEventListener('pointerdown', function (e) { e.stopPropagation(); });

    attachGestures();
  }

  function attachGestures() {
    var startX = 0, startY = 0, startTime = 0, startPos = 0;
    var mode = null; // 'seek' | 'speed' | 'brightness' | 'longpress'
    var lastTapTime = 0, lastTapX = 0;
    var tapTimer = null;
    var longTimer = null;
    var prevRate = 1;
    var startRate = 1;
    var startBright = 1;
    var seekTarget = null;

    overlay.addEventListener('pointerdown', function (e) {
      if (!video) return;
      var p = localPoint(e);
      startX = p.x;
      startY = p.y;
      startTime = Date.now();
      startPos = video.currentTime;
      mode = null;
      seekTarget = null;
      prevRate = video.playbackRate;
      startRate = video.playbackRate;
      startBright = brightness;
      clearTimeout(longTimer);
      longTimer = setTimeout(function () {
        if (mode === null && video && !video.paused) {
          mode = 'longpress';
          video.playbackRate = 2;
          showPill('2.0x');
        }
      }, 450);
    });

    overlay.addEventListener('pointermove', function (e) {
      if (!video || startTime === 0) return;
      var p = localPoint(e);
      var dx = p.x - startX;
      var dy = p.y - startY;
      if (mode === null && Math.max(Math.abs(dx), Math.abs(dy)) > 12) {
        clearTimeout(longTimer);
        if (Math.abs(dx) >= Math.abs(dy)) mode = 'seek';
        else mode = (startX > window.innerWidth / 2) ? 'speed' : 'brightness'; // ローカル座標の中心は画面中心と一致
      }
      if (mode === 'seek') {
        var r = overlay.getBoundingClientRect();
        var up = Math.max(0, startY - p.y);
        var fine = up > 120 ? 0.1 : up > 60 ? 0.25 : up > 25 ? 0.5 : 1;
        var span = Math.min((video.duration || 600) * 0.25, 600);
        var delta = dx / r.width * span * fine;
        seekTarget = Math.max(0, Math.min(video.duration || 1e9, startPos + delta));
        showPill(fmt(seekTarget) + '（' + (delta >= 0 ? '+' : '') + Math.round(delta) + '秒' +
          (fine < 1 ? ' ・微調整x' + fine : '') + '）');
      } else if (mode === 'speed') {
        var rate = Math.max(0.25, Math.min(3, startRate - dy / 160));
        rate = Math.round(rate * 4) / 4;
        video.playbackRate = rate;
        showPill('速度 ' + rate.toFixed(2).replace(/\.?0+$/, '') + 'x');
      } else if (mode === 'brightness') {
        brightness = Math.max(0.3, Math.min(1.5, startBright - dy / 400));
        video.style.filter = 'brightness(' + brightness + ')';
        showPill('明るさ ' + Math.round(brightness * 100) + '%');
      }
    });

    function endPointer(e) {
      clearTimeout(longTimer);
      if (!video) { startTime = 0; return; }
      var dt = Date.now() - startTime;
      if (mode === 'seek' && seekTarget !== null) {
        video.currentTime = seekTarget;
      } else if (mode === 'longpress') {
        video.playbackRate = prevRate;
        showPill(prevRate + 'x');
      } else if (mode === null && dt < 300) {
        // タップ判定（ダブルタップと区別）
        var now = Date.now();
        var x = localPoint(e).x;
        if (now - lastTapTime < 320 && Math.abs(x - lastTapX) < 80) {
          clearTimeout(tapTimer);
          lastTapTime = 0;
          if (x < window.innerWidth / 2) {
            video.currentTime = Math.max(0, video.currentTime - 10);
            showPill('-10秒');
          } else {
            video.currentTime = Math.min(video.duration || 1e9, video.currentTime + 10);
            showPill('+10秒');
          }
          showBar();
        } else {
          lastTapTime = now;
          lastTapX = x;
          tapTimer = setTimeout(function () {
            // シングルタップ: 再生/停止
            if (!video) return;
            if (video.paused) { video.play(); showPill('▶ 再生'); }
            else { video.pause(); showPill('⏸ 停止'); }
            showBar();
            updateBar();
          }, 330);
        }
      }
      mode = null;
      startTime = 0;
      seekTarget = null;
    }
    overlay.addEventListener('pointerup', endPointer);
    overlay.addEventListener('pointercancel', endPointer);
  }

  function tick() {
    var v = findVideo();
    if (v !== video) {
      if (pseudoFull && video) setPseudoFull(false);
      video = v;
      brightness = 1;
    }
    if (!document.body) return;
    buildUi();
    // YouTube等のSPAが未知の要素をDOMから外すことがあるため、毎tick再接続を確認
    [toggleBtn, overlay, emergencyEl].forEach(function (el) {
      if (el && !el.isConnected) document.documentElement.appendChild(el);
    });
    if (toggleBtn) {
      toggleBtn.style.display = (video && !pseudoFull && !inEmergency) ? 'block' : 'none';
      if (!video && enabled) {
        enabled = false;
        toggleBtn.textContent = '🎛 OFF';
        toggleBtn.style.background = 'rgba(70,70,80,.9)';
      }
    }
    positionOverlay();
    if (enabled) updateBar();
  }

  setInterval(tick, 1000);
  window.addEventListener('scroll', positionOverlay, { passive: true });
  window.addEventListener('resize', positionOverlay);
  window.addEventListener('orientationchange', function () {
    [100, 400, 800, 1500].forEach(function (ms) { setTimeout(positionOverlay, ms); });
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', positionOverlay);
  }
  tick();
})();
