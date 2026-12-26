#!/usr/bin/env python3
"""Parity check: browser JS engine (quickjs) vs the Python reference CLI (k-name-skill)."""
import json, os, subprocess, sys
import quickjs

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
REPO = os.path.join(os.path.dirname(SITE), 'k-name-skill')

ctx = quickjs.Context()
with open(os.path.join(SITE, 'assets', 'data.js'), encoding='utf-8') as f:
    ctx.eval(f.read())
with open(os.path.join(SITE, 'assets', 'engine.js'), encoding='utf-8') as f:
    ctx.eval(f.read())
ctx.eval("var E = globalThis.KNameEngine; E.setData(globalThis.KNAME_RAW_DATA);")


def js_call(mode, opts):
    return json.loads(ctx.eval("JSON.stringify(E.%s(%s))" % (mode, json.dumps(opts))))


def py_cli(mode, opts):
    args = [sys.executable, os.path.join(REPO, 'src', 'kname.py'), mode]
    mapping = {
        'surname': '--surname', 'hanja': '--hanja', 'birth': '--birth', 'time': '--time',
        'gender': '--gender', 'vibe': '--vibe', 'script': '--script', 'avoid': '--avoid',
        'dialect': '--dialect', 'pronunciation': '--pronunciation', 'strokes_basis': '--strokes',
        'audience': '--audience', 'count': '--count', 'given': '--given',
        'surname_meaning': '--surname-meaning', 'roman_style': '--roman-style',
        'hangryeol': '--hangryeol', 'hangryeol_pos': '--hangryeol-pos', 'seed': '--seed',
    }
    for k, v in opts.items():
        if k == 'lang':
            args += ['--lang', str(v)]
            continue
        if v is None or v == '':
            continue
        args += [mapping[k], str(v)]
    args += ['--json']
    out = subprocess.run(args, cwd=REPO, capture_output=True, text=True)
    if out.returncode != 0:
        raise RuntimeError(out.stderr.strip())
    return json.loads(out.stdout)


def diff(a, b, path='', tol=1e-6, problems=None):
    if problems is None:
        problems = []
    if isinstance(a, dict) and isinstance(b, dict):
        for k in a:
            if k not in b:
                problems.append('%s.%s missing in JS' % (path, k))
            else:
                diff(a[k], b[k], path + '.' + k, tol, problems)
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            problems.append('%s length %d != %d' % (path, len(a), len(b)))
        else:
            for i, (x, y) in enumerate(zip(a, b)):
                diff(x, y, '%s[%d]' % (path, i), tol, problems)
    elif isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool) and not isinstance(b, bool):
        if abs(a - b) > tol:
            problems.append('%s %r != %r' % (path, a, b))
    else:
        if a != b:
            problems.append('%s %r != %r' % (path, a, b))
    return problems


