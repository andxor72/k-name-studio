#!/usr/bin/env python3
"""DOM-shim smoke test for app.js (needs the Python `quickjs` package).

Runs the real engine + UI code against a tiny fake DOM, submits the ko and global
examples, toggles the language, and checks the rendered HTML and error paths.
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
globalThis.document = document;
globalThis.setTimeout = function(fn){ fn(); };
globalThis.scrollTo = function(){};
globalThis.pageYOffset = 0;
globalThis.window = globalThis;
"""

ctx = quickjs.Context()
ctx.eval(HARNESS)
with open(os.path.join(SITE, 'assets', 'data.js'), encoding='utf-8') as f:
    ctx.eval(f.read())
with open(os.path.join(SITE, 'assets', 'engine.js'), encoding='utf-8') as f:
    ctx.eval(f.read())
with open(os.path.join(SITE, 'assets', 'app.js'), encoding='utf-8') as f:
    ctx.eval(f.read())

fails = []


def check(cond, label):
    print(('OK   ' if cond else 'FAIL ') + label)
    if not cond:
        fails.append(label)


check('K-Name Studio' in ctx.eval('document.title'), 'title set on init')
with open(os.path.join(SITE, 'index.html'), encoding='utf-8') as f:
    index_html = f.read()
check(index_html.count('?v=0.1.16') >= 4 and '?v=0.1.15' not in index_html and '?v=0.1.14' not in index_html and '?v=0.1.13' not in index_html,
      'index.html: asset version query bumped to v=0.1.16')
check('Song+Myung' in index_html and 'Nanum+Brush+Script' in index_html and 'Noto+Serif+KR' in index_html,
      'index.html: Google Fonts (Noto Serif KR, Song Myung, Nanum Brush Script) linked')

# Saju Studio shortcut (v0.1.15)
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
with open(os.path.join(SITE, 'assets', 'app.js'), encoding='utf-8') as f:
    app_js = f.read()
for needle in ["'nav.saju': '사주 스튜디오'", "'nav.saju': 'Saju Studio'",
               "'footer.saju': '사주 스튜디오", "'footer.saju': 'Saju Studio",
               "'nav.saju.title': '사주 스튜디오로 이동 (새 창)'", "'nav.saju.title': 'Open Saju Studio (new tab)'"]:
    check(needle in app_js, 'app.js: i18n entry ' + needle)
check(ctx.eval("document.getElementById('surname-list').innerHTML.length") > 100, 'surname datalist filled')
check('인명용 한자 535' in ctx.eval("document.getElementById('how-counts').textContent"), 'data counts rendered')

# ko sample
ctx.eval("document.getElementById('sample-btn').listeners.click();")
res = ctx.eval("document.getElementById('results').innerHTML")
check(len(res) > 5000 and not ctx.eval("document.getElementById('results').hidden"), 'ko results rendered')
for needle in ['김다연', '사주 오행 분석', '음령오행', '한자 풀이', '庚午']:
    check(needle in res, 'ko result contains ' + needle)

# toggle language -> English re-render
ctx.eval("document.getElementById('lang-toggle').listeners.click();")
res_en = ctx.eval("document.getElementById('results').innerHTML")
check(ctx.eval('document.documentElement.lang') == 'en', 'html lang switches to en')
for needle in ['Kim Da-yeon', 'Five-element balance', 'Why this name', 'Numerology', 'Hanja']:
    check(needle in res_en, 'en result contains ' + needle)

# back to ko, switch to global sample
ctx.eval("document.getElementById('lang-toggle').listeners.click(); document.querySelectorAll('.mode-tab')[1].listeners.click(); document.getElementById('sample-btn').listeners.click();")
res_g = ctx.eval("document.getElementById('results').innerHTML")
check(len(res_g) > 5000, 'global results rendered')
for needle in ['추천 한국 성씨', '윤', 'Sophia', 'Seo-bin', '사주 오행 분석']:
    check(needle in res_g, 'global result contains ' + needle)

