#!/usr/bin/env python3
"""DOM-shim smoke test for app.js (needs the Python `quickjs` package).

The calculation engine no longer ships in this repository (Issue #9), so
this test runs the UI against a fetch mock: window.fetch is stubbed to
record every request and delegate to the bundled local mock API
(assets/mock.js), with API_BASE pointed at a test origin through the
__KNAME_API_BASE__ hook. It covers ko/global calculation, the hangryeol
picker, candidate selection / show-more, the seal stamp studio, the
100-free-trial quota display, and the 429 -> free-key claim flow.
It also covers the global (foreign-style) name mood from main v0.1.16:
the vibe option is forwarded as an API request option and a
hangul_only candidate from the API renders without Hanja.
"""
import json
import os
import re
import sys
import quickjs

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)

HARNESS = r"""
var els = {};
function mkEl(id) {
  return {
    id: id, value: '', checked: false, hidden: false, disabled: false, innerHTML: '', textContent: '',
    type: '', attrs: {}, dataset: {}, listeners: {},
    classList: { toggle: function(){}, add: function(){}, remove: function(){} },
    addEventListener: function(ev, fn){ this.listeners[ev] = fn; },
    getAttribute: function(k){ return this.attrs[k] !== undefined ? this.attrs[k] : null; },
    setAttribute: function(k,v){ this.attrs[k] = v; },
    removeAttribute: function(k){ delete this.attrs[k]; },
    focus: function(){}, scrollIntoView: function(){},
    querySelector: function(sel){ if (!this._q) this._q = {}; if (!this._q[sel]) this._q[sel] = mkEl(sel); return this._q[sel]; },
    getBoundingClientRect: function(){ return { top: 100 }; }
  };
}
function getEl(id){ if (!els[id]) els[id] = mkEl(id); return els[id]; }
var tabs = [mkEl('tab-ko'), mkEl('tab-global')];
tabs[0].attrs['data-mode'] = 'ko'; tabs[1].attrs['data-mode'] = 'global';
var modeBlocks = [mkEl('blk-ko'), mkEl('blk-global')];
modeBlocks[0].attrs['data-mode-only'] = 'ko'; modeBlocks[1].attrs['data-mode-only'] = 'global';
function mkCanvasCtx(){
  return {
    _texts: [], _textPos: [], _fillRects: 0, _cleared: 0, _strokes: 0, _strokeLog: [],
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    globalAlpha: 1, globalCompositeOperation: 'source-over',
    save: function(){}, restore: function(){}, translate: function(){}, rotate: function(){},
    beginPath: function(){}, closePath: function(){}, rect: function(){}, roundRect: function(){},
    moveTo: function(){}, lineTo: function(){}, arcTo: function(){},
    fill: function(){}, stroke: function(){ this._strokes++; this._strokeLog.push({ lw: this.lineWidth, alpha: this.globalAlpha, gco: this.globalCompositeOperation }); }, strokeRect: function(){}, arc: function(){},
    fillRect: function(){ this._fillRects++; }, clearRect: function(){ this._cleared++; },
    fillText: function(t, x, y){ this._texts.push(String(t)); this._textPos.push({t: String(t), x: x, y: y}); },
    measureText: function(t){ return { width: String(t).length * 20 }; }
  };
}
var document = {
  readyState: 'complete', documentElement: {}, title: '',
  body: mkEl('body'),
  getElementById: getEl,
  querySelector: function(sel){ return null; },
  querySelectorAll: function(sel){
    if (sel === '.mode-tab') return tabs;
    if (sel === '[data-mode-only]') return modeBlocks;
    return [];
  },
  createElement: function(tag){
    if (tag === 'canvas') {
      var c = mkEl('canvas');
      c.getContext = function(){ if (!c._ctx) c._ctx = mkCanvasCtx(); return c._ctx; };
      c.toBlob = function(cb){ cb({ mock: true, type: 'image/png' }); };
      c.toDataURL = function(){ return 'data:image/png;base64,mock'; };
      return c;
    }
    if (tag === 'a') {
      var a = mkEl('el-a');
      a.click = function(){ globalThis.__downloads.push({ href: this.href, download: this.download }); };
      a.remove = function(){};
      return a;
    }
    return mkEl('el-' + tag);
  },
  addEventListener: function(){}
};
globalThis.__downloads = [];
globalThis.URL = {
  createObjectURL: function(){ return 'blob:mock'; },
  revokeObjectURL: function(){}
};
globalThis.__copiedText = '';
globalThis.navigator = {
  clipboard: {
    writeText: function(text){
      globalThis.__copiedText = String(text);
      var p = { then: function(cb){ if (cb) cb(); return p; }, catch: function(){ return p; } };
      return p;
    }
  }
};
globalThis.__storage = {};
globalThis.localStorage = {
  getItem: function(k){ return globalThis.__storage[k] !== undefined ? globalThis.__storage[k] : null; },
  setItem: function(k, v){ globalThis.__storage[k] = String(v); },
  removeItem: function(k){ delete globalThis.__storage[k]; }
};
/* fetch mock: record every request, delegate to the bundled mock API. */
globalThis.__KNAME_API_BASE__ = 'https://api.example.test';
globalThis.__fetchCalls = [];
globalThis.fetch = function(url, init){
  init = init || {};
  globalThis.__fetchCalls.push({
    url: String(url), method: init.method || 'GET',
    headers: init.headers || {}, body: init.body || null
  });
  return globalThis.__KNAME_MOCK__.fetch(String(url).replace('https://api.example.test', ''), init);
};
globalThis.document = document;
globalThis.setTimeout = function(fn){ fn(); };
globalThis.scrollTo = function(){};
globalThis.pageYOffset = 0;
globalThis.window = globalThis;
"""

