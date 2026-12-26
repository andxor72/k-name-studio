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
check(index_html.count('?v=0.1.17') >= 4 and '?v=0.1.16' not in index_html and '?v=0.1.15' not in index_html and '?v=0.1.14' not in index_html and '?v=0.1.13' not in index_html,
      'index.html: asset version query bumped to v=0.1.17')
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

# v0.1.17: top/bottom black banner removed, one small line in the footer, no personal Gmail
with open(os.path.join(SITE, 'assets', 'style.css'), encoding='utf-8') as f:
    style_css = f.read()
check('banner' not in index_html, 'index.html: no banner markup (top or bottom) left')
check('cgking72@gmail.com' not in index_html and 'mailto:' not in index_html,
      'index.html: personal Gmail / mailto removed')
check(index_html.count('Powered by k-name-skill') == 1
      and '<p class="footer-powered" data-i18n="footer.powered">Powered by k-name-skill · 상업·API 문의</p>' in index_html,
      'index.html: single small Powered by line in the footer')
check('Powered by k-name-skill' in index_html
      and index_html.index('footer-powered') > index_html.index('<footer class="site-footer">')
      and index_html.index('footer-powered') < index_html.index('</footer>'),
      'index.html: Powered by line sits inside the site footer')
check("'banner.main'" not in app_js and "'banner.sub'" not in app_js,
      'app.js: banner i18n keys removed')
check("'footer.powered': 'Powered by k-name-skill · 상업·API 문의'" in app_js
      and "'footer.powered': 'Powered by k-name-skill · Commercial & API inquiries'" in app_js,
      'app.js: footer.powered i18n entries (ko/en)')
check('.banner' not in style_css and '.footer-powered' in style_css,
      'style.css: banner rules removed, footer-powered rule present')
check('이름 하나가 인생의 결을 바로잡습니다.' in index_html,
      'index.html: hero title kept')
check('<option value="global" data-i18n="form.vibe.global">글로벌</option>' in index_html,
      'index.html: global vibe option kept')
check(ctx.eval("document.getElementById('surname-list').innerHTML.length") > 100, 'surname datalist filled')
check('인명용 한자 543' in ctx.eval("document.getElementById('how-counts').textContent"), 'data counts rendered')

# P0-1 static checks (SEO pages, Issue #11)
import json as _json, os as _os
_root = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
def _read(rel):
    with open(_os.path.join(_root, rel), encoding='utf-8') as f: return f.read()
_idx = _read('index.html')
check('rel="canonical" href="https://kname.chorokong.com/"' in _idx, 'P0-1: canonical present')
check('hreflang="ko"' in _idx and 'hreflang="x-default"' in _idx and 'hreflang="en"' not in _idx,
      'P0-1: hreflang ko + x-default only')
_ld = _json.loads(re.search(r'application/ld\+json">\s*(.*?)\s*</script>', _idx, re.S).group(1))
check(_ld[0]['@type'] == 'WebApplication' and _ld[1]['@type'] == 'FAQPage', 'P0-1: JSON-LD types')
check(len(_ld[1]['mainEntity']) == 10, 'P0-1: FAQPage has 10 questions')
check(all(q['name'] in _idx and q['acceptedAnswer']['text'] in _idx for q in _ld[1]['mainEntity']),
      'P0-1: visible FAQ matches JSON-LD verbatim')
check(_read('robots.txt').startswith('User-agent: *'), 'P0-1: robots.txt present')
_sm = _read('sitemap.xml')
check(all(u in _sm for u in ['/guide/', '/your-name-in-hangul/']), 'P0-1: sitemap lists guide pages')
for _p in ['guide', 'guide/dollimja', 'guide/eumnyeong-ohaeng', 'guide/inmyeong-hanja',
           'guide/suri-81', 'guide/foreign-korean-name', 'guide/romanization',
           'guide/pure-korean-names', 'guide/name-and-saju', 'your-name-in-hangul']:
    check(_os.path.exists(_os.path.join(_root, _p, 'index.html')), 'P0-1: page exists /' + _p + '/')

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

# P0-2 static checks (legal pages, ad slots, Issue #12)
import os as _os
_root = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
def _read(rel):
    with open(_os.path.join(_root, rel), encoding='utf-8') as f: return f.read()
