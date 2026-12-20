#!/usr/bin/env python3
"""DOM-shim smoke test for app.js (needs the Python `quickjs` package).

Runs the real engine + UI code against a tiny fake DOM, submits the ko and global
examples, toggles the language, and checks the rendered HTML and error paths.
"""
import os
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
var document = {
  readyState: 'complete', documentElement: {}, title: '',
  getElementById: getEl,
  querySelector: function(sel){ return null; },
  querySelectorAll: function(sel){
    if (sel === '.mode-tab') return tabs;
    if (sel === '[data-mode-only]') return modeBlocks;
    return [];
  },
  addEventListener: function(){}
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
check('>?</text>' not in res_amb, "seal SVG does not stamp '?'")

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

print('\n%s' % ('ALL PASSED' if not fails else 'FAILED: %d' % len(fails)))
sys.exit(1 if fails else 0)