ctx = quickjs.Context()


def pump():
    while ctx.execute_pending_job():
        pass


def ev(code):
    result = ctx.eval(code)
    pump()
    return result


ev(HARNESS)
with open(os.path.join(SITE, 'assets', 'mock.js'), encoding='utf-8') as f:
    ev(f.read())
with open(os.path.join(SITE, 'assets', 'app.js'), encoding='utf-8') as f:
    app_js = f.read()
ev(app_js)

fails = []


def check(cond, label):
    print(('OK   ' if cond else 'FAIL ') + label)
    if not cond:
        fails.append(label)


def results_html():
    return ev("document.getElementById('results').innerHTML")


def card_count():
    return ev("(document.getElementById('results').innerHTML.match(/<article class=\"card cand/g) || []).length")


def cards():
    return results_html().split('<article class="card cand')[1:]


def click_attrs(action, attrs=None):
    a = {'data-action': action}
    if attrs:
        a.update(attrs)
    ev(
        "document.getElementById('results').listeners.click({target:{closest:function(sel){"
        " if (sel !== '[data-action]') return null;"
        " var a = %s;"
        " return {getAttribute:function(k){ return a[k] !== undefined ? String(a[k]) : null; }};"
        "}}});" % json.dumps(a, ensure_ascii=True)
    )


def fetch_calls():
    return json.loads(ev("JSON.stringify(globalThis.__fetchCalls)"))


def has_hangul(s):
    return any('가' <= ch <= '힣' for ch in s)


# --- static page / API separation ---
check('K-Name Studio' in ev('document.title'), 'title set on init')
with open(os.path.join(SITE, 'index.html'), encoding='utf-8') as f:
    index_html = f.read()
check('assets/engine.js' not in index_html and 'assets/data.js' not in index_html,
      'index.html: client engine/data script tags removed')
check(not os.path.exists(os.path.join(SITE, 'assets', 'engine.js'))
      and not os.path.exists(os.path.join(SITE, 'assets', 'data.js')),
      'assets/engine.js and assets/data.js deleted from the repository')
check(index_html.count('?v=0.2.0') >= 3 and '?v=0.1.15' not in index_html,
      'index.html: asset version query bumped to v=0.2.0')