CASES = [
    ('ko', {'surname': '김', 'birth': '1990-05-17', 'gender': 'female', 'vibe': 'kdrama', 'count': 5}),
    ('ko', {'surname': '김', 'hanja': '金', 'birth': '1990-05-17', 'time': '07:30', 'gender': 'male', 'script': 'hanja', 'count': 5}),
    ('ko', {'surname': 'Park', 'birth': '2000-01-15', 'vibe': 'royal', 'count': 5}),
    ('ko', {'surname': '박', 'script': 'native', 'count': 5}),
    ('ko', {'surname': '최', 'birth': '1988-11-02', 'time': '23:40', 'gender': 'female', 'vibe': 'kpop', 'count': 5, 'dialect': 'haerye', 'strokes_basis': 'fil', 'pronunciation': 'surface'}),
    ('ko', {'surname': '가', 'birth': '2000-01-01', 'count': 5}),
    ('ko', {'surname': '김', 'birth': '2027-02-04', 'gender': 'unisex', 'avoid': '서,연', 'count': 5}),
    ('ko', {'surname': '이', 'birth': '1995-03-12', 'time': '12:00', 'audience': 'foreign', 'count': 5}),
    ('global', {'given': 'Sophia', 'surname': 'Rivera', 'birth': '1995-03-12', 'gender': 'female', 'count': 5}),
    ('global', {'given': 'Tyler', 'birth': '1985-08-20', 'gender': 'male', 'vibe': 'kpop', 'count': 5}),
    ('global', {'given': 'Grace', 'surname': 'Lee', 'birth': '2002-06-30', 'time': '09:15', 'gender': 'female', 'count': 5}),
    ('global', {'given': 'Michael', 'surname': 'Zhang', 'surname_meaning': '', 'count': 5}),
    ('global', {'given': 'Emma', 'surname': 'Kim', 'script': 'native', 'count': 5}),
    ('global', {'given': 'Daniel', 'surname_meaning': 'forest', 'birth': '1975-12-25', 'count': 5}),
    ('global', {'given': 'Chloe', 'surname': 'Park', 'roman_style': 'revised', 'avoid': '아, 윤', 'gender': 'female', 'count': 5, 'dialect': 'haerye', 'pronunciation': 'surface', 'strokes_basis': 'fil'}),
    ('global', {'given': 'Nguyen', 'surname': 'Nguyen', 'script': 'hanja', 'gender': 'male', 'count': 5}),
    ('global', {'given': 'Aria', 'surname': 'Choi', 'birth': '2010-07-07', 'time': '18:45', 'audience': 'foreign', 'count': 5}),
    ('ko', {'surname': '길', 'birth': '2020-02-04', 'time': '10:00', 'gender': 'female', 'count': 5}),
    ('ko', {'surname': '김', 'hanja': '𠮷', 'birth': '1990-05-17', 'count': 5}),
    ('ko', {'surname': '김', 'birth': '1990-05-06', 'time': '03:00', 'count': 5}),
    ('ko', {'surname': '김', 'birth': '1990-05-06', 'count': 5}),
    ('ko', {'surname': '김', 'birth': '1990-05-06', 'time': '02:00', 'count': 5}),
    ('global', {'given': 'Sophia', 'surname': 'Rivera', 'birth': '1995-03-12', 'gender': 'female', 'count': 5, 'lang': 'en'}),
    ('global', {'given': 'Sian', 'surname': 'Shin', 'script': 'any', 'birth': '1999-09-09', 'time': '00:30', 'count': 5}),
    ('global', {'given': 'Beatrice', 'surname': 'Bea', 'count': 5}),
    ('ko', {'surname': '김', 'hangryeol': '재', 'hangryeol_pos': 'first', 'birth': '1990-05-17', 'gender': 'male', 'count': 5}),
    ('ko', {'surname': '김', 'hangryeol': '현', 'hangryeol_pos': 'second', 'birth': '1990-05-17', 'count': 5}),
    ('ko', {'surname': '김', 'hangryeol': '재(在)', 'hangryeol_pos': 'first', 'birth': '1990-05-17', 'count': 5}),
    ('ko', {'surname': '김', 'hangryeol': '현', 'hangryeol_pos': 'any', 'count': 20}),
    ('ko', {'surname': '김', 'script': 'native', 'hangryeol': '하', 'count': 5}),
    ('ko', {'surname': '김', 'script': 'native', 'hangryeol': '재', 'count': 5}),
    ('global', {'given': 'Sophia', 'hangryeol': '수', 'hangryeol_pos': 'second', 'count': 3}),
    # Issue #5 P0 additions
    ('ko', {'surname': '정', 'birth': '1990-05-17', 'gender': 'female', 'count': 5}),
    ('ko', {'surname': '정', 'hanja': '丁', 'birth': '1990-05-17', 'gender': 'female', 'count': 5}),
    ('global', {'given': 'Sophia', 'surname': 'Parker', 'count': 5}),
    ('ko', {'surname': '김', 'hangryeol': '현', 'hangryeol_pos': 'any', 'count': 12}),
    ('ko', {'surname': '권', 'birth': '1990-05-17', 'count': 5}),  # disputed 81수리 51 (권다혜 정격 51)
    # 글로벌(외국 이름풍) 분위기 확충 (2026-12-26): 남 39·여 41 · 한자 543자
    ('ko', {'surname': '김', 'birth': '1990-05-17', 'gender': 'male', 'vibe': 'global', 'count': 20}),
    ('ko', {'surname': '김', 'birth': '1990-05-17', 'gender': 'female', 'vibe': 'global', 'count': 20}),
    ('ko', {'surname': '박', 'gender': 'male', 'vibe': 'global', 'script': 'hanja', 'count': 20}),
]

fails = 0
for mode, opts in CASES:
    try:
        got = js_call(mode, opts)
    except Exception as exc:  # noqa
        print('JS ERROR', mode, opts, exc)
        fails += 1
        continue
    exp = py_cli(mode, opts)
    # Python drops keys it doesn't need; compare the Python shape against JS
    probs = diff(exp, got)
    status = 'OK ' if not probs else 'DIFF'
    if probs:
        fails += 1
    print(status, mode, json.dumps(opts, ensure_ascii=False)[:110])
    for p in probs[:8]:
        print('    ', p[:300])

print('\n%d/%d cases matched' % (len(CASES) - fails, len(CASES)))
sys.exit(1 if fails else 0)