_idx = _read('index.html')
check('cgking72@gmail.com' not in _idx, 'P0-2: personal gmail removed from index')
for _p in ['terms', 'privacy', 'disclaimer', 'contact']:
    check(_os.path.exists(_os.path.join(_root, _p, 'index.html')), 'P0-2: page exists /' + _p + '/')
    check('href="/' + _p + '/"' in _idx, 'P0-2: footer link /' + _p + '/')
_cfg = _read('assets/site-config.js')
check("ga4MeasurementId: ''" in _cfg and "adsenseClient: ''" in _cfg and "contactEmail: ''" in _cfg,
      'P0-2: site config IDs empty placeholders')
check('data-ad-slot="result" hidden' in _idx, 'P0-2: result ad slot hidden container')
check('data-ad-slot="content" hidden' in _read('terms/index.html'), 'P0-2: content ad slot on legal page')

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
         "document.getElementById('gender').value='male';"
         "document.getElementById('vibe').value='global';"
         "document.getElementById('script').value='any';"
         "document.getElementById('avoid').value='';"
         "document.getElementById('hanja').value='';"
         "document.getElementById('hangryeol').value='';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
# 글로벌 이름 80개(남 39·여 41) 중 상위 20개가 MAX_CANDIDATES 로 생성·표시된다 (처음 5개 → 더 보기 +5씩)
GM_TOP20 = ['김태오', '김마크', '김로한', '김레오', '김테오', '김유안', '김태한', '김로이', '김아민', '김리오',
            '김로안', '김태인', '김이선', '김세한', '김주한', '김카일', '김로민', '김로빈', '김세민', '김세빈']
GF_TOP20 = ['김로아', '김레아', '김유린', '김유아', '김카렌', '김아미', '김예나', '김나린', '김유나', '김유이',
            '김리아', '김나나', '김라나', '김리나', '김미소', '김예리', '김나미', '김마야', '김로라', '김미아']
res_gm0 = results_html()
check(card_count() == 5 and '5 / 20개 표시 중' in res_gm0,
      'global vibe male: 20 candidates generated (cap), first 5 shown')
click_action('show-more')
check(card_count() == 10, 'global vibe male: show-more 1 → 10 (got %d)' % card_count())
click_action('show-more')
check(card_count() == 15, 'global vibe male: show-more 2 → 15 (got %d)' % card_count())
click_action('show-more')
gm_cards = cards()
gm_names = [card_name(c)[0] for c in gm_cards]
check(card_count() == 20 and gm_names == GM_TOP20,
      'global vibe male: show-more 3 → 20 top candidates (%r)' % gm_names)
check('모든 후보를 다 봤어요' in results_html(), 'global vibe male: all-seen note shown at 20')
check(all('글로벌' in c for c in gm_cards), 'global vibe male: cards tagged 글로벌')
leo_card = [c for c in gm_cards if '김레오' in c][0]
check('name-hanja' not in leo_card and '한글 전용 이름입니다' in leo_card and '한글 전용' in leo_card,
      'global vibe male: 레오 is Hangul-only (no Hanja shown, note rendered)')
check('class="hanja-chip"' not in leo_card, 'global vibe male: 레오 has no Hanja chip')