check("var API_BASE = '';" in app_js, 'app.js: API_BASE constant present and empty pre-deployment')
check('KNameEngine' not in app_js, 'app.js: no client engine reference remains')
check('100회까지 무료 · 로그인 없음 · 이 사이트에서 100회(사주 스튜디오와 따로 셈)' in index_html,
      'index.html: 100-free / no-sign-up / per-site quota notice present')
check('id="quota-remaining"' in index_html, 'index.html: remaining-quota element present')
check('남은 횟수를 확인할 수 없습니다' in app_js and 'quotaUnavailable' in app_js,
      'app.js: quota load failure shows unavailable text instead of checking forever')
check('err.status === 401 || err.status === 403' in app_js and 'state.apiKey = prevKey' in app_js,
      'app.js: invalid applied key (401/403) reverts to the previous identity')
with open(os.path.join(SITE, 'README.md'), encoding='utf-8') as f:
    readme_md = f.read()
check('무료 API 키 발급 시 입력한 이메일이 API로 전송됩니다' in readme_md,
      'README: privacy section notes claim email is sent to the API')
check('Song+Myung' in index_html and 'Nanum+Brush+Script' in index_html and 'Noto+Serif+KR' in index_html,
      'index.html: Google Fonts (Noto Serif KR, Song Myung, Nanum Brush Script) linked')
check(index_html.count('href="https://saju.chorokong.com/"') == 2,
      'index.html: Saju Studio link present in header and footer')
check(index_html.count('target="_blank" rel="noopener"') == 2,
      'index.html: Saju Studio links open in a new tab with rel=noopener')
check('data-i18n="nav.saju"' in index_html and 'data-i18n="footer.saju"' in index_html,
      'index.html: Saju Studio links carry i18n keys')
check('andxor72.github.io' not in index_html
      and '<meta property="og:url" content="https://kname.chorokong.com/">' in index_html
      and index_html.count('https://kname.chorokong.com/assets/og-card.png') == 2,
      'index.html: og:url and og/twitter images point to kname.chorokong.com')
check('이름 하나가 인생의 결을 바로잡습니다.' in index_html
      and "'hero.title': '이름 하나가 인생의 결을 바로잡습니다.'" in app_js
      and "'hero.title': 'The right name sets the course of a life.'" in app_js,
      'hero title is the main v0.1.16 wording (ko/en)')
check('브라우저 안에서 그대로 돌아가' not in index_html and '브라우저 안에서 그대로 돌아가' not in app_js
      and 'runs right here in your browser' not in app_js,
      'hero sub no longer claims the engine runs in the browser')
check('<option value="global" data-i18n="form.vibe.global">글로벌</option>' in index_html,
      'index.html: global name-mood option present')
for needle in ["'form.vibe.global': '글로벌'", "'form.vibe.global': 'Global'",
               "'res.hangul_only.note': '한글 전용 이름입니다",
               "'res.hangul_only.note': 'A Hangul-only name"]:
    check(needle in app_js, 'app.js: i18n entry ' + needle)

# --- anonymous ID + meta/quota on load ---
storage = json.loads(ev("JSON.stringify(globalThis.__storage)"))
check(list(storage.keys()) == ['kname-client-id']
      and re.fullmatch(r'[A-Za-z0-9_-]{16,64}', storage['kname-client-id'] or ''),
      'anonymous ID minted and stored; localStorage holds only that ID: %r' % storage)
calls = fetch_calls()
urls = [c['url'] for c in calls]
check('https://api.example.test/v1/kname/meta' in urls
      and 'https://api.example.test/v1/kname/meta/surnames' in urls,
      'meta + surnames fetched at startup')
check('https://api.example.test/v1/quota?app=kname' in urls, 'quota fetched at startup')
check(all(c['headers'].get('X-Client-Id') == storage['kname-client-id'] for c in calls),
      'every API request carries the X-Client-Id header')
check(ev("document.getElementById('quota-remaining').textContent") == '남은 무료 체험 100회',
      'quota display shows 100 remaining before any calculation')
