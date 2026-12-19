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

print('\n%s' % ('ALL PASSED' if not fails else 'FAILED: %d' % len(fails)))
sys.exit(1 if fails else 0)
