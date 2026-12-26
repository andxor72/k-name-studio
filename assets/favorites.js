/* Favorites: localStorage only, separate key from the anonymous ID.
   Nothing is sent to the server and no API quota is used. */
(function () {
  var KEY = 'kname-favorites-v1';
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return null; }
  }
  function save(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
  }
  function idOf(f) { return f.mode + '|' + f.hangul + '|' + (f.hanja || ''); }
  function toggle(f) {
    var list = load(); if (!list) return false;
    var i = list.findIndex(function (x) { return idOf(x) === idOf(f); });
    if (i >= 0) list.splice(i, 1); else list.unshift(f);
    save(list); render(); markButtons(); return i < 0;
  }
  function isFav(f) { var l = load() || []; return l.some(function (x) { return idOf(x) === idOf(f); }); }
  function favLabel(on) {
    var en = document.documentElement.lang === 'en';
    return on ? (en ? '♥ Saved' : '♥ 찜함') : (en ? '♡ Save' : '♡ 찜하기');
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function render() {
    var box = document.getElementById('favorites');
    if (!box) return;
    var list = load();
    var en = document.documentElement.lang === 'en';
    if (!list) { box.hidden = true; return; }
    var html = '<h2>' + (en ? 'Saved names' : '찜한 이름') + '</h2>' +
      '<p>' + (en ? 'Stored only in this browser · never sent to a server.'
                  : '이 브라우저에만 저장됩니다 · 서버 전송 없음') + '</p>';
    if (!list.length) {
      html += '<p>' + (en ? 'No saved names yet.' : '아직 찜한 이름이 없습니다.') + '</p>';
    } else {
      html += '<div class="fav-list">' + list.map(function (f, i) {
        return '<article class="fav-card"><p><strong>' + esc(f.hangul) + '</strong> ' + esc(f.hanja || '') +
          '</p><p>' + esc(f.romanized || '') + (f.score ? ' · ' + esc(f.score) : '') + '</p>' +
          ((en ? (f.meaning_en || f.meaning_ko) : f.meaning_ko)
            ? '<p>' + esc(en ? (f.meaning_en || f.meaning_ko) : f.meaning_ko) + '</p>' : '') +
          '<button type="button" data-fav-del="' + i + '">' + (en ? 'Remove' : '삭제') + '</button></article>';
      }).join('') + '</div><button type="button" data-fav-clear>' +
        (en ? 'Remove all' : '전체 삭제') + '</button>';
    }
    box.innerHTML = html; box.hidden = false;
  }
  function fromCard(card) {
    var hangul = (card.querySelector('.name-hangul') || {}).textContent || '';
    var hanja = (card.querySelector('.name-hanja') || {}).textContent || '';
    var rom = (card.querySelector('.name-rom') || {}).textContent || '';
    var score = (card.querySelector('.score-num') || {}).textContent || '';
    var lead = ((card.querySelector('.reading-lead') || {}).textContent || '').trim();
    var en = document.documentElement.lang === 'en';
    var mode = document.getElementById('tab-global') &&
      document.getElementById('tab-global').classList.contains('is-active') ? 'global' : 'ko';
    return { hangul: hangul.trim(), hanja: hanja.trim(), romanized: rom.trim(),
             score: score.trim(), mode: mode, meaning_ko: en ? '' : lead, meaning_en: en ? lead : '' };
  }
  function markButtons() {
    document.querySelectorAll('[data-fav-daily]').forEach(function (btn) {
      var mode = btn.getAttribute('data-fav-daily');
      if (!window.KNAME_DAILY || !window.KNAME_DAILY_NAMES) return;
      var n = window.KNAME_DAILY.pick(window.KNAME_DAILY_NAMES[mode],
        window.KNAME_DAILY.kstDate() + ':' + mode);
      btn.textContent = favLabel(isFav({ mode: mode, hangul: n.hangul, hanja: n.hanja }));
    });
    document.querySelectorAll('[data-fav-card]').forEach(function (btn) {
      var card = btn.closest('.cand'); if (!card) return;
      btn.textContent = favLabel(isFav(fromCard(card)));
    });
  }
  function injectButtons() {
    document.querySelectorAll('#results .cand .share-actions').forEach(function (bar) {
      if (bar.querySelector('[data-fav-card]')) return;
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn-share btn-share--ghost fav-btn';
      btn.setAttribute('data-fav-card', '1'); btn.textContent = favLabel(false);
      bar.appendChild(btn);
    });
    // "Your name in Hangul" link: global mode results only
    var results = document.getElementById('results');
    if (results && !results.hidden && !results.querySelector('.hangul-link')) {
      var globalTab = document.getElementById('tab-global');
      if (globalTab && globalTab.classList.contains('is-active')) {
        var p = document.createElement('p');
        p.className = 'hangul-link';
        p.innerHTML = '<a href="/your-name-in-hangul/">Your name in Hangul — 한글로 이름 쓰기</a>';
        results.appendChild(p);
      }
    }
    markButtons();
  }
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t.hasAttribute && t.hasAttribute('data-fav-card')) {
      toggle(fromCard(t.closest('.cand')));
    } else if (t.hasAttribute && t.hasAttribute('data-fav-daily')) {
      var mode = t.getAttribute('data-fav-daily');
      var n = window.KNAME_DAILY.pick(window.KNAME_DAILY_NAMES[mode],
        window.KNAME_DAILY.kstDate() + ':' + mode);
      var on = toggle({ hangul: n.hangul, hanja: n.hanja, romanized: n.romanized,
        meaning_ko: n.meaning_ko, meaning_en: n.meaning_en, score: '', mode: mode });
      t.textContent = favLabel(on);
    } else if (t.hasAttribute && t.hasAttribute('data-fav-del')) {
      var list = load() || []; list.splice(Number(t.getAttribute('data-fav-del')), 1);
      save(list); render(); markButtons();
    } else if (t.hasAttribute && t.hasAttribute('data-fav-clear')) {
      save([]); render(); markButtons();
    }
    if (t.closest && t.closest('#lang-toggle')) setTimeout(function () { render(); markButtons(); }, 50);
  });
  document.addEventListener('DOMContentLoaded', function () {
    render(); injectButtons();
    var results = document.getElementById('results');
    if (results && window.MutationObserver) {
      new MutationObserver(function () { injectButtons(); })
        .observe(results, { childList: true, subtree: false });
    }
  });
  window.KNAME_FAVORITES = { load: load, toggle: toggle, KEY: KEY };
})();