check(ev("document.getElementById('surname-list').innerHTML.length") > 100, 'surname datalist filled from meta')
check('인명용 한자 533' in ev("document.getElementById('how-counts').textContent"),
      'data counts rendered from meta stats')

# --- ko sample via POST /v1/kname/ko ---
ev("document.getElementById('sample-btn').listeners.click();")
res = results_html()
check(len(res) > 5000 and not ev("document.getElementById('results').hidden"), 'ko results rendered')
for needle in ['김다연', '사주 오행 분석', '음령오행', '한자 풀이', '庚午', '종합 이름 해설']:
    check(needle in res, 'ko result contains ' + needle)
ko_calls = [c for c in fetch_calls() if c['url'].endswith('/v1/kname/ko')]
check(len(ko_calls) == 1 and ko_calls[0]['method'] == 'POST', 'ko calculation is one POST /v1/kname/ko')
ko_body = json.loads(ko_calls[0]['body'])
check(ko_body.get('surname') == '김' and ko_body.get('count') == 20 and ko_body.get('birth') == '1990-05-17',
      'ko request body carries collectOpts() with count 20: %r' % ko_body)
check(ev("document.getElementById('quota-remaining').textContent") == '남은 무료 체험 99회',
      'quota display updated from X-Quota-Remaining after calculation')

# candidate selection + show more (mock returns 6 candidates)
check(card_count() == 5, 'initial 5 candidates shown (got %d)' % card_count())
check('이름 더 보기 (+5개)' in res and '5 / 6개 표시 중' in res, 'show-more button + count rendered')
cs0 = cards()
check('is-selected' in cs0[0] and '선택됨' in cs0[0] and '이름 카드 저장' in cs0[0],
      'rank 1 selected by default with seal/save/share')
check('is-selected' not in cs0[1] and '이 이름 선택' in cs0[1], 'rank 2 unselected with select button')
click_attrs('show-more')
check(card_count() == 6 and '모든 후보를 다 봤어요' in results_html(),
      'show-more expands to all 6 mock candidates with the all-seen note')
click_attrs('select-cand', {'data-rank': '2'})
cs1 = cards()
check('is-selected' in cs1[1] and 'is-selected' not in cs1[0], 'selecting rank 2 moves the selection')
pv = json.loads(ev("JSON.stringify(window.__knameStampPreview || null)"))
check(bool(pv) and pv['chars'][-1] == '인' and pv['shape'] == 'square',
      'seal preview follows the selected candidate: %r' % (pv and pv['chars']))

# stamp studio: shape/font/text options + PNG save
sel = cards()[1]
for needle in ['도장 꾸미기', 'data-stamp-key="shape"', 'data-stamp-key="font"', 'data-stamp-key="text"',
               '>사각<', '>원형<', '>팔각<', '>명조<', '>송명<', '>붓글씨<', 'data-action="save-stamp"']:
    check(needle in sel, 'stamp bar contains ' + needle)
click_attrs('stamp-set', {'data-stamp-key': 'shape', 'data-stamp-value': 'circle'})
click_attrs('stamp-set', {'data-stamp-key': 'font', 'data-stamp-value': 'brush'})
click_attrs('stamp-set', {'data-stamp-key': 'text', 'data-stamp-value': 'hanja'})
pv2 = json.loads(ev("JSON.stringify(window.__knameStampPreview || null)"))
check(pv2['shape'] == 'circle' and pv2['font'] == 'brush' and pv2['text'] == 'hanja'
      and pv2['chars'][-1] == '印',
      'stamp options apply (circle/brush/hanja): %r' % pv2)
click_attrs('save-stamp')
check(ev("!!window.__knameLastStamp"), 'stamp PNG canvas generated')
click_attrs('save-card')
check(ev("window.__knameLastCard && window.__knameLastCard.width") == 1080, 'name card PNG canvas generated')
click_attrs('copy-share')
check(len(ev('globalThis.__copiedText')) > 0, 'share text copied')