ctx.eval("document.getElementById('gender').value='female';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
res_gf0 = results_html()
check(card_count() == 5 and '5 / 20개 표시 중' in res_gf0,
      'global vibe female: 20 candidates generated (cap), first 5 shown')
for _ in range(3):
    click_action('show-more')
gf_cards = cards()
gf_names = [card_name(c)[0] for c in gf_cards]
check(card_count() == 20 and gf_names == GF_TOP20,
      'global vibe female: show-more 3 → 20 top candidates (%r)' % gf_names)
check(all('글로벌' in c for c in gf_cards), 'global vibe female: cards tagged 글로벌')
check('모든 후보를 다 봤어요' in results_html(), 'global vibe female: all-seen note shown at 20')
lea_card = [c for c in gf_cards if '김레아' in c][0]
check('name-hanja' not in lea_card and '한글 전용' in lea_card,
      'global vibe female: 레아 is Hangul-only (no Hanja shown, note rendered)')
roa_card = [c for c in gf_cards if '김로아' in c][0]
check('한글 전용' not in roa_card and 'class="hanja-chip"' in roa_card,
      'global vibe female: Hanja name (로아) shows Hanja, no Hangul-only note')

# 글로벌 이름 데이터: 남 39·여 41 = 80개 (한자 69 + 한글 전용 11), 인명용 한자 543자
gstats = json.loads(ctx.eval("(function(){var k=KNameEngine.stats(); return JSON.stringify(k);})()"))
raw_data = json.loads(ctx.eval("JSON.stringify(globalThis.KNAME_RAW_DATA)"))
gcur = [n for n in raw_data['curated'] if 'global' in n.get('vibes', [])]
check(len(raw_data['hanja']) == 543, 'global data: 543 hanja in pool (got %d)' % len(raw_data['hanja']))
check(len(gcur) == 80 and sum(1 for n in gcur if n['gender'] == 'male') == 39
      and sum(1 for n in gcur if n['gender'] == 'female') == 41,
      'global data: 80 global names (39 male, 41 female)')
check(sum(1 for n in gcur if not n['hanja']) == 11, 'global data: 11 Hangul-only global names')
check(all(ch in raw_data['hanja'] for n in gcur for ch in n['hanja']), 'global data: every global Hanja is in the pool')

# EN toggle: global vibe label translated
ctx.eval("document.getElementById('lang-toggle').listeners.click();")
res_gf_en = results_html()
check('Global' in res_gf_en and '글로벌' not in res_gf_en, 'global vibe EN: tag translated to Global')
check('Hangul-only' in res_gf_en and '한글 전용' not in res_gf_en,
      'global vibe EN female: Hangul-only note translated (레아·카렌)')
roa_en = [c for c in cards() if '김로아' in c][0]
roa_en_txt = re.sub(r'<[^>]+>', ' ', roa_en).replace('김로아', '')
check('Hangul-only' not in roa_en, 'global vibe EN female: Hanja name (로아) has no Hangul-only note')
lea_en = [c for c in cards() if '김레아' in c][0]
lea_en_txt = re.sub(r'<[^>]+>', ' ', lea_en).replace('김레아', '')
check(not has_hangul(lea_en_txt), 'global vibe EN female: 레아 card has no Hangul leak: ' + lea_en_txt[:160])
ctx.eval("document.getElementById('gender').value='male';"
         "document.getElementById('name-form').listeners.submit({preventDefault:function(){}});")
for _ in range(3):
    click_action('show-more')
res_gm_en = results_html()
check('Hangul-only' in res_gm_en and '한글 전용' not in res_gm_en,
      'global vibe EN male: Hangul-only note translated')
leo_en = [c for c in cards() if '김레오' in c][0]
leo_en_txt = re.sub(r'<[^>]+>', ' ', leo_en).replace('김레오', '')
check(not has_hangul(leo_en_txt), 'global vibe EN male: 레오 card has no Hangul leak: ' + leo_en_txt[:160])
ctx.eval("document.getElementById('lang-toggle').listeners.click();"
         "document.getElementById('vibe').value='';")

# P0-3 static checks (daily name, favorites, share, Issue #13)
import os as _os
_root = _os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))
def _read(rel):
    with open(_os.path.join(_root, rel), encoding='utf-8') as f: return f.read()
_idx = _read('index.html')
check('id="daily-name"' in _idx and 'id="favorites"' in _idx, 'P0-3: daily/favorites sections present')
_dn = _read('assets/daily-names.js')
check(_dn.count('"mode": "ko"') == 60 and _dn.count('"mode": "global"') == 60,
      'P0-3: daily name lists 60 + 60')
check("kname-favorites-v1" in _read('assets/favorites.js'), 'P0-3: favorites separate storage key')
_fav = _read('assets/favorites.js')
check("closest('#lang-toggle')" in _fav and "closest('#lang-toggle')" in _read('assets/daily-name.js'),
      'P0-3: language toggle re-render uses closest() so span clicks count')
check("'♥ Saved'" in _fav and "'♡ Save'" in _fav, 'P0-3: favorite button labels localized in EN')
check('.reading-lead' in _fav, 'P0-3: card favorite keeps the meaning lead text')
_qr = _read('assets/qr.js')
check('https://kname.chorokong.com/' in _qr and 'googlesyndication' not in _qr, 'P0-3: QR local fixed URL')
for _n in ['daily-names.js', 'daily-name.js', 'favorites.js', 'qr.js', 'share-enhance.js']:
    check('assets/' + _n in _idx, 'P0-3: script loaded ' + _n)

print('\n%s' % ('ALL PASSED' if not fails else 'FAILED: %d' % len(fails)))
sys.exit(1 if fails else 0)
