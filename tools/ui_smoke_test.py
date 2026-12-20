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
check(index_html.count('?v=0.1.11') >= 4 and '?v=0.1.10' not in index_html and '?v=0.1.9' not in index_html,
      'index.html: asset version query bumped to v=0.1.11')
check('Song+Myung' in index_html and 'Nanum+Brush+Script' in index_html and 'Noto+Serif+KR' in index_html,
      'index.html: Google Fonts (Noto Serif KR, Song Myung, Nanum Brush Script) linked')
check(ctx.eval("document.getElementById('surname-list').innerHTML.length") > 100, 'surname datalist filled')
check('인명용 한자 533' in ctx.eval("document.getElementById('how-counts').textContent"), 'data counts rendered')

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
card_texts = json.loads(ctx.eval(
    "JSON.stringify(window.__knameLastCard && window.__knameLastCard._ctx ? window.__knameLastCard._ctx._texts : [])"))
joined_card = ' '.join(card_texts)
check(n2[0] in card_texts, 'select: saved card draws rank 2 hangul %s' % n2[0])
check(' '.join(list(n2[1])) in card_texts, 'select: saved card draws rank 2 hanja %s' % n2[1])
check(n2[2] + ' / 100' in card_texts, 'select: saved card draws rank 2 score %s' % n2[2])
rsn = re.search(r'class="reason-list"><li>([^<]+)</li>', cs1[1])
rsn0 = rsn.group(1) if rsn else ''
check(bool(rsn0) and rsn0.split()[0] in joined_card, 'select: saved card draws rank 2 reason %r' % rsn0[:24])
check(n1[0] not in card_texts, 'select: saved card is not stuck on rank 1 %s' % n1[0])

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

print('\n%s' % ('ALL PASSED' if not fails else 'FAILED: %d' % len(fails)))
sys.exit(1 if fails else 0)