# --- EN toggle ---
ev("document.getElementById('lang-toggle').listeners.click();")
res_en = results_html()
check(ev('document.documentElement.lang') == 'en', 'html lang switches to en')
for needle in ['Kim Da-yeon', 'Five-element balance', 'Why this name', 'Numerology', 'Name reading']:
    check(needle in res_en, 'en result contains ' + needle)
check('Free trial remaining: 99' in ev("document.getElementById('quota-remaining').textContent"),
      'quota display translated in EN mode')
check(ev("document.getElementById('birth').type") == 'text', 'EN birth input is text (no native calendar)')
ev("document.getElementById('lang-toggle').listeners.click();")

# --- global sample via POST /v1/kname/global ---
ev("document.querySelectorAll('.mode-tab')[1].listeners.click(); document.getElementById('sample-btn').listeners.click();")
res_g = results_html()
check(len(res_g) > 5000, 'global results rendered')
for needle in ['추천 한국 성씨', '윤', 'Sophia', 'Seo-bin', '사주 오행 분석']:
    check(needle in res_g, 'global result contains ' + needle)
g_calls = [c for c in fetch_calls() if c['url'].endswith('/v1/kname/global')]
check(len(g_calls) >= 1 and json.loads(g_calls[-1]['body']).get('given') == 'Sophia',
      'global calculation posts the given name')
# direct Korean surname selection from the meta table
check('김 (金 · Kim)' in ev("document.getElementById('gkorean-surname').innerHTML"),
      'korean surname select filled from meta surnames')