# error paths
ctx.eval("document.querySelectorAll('.mode-tab')[0].listeners.click(); document.getElementById('surname').value=''; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
err = ctx.eval("document.getElementById('form-error').textContent")
check('성씨를 입력해' in err, 'empty surname error shown in ko: ' + err)

ctx.eval("document.getElementById('lang-toggle').listeners.click();")
err_en = ctx.eval("document.getElementById('form-error').textContent")
check('Please enter a surname' in err_en, 'error re-translated after language toggle: ' + err_en)
ctx.eval("document.getElementById('lang-toggle').listeners.click();")

ctx.eval("document.getElementById('surname').value='김철수'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
err2 = ctx.eval("document.getElementById('form-error').textContent")
check('한 글자' in err2, 'bad surname error: ' + err2)

# hangryeol (issue #3)
ctx.eval("document.getElementById('surname').value='김'; document.getElementById('birth').value='1990-05-17'; document.getElementById('hangryeol').value='재'; document.getElementById('hangryeol-pos').value='first'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_h = ctx.eval("document.getElementById('results').innerHTML")
check('김재' in res_h and '돌림자' in res_h and '첫째 글자' in res_h, 'hangryeol first-syllable results + badge')
ctx.eval("document.getElementById('hangryeol').value='현'; document.getElementById('hangryeol-pos').value='second'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_h2 = ctx.eval("document.getElementById('results').innerHTML")
check('현' in res_h2 and '둘째 글자' in res_h2, 'hangryeol second-syllable results + badge')
ctx.eval("document.getElementById('hangryeol-pos').value='any'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_h3 = ctx.eval("document.getElementById('results').innerHTML")
check('첫째 글자' in res_h3 or '둘째 글자' in res_h3, 'hangryeol any-position badge present')
for bad in ['재승', '재(賢)']:
    ctx.eval("document.getElementById('hangryeol').value='%s'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});" % bad)
    err_h = ctx.eval("document.getElementById('err-hangryeol').textContent")
    check(len(err_h) > 0, 'hangryeol error shown for %s: %s' % (bad, err_h))
ctx.eval("document.getElementById('hangryeol').value='';")

# Hangryeol Hangul -> Hanja picker (engine helpers + UI)
check(ctx.eval("KNameEngine.getHanjaBySyllable('재').length") == 7, 'getHanjaBySyllable helper returns the 재 pool')
check('악' in ctx.eval("JSON.stringify(KNameEngine.getReadsByHanja('樂'))"), 'getReadsByHanja helper returns multiple readings')
ctx.eval("document.getElementById('surname').value='김'; document.getElementById('birth').value='1990-05-17'; document.getElementById('hangryeol-pos').value='first'; var hr=document.getElementById('hangryeol'); hr.value='재'; hr.listeners.input();")
opt_html = ctx.eval("document.getElementById('hangryeol-hanja').innerHTML")
check('在 · 있을 재 (土·6획)' in opt_html and '載 · 실을 재' in opt_html, 'hanja select lists 재 Hanja with hun/element/strokes')
check(ctx.eval("document.getElementById('hangryeol-hanja').value") == '', 'hanja select defaults to Automatic')
check(ctx.eval("document.getElementById('hangryeol-hanja').disabled") == False, 'hanja select enabled after syllable input')
ctx.eval("var hs=document.getElementById('hangryeol-hanja'); hs.value='在'; hs.listeners.change();")
check(ctx.eval("document.getElementById('hangryeol').value") == '재(在)', 'picking 在 rewrites hangryeol to 재(在)')
ctx.eval("document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_pick = ctx.eval("document.getElementById('results').innerHTML")
check('김재' in res_pick and '한자 在' in res_pick, 'results fix the picked Hanja 在')
ctx.eval("var hs=document.getElementById('hangryeol-hanja'); hs.value=''; hs.listeners.change();")
check(ctx.eval("document.getElementById('hangryeol').value") == '재', 'Automatic strips the Hanja back to 재')
ctx.eval("document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_auto = ctx.eval("document.getElementById('results').innerHTML")
check('김재' in res_auto and '한자 在' not in res_auto, 'Automatic submits the bare syllable 재')
ctx.eval("var hr=document.getElementById('hangryeol'); hr.value='樂'; hr.listeners.input();")
check(ctx.eval("document.getElementById('hangryeol-readings').hidden") == False, 'reading chips shown for multi-reading 樂')
chip_html = ctx.eval("document.getElementById('hangryeol-readings').innerHTML")
check('data-reading="악"' in chip_html and 'data-reading="락"' in chip_html, 'reading chips list 악/락')
ctx.eval("document.getElementById('hangryeol-readings').listeners.click({target:{closest:function(){return {getAttribute:function(k){ return k==='data-reading' ? '악' : null; }};}}});")
check(ctx.eval("document.getElementById('hangryeol').value") == '악(樂)', 'picking reading 악 rewrites hangryeol to 악(樂)')
ctx.eval("document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_ak = ctx.eval("document.getElementById('results').innerHTML")
check('악' in res_ak and not ctx.eval("document.getElementById('results').hidden"), '악(樂) hangryeol renders results')
ctx.eval("var hr=document.getElementById('hangryeol'); hr.value='在'; hr.listeners.input();")
check(ctx.eval("document.getElementById('hangryeol-hanja').value") == '在', 'bare single-reading Hanja 在 selects itself')
ctx.eval("var hr=document.getElementById('hangryeol'); hr.value='재'; hr.listeners.input(); document.getElementById('lang-toggle').listeners.click();")
en_opts = ctx.eval("document.getElementById('hangryeol-hanja').innerHTML")
check('Automatic (all Hanja)' in en_opts and 'Jae' in en_opts and not any('가' <= ch <= '힣' for ch in en_opts), 'EN hanja options translated without Hangul')
en_hint = ctx.eval("document.getElementById('hangryeol-hanja-hint').textContent")
check(len(en_hint) > 0 and not any('가' <= ch <= '힣' for ch in en_hint), 'EN hanja hint has no Hangul: ' + en_hint)
ctx.eval("document.getElementById('lang-toggle').listeners.click(); document.getElementById('hangryeol').value=''; var hr=document.getElementById('hangryeol'); hr.listeners.input();")

# Issue #5: ambiguous surname card + '?' full_hanja, seal never stamps '?'
ctx.eval("document.getElementById('surname').value='정'; document.getElementById('hanja').value=''; document.getElementById('birth').value='1990-05-17'; document.getElementById('gender').value='female'; document.getElementById('vibe').value=''; document.getElementById('script').value='any'; document.getElementById('avoid').value=''; document.getElementById('hangryeol').value=''; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_amb = ctx.eval("document.getElementById('results').innerHTML")
check('한자 미확정 — 수리 미계산' in res_amb and '鄭·丁' in res_amb, 'ambiguous surname card shows candidates + unconfirmed')
check('?芽' in res_amb, "ambiguous full_hanja keeps '?' placeholder")
pv_amb = json.loads(ctx.eval("JSON.stringify(window.__knameStampPreview || null)"))
check(bool(pv_amb) and '?' not in ''.join(pv_amb['chars']), "stamp preview never uses the '?' surname placeholder: %r" % (pv_amb.get('chars') if pv_amb else None,))

# Issue #5: disputed 81수리 reason/warning
ctx.eval("document.getElementById('surname').value='권'; document.getElementById('gender').value=''; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_disp = ctx.eval("document.getElementById('results').innerHTML")
check('(갈림)' in res_disp and '81수리 51은' in res_disp, 'disputed suri reason + warning rendered')

# Issue #5: global surname is a suggestion with alternatives (Parker -> default)
ctx.eval("document.querySelectorAll('.mode-tab')[1].listeners.click(); document.getElementById('given').value='Sophia'; document.getElementById('gsurname').value='Parker'; document.getElementById('surname-meaning').value=''; document.getElementById('birth').value='1995-03-12'; document.getElementById('gender').value='female'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_sug = ctx.eval("document.getElementById('results').innerHTML")
check('후보 1순위 제안' in res_sug and '다른 후보' in res_sug and '이(李)' in res_sug, 'global surname suggested + alternatives rendered')
ctx.eval("document.querySelectorAll('.mode-tab')[0].listeners.click(); document.getElementById('surname').value='김'; document.getElementById('birth').value='1990-05-17';")

# EN mode: date/time become text inputs, error text English, no Korean UI in results header
ctx.eval("document.getElementById('lang-toggle').listeners.click();")
check(ctx.eval("document.getElementById('birth').type") == 'text', 'EN birth input is text (no native calendar)')
check(ctx.eval("document.getElementById('birth').value") == '1990-05-17', 'birth value preserved across language toggle')
ctx.eval("document.getElementById('hangryeol').value='재승'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
err_h_en = ctx.eval("document.getElementById('err-hangryeol').textContent")
check(len(err_h_en) > 0 and not any('가' <= ch <= '힣' for ch in err_h_en), 'hangryeol error English in EN mode: ' + err_h_en)
ctx.eval("document.getElementById('hangryeol').value=''; document.getElementById('lang-toggle').listeners.click();")

# --- every candidate selectable + show more names (+5) ---


def results_html():
    return ctx.eval("document.getElementById('results').innerHTML")


def card_count():
    return ctx.eval("(document.getElementById('results').innerHTML.match(/<article class=\"card cand/g) || []).length")


def cards():
    return results_html().split('<article class="card cand')[1:]


def click_attrs(action, attrs=None):
    a = {'data-action': action}
    if attrs:
        a.update(attrs)
    ctx.eval(
        "document.getElementById('results').listeners.click({target:{closest:function(sel){"
        " if (sel !== '[data-action]') return null;"
        " var a = %s;"
        " return {getAttribute:function(k){ return a[k] !== undefined ? String(a[k]) : null; }};"
        "}}});" % json.dumps(a, ensure_ascii=True)
    )


def click_action(action, rank=None):
    click_attrs(action, {'data-rank': str(rank)} if rank is not None else None)


def click_stamp(key, value):
    click_attrs('stamp-set', {'data-stamp-key': key, 'data-stamp-value': value})


def stamp_preview():
    return json.loads(ctx.eval("JSON.stringify(window.__knameStampPreview || null)"))


def click_card(rank):
    ctx.eval(
        "document.getElementById('results').listeners.click({target:{closest:function(sel){"
        " if (sel === '.cand[data-rank]') return {getAttribute:function(k){ return k === 'data-rank' ? '%s' : null; }};"
        " return null;"
        "}}});" % rank
    )


def has_hangul(s):
    return any('가' <= ch <= '힣' for ch in s)


def card_name(part):
    def grab(pat):
        m = re.search(pat, part)
        return m.group(1) if m else ''
    return (grab(r'class="name-hangul">([^<]+)<'), grab(r'class="name-hanja">([^<]+)<'),
            grab(r'class="score-num">([^<]+)<'), grab(r'class="name-rom">([^<]+)<'))


ctx.eval("document.querySelectorAll('.mode-tab')[0].listeners.click();"
         "document.getElementById('surname').value='김';"
         "document.getElementById('birth').value='1990-05-17';"
         "document.getElementById('time').value='';"
         "document.getElementById('gender').value='female';"
         "document.getElementById('vibe').value='';"
         "document.getElementById('script').value='any';"
         "document.getElementById('avoid').value='';"
         "document.getElementById('hanja').value='';"
         "document.getElementById('hangryeol').value='';"
         "document.getElementById('hangryeol-pos').value='first';"
         "document.getElementById('dialect').value='mainstream';"
         "document.getElementById('pronunciation').value='link';"
         "document.getElementById('strokes').value='won';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")

cs0 = cards()
check(card_count() == 5, 'select/more: initial 5 candidates shown (got %d)' % card_count())
check('이름 더 보기 (+5개)' in results_html(), 'select/more: show-more button rendered in ko')
check('5 / 20개 표시 중' in results_html(), 'select/more: shown count text 5 / 20')
check('is-selected' in cs0[0] and 'class="seal-stamp seal-canvas' in cs0[0] and '선택됨' in cs0[0]
      and '이름 카드 저장' in cs0[0] and '공유 문구 복사' in cs0[0] and '이 이름 선택' not in cs0[0],
      'select/more: rank 1 selected by default (seal + save/share + badge)')
check('is-selected' not in cs0[1] and 'seal-stamp' not in cs0[1] and '이 이름 선택' in cs0[1]
      and '이름 카드 저장' not in cs0[1] and 'data-rank="2"' in cs0[1],
      'select/more: rank 2 unselected with a select button only')

# Show more: 5 -> 10
click_action('show-more')
check(card_count() == 10, 'show-more: click expands 5 -> 10 (got %d)' % card_count())
check('이름 더 보기 (+5개)' in results_html() and '10 / 20개 표시 중' in results_html(),
      'show-more: button stays and count text updates to 10 / 20')

# Select rank 2 via its [이 이름 선택] button
click_action('select-cand', rank=2)
cs1 = cards()
n1 = card_name(cs1[0])
n2 = card_name(cs1[1])
check(card_count() == 10, 'select: choosing rank 2 keeps 10 shown')
check('is-selected' in cs1[1] and 'class="seal-stamp seal-canvas' in cs1[1] and '선택됨' in cs1[1]
      and '이름 카드 저장' in cs1[1] and '공유 문구 복사' in cs1[1] and '이 이름 선택' not in cs1[1],
      'select: rank 2 becomes selected with seal + save/share')
check('is-selected' not in cs1[0] and 'seal-stamp' not in cs1[0] and '이 이름 선택' in cs1[0]
      and '이름 카드 저장' not in cs1[0],
      'select: rank 1 loses selection and shows select button')
check(results_html().count('class="seal-stamp seal-canvas') == 1, 'select: exactly one seal canvas moved to rank 2')
pv2 = stamp_preview()
check(n2[0] == ''.join(pv2['chars'][:3]) and pv2['chars'][-1] == '인' and pv2['text'] == 'hangul'
      and pv2['shape'] == 'square' and pv2['font'] == 'serif',
      'select: rank 2 seal preview is %s + 인 (default square/serif/hangul): %r' % (n2[0], pv2['chars']))

# Save name card uses the selected (rank 2) candidate
click_action('save-card')
card_info = json.loads(ctx.eval(
    "JSON.stringify(window.__knameLastCard && window.__knameLastCard._ctx ? {w: window.__knameLastCard.width, h: window.__knameLastCard.height,"
    " texts: window.__knameLastCard._ctx._texts, pos: window.__knameLastCard._ctx._textPos} : null)"))
card_texts = card_info['texts']
card_pos = card_info['pos']
joined_card = ' '.join(card_texts)
check(n2[0] in card_texts, 'select: saved card draws rank 2 hangul %s' % n2[0])
check(' '.join(list(n2[1])) in card_texts, 'select: saved card draws rank 2 hanja %s' % n2[1])
check(n2[2] + ' / 100' in card_texts, 'select: saved card draws rank 2 score %s' % n2[2])
rsn = re.search(r'class="reason-list"><li>([^<]+)</li>', cs1[1])
rsn0 = rsn.group(1) if rsn else ''
# The old single-line reasons[0] card area is replaced by the richer card
# reading — make sure rank 2's own content (not rank 1's) landed on the card.
check(bool(rsn0), 'select: rank 2 card still renders its reason list')
check('글자 풀이' in card_texts and '종합 이름 해설' in card_texts,
      'select: rank 2 saved card uses the richer reading layout')
check(n2[1] in ''.join(card_texts).replace(' ', ''), 'select: saved card carries rank 2 hanja %s' % n2[1])
check(n1[0] not in card_texts, 'select: saved card is not stuck on rank 1 %s' % n1[0])

# PNG name card layout — ① character readings ② saju/sound/suri summary ③ name reading
check(card_info['w'] == 1080 and card_info['h'] == 1700,
      'name card PNG: portrait 1080x1700 canvas (%sx%s)' % (card_info['w'], card_info['h']))
for needle in ['글자 풀이', '사주 · 음령 · 수리', '종합 이름 해설']:
    check(needle in card_texts, 'name card PNG: section label drawn: ' + needle)
check('차풀 다 · 木(목) · 원획 12획' in card_texts and '재주 예 · 木(목) · 원획 21획' in card_texts,
      'name card PNG: per-char hanja row shows hun-eum, element and won strokes: %r'
      % [t for t in card_texts if '원획' in t])
check(any(t.startswith('사주 · 부족 木(목)') for t in card_texts)
      and any(t.startswith('음령 · 김(木)') for t in card_texts)
      and any(t.startswith('수리 · 원격') for t in card_texts),
      'name card PNG: saju / sound / numerology summary lines drawn: %r'
      % [t for t in card_texts if t.startswith(('사주 ·', '음령 ·', '수리 ·'))])
check(any('자원오행으로 보완했습니다' in t or '보완했습니다' in t for t in card_texts)
      and any('네 격 가운데 3격' in t for t in card_texts),
      'name card PNG: overall name reading paragraph drawn')
seal_top = 1700 - 200 - 210 / 2
texts_in_seal_band = [p for p in card_pos if p['y'] > seal_top and p['y'] < 1700 - 58]
check(len(texts_in_seal_band) == 0,
      'name card PNG: reading text stays above the seal zone (y <= %s): %r' % (seal_top, texts_in_seal_band[:3]))
footer_pos = [p for p in card_pos if 'K-Name Studio' in p['t']]
check(len(footer_pos) == 1 and footer_pos[0]['y'] == 1700 - 58,
      'name card PNG: footer drawn below the seal: %r' % footer_pos)
check(len(card_texts) >= 18, 'name card PNG: richer card draws many text lines (%d)' % len(card_texts))

# Copy share text uses the selected (rank 2) candidate
click_action('copy-share')
shared = ctx.eval('globalThis.__copiedText')
check(n2[0] in shared and n2[1] in shared and (n2[2] + ' / 100') in shared,
      'select: share text carries rank 2 name/hanja/score: ' + shared)
check(n1[0] not in shared, 'select: share text is not stuck on rank 1 %s' % n1[0])

# Clicking the card body (not a button) selects that card too
click_card(3)
cs2 = cards()
n3 = card_name(cs2[2])
check('is-selected' in cs2[2] and 'class="seal-stamp seal-canvas' in cs2[2] and '이름 카드 저장' in cs2[2],
      'select: clicking rank 3 card selects it (%s)' % n3[0])
check('is-selected' not in cs2[1] and 'seal-stamp' not in cs2[1] and '이 이름 선택' in cs2[1],
      'select: rank 2 reverts to select button')

# Show more keeps the current selection and ends with the all-seen note
click_action('show-more')
check(card_count() == 15, 'show-more: 10 -> 15 (got %d)' % card_count())
check('is-selected' in cards()[2], 'show-more: rank 3 selection kept after expanding to 15')
click_action('show-more')
res_end = results_html()
check(card_count() == 20, 'show-more: 15 -> 20 (got %d)' % card_count())
check('이름 더 보기' not in res_end and '모든 후보를 다 봤어요' in res_end,
      'show-more: button hidden with all-candidates note at 20')
check('is-selected' in cards()[2], 'show-more: selection kept after exhausting candidates')

# EN mode: new controls translated with no Hangul leak
ctx.eval("document.getElementById('lang-toggle').listeners.click();")
res_en = results_html()
check(ctx.eval('document.documentElement.lang') == 'en', 'select/more EN: html lang switches to en')
check('Selected' in res_en and '선택됨' not in res_en, 'select/more EN: Selected label translated')
check('Select this name' in res_en and '이 이름 선택' not in res_en, 'select/more EN: select button translated')
check('All candidates are shown' in res_en and '모든 후보를 다 봤어요' not in res_en,
      'select/more EN: all-seen note translated')
check('is-selected' in cards()[2], 'select/more EN: selection preserved across language toggle')
more_done = re.search(r'class="more-done"[^>]*>([^<]+)<', res_en)
check(more_done is not None and not has_hangul(more_done.group(1)),
      'select/more EN: more-done note has no Hangul: ' + (more_done.group(1) if more_done else ''))

# Fresh EN results: 5 shown, show-more button label has no Hangul
ctx.eval("document.getElementById('sample-btn').listeners.click();")
res_en2 = results_html()
cs_en = cards()
check(card_count() == 5, 'select/more EN: fresh EN results show 5 (got %d)' % card_count())
check('Show more names (+5)' in res_en2 and '5 of 20 shown' in res_en2,
      'select/more EN: show-more button + count text translated')
for pat, label in [(r'data-action="select-cand"[^>]*>([^<]+)<', 'select button'),
                   (r'data-action="show-more"[^>]*>([^<]+)<', 'show-more button'),
                   (r'class="selected-badge"[^>]*>([^<]+)<', 'selected badge'),
                   (r'class="more-count"[^>]*>([^<]+)<', 'shown count')]:
    vals = re.findall(pat, res_en2)
    check(len(vals) > 0 and all(not has_hangul(v) for v in vals),
          'select/more EN: %s has no Hangul: %r' % (label, vals[:3]))
check('이름 카드 저장' not in res_en2 and '공유 문구 복사' not in res_en2 and '선택됨' not in res_en2
      and '이 이름 선택' not in res_en2 and '이름 더 보기' not in res_en2 and '표시 중' not in res_en2,
      'select/more EN: no Korean new-control labels in EN results')
check('is-selected' in cs_en[0] and 'seal-stamp' not in cs_en[1], 'select/more EN: rank 1 selected by default')
ctx.eval("document.getElementById('lang-toggle').listeners.click();")

# --- saju reading enrichment (일간·오행 균형·계절) and 종합 이름 해설 ---

def saju_card(html):
    m = re.search(r'<section class="card saju-card">(.*?)</section>', html, re.S)
    return m.group(1) if m else ''


def reading_blocks(html):
    return re.findall(r'<div class="name-reading">(.*?)</div>', html, re.S)


ctx.eval("document.getElementById('sample-btn').listeners.click();")
saju_ko = saju_card(results_html())
check('일간 기질' in saju_ko and '壬 · 水(수)' in saju_ko and '바다와 큰 강' in saju_ko
      and '넓은 바다와 큰 강처럼' in saju_ko and '강점' in saju_ko,
      'saju KO: day master (일간) panel shows stem, image, temperament and strengths')
check('태어난 계절' in saju_ko and '여름 · 사월(巳月)' in saju_ko
      and '여름은 양기가 한껏 오르는 계절' in saju_ko,
      'saju KO: season panel shows summer · 사월(巳月) and its one-line reading')
check('오행 균형과 보완 이유' in saju_ko and '가장 왕성한 오행' in saju_ko and '火(화) 39%' in saju_ko
      and '비어 있는 오행' in saju_ko and '이름에서 1순위로 보완할 오행은' in saju_ko,
      'saju KO: balance panel summarizes strongest/empty elements and the primary to supplement')
check('이름에 木(목) 기운을 보태면' in saju_ko and '한자의 자원오행과 이름 첫소리의 음령오행' in saju_ko,
      'saju KO: balance panel explains why the deficient element is supplemented in the name')
check('火(화) · 金(금) 기운은 30% 이상으로 과다해' in saju_ko,
      'saju KO: excess elements are explained')
check('간이 계산이며 유파에 따라 다를 수 있음. 용신을 확정하지 않음' in saju_ko,
      'saju KO: simplified-calculation / no-yongsin notice is kept')
check(saju_ko.index('일간 기질') < saju_ko.index('오행 균형과 보완 이유') < saju_ko.index('일간 참고'),
      'saju KO: day master + season panels come before the balance panel and strength note')

# all ten heavenly stems render as day masters
DM_IMAGES = {'甲': '큰 나무', '乙': '덩굴과 화초', '丙': '태양', '丁': '촛불과 등불', '戊': '큰 산과 대지',
             '己': '기름진 밭', '庚': '무쇠와 칼', '辛': '보석과 진주', '壬': '바다와 큰 강', '癸': '이슬과 샘물'}
dm_seen = {}
for day in range(1, 11):
    ctx.eval("document.getElementById('birth').value='1990-05-%02d'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});" % day)
    sc = saju_card(results_html())
    m = re.search(r'class="[^"]*saju-daymaster".*?class="panel-badge">([^<]+)<.*?class="dm-image">([^<]+)<', sc, re.S)
    if m:
        dm_seen[m.group(1)] = m.group(2)
check(len(dm_seen) == 10 and all(any(k.startswith(stem + ' · ') for k in dm_seen) for stem in DM_IMAGES),
      'saju KO: all 10 day masters render as separate panels: %r' % sorted(dm_seen.keys()))
for stem, img in DM_IMAGES.items():
    hit = [v for k, v in dm_seen.items() if k.startswith(stem + ' · ')]
    check(hit == [img], 'saju KO: day master %s shows image %r (got %r)' % (stem, img, hit))

# four seasons by month branch (寅卯辰 봄 · 巳午未 여름 · 申酉戌 가을 · 亥子丑 겨울)
for b, sname, mlabel, phrase in [
        ('1995-03-12', '봄', '묘월(卯月)', '봄은 싹이 트고 자라는 계절'),
        ('1990-05-17', '여름', '사월(巳月)', '여름은 양기가 한껏 오르는 계절'),
        ('1990-10-10', '가을', '술월(戌月)', '가을은 거두어들이고 정리하는 계절'),
        ('1990-12-20', '겨울', '자월(子月)', '겨울은 감추고 저장하는 계절')]:
    ctx.eval("document.getElementById('birth').value='%s'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});" % b)
    sc = saju_card(results_html())
    m = re.search(r'class="[^"]*saju-season".*?class="panel-badge">([^<]+)<', sc, re.S)
    badge = m.group(1) if m else ''
    check(sname in badge and mlabel in badge and phrase in sc,
          'saju KO: %s -> season %r with its one-line reading' % (b, badge))

# back to the ko sample for the name-reading checks
ctx.eval("document.getElementById('sample-btn').listeners.click();")
res_rd = results_html()
rd_blocks = reading_blocks(res_rd)
check(len(rd_blocks) == 5, 'name reading KO: every shown candidate has a 종합 이름 해설 block (got %d)' % len(rd_blocks))
rd0 = rd_blocks[0] if rd_blocks else ''
for needle in ['종합 이름 해설', '글자 뜻', '사주 보완', '음령오행', '수리 4격']:
    check(needle in rd0, 'name reading KO: block contains ' + needle)
check('한자 茶·蓮(차풀·연밥)의 뜻을 담고' in rd0
      and '사주에서 부족한 木(목) 기운을 한자 茶·蓮의 자원오행으로 보완했습니다' in rd0
      and '음령오행은 상생 흐름을 이루고' in rd0
      and '수리 4격은 네 격 가운데 3격이 길한 수입니다' in rd0,
      'name reading KO: lead sentence joins character meaning, saju supplement, sound flow and numerology')
check('茶(차풀 다) + 蓮(연밥 련)' in rd0 and '차풀' in rd0 and '연밥' in rd0,
      'name reading KO: character row combines hun-eum per Hanja')
check('사주에서 부족한 木(목) 기운을 한자 茶·蓮의 자원오행으로 보완합니다' in rd0
      and '점수에서는 감점으로 다룹니다' in rd0,
      'name reading KO: saju row explains the supplement and excess penalty')
check('김(木) → 다(火) → 연(土)' in rd0 and '모두 상생으로 이어지는 흐름입니다' in rd0,
      'name reading KO: sound row shows the syllable chain and relationship')
check('원격 29 길' in rd0 and '형격 20 흉' in rd0 and '이격 25 길' in rd0 and '정격 37 길' in rd0,
      'name reading KO: numerology row lists all four grids with grades')
check(rd0 in results_html().split('한자 풀이')[0], 'name reading KO: reading block comes before the Hanja chips detail')

# Pure Korean name reading is natural (no Hanja, no 4-grid numerology)
ctx.eval("document.getElementById('script').value='native'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
rd_nat = reading_blocks(results_html())[0]
check('순우리말 ‘다복이 오는’의 뜻을 담고' in rd_nat and '뜻 참고 글자 福' in rd_nat,
      'name reading KO: pure Korean name explains its native meaning and hint character')
check('순우리말 이름이라 수리 4격은 한자 획수로 계산하지 않습니다' in rd_nat and '원격' not in rd_nat,
      'name reading KO: pure Korean name skips 4-grid numerology')
ctx.eval("document.getElementById('script').value='any';")

# Ambiguous surname Hanja: suri summary explains why it is skipped
ctx.eval("document.getElementById('surname').value='정'; document.getElementById('hanja').value='';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
rd_amb = reading_blocks(results_html())[0]
check('성씨 한자·획수가 확정되지 않아 수리 4격은 계산하지 않았습니다' in rd_amb,
      'name reading KO: unconfirmed surname Hanja explains skipped numerology')
ctx.eval("document.getElementById('surname').value='김';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")

# EN: saju enrichment and name reading have zero Hangul
ctx.eval("document.getElementById('lang-toggle').listeners.click();")
res_rd_en = results_html()
saju_en = saju_card(res_rd_en)
rd_en = reading_blocks(res_rd_en)[0] if reading_blocks(res_rd_en) else ''
check(not has_hangul(saju_en), 'saju EN: saju card has no Hangul')
for needle in ['Day master', 'Im · Yang Water', 'ocean and great river', 'Strengths',
               'Season of birth', 'Summer · Sa (snake) month', 'Summer is when yang energy peaks',
               'Element balance &amp; why', 'Strongest:', 'Fire (火) 39%', 'Empty: <b>Wood (木)</b>',
               'the first element to supplement in the name is <b>Wood (木)</b>',
               'Adding Wood (木) energy through the name', '30% or more (excess)',
               'Simplified calculation; schools may differ. No yongsin (useful god) is determined']:
    check(needle in saju_en, 'saju EN: saju card contains ' + needle)
check(len(rd_en) > 100 and not has_hangul(rd_en), 'name reading EN: block has no Hangul')
for needle in ['Name reading', 'Characters', 'Saju balance', 'Sound elements', 'Numerology',
               'The name carries the meanings of 茶·蓮 (tea, lotus, water lily)',
               'supplies the saju’s lacking Wood (木)',
               '茶 (tea, da) + 蓮 (lotus, water lily, ryeon)',
               'Gim (Wood) → Da (Fire) → Yeon (Earth)',
               'Won 29 good · Hyeong 20 caution · I 25 good · Jeong 37 good — 3 of the 4 grids are favourable.']:
    check(needle in rd_en, 'name reading EN: block contains ' + needle)

# EN PNG name card: same rich sections, no Hangul
click_action('save-card')
card_en = json.loads(ctx.eval(
    "JSON.stringify(window.__knameLastCard ? {w: window.__knameLastCard.width, h: window.__knameLastCard.height,"
    " texts: window.__knameLastCard._ctx._texts, pos: window.__knameLastCard._ctx._textPos} : null)"))
en_texts = card_en['texts'] if card_en else []
check(bool(card_en) and card_en['w'] == 1080 and card_en['h'] == 1700, 'name card EN: 1080x1700 canvas')
en_joined = ' '.join(en_texts)
# The Hangul name itself and the Hanja seal text are intentional; no other Hangul leaks.
en_hangul = [t for t in en_texts if has_hangul(t) and t not in ('김다연',)]
check(not en_hangul, 'name card EN: no Hangul drawn except the name itself: %r' % en_hangul[:3])
for needle in ['CHARACTER MEANINGS', 'SAJU · SOUND · NUMEROLOGY', 'NAME READING',
               'tea (da) · Wood (木) · won-stroke 12',
               'Saju · lacks Wood (木) → Hanja 茶·蓮 supply · avoids 火/金',
               'Sound · Gim (Wood) → Da (Fire) → Yeon (Earth) — generating',
               'Numerology · 3/4 good (29·20·25·37)']:
    check(needle in en_joined, 'name card EN: draws ' + needle)
check('The name carries the meanings of 茶·蓮' in en_joined,
      'name card EN: overall name reading paragraph drawn')
seal_top_en = 1700 - 200 - 210 / 2
texts_in_band_en = [p for p in card_en['pos'] if p['y'] > seal_top_en and p['y'] < 1700 - 58]
check(len(texts_in_band_en) == 0 and len(en_texts) >= 18,
      'name card EN: no text overlaps the seal zone and reading lines are drawn: %r' % texts_in_band_en[:2])

# EN pure Korean reading: no Hangul, explains native meaning and skipped numerology
ctx.eval("document.getElementById('script').value='native'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
rd_nat_en = reading_blocks(results_html())[0]
check(len(rd_nat_en) > 100 and not has_hangul(rd_nat_en), 'name reading EN: pure Korean block has no Hangul')
check('The name is a pure Korean word' in rd_nat_en and 'all good fortune comes' in rd_nat_en
      and 'not calculated for a pure Korean name' in rd_nat_en,
      'name reading EN: pure Korean name explained naturally')
ctx.eval("document.getElementById('script').value='any'; document.getElementById('lang-toggle').listeners.click();")
ctx.eval("document.getElementById('sample-btn').listeners.click();")
check(ctx.eval('document.documentElement.lang') == 'ko' and card_count() == 5, 'saju/reading tests: restored to KO sample')

# --- Korean seal stamp studio (한글도장 스타일 · 도장 꾸미기) ---

cs_st = cards()
sel_st = cs_st[0]
cur = card_name(sel_st)
check('class="stamp-bar"' in sel_st and 'class="stamp-bar"' not in cs_st[1],
      'stamp: decoration bar is on the selected card only')
for needle in ['도장 꾸미기', 'data-stamp-key="shape"', 'data-stamp-key="font"', 'data-stamp-key="text"',
               '>사각<', '>원형<', '>팔각<', '>명조<', '>송명<', '>붓글씨<', '>한글(인)<', '>한자<',
               'data-action="save-stamp"', '도장 PNG 저장']:
    check(needle in sel_st, 'stamp: selected card bar contains ' + needle)
check('data-stamp-key="shape" data-stamp-value="square" aria-pressed="true"' in sel_st,
      'stamp: square active by default')
check('data-stamp-key="font" data-stamp-value="serif" aria-pressed="true"' in sel_st,
      'stamp: serif (Noto Serif KR) active by default')
check('data-stamp-key="text" data-stamp-value="hangul" aria-pressed="true"' in sel_st,
      'stamp: hangul(인) active by default')
check('aria-label="도장 꾸미기"' in sel_st and 'role="group"' in sel_st, 'stamp: bar has accessible group label')
check('class="seal-stamp seal-canvas' in sel_st and 'aria-label="낙관 도장 미리보기' in sel_st,
      'stamp: selected card shows the canvas seal preview')

pv = stamp_preview()
check(pv == {'chars': list(cur[0]) + ['인'], 'text': 'hangul', 'shape': 'square', 'font': 'serif'},
      'stamp: default preview is 3-syllable hangul + 인 2x2: %r' % (pv,))

# Shape: square -> circle -> octagon -> square
click_stamp('shape', 'circle')
sel_st = cards()[0]
check(stamp_preview()['shape'] == 'circle'
      and 'data-stamp-key="shape" data-stamp-value="circle" aria-pressed="true"' in sel_st
      and 'data-stamp-key="shape" data-stamp-value="square" aria-pressed="false"' in sel_st,
      'stamp: circle shape switches preview and active button')
click_stamp('shape', 'octagon')
check(stamp_preview()['shape'] == 'octagon'
      and 'data-stamp-key="shape" data-stamp-value="octagon" aria-pressed="true"' in cards()[0],
      'stamp: octagon shape switches preview and active button')
click_stamp('shape', 'square')
check(stamp_preview()['shape'] == 'square', 'stamp: back to square')

# Font: serif -> songmyung -> brush -> serif
click_stamp('font', 'songmyung')
check(stamp_preview()['font'] == 'songmyung'
      and 'data-stamp-key="font" data-stamp-value="songmyung" aria-pressed="true"' in cards()[0],
      'stamp: Song Myung font selected')
click_stamp('font', 'brush')
check(stamp_preview()['font'] == 'brush'
      and 'data-stamp-key="font" data-stamp-value="brush" aria-pressed="true"' in cards()[0],
      'stamp: Nanum Brush Script font selected')
click_stamp('font', 'serif')
check(stamp_preview()['font'] == 'serif', 'stamp: back to serif (Noto Serif KR)')

# Text: hangul(인) -> hanja(印) -> hangul(인)
click_stamp('text', 'hanja')
pv_hj = stamp_preview()
hj_chars = list(cur[1])
check(pv_hj['text'] == 'hanja' and pv_hj['chars'] == hj_chars + ['印'],
      'stamp: hanja mode uses full hanja + 印 in 2x2: %r' % (pv_hj['chars'],))
check('data-stamp-key="text" data-stamp-value="hanja" aria-pressed="true"' in cards()[0],
      'stamp: hanja button active in hanja mode')

# Save transparent 520x520 stamp PNG in hanja mode
click_action('save-stamp')
st = json.loads(ctx.eval(
    "JSON.stringify(window.__knameLastStamp ? {w: window.__knameLastStamp.width, h: window.__knameLastStamp.height,"
    " texts: window.__knameLastStamp._ctx._texts, textPos: window.__knameLastStamp._ctx._textPos,"
    " fillRects: window.__knameLastStamp._ctx._fillRects,"
    " cleared: window.__knameLastStamp._ctx._cleared, strokes: window.__knameLastStamp._ctx._strokes,"
    " strokeLog: window.__knameLastStamp._ctx._strokeLog} : null)"))
check(bool(st) and st['w'] == 520 and st['h'] == 520, 'stamp PNG: 520x520 canvas')
check(st['fillRects'] == 0 and st['cleared'] == 0 and st['strokes'] > 0,
      'stamp PNG: transparent background (no fill/clear) with ink strokes: %r'
      % {k: st[k] for k in ('fillRects', 'cleared', 'strokes')})
for ch in hj_chars + ['印']:
    check(ch in st['texts'], 'stamp PNG: hanja mode draws %s' % ch)

# 2x2 reading order: left→right, top→bottom ([0][1] / [2][3]); top-left is the first syllable
seal_four = hj_chars + ['印']
seal_mains = st['textPos'][0::2]
check(len(st['textPos']) == 2 * len(seal_four) and [m['t'] for m in seal_mains] == seal_four,
      'stamp PNG: 2x2 chars drawn in reading order (double-strike pairs): %r' % ([m['t'] for m in seal_mains],))
if len(seal_mains) == 4:
    s0, s1, s2, s3 = seal_mains
    check(s0['x'] < s1['x'] and abs(s0['y'] - s1['y']) < 0.001
          and s2['x'] < s3['x'] and abs(s2['y'] - s3['y']) < 0.001,
          'stamp 2x2: top row %s→%s and bottom row %s→%s read left→right' % (seal_four[0], seal_four[1], seal_four[2], seal_four[3]))
    check(s0['y'] < s2['y'] and abs(s0['x'] - s2['x']) < 0.001
          and s1['y'] < s3['y'] and abs(s1['x'] - s3['x']) < 0.001,
          'stamp 2x2: left column %s→%s and right column %s→%s go top→bottom' % (seal_four[0], seal_four[2], seal_four[1], seal_four[3]))
    check(s0['x'] < 260 and s0['y'] < 260 and s1['x'] > 260 and s1['y'] < 260
          and s2['x'] < 260 and s2['y'] > 260 and s3['x'] > 260 and s3['y'] > 260,
          'stamp 2x2: grid starts at top-left ([0][1] / [2][3]): %r' % (seal_mains,))
dl = json.loads(ctx.eval("JSON.stringify(globalThis.__downloads.slice(-1)[0] || null)"))
check(bool(dl) and dl['download'].startswith('k-name-stamp-') and dl['download'].endswith('-hanja.png'),
      'stamp PNG: download triggered with .png filename: %r' % (dl,))

# Border: thick outer border only — no thin inner border line (square, circle, octagon)
bs = [s for s in st['strokeLog'] if s.get('gco') == 'source-over']
check(len(bs) >= 1 and all(s['lw'] >= 0.03 * 520 - 0.01 for s in bs),
      'stamp border (square): no thin inner border stroke: %r' % bs)
check(any(abs(s['lw'] - 0.048 * 520) < 0.01 for s in bs),
      'stamp border (square): thick outer border (0.048*S) drawn: %r' % bs)
for shp in ('circle', 'octagon'):
    click_stamp('shape', shp)
    click_action('save-stamp')
    log_sh = json.loads(ctx.eval(
        "JSON.stringify(window.__knameLastStamp ? window.__knameLastStamp._ctx._strokeLog : [])"))
    bsh = [s for s in log_sh if s.get('gco') == 'source-over']
    check(stamp_preview()['shape'] == shp and len(bsh) >= 1
          and all(s['lw'] >= 0.03 * 520 - 0.01 for s in bsh)
          and any(abs(s['lw'] - 0.048 * 520) < 0.01 for s in bsh),
          'stamp border (%s): outer thick border only, no inner thin line: %r' % (shp, bsh))
click_stamp('shape', 'square')

click_stamp('text', 'hangul')
pv_hg = stamp_preview()
check(pv_hg['text'] == 'hangul' and pv_hg['chars'] == list(cur[0]) + ['인'],
      'stamp: back to hangul(인) mode')
click_action('save-stamp')
dl2 = json.loads(ctx.eval("JSON.stringify(globalThis.__downloads.slice(-1)[0] || null)"))
st2 = json.loads(ctx.eval(
    "JSON.stringify({texts: window.__knameLastStamp._ctx._texts, textPos: window.__knameLastStamp._ctx._textPos,"
    " fillRects: window.__knameLastStamp._ctx._fillRects})"))
check(bool(dl2) and dl2['download'].startswith('k-name-stamp-') and dl2['download'].endswith('.png')
      and not dl2['download'].endswith('-hanja.png'),
      'stamp PNG: hangul mode filename: %r' % (dl2,))
check(st2['fillRects'] == 0 and all(ch in st2['texts'] for ch in list(cur[0]) + ['인']),
      'stamp PNG: hangul mode draws name + 인 on transparent canvas')
hg_four = list(cur[0]) + ['인']
hg_mains = st2['textPos'][0::2]
if len(hg_mains) == 4:
    h0, h1, h2, h3 = hg_mains
    check([m['t'] for m in hg_mains] == hg_four
          and h0['x'] < h1['x'] and h0['y'] < 260 and h1['y'] < 260
          and h2['x'] < h3['x'] and h2['y'] > 260 and h3['y'] > 260
          and h0['x'] < 260 < h1['x'] and h2['x'] < 260 < h3['x'],
          'stamp PNG: hangul 2x2 is [%s %s] / [%s %s] (left→right, top→bottom)' % tuple(hg_four))

# Name card PNG uses the current stamp style (circle + brush + hanja)
click_stamp('shape', 'circle')
click_stamp('font', 'brush')
click_stamp('text', 'hanja')
click_action('save-card')
card_seal = json.loads(ctx.eval("JSON.stringify(window.__knameLastCardSeal || null)"))
check(card_seal == {'chars': hj_chars + ['印'], 'text': 'hanja', 'shape': 'circle', 'font': 'brush'},
      'name card: seal uses the current stamp style: %r' % (card_seal,))

# EN mode: stamp bar translated with no Hangul leak; selection persists
ctx.eval("document.getElementById('lang-toggle').listeners.click();")
sel_en = cards()[0]
start = sel_en.find('class="stamp-bar"')
end = sel_en.find('class="cand-body"', start)
bar_chunk = sel_en[start:end] if start >= 0 and end > start else ''
check(len(bar_chunk) > 100 and not has_hangul(bar_chunk),
      'stamp EN: stamp bar HTML has no Hangul: %r' % bar_chunk[:140])
bar_text = re.sub(r'<[^>]+>', ' ', bar_chunk)
for needle in ['Stamp style', 'Shape', 'Square', 'Circle', 'Octagon', 'Font', 'Serif', 'Song Myung', 'Brush',
               'Text', 'Hangul', 'Hanja', 'Save stamp PNG']:
    check(needle in bar_text, 'stamp EN: bar contains ' + needle)
check('data-stamp-key="shape" data-stamp-value="circle" aria-pressed="true"' in sel_en
      and 'data-stamp-key="font" data-stamp-value="brush" aria-pressed="true"' in sel_en
      and 'data-stamp-key="text" data-stamp-value="hanja" aria-pressed="true"' in sel_en,
      'stamp EN: circle/brush/hanja selection persists across language toggle')
check('aria-label="낙관 도장 미리보기' not in sel_en and 'Korean seal preview' in sel_en,
      'stamp EN: seal canvas aria-label translated')
for kr in ['도장 꾸미기', '사각', '원형', '팔각', '명조', '송명', '붓글씨', '한글(인)', '한자', '도장 PNG 저장']:
    check(kr not in bar_chunk, 'stamp EN: no Korean label %r in stamp bar' % kr)
click_stamp('shape', 'octagon')
check(stamp_preview()['shape'] == 'octagon'
      and 'data-stamp-key="shape" data-stamp-value="octagon" aria-pressed="true"' in cards()[0],
      'stamp EN: option switch works in EN mode')
click_action('save-stamp')
dl_en = json.loads(ctx.eval("JSON.stringify(globalThis.__downloads.slice(-1)[0] || null)"))
check(bool(dl_en) and dl_en['download'].endswith('-hanja.png'), 'stamp EN: save stamp PNG works in EN mode')
ctx.eval("document.getElementById('lang-toggle').listeners.click();")

# Reset stamp style to defaults for the remaining tests
click_stamp('shape', 'square')
click_stamp('font', 'serif')
click_stamp('text', 'hangul')
check(stamp_preview() == {'chars': list(cur[0]) + ['인'], 'text': 'hangul', 'shape': 'square', 'font': 'serif'},
      'stamp: defaults restored after reset')

# Pure Korean name: Hanja stamp option is disabled, Hangul only
ctx.eval("document.getElementById('script').value='native'; document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
cs_nat = cards()
nat_name = card_name(cs_nat[0])
pv_nat = stamp_preview()
check('is-selected' in cs_nat[0] and nat_name[0] in ('김다온', '김라온', '김가람', '김별', '김봄'),
      'pure Korean: native candidates rendered (%s)' % nat_name[0])
check('data-stamp-key="text" data-stamp-value="hanja" aria-pressed="false" disabled' in cs_nat[0],
      'pure Korean: hanja option disabled')
check('순우리말 — 한글 전용' in cs_nat[0], 'pure Korean: Hangul-only note shown')
exp_nat = list(nat_name[0]) + (['인'] if len(nat_name[0]) == 3 else [])
check(pv_nat['text'] == 'hangul' and pv_nat['chars'] == exp_nat,
      'pure Korean: seal preview is hangul only: %r' % (pv_nat['chars'],))
# 2-syllable pure Korean name (vibe cleared): stays on the 2-row vertical layout (no 인, no 2x2 change)
ctx.eval("document.getElementById('vibe').value=''; document.getElementById('script').value='native';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
cs_nat2 = cards()
nat2 = None
for cc in cs_nat2:
    nm = card_name(cc)[0]
    if nm and len(nm) == 2:
        m_rk = re.search(r'data-rank="(\d+)"', cc)
        if m_rk:
            nat2 = (int(m_rk.group(1)), nm)
        break
check(bool(nat2), 'pure Korean: a 2-syllable candidate exists for the vertical stamp layout: %r'
      % ([card_name(c)[0] for c in cs_nat2],))
if nat2:
    check('is-selected' in cs_nat2[0] and stamp_preview()['chars'][:-1] == list(card_name(cs_nat2[0])[0])[:3]
          and stamp_preview()['chars'][-1] == '인',
          'pure Korean (cleared vibe): 3-syllable rank 1 still gets 인: %r' % (stamp_preview()['chars'],))
    click_action('select-cand', rank=nat2[0])
    pv_n2 = stamp_preview()
    check(pv_n2['text'] == 'hangul' and pv_n2['chars'] == list(nat2[1]),
          'pure Korean 2-char: preview is %s without 인: %r' % (nat2[1], pv_n2['chars']))
    click_action('save-stamp')
    pos_n2 = json.loads(ctx.eval("JSON.stringify(window.__knameLastStamp._ctx._textPos)"))
    mains_n2 = pos_n2[0::2]
    check(len(mains_n2) == 2 and [m['t'] for m in mains_n2] == list(nat2[1]),
          'pure Korean 2-char: stamp draws the two syllables in order: %r' % ([m['t'] for m in mains_n2],))
    check(mains_n2[0]['y'] < 260 < mains_n2[1]['y']
          and abs(mains_n2[0]['x'] - mains_n2[1]['x']) < 0.001,
          'pure Korean 2-char: vertical layout top→bottom stays intact: %r' % (mains_n2,))
    click_action('select-cand', rank=1)
    exp_nat2 = list(card_name(cards()[0])[0]) + ['인']
    check('is-selected' in cards()[0] and stamp_preview()['chars'] == exp_nat2,
          'pure Korean 2-char: selection restored to rank 1 (%s)' % (exp_nat2,))
click_stamp('text', 'hanja')
check(stamp_preview()['text'] == 'hangul', 'pure Korean: hanja switch is ignored')
ctx.eval("document.getElementById('lang-toggle').listeners.click();")
nat_en = cards()[0]
check('Pure Korean — Hangul only' in nat_en and 'Pure Korean names can use only the Hangul stamp.' in nat_en,
      'pure Korean EN: Hanja-disabled note translated')
check('data-stamp-key="text" data-stamp-value="hanja" aria-pressed="false" disabled' in nat_en,
      'pure Korean EN: hanja option still disabled')
ctx.eval("document.getElementById('lang-toggle').listeners.click();")
ctx.eval("document.getElementById('script').value='any';")

# --- global mode: Korean surname direct select (issue: 외국인 모드 한국 성씨 선택) ---

ctx.eval("document.querySelectorAll('.mode-tab')[1].listeners.click();")
gs_html_ko = ctx.eval("document.getElementById('gkorean-surname').innerHTML")
check('자동 추천 (영문 성·뜻 기준)' in gs_html_ko, 'global surname select: default option (ko)')
check('김 (金 · Kim)' in gs_html_ko and '박 (朴 · Park)' in gs_html_ko, 'global surname select: options formatted 김 (金 · Kim) (ko)')
check('정 (鄭/丁 · Jung)' in gs_html_ko, 'global surname select: homophonous surname lists all Hanja (ko)')
check(ctx.eval("KNameEngine.getSurnames().length") >= 25, 'getSurnames helper returns the surname table')
check(ctx.eval("KNameEngine.getSurnames()[0].hangul") == '김' and ctx.eval("KNameEngine.getSurnames()[2].hangul") == '박',
      'getSurnames is in rank order (김, 이, 박 …)')
ctx.eval("document.getElementById('given').value='Sophia'; document.getElementById('gsurname').value='Rivera';"
         "document.getElementById('surname-meaning').value=''; document.getElementById('gkorean-surname').value='박';"
         "document.getElementById('birth').value='1995-03-12'; document.getElementById('gender').value='female';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_ks = results_html()
check('<span class="surname-big">박</span><span class="surname-hanja">朴</span>' in res_ks,
      'global korean surname: card shows 박 朴 (priority over gsurname Rivera)')
check('직접 선택' in res_ks and '후보 1순위 제안' not in res_ks, 'global korean surname: badge 직접 선택, not a suggestion')
check('사용자가 한국 성씨 박(朴)' in res_ks, 'global korean surname: reason explains the fixed surname')
ks_cards = cards()
ks_names = [card_name(c)[0] for c in ks_cards]
check(card_count() == 5 and all(n.startswith('박') and n[1:].find('박') < 0 for n in ks_names),
      'global korean surname: all candidates start with 박 and avoid the 박 echo: %r' % ks_names)
check('음차·음운 에코' in ks_cards[0] and '수리 4격' in ks_cards[0], 'global korean surname: phonetic echo + suri still scored')

# EN mode: option labels and result chrome carry no Hangul; selection persists
ctx.eval("document.getElementById('lang-toggle').listeners.click();")
gs_html_en = ctx.eval("document.getElementById('gkorean-surname').innerHTML")
gs_text_en = re.sub(r'<[^>]+>', ' ', gs_html_en)
check('Automatic (from sound / meaning)' in gs_html_en, 'global surname select EN: default option')
check('Kim (金)' in gs_html_en and 'Park (朴)' in gs_html_en and 'Jung (鄭/丁)' in gs_html_en,
      'global surname select EN: romanized labels with Hanja')
check(not has_hangul(gs_text_en), 'global surname select EN: option labels have no Hangul: ' + gs_text_en[:120])
check(ctx.eval("document.getElementById('gkorean-surname').value") == '박',
      'global surname select EN: selection survives language toggle')
res_ks_en = results_html()
check('Your selection' in res_ks_en and '직접 선택' not in res_ks_en, 'global korean surname EN: badge translated')
m_ks_reason = re.search(r'<p class="surname-reason">([^<]+)</p>', res_ks_en)
ks_reason_en = m_ks_reason.group(1) if m_ks_reason else ''
check('You chose the Korean surname Park (朴) directly' in ks_reason_en and not has_hangul(ks_reason_en),
      'global korean surname EN: reason_en has no Hangul: ' + ks_reason_en[:80])
m_ks_alt = re.search(r'<p class="surname-alt">([^<]+)</p>', res_ks_en)
ks_alt_en = m_ks_alt.group(1) if m_ks_alt else ''
check(len(ks_alt_en) > 0 and not has_hangul(ks_alt_en), 'global korean surname EN: alternatives have no Hangul: ' + ks_alt_en[:80])
ctx.eval("document.getElementById('lang-toggle').listeners.click();")

# Ambiguous Korean surname (정 鄭/丁) stays unconfirmed; Hanja candidates are shown
ctx.eval("document.getElementById('given').value='Sophia'; document.getElementById('gkorean-surname').value='정';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_amb_ks = results_html()
check('한자 미확정 — 수리 미계산' in res_amb_ks and '정 鄭·丁' in res_amb_ks,
      'global korean surname 정: unconfirmed Hanja candidates rendered')
check('<span class="surname-big">정</span><span class="surname-hanja">鄭·丁</span>' in res_amb_ks,
      'global korean surname 정: surname card shows 鄭·丁 candidates')
check(all(card_name(c)[0].startswith('정') for c in cards()), 'global korean surname 정: candidates use 정')
check('성씨 한자 미확정(정: 鄭·丁)' in res_amb_ks, 'global korean surname 정: suri skip warning rendered')

# Invalid direct surname value is rejected by the engine with a coded error
check(ctx.eval("(function(){ try { KNameEngine.global({given:'Sophia', korean_surname:'Park'}); return ''; } catch(e){ return e.code; } })()") == 'BAD_KOREAN_SURNAME',
      'global korean surname: engine rejects non-table surname with BAD_KOREAN_SURNAME')

# Sample reset keeps the dropdown on automatic
ctx.eval("document.getElementById('sample-btn').listeners.click();")
check(ctx.eval("document.getElementById('gkorean-surname').value") == '',
      'global korean surname: sample resets dropdown to automatic')

# --- 글로벌(외국 이름풍) 분위기 (v0.1.16) ---
check('이름 하나가 인생의 결을 바로잡습니다.' in index_html,
      'index.html: hero.title text updated')
check("'hero.title': '이름 하나가 인생의 결을 바로잡습니다.'" in app_js
      and "'hero.title': 'The right name sets the course of a life.'" in app_js,
      'app.js: hero.title ko/en i18n updated')
check('data-i18n="form.vibe.global"' in index_html and 'value="global"' in index_html,
      'index.html: vibe menu has the global option')
check("'form.vibe.global': '글로벌'" in app_js and "'form.vibe.global': 'Global'" in app_js,
      'app.js: vibe global i18n entries (ko/en)')

ctx.eval("document.querySelectorAll('.mode-tab')[0].listeners.click();"
         "document.getElementById('surname').value='김';"
         "document.getElementById('birth').value='1990-05-17';"
         "document.getElementById('time').value='';"
         "document.getElementById('gender').value='male';"
         "document.getElementById('vibe').value='global';"
         "document.getElementById('script').value='any';"
         "document.getElementById('avoid').value='';"
         "document.getElementById('hanja').value='';"
         "document.getElementById('hangryeol').value='';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_gm0 = results_html()
check(card_count() == 5 and '5 / 8개 표시 중' in res_gm0,
      'global vibe male: 8 candidates generated, first 5 shown')
click_action('show-more')
gm_cards = cards()
gm_names = [card_name(c)[0] for c in gm_cards]
check(card_count() == 8, 'global vibe male: show-more reveals all 8 (got %d)' % card_count())
for nm in ['이안', '노아', '레오', '이선', '로이', '재익']:
    check(('김' + nm) in gm_names, 'global vibe male: %s recommended (%r)' % (nm, gm_names))
check(all('글로벌' in c for c in gm_cards), 'global vibe male: cards tagged 글로벌')
leo_card = [c for c in gm_cards if '김레오' in c][0]
check('name-hanja' not in leo_card and '한글 전용 이름입니다' in leo_card and '한글 전용' in leo_card,
      'global vibe male: 레오 is Hangul-only (no Hanja shown, note rendered)')
check('class="hanja-chip"' not in leo_card, 'global vibe male: 레오 has no Hanja chip')

ctx.eval("document.getElementById('gender').value='female';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_gf0 = results_html()
check(card_count() == 5 and '5 / 10개 표시 중' in res_gf0,
      'global vibe female: 10 candidates generated, first 5 shown')
click_action('show-more')
gf_cards = cards()
gf_names = [card_name(c)[0] for c in gf_cards]
check(card_count() == 10, 'global vibe female: show-more reveals all 10 (got %d)' % card_count())
for nm in ['리아', '유나', '미나', '지아', '수지', '유린', '제인', '세라']:
    check(('김' + nm) in gf_names, 'global vibe female: %s recommended (%r)' % (nm, gf_names))
check('모든 후보를 다 봤어요' in results_html(), 'global vibe female: all-seen note shown at 10')

# EN toggle: global vibe label translated
ctx.eval("document.getElementById('lang-toggle').listeners.click();")
res_gf_en = results_html()
check('Global' in res_gf_en and '글로벌' not in res_gf_en, 'global vibe EN: tag translated to Global')
check('Hangul-only' not in res_gf_en, 'global vibe EN female: no Hangul-only note on Hanja names')
ctx.eval("document.getElementById('gender').value='male';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
click_action('show-more')
res_gm_en = results_html()
check('Hangul-only' in res_gm_en and '한글 전용' not in res_gm_en,
      'global vibe EN male: Hangul-only note translated')
leo_en = [c for c in cards() if '김레오' in c][0]
leo_en_txt = re.sub(r'<[^>]+>', ' ', leo_en).replace('김레오', '')
check(not has_hangul(leo_en_txt), 'global vibe EN male: 레오 card has no Hangul leak: ' + leo_en_txt[:160])
ctx.eval("document.getElementById('lang-toggle').listeners.click();"
         "document.getElementById('vibe').value='';")

print('\n%s' % ('ALL PASSED' if not fails else 'FAILED: %d' % len(fails)))
sys.exit(1 if fails else 0)