ev("document.getElementById('gkorean-surname').value='박'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
check('직접 선택' in results_html() and '박' in results_html(),
      'directly selected surname is applied and labelled')
ev("document.getElementById('gkorean-surname').value=''; document.querySelectorAll('.mode-tab')[0].listeners.click();")

# --- error paths (client validation + API error mapping) ---
ev("document.getElementById('surname').value=''; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
err = ev("document.getElementById('form-error').textContent")
check('성씨를 입력해' in err, 'empty surname error shown in ko: ' + err)
ev("document.getElementById('surname').value='김철수'; document.getElementById('birth').value='1990-05-17'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
err2 = ev("document.getElementById('form-error').textContent")
check('한 글자' in err2, 'API BAD_SURNAME mapped to Korean error: ' + err2)

# --- hangryeol picker (meta hanja lookups) + calculation ---
ev("document.getElementById('surname').value='김'; document.getElementById('birth').value='1990-05-17';"
   "document.getElementById('hangryeol-pos').value='first';"
   "var hr=document.getElementById('hangryeol'); hr.value='재'; hr.listeners.input();")
opt_html = ev("document.getElementById('hangryeol-hanja').innerHTML")
check('在 · 있을 재 (土·6획)' in opt_html and '載 · 실을 재' in opt_html,
      'hanja select lists 재 Hanja from the meta API')
check(ev("document.getElementById('hangryeol-hanja').disabled") == False,
      'hanja select enabled after syllable input')
check(any('/v1/kname/meta/hanja?reading=' in c['url'] for c in fetch_calls()),
      'hangryeol hanja list fetched from /meta/hanja?reading=')
ev("var hs=document.getElementById('hangryeol-hanja'); hs.value='在'; hs.listeners.change();")
check(ev("document.getElementById('hangryeol').value") == '재(在)', 'picking 在 rewrites hangryeol to 재(在)')
ev("document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_pick = results_html()
check('김재' in res_pick and '한자 在' in res_pick, 'hangryeol results fix the picked Hanja 在')
ev("var hr=document.getElementById('hangryeol'); hr.value='樂'; hr.listeners.input();")
check(ev("document.getElementById('hangryeol-readings').hidden") == False,
      'reading chips shown for multi-reading 樂 (meta char lookup)')
chip_html = ev("document.getElementById('hangryeol-readings').innerHTML")
check('data-reading="악"' in chip_html and 'data-reading="락"' in chip_html, 'reading chips list 악/락')
ev("document.getElementById('hangryeol-readings').listeners.click({target:{closest:function(){return {getAttribute:function(k){ return k==='data-reading' ? '악' : null; }};}}});")
check(ev("document.getElementById('hangryeol').value") == '악(樂)', 'picking reading 악 rewrites hangryeol to 악(樂)')
for bad in ['재승', '재(賢)']:
    ev("document.getElementById('hangryeol').value='%s'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});" % bad)
    err_h = ev("document.getElementById('err-hangryeol').textContent")
    check(len(err_h) > 0, 'hangryeol error shown for %s: %s' % (bad, err_h))
ev("document.getElementById('hangryeol').value=''; var hr=document.getElementById('hangryeol'); hr.listeners.input();")

# ambiguous surname: unconfirmed hanja card + '?' placeholder, seal never stamps '?'
ev("document.getElementById('surname').value='정'; document.getElementById('hanja').value='';"
   "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_amb = results_html()
check('한자 미확정 — 수리 미계산' in res_amb and '鄭·丁' in res_amb,
      'ambiguous surname card shows candidates + unconfirmed')
pv_amb = json.loads(ev("JSON.stringify(window.__knameStampPreview || null)"))
check(bool(pv_amb) and '?' not in ''.join(pv_amb['chars']),
      "stamp preview never uses the '?' surname placeholder: %r" % (pv_amb and pv_amb['chars']))
ev("document.getElementById('surname').value='김';")

# surname hint via meta endpoint
ev("var sn=document.getElementById('surname'); sn.value='김'; sn.listeners.input();")
hint = ev("document.getElementById('surname-hint').innerHTML")
check('金' in hint and 'Kim' in hint, 'surname hint rendered from meta surname lookup: ' + hint)
check(any('/v1/kname/meta/surname?q=' in c['url'] for c in fetch_calls()),
      'surname hint fetched from /meta/surname?q=')

# EN hangryeol options carry no Hangul (romanize via meta API)
ev("var hr=document.getElementById('hangryeol'); hr.value='재'; hr.listeners.input();"
   "document.getElementById('lang-toggle').listeners.click();")
en_opts = ev("document.getElementById('hangryeol-hanja').innerHTML")
check('Automatic (all Hanja)' in en_opts and 'Jae' in en_opts and not has_hangul(en_opts),
      'EN hanja options translated without Hangul')
check(any('/v1/kname/meta/romanize?s=' in c['url'] for c in fetch_calls()),
      'romanization fetched from /meta/romanize')
ev("document.getElementById('lang-toggle').listeners.click();"
   "document.getElementById('hangryeol').value=''; var hr=document.getElementById('hangryeol'); hr.listeners.input();")

# --- global name mood (main v0.1.16): vibe forwarded to the API, and a
# hangul_only candidate in the API response renders without Hanja ---
# The mock fixture predates the global mood, so wrap fetch once to turn
# the first mock candidate into a hangul_only global name (레오), the
# shape the real API returns for vibe='global'.
ev("document.getElementById('vibe').value='global';"
   "globalThis.__origFetch = globalThis.fetch;"
   "globalThis.fetch = function(url, init){ return globalThis.__origFetch(url, init).then(function(res){"
   " if (String(url).indexOf('/v1/kname/ko') < 0) return res;"
   " return res.json().then(function(data){ var c = data.candidates[0];"
   "  c.full_hangul='김레오'; c.full_hanja=''; c.romanized='Kim Leo'; c.gender='male';"
   "  c.vibes=['global']; c.source='curated'; c.is_native=false; c.hangul_only=true; c.hanja_info=[];"
   "  if (c.detail) c.detail.suri=null;"
   "  return { status: res.status, ok: res.ok, headers: res.headers,"
   "           json: function(){ return Promise.resolve(data); } }; }); }); };"
   "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
gv_calls = [c for c in fetch_calls() if c['url'].endswith('/v1/kname/ko')]
check(json.loads(gv_calls[-1]['body']).get('vibe') == 'global',
      'global mood is forwarded as the API request option vibe=global')
leo_card = cards()[0]
check('김레오' in leo_card and '>글로벌<' in leo_card,
      'global mood: hangul-only candidate rendered with the 글로벌 tag')
check('name-hanja' not in leo_card and '한글 전용 이름입니다' in leo_card,
      'global mood: 레오 shown without Hanja plus the hangul-only note')
check('class="hanja-chip"' not in leo_card,
      'global mood: 레오 has no Hanja chip')
check('수리 4격은 한글 전용 이름이라 계산하지 않습니다' in leo_card,
      'global mood: name reading notes 4-grid numerology excluded')
check('data-stamp-value="hanja"' in leo_card and 'disabled' in leo_card,
      'global mood: hanja stamp option disabled for a hangul-only name')
ev("globalThis.fetch = globalThis.__origFetch;"
   "document.getElementById('lang-toggle').listeners.click();")
res_gv_en = results_html()
check('Hangul-only' in res_gv_en and '한글 전용' not in res_gv_en,
      'global mood EN: hangul-only note translated, no Korean leak')
check('>Global<' in cards()[0], 'global mood EN: tag translated to Global')
ev("document.getElementById('lang-toggle').listeners.click();"
   "document.getElementById('vibe').value='';")

# --- rate limit: 안내 only, no claim panel ---
ev("window.__KNAME_MOCK__.setRateLimited(true);"
   "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
err_rl = ev("document.getElementById('form-error').textContent")
check('잠시 후 다시 시도' in err_rl, 'RATE_LIMITED shows retry guidance: ' + err_rl)
ev("window.__KNAME_MOCK__.setRateLimited(false);")

# --- quota exhausted: 429 -> claim panel -> free key -> calculation resumes ---
ev("window.__KNAME_MOCK__.setTrialRemaining(0);"
   "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_claim = results_html()
check('무료 체험 100회를 다 쓰셨습니다' in res_claim and 'claim-email' in res_claim,
      'QUOTA_EXCEEDED shows the email claim panel instead of results')
ev("document.getElementById('claim-email').value='not-an-email';")
click_attrs('claim-submit')
check('이메일' in ev("document.getElementById('claim-error').textContent"),
      'invalid email is rejected with guidance')
ev("document.getElementById('claim-email').value='user@example.com';")
click_attrs('claim-submit')
claim_calls = [c for c in fetch_calls() if c['url'].endswith('/v1/keys/claim')]
check(len(claim_calls) >= 1 and json.loads(claim_calls[-1]['body']) == {'email': 'user@example.com', 'app': 'kname'},
      'claim posts {email, app: kname}')
check(ev("document.getElementById('claim-key-box').hidden") == False, 'issued key box shown once')
issued = ev("document.getElementById('claim-key').value")
check(issued.startswith('ck_free_'), 'issued free key displayed: ' + issued[:16] + '…')
check('다시 보이지 않습니다' in results_html() and '이 키를 넣으면 계속 쓸 수 있습니다' in results_html(),
      'key-once warning + keep-going guidance shown')
click_attrs('claim-copy')
check(ev('globalThis.__copiedText') == issued, 'copy button copies the issued key')
storage2 = json.loads(ev("JSON.stringify(globalThis.__storage)"))
check(list(storage2.keys()) == ['kname-client-id'], 'API key is not persisted to localStorage')
ev("document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
check(card_count() == 5, 'calculation resumes with the claimed key')
last_ko = [c for c in fetch_calls() if c['url'].endswith('/v1/kname/ko')][-1]
check(last_ko['headers'].get('Authorization') == 'Bearer ' + issued,
      'claimed key is sent as Authorization: Bearer')
check('API 키 남은 횟수 99회' in ev("document.getElementById('quota-remaining').textContent"),
      'quota display switches to the key balance')

print()
if fails:
    print('%d FAILURES' % len(fails))
    for f in fails:
        print(' - ' + f)
    sys.exit(1)
print('ALL PASSED')
