/*!
 * k-name-studio — browser engine (pure JS port of k-name-skill v0.1.0 core)
 * Four pillars: dual mode + 3-step surname engine / saju five elements /
 * phonetic echo + sound elements / inmyeong-yong Hanja + 4-grid numerology.
 *
 * License: personal, research & educational use is free; commercial website,
 * SaaS or API use requires a prior written agreement — cgking72@gmail.com.
 * See LICENSE. No network, no storage: everything runs in the browser.
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  root.KNameEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var VERSION = '0.1.0';

  /* ------------------------------------------------------------------ utils */

  function pmod(a, n) { return ((a % n) + n) % n; }

  // Python-style round-half-to-even on the exact binary value (matches Python's round(x, nd)).
  function pyRound(x, nd) {
    if (typeof x !== 'number' || !isFinite(x)) return x;
    var neg = x < 0;
    var ax = Math.abs(x);
    var digits = Math.max(20, nd + 12);
    if (digits > 100) digits = 100;
    var s = ax.toFixed(digits);
    var parts = s.split('.');
    var intPart = parts[0];
    var frac = parts[1] || '';
    var kept = frac.slice(0, nd);
    var rest = frac.slice(nd);
    var roundUp = false;
    if (rest.length) {
      var c = rest.charAt(0);
      if (c > '5') roundUp = true;
      else if (c === '5') {
        if (/[1-9]/.test(rest.slice(1))) {
          roundUp = true;
        } else {
          var lastKept = nd === 0 ? intPart.charAt(intPart.length - 1) : kept.charAt(nd - 1);
          roundUp = (parseInt(lastKept, 10) % 2) === 1;
        }
      }
    }
    var all = (intPart + kept).split('');
    if (roundUp) {
      var i = all.length - 1;
      while (i >= 0) {
        if (all[i] === '9') { all[i] = '0'; i--; }
        else { all[i] = String(parseInt(all[i], 10) + 1); break; }
      }
      if (i < 0) all.unshift('1');
    }
    var joined = all.join('');
    var ip = joined.slice(0, joined.length - nd) || '0';
    var fp = nd > 0 ? joined.slice(joined.length - nd) : '';
    var val = parseFloat(ip + (nd > 0 ? '.' + fp : ''));
    return neg ? -val : val;
  }
  function fmtFixed(x, nd) { return pyRound(x, nd).toFixed(nd); }

  function codedError(code, message) {
    var e = new Error(message || code);
    e.code = code;
    return e;
  }

  /* ------------------------------------------------------------------ hangul */

  var S_BASE = 0xAC00, S_LAST = 0xD7A3, N_CHO = 19, N_JUNG = 21, N_JONG = 28;
  var CHOSUNG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  var JUNGSEONG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
  var JONGSEONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ',
    'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  var CHO_ROM = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
  var JUNG_ROM = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
  var JONG_ROM = ['', 'k', 'k', 'gs', 'n', 'nj', 'nh', 't', 'l', 'lg', 'lm', 'lb', 'ls', 'lt', 'lp', 'lh',
    'm', 'p', 'bs', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];
  var LINK_JONG = {
    'ㄱ': 'ㄱ', 'ㄲ': 'ㄱ', 'ㅋ': 'ㄱ', 'ㄳ': 'ㄱ', 'ㄺ': 'ㄹ',
    'ㄴ': 'ㄴ', 'ㄵ': 'ㄴ', 'ㄶ': 'ㄴ',
    'ㄷ': 'ㄷ', 'ㅅ': 'ㅅ', 'ㅆ': 'ㅆ', 'ㅈ': 'ㅈ', 'ㅊ': 'ㅊ', 'ㅌ': 'ㅌ',
    'ㄹ': 'ㄹ', 'ㄼ': 'ㄹ', 'ㄽ': 'ㄹ', 'ㄾ': 'ㄹ', 'ㅀ': 'ㄹ',
    'ㅁ': 'ㅁ', 'ㄻ': 'ㅁ',
    'ㅂ': 'ㅂ', 'ㅄ': 'ㅂ',
    'ㅇ': 'ㅇ', 'ㅎ': 'ㅎ', 'ㅍ': 'ㅍ', 'ㄿ': 'ㅍ'
  };
  var ASPIRATE = { 'ㄱ': 'ㅋ', 'ㄲ': 'ㅋ', 'ㅋ': 'ㅋ', 'ㄷ': 'ㅌ', 'ㅅ': 'ㅌ', 'ㅆ': 'ㅌ', 'ㅈ': 'ㅊ', 'ㅊ': 'ㅊ', 'ㅌ': 'ㅌ', 'ㅂ': 'ㅍ' };

  function isSyllable(ch) {
    return typeof ch === 'string' && ch.length === 1 && ch.charCodeAt(0) >= S_BASE && ch.charCodeAt(0) <= S_LAST;
  }
  function splitSyllable(ch) {
    var code = ch.charCodeAt(0) - S_BASE;
    if (code < 0 || code >= N_CHO * N_JUNG * N_JONG) { throw new Error('not a Hangul syllable: ' + ch); }
    return [Math.floor(code / (N_JUNG * N_JONG)), Math.floor((code % (N_JUNG * N_JONG)) / N_JONG), code % N_JONG];
  }
  function compose(cho, jung, jong) {
    if (jong === undefined) jong = 0;
    return String.fromCharCode(S_BASE + cho * N_JUNG * N_JONG + jung * N_JONG + jong);
  }
  function chosungOf(ch) { return CHOSUNG[splitSyllable(ch)[0]]; }
  function jungseongOf(ch) { return JUNGSEONG[splitSyllable(ch)[1]]; }
  function jongseongOf(ch) { return JONGSEONG[splitSyllable(ch)[2]]; }
  function chosungList(text) {
    var out = [];
    for (var i = 0; i < text.length; i++) { if (isSyllable(text[i])) out.push(chosungOf(text[i])); }
    return out;
  }
  function effectiveChosung(text, link) {
    if (link === undefined) link = true;
    var chars = [];
    for (var i = 0; i < text.length; i++) { if (isSyllable(text[i])) chars.push(text[i]); }
    var out = [];
    for (var j = 0; j < chars.length; j++) {
      var cho = chosungOf(chars[j]);
      if (link && j > 0) {
        var prev = jongseongOf(chars[j - 1]);
        if (prev) {
          if (cho === 'ㅇ' && prev !== 'ㅇ') { cho = LINK_JONG[prev] || cho; }
          else if (cho === 'ㅎ' && ASPIRATE[prev]) { cho = ASPIRATE[prev]; }
        }
      }
      out.push(cho);
    }
    return out;
  }
  function romanizeSyllable(ch) {
    if (!isSyllable(ch)) return ch;
    var p = splitSyllable(ch);
    return CHO_ROM[p[0]] + JUNG_ROM[p[1]] + JONG_ROM[p[2]];
  }
  function romanize(text) {
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (!isSyllable(ch)) { if (ch === '-') out += '-'; continue; }
      var p = splitSyllable(ch);
      var romJ = JONG_ROM[p[2]];
      if (p[2] && JONGSEONG[p[2]] === 'ㄹ' && i + 1 < text.length && isSyllable(text[i + 1]) && chosungOf(text[i + 1]) === 'ㅇ') {
        romJ = 'r';
      }
      out += CHO_ROM[p[0]] + JUNG_ROM[p[1]] + romJ;
    }
    return out;
  }
  function prettyRomanized(text, hyphen) {
    if (hyphen === undefined) hyphen = true;
    var parts = [];
    for (var i = 0; i < text.length; i++) { if (isSyllable(text[i])) parts.push(romanizeSyllable(text[i])); }
    var joined;
    if (hyphen && parts.length > 1) joined = parts[0] + '-' + parts.slice(1).join('-');
    else joined = parts.join('');
    return joined.length ? joined.charAt(0).toUpperCase() + joined.slice(1) : joined;
  }
  function dueum(syllable) {
    if (!isSyllable(syllable)) return syllable;
    var p = splitSyllable(syllable);
    var cho = CHOSUNG[p[0]], jung = JUNGSEONG[p[1]];
    var iFront = (jung === 'ㅣ' || jung === 'ㅕ' || jung === 'ㅛ' || jung === 'ㅠ' || jung === 'ㅒ' || jung === 'ㅖ');
    if (cho === 'ㄹ') {
      if (iFront) return compose(CHOSUNG.indexOf('ㅇ'), p[1], p[2]);
      return compose(CHOSUNG.indexOf('ㄴ'), p[1], p[2]);
    }
    if (cho === 'ㄴ' && iFront) return compose(CHOSUNG.indexOf('ㅇ'), p[1], p[2]);
    return syllable;
  }
  function allowedSyllables(reading) {
    var out = [reading];
    var d = dueum(reading);
    if (d !== reading) out.push(d);
    return out;
  }

  var hangul = {
    isSyllable: isSyllable, split: splitSyllable, compose: compose, chosung: chosungOf, jungseong: jungseongOf, jongseong: jongseongOf,
    chosungList: chosungList, effectiveChosung: effectiveChosung, romanize: romanize, romanizeSyllable: romanizeSyllable,
    prettyRomanized: prettyRomanized, dueum: dueum, allowedSyllables: allowedSyllables
  };

  /* ------------------------------------------------------------------ ohaeng */

  var ELEMENTS = ['wood', 'fire', 'earth', 'metal', 'water'];
  var ELEMENT_HANJA = { wood: '木', fire: '火', earth: '土', metal: '金', water: '水' };
  var ELEMENT_KO = { wood: '목', fire: '화', earth: '토', metal: '금', water: '수' };
  var ELEMENT_EN = { wood: 'Wood', fire: 'Fire', earth: 'Earth', metal: 'Metal', water: 'Water' };
  var GENERATES = { wood: 'fire', fire: 'earth', earth: 'metal', metal: 'water', water: 'wood' };
  var CONTROLS = { wood: 'earth', earth: 'water', water: 'fire', fire: 'metal', metal: 'wood' };
  var SOUND_TABLE = {
    mainstream: {
      'ㄱ': 'wood', 'ㅋ': 'wood', 'ㄲ': 'wood',
      'ㄴ': 'fire', 'ㄷ': 'fire', 'ㄹ': 'fire', 'ㅌ': 'fire', 'ㄸ': 'fire',
      'ㅇ': 'earth', 'ㅎ': 'earth',
      'ㅅ': 'metal', 'ㅈ': 'metal', 'ㅊ': 'metal', 'ㅆ': 'metal', 'ㅉ': 'metal',
      'ㅁ': 'water', 'ㅂ': 'water', 'ㅍ': 'water', 'ㅃ': 'water'
    },
    haerye: {
      'ㄱ': 'wood', 'ㅋ': 'wood', 'ㄲ': 'wood',
      'ㄴ': 'fire', 'ㄷ': 'fire', 'ㄹ': 'fire', 'ㅌ': 'fire', 'ㄸ': 'fire',
      'ㅁ': 'earth', 'ㅂ': 'earth', 'ㅍ': 'earth', 'ㅃ': 'earth',
      'ㅅ': 'metal', 'ㅈ': 'metal', 'ㅊ': 'metal', 'ㅆ': 'metal', 'ㅉ': 'metal',
      'ㅇ': 'water', 'ㅎ': 'water'
    }
  };
  function soundElement(cho, dialect) {
    var table = SOUND_TABLE[dialect] || SOUND_TABLE.mainstream;
    return table[cho];
  }
  function relation(a, b) {
    if (a === b) return 'same';
    if (GENERATES[a] === b) return 'forward';
    if (GENERATES[b] === a) return 'reverse';
    if (CONTROLS[a] === b) return 'control';
    if (CONTROLS[b] === a) return 'controlled';
    return 'same';
  }
  function pairScore(a, b) {
    var rel = relation(a, b);
    if (rel === 'forward') return 2.0;
    if (rel === 'reverse') return 1.0;
    if (rel === 'same') return (a === 'earth' || a === 'water') ? 1.0 : 0.0;
    return -2.0;
  }
  var RELATION_KO = { forward: '상생(순방향)', reverse: '상생(역방향)', same: '상비', control: '상극', controlled: '상극' };
  var RELATION_EN = { forward: 'generating (forward)', reverse: 'generating (reverse)', same: 'same element', control: 'overcoming', controlled: 'overcoming (reverse)' };

  var ohaeng = {
    ELEMENTS: ELEMENTS, ELEMENT_HANJA: ELEMENT_HANJA, ELEMENT_KO: ELEMENT_KO, ELEMENT_EN: ELEMENT_EN,
    GENERATES: GENERATES, CONTROLS: CONTROLS, SOUND_TABLE: SOUND_TABLE,
    soundElement: soundElement, relation: relation, pairScore: pairScore, RELATION_KO: RELATION_KO, RELATION_EN: RELATION_EN
  };

  /* ------------------------------------------------------------------ saju */

  var GAN = '甲乙丙丁戊己庚辛壬癸';
  var JI = '子丑寅卯辰巳午未申酉戌亥';
  var GAN_ELEMENT = { '甲': 'wood', '乙': 'wood', '丙': 'fire', '丁': 'fire', '戊': 'earth', '己': 'earth', '庚': 'metal', '辛': 'metal', '壬': 'water', '癸': 'water' };
  var JI_ELEMENT = { '子': 'water', '丑': 'earth', '寅': 'wood', '卯': 'wood', '辰': 'earth', '巳': 'fire', '午': 'fire', '未': 'earth', '申': 'metal', '酉': 'metal', '戌': 'earth', '亥': 'water' };
  var HIDDEN = {
    '子': [['癸', 0.8]],
    '丑': [['己', 0.8], ['癸', 0.2], ['辛', 0.1]],
    '寅': [['甲', 0.8], ['丙', 0.2], ['戊', 0.1]],
    '卯': [['乙', 0.8]],
    '辰': [['戊', 0.8], ['乙', 0.2], ['癸', 0.1]],
    '巳': [['丙', 0.8], ['庚', 0.2], ['戊', 0.1]],
    '午': [['丁', 0.8], ['己', 0.2]],
    '未': [['己', 0.8], ['丁', 0.2], ['乙', 0.1]],
    '申': [['庚', 0.8], ['壬', 0.2], ['戊', 0.1]],
    '酉': [['辛', 0.8]],
    '戌': [['戊', 0.8], ['辛', 0.2], ['丁', 0.1]],
    '亥': [['壬', 0.8], ['甲', 0.2]]
  };
  // [solar longitude, month branch index (子=0), 五虎遁 offset (寅=0), term name, month name]
  var JIE = [
    [285, 1, 11, '소한', '축월'],
    [315, 2, 0, '입춘', '인월'],
    [345, 3, 1, '경칩', '묘월'],
    [15, 4, 2, '청명', '진월'],
    [45, 5, 3, '입하', '사월'],
    [75, 6, 4, '망종', '오월'],
    [105, 7, 5, '소서', '미월'],
    [135, 8, 6, '입추', '신월'],
    [165, 9, 7, '백로', '유월'],
    [195, 10, 8, '한로', '술월'],
    [225, 11, 9, '입동', '해월'],
    [255, 0, 10, '대설', '자월']
  ];
  var JIE_EN = { '소한': 'Sohan (minor cold)', '입춘': 'Ipchun (start of spring)', '경칩': 'Gyeongchip', '청명': 'Cheongmyeong',
    '입하': 'Ip-ha (start of summer)', '망종': 'Mangjong', '소서': 'Soseo', '입추': 'Ipchu (start of autumn)', '백로': 'Baengno',
    '한로': 'Hanro', '입동': 'Ipdong (start of winter)', '대설': 'Daeseol' };
  var JIE_MONTH_EN = { '축월': 'Chuk (ox) month', '인월': 'In (tiger) month', '묘월': 'Myo (rabbit) month', '진월': 'Jin (dragon) month',
    '사월': 'Sa (snake) month', '오월': 'O (horse) month', '미월': 'Mi (goat) month', '신월': 'Sin (monkey) month',
    '유월': 'Yu (rooster) month', '술월': 'Sul (dog) month', '해월': 'Hae (pig) month', '자월': 'Ja (rat) month' };

  var _JD_EPOCH_JD = 2451544.5;
  var _EPOCH_MS = Date.UTC(2000, 0, 1); // JS Date epoch differs from the Python reference base (2000-01-01)
  var _DAY_MS = 86400000;

  function jdn(y, m, d) {
    var a = Math.floor((14 - m) / 12);
    var yy = y + 4800 - a;
    var mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  function ganzhi(idx) { return GAN[idx % 10] + JI[idx % 12]; }

  function solarLongitude(jde) {
    var t = (jde - 2451545.0) / 36525.0;
    var l0 = 280.46646 + 36000.76983 * t + 0.0003032 * t * t;
    var m = 357.52911 + 35999.05029 * t - 0.0001537 * t * t;
    var mr = m * Math.PI / 180;
    var c = ((1.914602 - 0.004817 * t - 0.000014 * t * t) * Math.sin(mr) +
      (0.019993 - 0.000101 * t) * Math.sin(2 * mr) +
      0.000289 * Math.sin(3 * mr));
    var trueLon = l0 + c;
    var omega = (125.04 - 1934.136 * t) * Math.PI / 180;
    return pmod(trueLon - 0.00569 - 0.00478 * Math.sin(omega), 360.0);
  }
  var DELTA_T_TABLE = [[1900, -2.8], [1910, 10.4], [1920, 21.2], [1930, 24.0], [1940, 24.3], [1950, 29.1],
    [1960, 33.2], [1970, 40.2], [1980, 50.5], [1990, 56.9], [2000, 63.8], [2005, 64.7],
    [2010, 66.1], [2015, 67.6], [2020, 69.4], [2025, 69.2], [2050, 72.0], [2100, 80.0]];
  function deltaTSeconds(yearDec) {
    var pts = DELTA_T_TABLE;
    if (yearDec <= pts[0][0]) return pts[0][1];
    for (var i = 0; i < pts.length - 1; i++) {
      var y0 = pts[i][0], v0 = pts[i][1], y1 = pts[i + 1][0], v1 = pts[i + 1][1];
      if (yearDec <= y1) return v0 + (v1 - v0) * (yearDec - y0) / (y1 - y0);
    }
    return pts[pts.length - 1][1];
  }
  function jdUt(y, m, d, hour) {
    if (hour === undefined) hour = 0.0;
    return jdn(y, m, d) - 0.5 + hour / 24.0;
  }
  function msFromJdUt(jdUtVal) { return _EPOCH_MS + (jdUtVal - _JD_EPOCH_JD) * _DAY_MS + 9 * 3600000; }
  function signedDiff(jdUtVal, targetDeg) {
    var yearDec = 2000.0 + (jdUtVal - _JD_EPOCH_JD) / 365.25;
    var jde = jdUtVal + deltaTSeconds(yearDec) / 86400.0;
    var d = pmod(solarLongitude(jde) - targetDeg, 360.0);
    return pmod(d + 180.0, 360.0) - 180.0;
  }
  var _termCache = new Map();
  function termCrossing(year, targetDeg) {
    var ck = year + '|' + targetDeg;
    if (_termCache.has(ck)) return _termCache.get(ck);
    var lo = jdUt(year, 1, 1);
    var hi = jdUt(year + 1, 1, 12);
    var step = 0.5;
    var jd = lo;
    var prev = signedDiff(jd, targetDeg);
    var result = null;
    while (jd < hi) {
      var cur = signedDiff(jd + step, targetDeg);
      if (prev < 0.0 && cur >= 0.0) {
        var a = jd, b = jd + step;
        for (var i = 0; i < 60; i++) {
          var mid = (a + b) / 2.0;
          if (signedDiff(mid, targetDeg) < 0.0) a = mid; else b = mid;
        }
        result = msFromJdUt((a + b) / 2.0);
        break;
      }
      prev = cur;
      jd += step;
    }
    if (result === null) throw new Error('solar term not found: year=' + year + ', longitude=' + targetDeg);
    _termCache.set(ck, result);
    return result;
  }
  var _jieCache = new Map();
  function jieList(year) {
    if (_jieCache.has(year)) return _jieCache.get(year);
    var out = [];
    var ys = [year - 1, year];
    for (var yi = 0; yi < ys.length; yi++) {
      for (var i = 0; i < JIE.length; i++) {
        var j = JIE[i];
        out.push({ t: termCrossing(ys[yi], j[0]), branch: j[1], offset: j[2], name: j[3], month: j[4] });
      }
    }
    out.sort(function (a, b) { return a.t - b.t; });
    _jieCache.set(year, out);
    return out;
  }
  function jieBefore(dtMs) {
    var y = new Date(dtMs).getUTCFullYear();
    var list = jieList(y);
    var cands = list.filter(function (j) { return j.t <= dtMs; });
    if (!cands.length) cands = jieList(y - 1).filter(function (j) { return j.t <= dtMs; });
    return cands[cands.length - 1];
  }
  function yearPillar(sajuYear) {
    var idx = pmod(sajuYear - 4, 60);
    return { idx: idx, gz: ganzhi(idx) };
  }
  function monthPillar(sajuYear, offset, branchIdx) {
    var yearStem = pmod(sajuYear - 4, 10);
    var stem = ((yearStem % 5) * 2 + 2 + offset) % 10;
    return GAN[stem] + JI[branchIdx];
  }
  function dayPillarIndex(birth) { return pmod(jdn(birth.y, birth.m, birth.d) + 49, 60); }
  function hourBranchIndex(hour) { return Math.floor((hour + 1) / 2) % 12; }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDateTime(ms, withYear) {
    var d = new Date(ms);
    var date = pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
    if (withYear) date = d.getUTCFullYear() + '-' + date;
    return date + ' ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
  }

  function calculatePillars(birth, birthTime) {
    var notes = [], notesEn = [];
    var dtMs, timeIncluded;
    if (birthTime) {
      var hm = birthTime.split(':');
      var hh = parseInt(hm[0], 10), mm = parseInt(hm[1], 10);
      dtMs = Date.UTC(birth.y, birth.m - 1, birth.d, hh, mm);
      timeIncluded = true;
      if (hh === 23) {
        notes.push('23시생 — 자정에 일자가 바뀐다는 관례(정자시)로 계산함. 야자시설을 따르면 일주·시주가 다음 날이 됨.');
        notesEn.push('Born in the 23:00 hour — calculated with the midnight day-change convention (jeongjasi); under the yajasi school the day and hour pillars move to the next day.');
      }
    } else {
      dtMs = Date.UTC(birth.y, birth.m - 1, birth.d, 12, 0);
      timeIncluded = false;
      notes.push('시주 제외(출생 시각 미상) — 연·월·일 3주만 계산함.');
      notesEn.push('Hour pillar excluded (birth time unknown) — year, month and day pillars only.');
    }

    var ipchun = termCrossing(birth.y, 315);
    var sajuYear = dtMs >= ipchun ? birth.y : birth.y - 1;
    var yp = yearPillar(sajuYear);
    var jie = jieBefore(dtMs);
    var mGz = monthPillar(sajuYear, jie.offset, jie.branch);
    var dIdx = dayPillarIndex(birth);
    var dGz = ganzhi(dIdx);

    var hGz = null;
    if (timeIncluded) {
      var hh2 = new Date(dtMs).getUTCHours();
      var hb = hourBranchIndex(hh2);
      var dayStem = dIdx % 10;
      var hStem = ((dayStem % 5) * 2 + hb) % 10;
      hGz = GAN[hStem] + JI[hb];
    }

    var boundary = false;
    var near = jieList(birth.y).slice().sort(function (a, b) { return Math.abs(a.t - dtMs) - Math.abs(b.t - dtMs); });
    if (near.length) {
      var jdt = near[0].t, jname = near[0].name;
      var deltaMin = (dtMs - jdt) / 60000.0;
      var jd = new Date(jdt);
      var sameDay = (jd.getUTCFullYear() === birth.y && jd.getUTCMonth() + 1 === birth.m && jd.getUTCDate() === birth.d);
      if (sameDay) {
        boundary = true;
        if (timeIncluded) {
          notes.push('절입 경계일 — ' + jname + ' 절입 시각(' + fmtDateTime(jdt, true) + ' KST)과 ' + fmtFixed(Math.abs(deltaMin), 0) + '분 차이. 시각에 따라 월주가 달라질 수 있음.');
          notesEn.push('Solar-term boundary day — ' + fmtFixed(Math.abs(deltaMin), 0) + ' min from the ' + (JIE_EN[jname] || jname) + ' crossing (' + fmtDateTime(jdt, true) + ' KST). The month pillar may differ with the exact time.');
        } else {
          notes.push('절입 경계일 — ' + jname + ' 절입일(' + fmtDateTime(jdt, false) + ' KST 무렵)에 태어남. 출생 시각을 모르면 월주(필요하면 년주도)가 달라질 수 있음.');
          notesEn.push('Solar-term boundary day — born around the ' + (JIE_EN[jname] || jname) + ' crossing (' + fmtDateTime(jdt, false) + ' KST). Without a birth time the month (and possibly year) pillar may differ.');
        }
      } else if (timeIncluded && Math.abs(deltaMin) <= 30) {
        boundary = true;
        notes.push('절입 시각과 가까움(' + jname + ', ' + fmtFixed(Math.abs(deltaMin), 0) + '분 차이) — 월주가 달라질 수 있음.');
        notesEn.push('Close to the ' + (JIE_EN[jname] || jname) + ' crossing (' + fmtFixed(Math.abs(deltaMin), 0) + ' min) — the month pillar may differ.');
      }
    }

    return {
      pillars: { year: yp.gz, month: mGz, day: dGz, hour: hGz },
      saju_year: sajuYear,
      month_term: { name: jie.name, month: jie.month, name_en: JIE_EN[jie.name] || jie.name, month_en: JIE_MONTH_EN[jie.month] || jie.month, at: fmtDateTime(jie.t, true) },
      time_included: timeIncluded,
      boundary: boundary,
      notes: notes,
      notes_en: notesEn
    };
  }

  function inverseGenerates(e) {
    for (var k in GENERATES) { if (GENERATES[k] === e) return k; }
    return e;
  }

  function elementDistribution(pillars) {
    var totals = { wood: 0.0, fire: 0.0, earth: 0.0, metal: 0.0, water: 0.0 };
    var keys = ['year', 'month', 'day', 'hour'];
    for (var ki = 0; ki < keys.length; ki++) {
      var gz = pillars[keys[ki]];
      if (!gz) continue;
      totals[GAN_ELEMENT[gz[0]]] += 1.0;
      var hid = HIDDEN[gz[1]];
      for (var hi = 0; hi < hid.length; hi++) { totals[GAN_ELEMENT[hid[hi][0]]] += hid[hi][1]; }
    }
    var total = 0.0;
    for (var i = 0; i < ELEMENTS.length; i++) total += totals[ELEMENTS[i]];
    if (!total) total = 1.0;
    var ratios = {};
    for (var j = 0; j < ELEMENTS.length; j++) ratios[ELEMENTS[j]] = totals[ELEMENTS[j]] / total;

    var zero = ELEMENTS.filter(function (e) { return totals[e] === 0.0; });
    var deficient;
    if (zero.length) {
      deficient = zero.slice();
    } else {
      var mn = Math.min.apply(null, ELEMENTS.map(function (e) { return totals[e]; }));
      deficient = ELEMENTS.filter(function (e) { return Math.abs(totals[e] - mn) < 1e-9; });
    }
    var excess = ELEMENTS.filter(function (e) { return ratios[e] >= 0.30; });

    var monthBranch = pillars.month[1];
    var monthEl = JI_ELEMENT[monthBranch];
    var dayEl = GAN_ELEMENT[pillars.day[0]];

    var ordered = [];
    var candidates = [inverseGenerates(monthEl), inverseGenerates(dayEl)];
    var monthIdx = JI.indexOf(monthBranch);
    if (monthIdx === 5 || monthIdx === 6 || monthIdx === 7) candidates.push('water');
    else if (monthIdx === 10 || monthIdx === 11 || monthIdx === 0) candidates.push('fire');
    for (var ci = 0; ci < candidates.length; ci++) {
      var c = candidates[ci];
      if (deficient.indexOf(c) >= 0 && ordered.indexOf(c) < 0) ordered.push(c);
    }
    for (var di = 0; di < deficient.length; di++) { if (ordered.indexOf(deficient[di]) < 0) ordered.push(deficient[di]); }

    var strengthRatio = ratios[dayEl] + ratios[inverseGenerates(dayEl)];
    var strengthNote = strengthRatio >= 0.40 ?
      '신강 쪽(같은 오행 + 생하는 오행 비율이 40% 이상) — 참고 지표이며 용신을 확정하지 않음' :
      '신약 쪽(같은 오행 + 생하는 오행 비율이 40% 미만) — 참고 지표이며 용신을 확정하지 않음';
    var strengthNoteEn = strengthRatio >= 0.40 ?
      'Day-master leaning strong (same element + its producer ≥ 40%) — a reference indicator only; no yongsin is determined' :
      'Day-master leaning weak (same element + its producer < 40%) — a reference indicator only; no yongsin is determined';

    var elementsOut = {}, ratiosOut = {};
    for (var e2 = 0; e2 < ELEMENTS.length; e2++) {
      elementsOut[ELEMENTS[e2]] = pyRound(totals[ELEMENTS[e2]], 2);
      ratiosOut[ELEMENTS[e2]] = pyRound(ratios[ELEMENTS[e2]], 3);
    }
    return {
      elements: elementsOut,
      ratios: ratiosOut,
      deficient: deficient,
      deficient_ordered: ordered,
      primary_deficient: ordered.length ? ordered[0] : null,
      excess: excess,
      month_branch_element: monthEl,
      day_master_element: dayEl,
      strength_note: strengthNote,
      strength_note_en: strengthNoteEn,
      method: 'simple-v1 (천간 1.0 · 지장간 본기 0.8 / 중기 0.2 / 여기 0.1)',
      method_en: 'simple-v1 (heavenly stem 1.0; hidden stems main 0.8 / middle 0.2 / residual 0.1)'
    };
  }

  function analyze(birth, birthTime) {
    var p = calculatePillars(birth, birthTime);
    var d = elementDistribution(p.pillars);
    var out = {
      pillars: p.pillars,
      pillar_count: p.time_included ? 4 : 3,
      saju_year: p.saju_year,
      month_term: p.month_term,
      time_included: p.time_included,
      boundary: p.boundary,
      notes: p.notes,
      notes_en: p.notes_en,
      elements: d.elements,
      ratios: d.ratios,
      deficient: d.deficient,
      deficient_ordered: d.deficient_ordered,
      primary_deficient: d.primary_deficient,
      excess: d.excess,
      month_branch_element: d.month_branch_element,
      day_master_element: d.day_master_element,
      strength_note: d.strength_note,
      strength_note_en: d.strength_note_en,
      method: d.method, method_en: d.method_en
    };
    out.note = '간이 계산이며 유파에 따라 다를 수 있음. 용신을 확정하지 않음.' + (p.time_included ? '' : ' 시주 제외.');
    out.note_en = 'Simplified calculation; schools may differ. No yongsin (useful god) is determined.' + (p.time_included ? '' : ' Hour pillar excluded.');
    return out;
  }

  function parseBirth(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text == null ? '' : text).trim());
    if (!m) throw codedError('BAD_BIRTH', 'birth must be YYYY-MM-DD (Gregorian, 양력)');
    var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) throw codedError('BAD_BIRTH', 'invalid date');
    if (y < 1900 || y > 2100) throw codedError('BAD_BIRTH', 'year out of range');
    return { y: y, m: mo, d: d };
  }

  var saju = {
    jdn: jdn, ganzhi: ganzhi, termCrossing: termCrossing, calculatePillars: calculatePillars,
    elementDistribution: elementDistribution, analyze: analyze, parseBirth: parseBirth,
    JIE_EN: JIE_EN, JIE_MONTH_EN: JIE_MONTH_EN
  };

  /* ------------------------------------------------------------------ suri */

  var GRID_INFO = [['won', '원격', '초년'], ['hyeong', '형격', '청년·중년'], ['i', '이격', '중년·장년'], ['jeong', '정격', '말년·총운']];
  var CLASS_POINTS = { '길': 1.0, '반길': 0.5, '평': 0.25, '반흉': 0.0, '흉': 0.0 };

  function reduce81(n) { while (n > 81) n -= 80; return n; }
  function fourGrids(surnameStrokes, givenStrokes) {
    if (givenStrokes.length !== 2) throw new Error('원형이정 4격은 성 1자 + 이름 2자만 계산합니다 (외자·복성은 해당 없음)');
    var s = surnameStrokes, n1 = givenStrokes[0], n2 = givenStrokes[1];
    return { won: reduce81(n1 + n2), hyeong: reduce81(s + n1), i: reduce81(s + n2), jeong: reduce81(s + n1 + n2) };
  }
  function gradeOf(number, table) {
    var g = table[String(number)];
    if (!g) return { name: '', grade: '평', 'class': '평' };
    return g;
  }
  function evaluate(surnameStrokes, givenStrokes, table, basis) {
    if (basis === undefined) basis = 'won';
    var nums = fourGrids(surnameStrokes, givenStrokes);
    var grids = {};
    var points = 0.0;
    var disputedNums = [];
    for (var i = 0; i < GRID_INFO.length; i++) {
      var key = GRID_INFO[i][0], ko = GRID_INFO[i][1], stage = GRID_INFO[i][2];
      var n = nums[key];
      var g = gradeOf(n, table);
      var pts = CLASS_POINTS.hasOwnProperty(g['class']) ? CLASS_POINTS[g['class']] : 0.25;
      points += pts;
      if (g.disputed && disputedNums.indexOf(n) < 0) disputedNums.push(n);
      grids[key] = {
        label: ko, stage: stage, number: n,
        name: g.name || '', grade: g.grade || '평', 'class': g['class'] || '평', point: pts,
        disputed: !!g.disputed
      };
    }
    disputedNums.sort(function (a, b) { return a - b; });
    return { basis: basis, grids: grids, fraction: points / 4.0, points: points, disputed_numbers: disputedNums };
  }
  function strokesFromHanja(hanjaChars, hanjaTable, basis) {
    if (basis === undefined) basis = 'won';
    var key = basis === 'won' ? 'won' : 'fil';
    var out = [];
    for (var i = 0; i < hanjaChars.length; i++) {
      var info = hanjaTable[hanjaChars[i]];
      if (!info || !info.strokes) return null;
      out.push(info.strokes[key]);
    }
    return out;
  }

  var suri = { GRID_INFO: GRID_INFO, CLASS_POINTS: CLASS_POINTS, reduce81: reduce81, fourGrids: fourGrids, gradeOf: gradeOf, evaluate: evaluate, strokesFromHanja: strokesFromHanja };

  /* ------------------------------------------------------------------ phonetics */

  function phonNormalize(word) { return String(word == null ? '' : word).toLowerCase().replace(/[^a-z]/g, ''); }
  function isVowelChar(ch, nextCh, atStart) {
    if (ch === 'a' || ch === 'e' || ch === 'i' || ch === 'o' || ch === 'u') return true;
    if (ch === 'y') {
      if (atStart) return !(nextCh === 'a' || nextCh === 'e' || nextCh === 'i' || nextCh === 'o' || nextCh === 'u') && nextCh !== '';
      return !(nextCh === 'a' || nextCh === 'e' || nextCh === 'i' || nextCh === 'o' || nextCh === 'u');
    }
    return false;
  }
  function clusterOnsets(cluster, following, rs) {
    var cl = cluster;
    if (!cl) return ['ㅇ'];
    var digraphs = rs.digraphs, single = rs.single;
    var softC = rs.soft_c || 'eiy';
    var lens = [3, 2];
    for (var li = 0; li < lens.length; li++) {
      var length = lens[li];
      if (cl.length >= length && Object.prototype.hasOwnProperty.call(digraphs, cl.slice(0, length))) {
        return digraphs[cl.slice(0, length)].slice();
      }
    }
    var ch = cl.charAt(0);
    if (ch === 'c') {
      if (following && softC.indexOf(following.charAt(0)) >= 0) return ['ㅅ'];
      return single.c.slice();
    }
    if (ch === 'g' && following && softC.indexOf(following.charAt(0)) >= 0) return ['ㅈ'];
    if (cl.length >= 2 && cl.charAt(0) === cl.charAt(1)) {
      return (single[ch] || ['ㅇ']).slice();
    }
    if (Object.prototype.hasOwnProperty.call(single, ch)) return single[ch].slice();
    return ['ㅇ'];
  }
  function tokenize(word, ruleset) {
    var rs = ruleset || getKB().phonetics;
    var clean = phonNormalize(word);
    if (!clean) return [];
    var n = clean.length;
    var nuclei = [];
    var i = 0;
    while (i < n) {
      var ch = clean.charAt(i);
      var nxt = i + 1 < n ? clean.charAt(i + 1) : '';
      if (isVowelChar(ch, nxt, i === 0)) {
        var j = i + 1;
        while (j < n && 'aeiou'.indexOf(clean.charAt(j)) >= 0) j++;
        if (j < n && clean.charAt(j) === 'y' && (j + 1 >= n || 'aeiou'.indexOf(clean.charAt(j + 1)) < 0)) j++;
        nuclei.push([i, j]);
        i = j;
      } else {
        i++;
      }
    }
    if (!nuclei.length) return [];

    var silentLast = false;
    if (nuclei.length >= 2) {
      var last = nuclei[nuclei.length - 1];
      if (last[1] === n && clean.slice(last[0], last[1]) === 'e' && last[0] > 0 && 'aeiou'.indexOf(clean.charAt(last[0] - 1)) < 0) {
        silentLast = true;
      }
    }

    var tokens = [];
    var prevEnd = 0;
    for (var idx = 0; idx < nuclei.length; idx++) {
      var s = nuclei[idx][0], e = nuclei[idx][1];
      var cluster = clean.slice(prevEnd, s);
      var isSilent = silentLast && idx === nuclei.length - 1;
      var following = clean.slice(s, s + 1);
      if (isSilent) {
        if (tokens.length) tokens[tokens.length - 1].coda = cluster;
        prevEnd = e;
        continue;
      }
      var chosung = clusterOnsets(cluster, following, rs);
      tokens.push({ text: clean.slice(prevEnd, e), onset_letter: cluster, chosung: chosung, nucleus: clean.slice(s, e) });
      prevEnd = e;
    }
    var tail = clean.slice(prevEnd);
    if (tokens.length && tail) {
      var lastTok = tokens[tokens.length - 1];
      lastTok.coda = (lastTok.coda || '') + tail;
    }
    return tokens;
  }
  function lev(a, b) {
    if (a === b) return 0;
    if (!a) return b.length;
    if (!b) return a.length;
    var prev = [];
    for (var j = 0; j <= b.length; j++) prev.push(j);
    for (var i = 1; i <= a.length; i++) {
      var cur = [i];
      for (var j2 = 1; j2 <= b.length; j2++) {
        var cost = a.charAt(i - 1) === b.charAt(j2 - 1) ? 0 : 1;
        cur.push(Math.min(prev[j2] + 1, cur[j2 - 1] + 1, prev[j2 - 1] + cost));
      }
      prev = cur;
    }
    return prev[b.length];
  }
  function similarity(a, b) {
    var na = phonNormalize(a), nb = phonNormalize(b);
    if (!na || !nb) return 0.0;
    return Math.max(0.0, 1.0 - lev(na, nb) / Math.max(na.length, nb.length));
  }
  function scorePhonetic(word, nameChosung, nameRomanized, hintNames, hangulName) {
    var clean = phonNormalize(word);
    var tokens = tokenize(word);
    var first = 0.0, flow = 0.0, sim = 0.0;
    var matched = [];
    if (tokens.length) {
      if (nameChosung.length && tokens[0].chosung.indexOf(nameChosung[0]) >= 0) {
        first = 15.0;
        matched.push({ token: tokens[0].text, chosung: tokens[0].chosung, syllable: 1 });
      }
      if (nameChosung.length >= 2) {
        for (var ti = 1; ti < tokens.length; ti++) {
          if (tokens[ti].chosung.indexOf(nameChosung[1]) >= 0) {
            flow = ti === 1 ? 5.0 : 2.5;
            matched.push({ token: tokens[ti].text, chosung: tokens[ti].chosung, syllable: 2 });
            break;
          }
        }
      }
      sim = similarity(clean, nameRomanized);
    }
    var raw = first + flow + 10.0 * sim;
    var hintApplied = false;
    if (hintNames && hintNames.length && hangulName && hintNames.indexOf(hangulName) >= 0) {
      if (raw < 26.0) raw = 26.0;
      hintApplied = true;
    }
    raw = Math.max(0.0, Math.min(30.0, raw));
    return {
      score: pyRound(raw, 1), first: first, flow: flow, similarity: pyRound(sim, 3), hint: hintApplied,
      tokens: tokens, matched: matched
    };
  }

  var phonetics = { normalize: phonNormalize, tokenize: tokenize, lev: lev, similarity: similarity, scorePhonetic: scorePhonetic };

  /* ------------------------------------------------------------------ knowledge */

  var KB = null;

  function buildKnowledge(raw) {
    var hanja = raw.hanja, curated = raw.curated, native = raw.native, surnames = raw.surnames;
    var sylHanja = new Map();
    var charReadings = {};
    var keys = Object.keys(hanja);
    for (var i = 0; i < keys.length; i++) {
      var ch = keys[i];
      var info = hanja[ch];
      var readings = info.reading || [];
      charReadings[ch] = readings;
      for (var ri = 0; ri < readings.length; ri++) {
        var allowed = allowedSyllables(readings[ri]);
        for (var ai = 0; ai < allowed.length; ai++) {
          var syl = allowed[ai];
          if (!sylHanja.has(syl)) sylHanja.set(syl, []);
          var lst = sylHanja.get(syl);
          if (lst.indexOf(ch) < 0) lst.push(ch);
        }
      }
    }
    var sylGender = new Map();
    var allNames = curated.concat(native);
    for (var ni = 0; ni < allNames.length; ni++) {
      var nm = allNames[ni];
      // 글로벌 분위기 전용 이름은 음절 성별 편향에서 뺀다 — 다른 분위기의 동적 결과를 그대로 둔다.
      if (nm.vibes && nm.vibes.indexOf('global') >= 0) continue;
      for (var ci = 0; ci < nm.hangul.length; ci++) {
        var s = nm.hangul.charAt(ci);
        if (!sylGender.has(s)) sylGender.set(s, new Set());
        sylGender.get(s).add(nm.gender);
      }
    }
    var surnameByHangul = {};
    var surnameEcho = {};
    for (var si = 0; si < surnames.length; si++) {
      var sn = surnames[si];
      surnameByHangul[sn.hangul] = sn;
      var variants = (sn.roman_echo || []).concat(sn.roman_cognate || [], [sn.romanized.common, sn.romanized.revised]);
      for (var vi = 0; vi < variants.length; vi++) {
        var k = String(variants[vi]).toLowerCase();
        if (!Object.prototype.hasOwnProperty.call(surnameEcho, k)) surnameEcho[k] = sn.hangul;
      }
    }
    return {
      hanja: hanja, curated: curated, native: native, surnames: surnames,
      surname_by_hangul: surnameByHangul, surname_echo: surnameEcho,
      stroke81: raw.stroke81, stroke81_meta: raw.stroke81_meta || null, echo_hints: raw.echo_hints, blocklist: raw.blocklist, phonetics: raw.phonetics,
      syl_hanja: sylHanja, char_readings: charReadings, syl_gender: sylGender
    };
  }

  function setData(raw) { KB = buildKnowledge(raw); return KB; }
  function getKB() {
    if (KB) return KB;
    var raw = root.KNAME_RAW_DATA;
    if (!raw) throw new Error('k-name-studio data not loaded (assets/data.js must be included first)');
    KB = buildKnowledge(raw);
    return KB;
  }

  /* ------------------------------------------------------------------ engine */

  var VIBES = {
    kdrama: { title_ko: '드라마 주인공', title_en: 'K-drama lead', desc_ko: '또렷한 인상과 세련된 현대 감성', desc_en: 'A distinct impression with a refined, modern feel', tags: ['modern', 'classic'] },
    kpop: { title_ko: 'K-pop 스타', title_en: 'K-pop star', desc_ko: '선명하고 자신감 있는 현대적 감성', desc_en: 'A vivid, confident, modern feel', tags: ['modern'] },
    royal: { title_ko: '전통·학자', title_en: 'Royal scholar', desc_ko: '고전적이고 단정한 인상', desc_en: 'A classical, composed impression', tags: ['classic'] },
    native: { title_ko: '순우리말', title_en: 'Pure Korean', desc_ko: '자연에서 온 순우리말 감성', desc_en: 'A pure Korean feel drawn from nature', tags: ['natural'] },
    global: { title_ko: '글로벌', title_en: 'Global', desc_ko: '외국 이름처럼 들리는 감각적인 한국 이름', desc_en: 'Korean names that sound like international names', tags: [] }
  };
  // data.js native entries carry meaning_ko only; English glosses live here so
  // data.js stays a generated file. Unknown native names fall back to null.
  var NATIVE_MEANING_EN = {
    '새봄': 'new spring', '하늘': 'sky', '바다': 'sea', '가람': 'river',
    '다온': 'all good fortune comes', '라온': 'joyful', '보람': 'worthwhile, rewarding',
    '나래': 'wings', '산들': 'gentle breeze', '슬기': 'wisdom',
    '루다': 'to achieve', '한결': 'consistent, unchanging', '별': 'star',
    '봄': 'spring', '여름': 'summer'
  };
  var HANGRYEOL_NATIVE_FALLBACK_KO = '순우리말 이름 중 돌림자 위치에 맞는 이름이 없어 한자 이름으로 조합했습니다';
  var HANGRYEOL_NATIVE_FALLBACK_EN = 'No pure Korean name matched the hangryeol position — composed with Hanja names instead';
  var WEIGHTS = {
    global: { phonetic: 30, saju: 20, sound: 15, suri: 10, meaning: 15, fluency: 10 },
    ko: { phonetic: 0, saju: 25, sound: 20, suri: 15, meaning: 25, fluency: 15 }
  };
  var HINT_TOTAL_BONUS = 6.0;
  var COMPONENT_EN = { phonetic: 'phonetic echo', saju: 'birth-element balance', sound: 'sound-element harmony', suri: '4-grid numerology', meaning: 'meaning & tone', fluency: 'pronunciation ease' };
  var COMPONENT_KO = { phonetic: '음차', saju: '사주 보완', sound: '음령오행', suri: '수리', meaning: '뜻·톤', fluency: '발음' };
  var GRADE_EN = { '대길': 'excellent', '길': 'good', '반길': 'fair-good', '평': 'fair', '반흉': 'caution', '흉': 'caution' };
  var GRID_LABEL_EN = { won: 'Won', hyeong: 'Hyeong', i: 'I', jeong: 'Jeong' };

  var DISCLAIMER_KO = '이 스킬은 한국어 이름과 전통 성명학 요소를 문화적으로 안내하는 참고 도구입니다. 작명·개명·운세 판단의 전문 조언이 아닙니다. 수리·오행 해석은 유파에 따라 다릅니다.';
  var DISCLAIMER_EN = 'This skill is a cultural reference for Korean names and traditional naming elements. It is not professional naming, legal, or fortune-telling advice; numerology and five-element readings differ between schools.';

  function rulesMeta() {
    return {
      version: 'simple-v1',
      saju: 'simple-v1 (천간 1.0 · 지장간 본기 0.8 / 중기 0.2 / 여기 0.1)',
      suri_disputed_numbers: [51, 71, 77],
      scoring: '100-point scale normalized over applicable components only; deterministic (tie-break jitter removed)'
    };
  }

  function makeContext(o) {
    o = o || {};
    return {
      mode: o.mode || 'ko', surname: null, surname_input: o.surname_input || null, surname_meaning: o.surname_meaning || null,
      given_word: o.given_word || null, birth: o.birth || null, birth_time: o.birth_time || null, saju: o.saju || null,
      gender: o.gender || null, vibe: o.vibe || null, script: o.script || 'any', dialect: o.dialect || 'mainstream',
      pronunciation: o.pronunciation || 'link', strokes_basis: o.strokes_basis || 'won', audience: o.audience || null,
      roman_style: o.roman_style || 'common', avoid: o.avoid || new Set(), seed: 0, lang: o.lang === 'en' ? 'en' : 'ko',
      hangryeol: o.hangryeol || null, hangryeol_hanja: o.hangryeol_hanja || null,
      hangryeol_pos: o.hangryeol_pos || 'first', hangryeol_input: o.hangryeol_input || null,
      hangryeol_native_fallback: !!o.hangryeol_native_fallback,
      korean_surname: o.korean_surname || null, korean_surname_input: o.korean_surname_input || null
    };
  }

  function blockedWord(text, kb) {
    var bl = kb.blocklist;
    var words = bl.words || [], brands = bl.brands || [];
    for (var i = 0; i < words.length; i++) { if (text.indexOf(words[i]) >= 0) return true; }
    for (var j = 0; j < brands.length; j++) { if (text.indexOf(brands[j]) >= 0) return true; }
    return false;
  }
  function blockedFull(full, kb) {
    var fulls = kb.blocklist.full_names || [];
    return fulls.indexOf(full) >= 0 || blockedWord(full, kb);
  }
  function surnameStrokes(surname, hanjaTable, basis) {
    if (!surname) return null;
    var st = surname.strokes;
    if (st && st[basis] !== undefined && st[basis] !== null) return st[basis];
    var hj = surname.hanja;
    if (hj && hanjaTable[hj]) return hanjaTable[hj].strokes[basis];
    return null;
  }

  /* ------------------------------------------------------------------ hangryeol */

  function hangryeolError(message) { return codedError('BAD_HANGRYEOL', message); }

  function allowedReadingsOf(info) {
    var out = [];
    var readings = (info && info.reading) || [];
    for (var i = 0; i < readings.length; i++) {
      var allowed = allowedSyllables(readings[i]);
      for (var j = 0; j < allowed.length; j++) {
        if (out.indexOf(allowed[j]) < 0) out.push(allowed[j]);
      }
    }
    return out;
  }

  // Read-only lookup helpers for the UI pickers. They never touch scoring or
  // ranking; they expose the same syl_hanja / hanja tables the engine uses.
  // getHanjaBySyllable('재') -> [{ char, hun, reading, meaning_en, strokes, element, tags }, ...]
  function getHanjaBySyllable(syllable) {
    var kb = getKB();
    var syl = Array.from(String(syllable == null ? '' : syllable).trim())[0] || '';
    if (!syl || !isSyllable(syl)) return [];
    var chars = kb.syl_hanja.get(syl) || [];
    return chars.map(function (ch) {
      var h = kb.hanja[ch] || {};
      var st = h.strokes || {};
      return {
        char: ch,
        hun: h.hun || '',
        reading: (h.reading || []).slice(),
        meaning_en: h.meaning_en || '',
        strokes: { fil: st.fil, won: st.won },
        element: h.element || null,
        tags: (h.tags || []).slice()
      };
    });
  }

  // getReadsByHanja('樂') -> ['락', '낙', '악', '요'] (allowed syllables, 두음 포함).
  function getReadsByHanja(hanja) {
    var kb = getKB();
    var ch = Array.from(String(hanja == null ? '' : hanja).trim())[0] || '';
    var info = kb.hanja[ch];
    if (!info) return [];
    return allowedReadingsOf(info);
  }

  // getSurnames() -> the 26-surname table in rank order, read-only copy for the
  // global-mode Korean surname dropdown. Never touches scoring or ranking.
  // [{ hangul, hanja, hanja_alt, hanja_candidates, ambiguous, romanized: {common, revised},
  //    meaning_en, meaning_ko, element, strokes, rank }, ...]
  function getSurnames() {
    var kb = getKB();
    var sorted = kb.surnames.slice().sort(function (a, b) { return a.rank - b.rank; });
    return sorted.map(function (sn) {
      var cands = [sn.hanja].concat(sn.hanja_alt || []);
      return {
        hangul: sn.hangul,
        hanja: sn.hanja,
        hanja_alt: (sn.hanja_alt || []).slice(),
        hanja_candidates: cands,
        ambiguous: cands.length > 1,
        romanized: { common: sn.romanized.common, revised: sn.romanized.revised },
        meaning_en: (sn.meaning_en || []).slice(),
        meaning_ko: sn.meaning_ko || '',
        element: sn.element || null,
        strokes: sn.strokes ? { fil: sn.strokes.fil, won: sn.strokes.won } : null,
        rank: sn.rank
      };
    });
  }

  // parseHangryeol(text, kb) -> { input, syllable, hanja } | null (empty input).
  // Accepted: 재 / 在 / 재(在) / 在(재), spaces anywhere. `input` is normalized
  // to 음(한자) when a Hanja is known, otherwise the bare syllable.
  function parseHangryeol(text, kb) {
    if (text == null) return null;
    var stripped = String(text).replace(/\s+/g, '').replace(/（/g, '(').replace(/）/g, ')');
    if (!stripped) return null;
    kb = kb || getKB();
    var chars = Array.from(stripped);

    function formatError() {
      return hangryeolError("돌림자는 한 글자로 입력해 주세요. 예: 재, 在, 재(在), 在(재) (hangryeol must be one syllable, e.g. 재(在))");
    }
    function notInPool(ch) {
      return hangryeolError("돌림자 한자 '" + ch + "'은(는) 인명용 한자 풀에 없어 쓸 수 없습니다. 예: 재(在)처럼 풀에 있는 한자로 입력해 주세요 (Hanja '" + ch + "' is not in the naming Hanja pool)");
    }
    function finish(syllable, hanja) {
      return {
        input: hanja ? syllable + '(' + hanja + ')' : syllable,
        syllable: syllable,
        hanja: hanja || null
      };
    }
    function checkPair(syllable, hanja) {
      var info = kb.hanja[hanja];
      if (!info) throw notInPool(hanja);
      var allowed = allowedReadingsOf(info);
      if (allowed.indexOf(syllable) < 0) {
        throw hangryeolError("돌림자 '" + syllable + '(' + hanja + ")'의 음과 한자가 맞지 않습니다. '" + hanja + "'은(는) '" +
          allowed.join('/') + "'(으)로 읽습니다. 예: " + allowed[0] + '(' + hanja + ') (syllable and Hanja do not match)');
      }
      return finish(syllable, hanja);
    }

    if (chars.length === 1) {
      var only = chars[0];
      if (isSyllable(only)) return finish(only, null);
      var info1 = kb.hanja[only];
      if (!info1) throw notInPool(only);
      var allowed1 = allowedReadingsOf(info1);
      if (allowed1.length !== 1) {
        throw hangryeolError("돌림자 한자 '" + only + "'은(는) 음이 여러 개(" + allowed1.join('/') + ')입니다. ' +
          allowed1[0] + '(' + only + ')처럼 음(한자) 형식으로 입력해 주세요 (Hanja has multiple readings; write e.g. ' +
          allowed1[0] + '(' + only + '))');
      }
      return finish(allowed1[0], only);
    }

    if (chars.length === 4 && chars[1] === '(' && chars[3] === ')') {
      var a = chars[0], b = chars[2];
      if (isSyllable(a) && !isSyllable(b)) return checkPair(a, b);
      if (!isSyllable(a) && isSyllable(b)) return checkPair(b, a);
      throw formatError();
    }

    // Two or more bare Hangul syllables (재승) and every other shape.
    throw formatError();
  }

  function hangryeolPositions(ctx) {
    if (ctx.hangryeol_pos === 'second') return [1];
    if (ctx.hangryeol_pos === 'any') return [0, 1];
    return [0];
  }

  // Actual matched position ('first'|'second') for a length-2 candidate, or null.
  // Native names match on syllable only; curated/dynamic must also match a
  // specified hangryeol Hanja at that position.
  function hangryeolMatchPosition(cand, ctx) {
    if (!ctx.hangryeol || !cand.given || cand.given.length !== 2) return null;
    var positions = hangryeolPositions(ctx);
    for (var i = 0; i < positions.length; i++) {
      var p = positions[i];
      if (cand.given.charAt(p) !== ctx.hangryeol) continue;
      if (!cand.is_native && ctx.hangryeol_hanja && cand.hanja[p] !== ctx.hangryeol_hanja) continue;
      return p === 0 ? 'first' : 'second';
    }
    return null;
  }

  function curatedCandidates(kb) {
    var out = [];
    var i;
    for (i = 0; i < kb.curated.length; i++) {
      var nm = kb.curated[i];
      out.push({ given: nm.hangul, hanja: nm.hanja.slice(), is_native: false, gender: nm.gender, vibes: nm.vibes.slice(), source: 'curated', romanized: nm.romanized, hangul_only: !nm.hanja.length });
    }
    for (i = 0; i < kb.native.length; i++) {
      var nt = kb.native[i];
      out.push({ given: nt.hangul, hanja: [], is_native: true, gender: nt.gender, vibes: nt.vibes.slice(), source: 'native', romanized: nt.romanized, hint_char: nt.hint_char, meaning_ko: nt.meaning_ko, meaning_en: nt.meaning_en || NATIVE_MEANING_EN[nt.hangul] || null });
    }
    return out;
  }

  function syllableGender(kb, a, b) {
    var ga = kb.syl_gender.get(a), gb = kb.syl_gender.get(b);
    if (ga && gb && ga.size && gb.size) {
      var inter = [];
      ga.forEach(function (g) { if (gb.has(g) && g !== 'unisex') inter.push(g); });
      if (inter.length === 1 && inter[0] === 'male') return 'male';
      if (inter.length === 1 && inter[0] === 'female') return 'female';
    }
    return 'unisex';
  }
  function hanjaTags(kb, chars) {
    var tags = new Set();
    for (var i = 0; i < chars.length; i++) {
      var info = kb.hanja[chars[i]];
      if (info && info.tags) for (var j = 0; j < info.tags.length; j++) tags.add(info.tags[j]);
    }
    var out = Array.from(tags);
    out.sort();
    return out;
  }
  function vibesFromTags(tags) {
    var v = [];
    if (tags.indexOf('natural') >= 0) v.push('native');
    if (tags.indexOf('classic') >= 0) v.push('royal');
    if (tags.indexOf('modern') >= 0 || !v.length) { v.push('kdrama'); v.push('kpop'); }
    return v;
  }

  function hanjaPref(kb, ch, ctx) {
    var info = kb.hanja[ch];
    if (!info) return 0.0;
    var p = 0.0;
    if (ctx.saju) {
      var defi = ctx.saju.deficient_ordered;
      var exc = ctx.saju.excess;
      if (info.element) {
        if (defi.length && info.element === defi[0]) p += 1.0;
        else if (defi.indexOf(info.element) >= 0) p += 0.6;
        else if (exc.indexOf(info.element) >= 0) p -= 1.0;
      }
    }
    if (ctx.vibe && VIBES[ctx.vibe]) {
      var tags = info.tags || [];
      var vt = VIBES[ctx.vibe].tags;
      for (var i = 0; i < vt.length; i++) { if (tags.indexOf(vt[i]) >= 0) { p += 0.5; break; } }
    }
    return p;
  }

  function dynamicCandidates(kb, ctx, limitPairs, hanjaVariants) {
    if (limitPairs === undefined) limitPairs = 80;
    if (hanjaVariants === undefined) hanjaVariants = 2;
    if (ctx.script === 'native') return [];
    var hanjaTbl = kb.hanja, sylHanja = kb.syl_hanja, sg = kb.syl_gender;

    function genderOk(syl) {
      if (ctx.gender !== 'male' && ctx.gender !== 'female') return true;
      var gs = sg.get(syl);
      if (!gs || !gs.size) return true;
      return gs.has(ctx.gender) || gs.has('unisex');
    }

    var curatedSyllables = new Set();
    for (var ci = 0; ci < kb.curated.length; ci++) {
      var hg = kb.curated[ci].hangul;
      // 글로벌 분위기 전용 이름의 음절은 동적 조합에 넣지 않는다.
      if (kb.curated[ci].vibes && kb.curated[ci].vibes.indexOf('global') >= 0) continue;
      for (var cj = 0; cj < hg.length; cj++) curatedSyllables.add(hg.charAt(cj));
    }
    var syllables = [];
    sylHanja.forEach(function (chars, s) {
      if (s.length === 1 && isSyllable(s) && curatedSyllables.has(s) && genderOk(s) && !ctx.avoid.has(s)) syllables.push(s);
    });

    function pot(syl) {
      if (!ctx.saju) return 0.0;
      var defi = ctx.saju.deficient_ordered;
      var primary = defi.length ? defi[0] : null;
      var exc = ctx.saju.excess;
      var els = new Set();
      var chars = sylHanja.get(syl);
      for (var i = 0; i < chars.length; i++) {
        var e = hanjaTbl[chars[i]].element;
        if (e) els.add(e);
      }
      els.add(soundElement(chosungOf(syl), ctx.dialect));
      var anyExc = false, anyDefi = false;
      els.forEach(function (e2) { if (exc.indexOf(e2) >= 0) anyExc = true; if (defi.indexOf(e2) >= 0) anyDefi = true; });
      if (anyExc && !anyDefi) return -0.6;
      if (primary !== null && els.has(primary)) return 1.0;
      if (anyDefi) return 0.6;
      return 0.0;
    }

    var vibeTags = ctx.vibe && VIBES[ctx.vibe] ? VIBES[ctx.vibe].tags : [];
    var sylTags = new Map(), sylChoEl = new Map(), sylPot = new Map();
    for (var si = 0; si < syllables.length; si++) {
      var syl = syllables[si];
      sylTags.set(syl, new Set(hanjaTags(kb, sylHanja.get(syl))));
      sylChoEl.set(syl, soundElement(chosungOf(syl), ctx.dialect));
      sylPot.set(syl, pot(syl));
    }
    var snEl = ctx.surname ? ctx.surname.element : null;
    var snSyl = ctx.surname ? ctx.surname.hangul : null;

    var scoredPairs = [];
    for (var ai = 0; ai < syllables.length; ai++) {
      var a = syllables[ai];
      if (snSyl && a === snSyl) continue;
      var ea = sylChoEl.get(a);
      for (var bi = 0; bi < syllables.length; bi++) {
        var b = syllables[bi];
        if (a === b || b === snSyl) continue;
        var giv = a + b;
        if (blockedWord(giv, kb)) continue;
        var eb = sylChoEl.get(b);
        var rawPairs = [pairScore(ea, eb)];
        if (snEl) rawPairs.push(pairScore(snEl, ea));
        var avg = 0.0;
        for (var pi = 0; pi < rawPairs.length; pi++) avg += rawPairs[pi];
        avg = avg / rawPairs.length;
        var soundNorm = Math.max(0.0, Math.min(1.0, (avg + 2) / 4));
        var toneOk = 0.0;
        if (!vibeTags.length) {
          toneOk = 1.0;
        } else {
          var ta = sylTags.get(a), tb = sylTags.get(b);
          for (var vi = 0; vi < vibeTags.length; vi++) { if (ta.has(vibeTags[vi]) || tb.has(vibeTags[vi])) { toneOk = 1.0; break; } }
        }
        var q = 0.45 * soundNorm + 0.35 * ((sylPot.get(a) + sylPot.get(b)) / 2 + 0.6) / 1.6 + 0.20 * toneOk;
        scoredPairs.push([q, giv]);
      }
    }
    scoredPairs.sort(function (x, y) {
      if (y[0] !== x[0]) return y[0] - x[0];
      return x[1] < y[1] ? -1 : (x[1] > y[1] ? 1 : 0);
    });
    var topPairs = scoredPairs.slice(0, limitPairs);

    var out = [];
    for (var tp = 0; tp < topPairs.length; tp++) {
      var giv2 = topPairs[tp][1];
      var a2 = giv2.charAt(0), b2 = giv2.charAt(1);
      var opts = [];
      var syls = [a2, b2];
      for (var oi = 0; oi < 2; oi++) {
        var chars2 = sylHanja.get(syls[oi]).filter(function (c) { return !ctx.avoid.has(c); });
        if (chars2.length > hanjaVariants) {
          var withIdx = chars2.map(function (c, idx) { return [c, idx]; });
          withIdx.sort(function (x, y) {
            var px = hanjaPref(kb, x[0], ctx), py = hanjaPref(kb, y[0], ctx);
            if (py !== px) return py - px;
            return x[1] - y[1];
          });
          chars2 = withIdx.slice(0, hanjaVariants).map(function (x) { return x[0]; });
        }
        opts.push(chars2);
      }
      if (!opts[0].length || !opts[1].length) continue;
      for (var c0 = 0; c0 < opts[0].length; c0++) {
        for (var c1 = 0; c1 < opts[1].length; c1++) {
          var combo = [opts[0][c0], opts[1][c1]];
          var tags = hanjaTags(kb, combo);
          out.push({
            given: giv2, hanja: combo, is_native: false,
            gender: syllableGender(kb, a2, b2), vibes: vibesFromTags(tags), source: 'dynamic',
            romanized: prettyRomanized(giv2)
          });
        }
      }
    }
    return out;
  }

  // Hanja chars sorted by hanjaPref desc; ties keep the pool's original order.
  function hanjaByPref(kb, chars, ctx) {
    return (chars || []).map(function (c, idx) { return [c, idx]; })
      .sort(function (x, y) {
        var px = hanjaPref(kb, x[0], ctx), py = hanjaPref(kb, y[0], ctx);
        if (py !== px) return py - px;
        return x[1] - y[1];
      })
      .map(function (x) { return x[0]; });
  }

  // Saju potential of one syllable, same scale as dynamicCandidates' pot().
  // fixedHanja (a specified hangryeol Hanja) restricts the element set to it.
  function syllablePotential(kb, ctx, syl, fixedHanja) {
    if (!ctx.saju) return 0.0;
    var defi = ctx.saju.deficient_ordered;
    var primary = defi.length ? defi[0] : null;
    var exc = ctx.saju.excess;
    var els = new Set();
    var chars = fixedHanja ? [fixedHanja] : (kb.syl_hanja.get(syl) || []);
    for (var i = 0; i < chars.length; i++) {
      var info = kb.hanja[chars[i]];
      if (info && info.element) els.add(info.element);
    }
    els.add(soundElement(chosungOf(syl), ctx.dialect));
    var anyExc = false, anyDefi = false;
    els.forEach(function (e) { if (exc.indexOf(e) >= 0) anyExc = true; if (defi.indexOf(e) >= 0) anyDefi = true; });
    if (anyExc && !anyDefi) return -0.6;
    if (primary !== null && els.has(primary)) return 1.0;
    if (anyDefi) return 0.6;
    return 0.0;
  }

  // Dynamic composition around a fixed hangryeol syllable. The fixed syllable
  // is unrestricted by the curated syllable set and by gender; the other
  // syllable comes from curated-name syllables with the gender filter, avoid,
  // != hangryeol, != surname syllable and the blocklist applied. Pairs are
  // prescored 0.45 sound-element + 0.35 saju potential + 0.20 vibe (the same
  // formula as dynamicCandidates) and the top 120 pairs get Hanja variants:
  // fixed = specified Hanja only, else every Hanja read as that syllable in
  // table order (avoid excluded); other = hanjaPref top 2; product.
  function hangryeolCandidates(kb, ctx, limitPairs) {
    if (limitPairs === undefined) limitPairs = 120;
    if (!ctx.hangryeol) return [];
    var fixed = ctx.hangryeol;
    var fixedOpts;
    if (ctx.hangryeol_hanja) {
      fixedOpts = [ctx.hangryeol_hanja];
    } else {
      fixedOpts = (kb.syl_hanja.get(fixed) || []).filter(function (c) { return !ctx.avoid.has(c); });
    }
    if (!fixedOpts.length) return [];

    var sg = kb.syl_gender;
    function genderOk(syl) {
      if (ctx.gender !== 'male' && ctx.gender !== 'female') return true;
      var gs = sg.get(syl);
      if (!gs || !gs.size) return true;
      return gs.has(ctx.gender) || gs.has('unisex');
    }

    var curatedSyllables = new Set();
    for (var ci = 0; ci < kb.curated.length; ci++) {
      var hg = kb.curated[ci].hangul;
      if (kb.curated[ci].vibes && kb.curated[ci].vibes.indexOf('global') >= 0) continue;
      for (var cj = 0; cj < hg.length; cj++) curatedSyllables.add(hg.charAt(cj));
    }
    var snSyl = ctx.surname ? ctx.surname.hangul : null;
    var others = [];
    curatedSyllables.forEach(function (s) {
      if (s === fixed || s === snSyl) return;
      if (!genderOk(s) || ctx.avoid.has(s)) return;
      var chars = kb.syl_hanja.get(s);
      if (!chars || !chars.length) return;
      if (!chars.some(function (c) { return !ctx.avoid.has(c); })) return;
      others.push(s);
    });

    var vibeTags = ctx.vibe && VIBES[ctx.vibe] ? VIBES[ctx.vibe].tags : [];
    var fixedTags = new Set(hanjaTags(kb, ctx.hangryeol_hanja ? [ctx.hangryeol_hanja] : (kb.syl_hanja.get(fixed) || [])));
    var fixedPot = syllablePotential(kb, ctx, fixed, ctx.hangryeol_hanja);
    var snEl = ctx.surname ? ctx.surname.element : null;
    var positions = hangryeolPositions(ctx);

    var scoredPairs = [];
    for (var pi2 = 0; pi2 < positions.length; pi2++) {
      var pos = positions[pi2];
      for (var oi = 0; oi < others.length; oi++) {
        var other = others[oi];
        var giv = pos === 0 ? fixed + other : other + fixed;
        if (blockedWord(giv, kb)) continue;
        var ea = soundElement(chosungOf(giv.charAt(0)), ctx.dialect);
        var eb = soundElement(chosungOf(giv.charAt(1)), ctx.dialect);
        var rawPairs = [pairScore(ea, eb)];
        if (snEl) rawPairs.push(pairScore(snEl, ea));
        var avg = 0.0;
        for (var ri = 0; ri < rawPairs.length; ri++) avg += rawPairs[ri];
        avg = avg / rawPairs.length;
        var soundNorm = Math.max(0.0, Math.min(1.0, (avg + 2) / 4));
        var toneOk = 0.0;
        if (!vibeTags.length) {
          toneOk = 1.0;
        } else {
          var otherTags = new Set(hanjaTags(kb, kb.syl_hanja.get(other)));
          for (var vi = 0; vi < vibeTags.length; vi++) {
            if (fixedTags.has(vibeTags[vi]) || otherTags.has(vibeTags[vi])) { toneOk = 1.0; break; }
          }
        }
        var potAvg = (fixedPot + syllablePotential(kb, ctx, other, null)) / 2;
        var q = 0.45 * soundNorm + 0.35 * (potAvg + 0.6) / 1.6 + 0.20 * toneOk;
        scoredPairs.push([q, giv, pos, other]);
      }
    }
    scoredPairs.sort(function (x, y) {
      if (y[0] !== x[0]) return y[0] - x[0];
      return x[1] < y[1] ? -1 : (x[1] > y[1] ? 1 : 0);
    });
    var topPairs = scoredPairs.slice(0, limitPairs);

    var out = [];
    for (var tp = 0; tp < topPairs.length; tp++) {
      var giv2 = topPairs[tp][1], pos2 = topPairs[tp][2], other2 = topPairs[tp][3];
      var otherChars = (kb.syl_hanja.get(other2) || []).filter(function (c) { return !ctx.avoid.has(c); });
      var otherOpts = hanjaByPref(kb, otherChars, ctx).slice(0, 2);
      if (!otherOpts.length) continue;
      var opts = pos2 === 0 ? [fixedOpts, otherOpts] : [otherOpts, fixedOpts];
      for (var c0 = 0; c0 < opts[0].length; c0++) {
        for (var c1 = 0; c1 < opts[1].length; c1++) {
          var combo = [opts[0][c0], opts[1][c1]];
          out.push({
            given: giv2, hanja: combo, is_native: false,
            gender: syllableGender(kb, giv2.charAt(0), giv2.charAt(1)), vibes: vibesFromTags(hanjaTags(kb, combo)),
            source: 'dynamic', romanized: prettyRomanized(giv2),
            hangryeol_position: pos2 === 0 ? 'first' : 'second'
          });
        }
      }
    }
    return out;
  }

  function filterPool(kb, ctx, pool, hanjaAvoid) {
    var out = [];
    var seen = new Set();
    var snSyl = ctx.surname ? ctx.surname.hangul : null;
    for (var j = 0; j < pool.length; j++) {
      var cand = pool[j];
      if (snSyl && cand.given.indexOf(snSyl) >= 0) continue;
      if ((ctx.gender === 'male' || ctx.gender === 'female') && cand.gender !== ctx.gender && cand.gender !== 'unisex') continue;
      var hitAvoid = false;
      for (var ai = 0; ai < cand.given.length; ai++) { if (ctx.avoid.has(cand.given.charAt(ai))) { hitAvoid = true; break; } }
      if (!hitAvoid && hanjaAvoid) {
        for (var hi = 0; hi < cand.hanja.length; hi++) { if (ctx.avoid.has(cand.hanja[hi])) { hitAvoid = true; break; } }
      }
      if (hitAvoid) continue;
      if (blockedWord(cand.given, kb)) continue;
      var key = cand.given + '|' + cand.hanja.join('');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(cand);
    }
    return out;
  }

  // 글로벌 분위기(vibe === 'global')는 전용 큐레이션 이름만 제시한다 — 동적 한자 조합·순우리말은 거르고,
  // 거른 뒤 비면(예: script === 'native') 원래 풀을 둔다.
  function filterByGlobalVibe(pool, ctx) {
    if (ctx.vibe !== 'global') return pool;
    var g = pool.filter(function (c) { return (c.vibes || []).indexOf('global') >= 0; });
    return g.length ? g : pool;
  }

  function buildHangryeolPool(kb, ctx) {
    ctx.hangryeol_native_fallback = false;
    var base = curatedCandidates(kb);
    function matched(source) {
      var out = [];
      for (var i = 0; i < base.length; i++) {
        var c = base[i];
        if (c.source !== source) continue;
        var pos = hangryeolMatchPosition(c, ctx);
        if (!pos) continue;
        c.hangryeol_position = pos;
        out.push(c);
      }
      return out;
    }
    if (ctx.script === 'native') {
      var nativeMatched = filterPool(kb, ctx, matched('native'), true);
      if (nativeMatched.length) return filterByGlobalVibe(nativeMatched, ctx);
      // No pure Korean name fits the hangryeol position: fall back to Hanja
      // composition (curated matches + dynamic) and flag it for the warning.
      ctx.hangryeol_native_fallback = true;
      return filterByGlobalVibe(filterPool(kb, ctx, matched('curated').concat(hangryeolCandidates(kb, ctx)), true), ctx);
    }
    var pool = matched('curated');
    if (ctx.script === 'any') pool = pool.concat(matched('native'));
    pool = pool.concat(hangryeolCandidates(kb, ctx));
    return filterByGlobalVibe(filterPool(kb, ctx, pool, true), ctx);
  }

  function buildPool(kb, ctx) {
    if (ctx.hangryeol) return buildHangryeolPool(kb, ctx);
    ctx.hangryeol_native_fallback = false;
    var pool = [];
    var base = curatedCandidates(kb);
    for (var i = 0; i < base.length; i++) {
      var c = base[i];
      if (c.source === 'native' && ctx.script === 'hanja') continue;
      if (c.source === 'curated' && ctx.script === 'native') continue;
      if (ctx.script === 'hanja' && c.hangul_only) continue;
      pool.push(c);
    }
    if (ctx.script !== 'native') {
      var dyn = dynamicCandidates(kb, ctx);
      for (var d = 0; d < dyn.length; d++) pool.push(dyn[d]);
    }
    return filterByGlobalVibe(filterPool(kb, ctx, pool, false), ctx);
  }

  // Best candidate score per surname over the pool's top 200, with the
  // surname-syllable echo filter applied. Sorted score desc, rank asc.
  function surnameRanking(kb, ctx, pool) {
    var sorted = kb.surnames.slice().sort(function (a, b) { return a.rank - b.rank; });
    var lim = Math.min(pool.length, 200);
    var rows = [];
    for (var i = 0; i < sorted.length; i++) {
      var sn = sorted[i];
      ctx.surname = sn;
      var top = -1.0;
      for (var j = 0; j < lim; j++) {
        var c = pool[j];
        if (c.given.indexOf(sn.hangul) >= 0) continue;
        if (blockedFull(sn.hangul + c.given, kb)) continue;
        var r = scoreCandidate(c, ctx, kb, true);
        if (r.score > top) top = r.score;
      }
      rows.push({ surname: sn, score: top });
    }
    rows.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.surname.rank - b.surname.rank;
    });
    return rows;
  }

  function altString(sn) { return sn.hangul + '(' + sn.hanja + ')'; }
  function altStringEn(sn) { return sn.romanized.common + ' (' + sn.hanja + ')'; }

  // Global surname selection: the chosen surname is always a first-candidate
  // suggestion (suggested: true), never a confirmation. alternatives are the
  // next three surnames by best candidate score (tie: lower rank first).
  function selectSurname(kb, ctx, pool) {
    var surnames = kb.surnames;
    var original = (ctx.surname_input || '').trim();
    var key = phonNormalize(original);
    var ranking = surnameRanking(kb, ctx, pool);

    if (ctx.korean_surname) {
      // The user picked a Korean surname directly — it takes priority over the
      // original surname / meaning hints. Homophonous surnames stay unconfirmed
      // until their Hanja is given (정 / 정(丁)).
      var ks = ctx.korean_surname;
      ctx.surname = ks;
      var ksAlts = [];
      for (var ki = 0; ki < ranking.length && ksAlts.length < 3; ki++) {
        if (ranking[ki].surname.hangul !== ks.hangul) ksAlts.push(ranking[ki].surname);
      }
      var ksAltKo = ksAlts.map(altString).join('·');
      var ksAltEn = ksAlts.map(altStringEn).join(' · ');
      var ksCands = ks.hanja_candidates || [];
      var ksReason, ksReasonEn;
      if (ks.hanja_status === 'ambiguous') {
        ksReason = "사용자가 한국 성씨 '" + ks.hangul + "'을(를) 직접 선택했습니다. 한자 미확정 — 후보: " +
          ksCands.join('·') + '. 한자를 지정하기 전에는 수리(원형이정)를 계산하지 않습니다.' +
          (ksAltKo ? ' 다른 후보: ' + ksAltKo + '.' : '');
        ksReasonEn = 'You chose the Korean surname ' + ks.romanized.common + ' directly. Its Hanja is unconfirmed (candidates: ' +
          ksCands.join('/') + '), so 4-grid numerology is not calculated until a Hanja is specified.' +
          (ksAltEn ? ' Other candidates: ' + ksAltEn + '.' : '');
      } else {
        ksReason = '사용자가 한국 성씨 ' + altString(ks) + '을(를) 직접 선택했습니다. ' +
          '음차·사주·음령오행·수리 계산은 이 성씨를 기준으로 합니다.' +
          (ksAltKo ? ' 다른 후보: ' + ksAltKo + '.' : '');
        ksReasonEn = 'You chose the Korean surname ' + altStringEn(ks) + ' directly. ' +
          'Phonetic echo, saju, sound-element and 4-grid numerology scoring use this surname.' +
          (ksAltEn ? ' Other candidates: ' + ksAltEn + '.' : '');
      }
      return {
        step: 'user_selected', echo_type: null, suggested: false,
        candidates: [ks.hangul],
        alternatives: ksAlts.map(altString), alternatives_en: ksAlts.map(altStringEn),
        reason: ksReason, reason_en: ksReasonEn
      };
    }

    function finish(chosen, step, echoType, matched, reasonFn, reasonEnFn) {
      ctx.surname = chosen;
      var alts = [];
      for (var i = 0; i < ranking.length && alts.length < 3; i++) {
        if (ranking[i].surname !== chosen) alts.push(ranking[i].surname);
      }
      return {
        step: step, echo_type: echoType, suggested: true,
        candidates: matched,
        alternatives: alts.map(altString),
        alternatives_en: alts.map(altStringEn),
        reason: reasonFn(alts), reason_en: reasonEnFn(alts)
      };
    }
    function variantsOf(sn) { return (sn.roman_echo || []).concat(sn.roman_cognate || []); }
    function exactIn(list) {
      return list.some(function (x) { return phonNormalize(x) === key; });
    }

    if (key) {
      var exact = surnames.filter(function (sn) { return exactIn(variantsOf(sn)); });
      if (exact.length) {
        var chosen = exact[0];
        var cognate = exact.some(function (sn) { return exactIn(sn.roman_cognate || []); });
        var matched = exact.map(function (sn) { return sn.hangul; });
        if (cognate) {
          return finish(chosen, 'echo', 'cognate', matched,
            function (alts) {
              return "'" + original + "' → 같은 한자 성씨 " + chosen.hanja + '의 다른 언어 읽기(동원 에코), 한국 성씨 ' +
                altString(chosen) + ' 후보를 1순위로 제안합니다. 다른 후보: ' + alts.map(altString).join('·') + '.';
            },
            function (alts) {
              return '"' + original + '" → a cognate reading of the same Hanja surname ' + chosen.hanja +
                ' in another language; the Korean surname ' + altStringEn(chosen) +
                ' is suggested as the first candidate. Other candidates: ' + alts.map(altStringEn).join(' · ') + '.';
            });
        }
        return finish(chosen, 'echo', 'phonetic', matched,
          function (alts) {
            return "'" + original + "' → 소리가 비슷한 한국 성씨 " + altString(chosen) +
              ' 후보를 1순위로 제안합니다. 철자가 같아도 다른 나라 성일 수 있어 확정은 아니며, 다른 후보: ' +
              alts.map(altString).join('·') + '.';
          },
          function (alts) {
            return '"' + original + '" → the Korean surname ' + altStringEn(chosen) +
              ' sounds similar and is suggested as the first candidate. The same spelling can be a different surname in another country, so this is not a confirmation. Other candidates: ' +
              alts.map(altStringEn).join(' · ') + '.';
          });
      }
      // Partial echo only when the input (3+ letters) is a prefix of a table
      // variant. The reverse (input longer than the variant, e.g. Parker,
      // Kimberly) is a false positive and falls through to the default pool.
      if (key.length >= 3) {
        var partial = surnames.filter(function (sn) {
          return variantsOf(sn).some(function (x) {
            var nx = phonNormalize(x);
            return nx.length > key.length && nx.indexOf(key) === 0;
          });
        });
        if (partial.length) {
          var pChosen = partial[0];
          return finish(pChosen, 'echo-partial', 'partial',
            partial.map(function (sn) { return sn.hangul; }),
            function (alts) {
              return "'" + original + "' → 첫소리가 가까운 한국 성씨 " + altString(pChosen) +
                ' 후보를 1순위로 제안합니다. 확정은 아니며 다른 후보: ' + alts.map(altString).join('·') + '.';
            },
            function (alts) {
              return '"' + original + '" → the Korean surname ' + altStringEn(pChosen) +
                ' starts with a similar sound and is suggested as the first candidate. This is not a confirmation; other candidates: ' +
                alts.map(altStringEn).join(' · ') + '.';
            });
        }
      }
    }

    if (ctx.surname_meaning) {
      var m = ctx.surname_meaning.trim().toLowerCase();
      var hits = surnames.filter(function (sn) {
        return (sn.meaning_en || []).some(function (w) { var lw = w.toLowerCase(); return m.indexOf(lw) >= 0 || lw.indexOf(m) >= 0; });
      });
      if (hits.length) {
        var mChosen = null;
        for (var hi = 0; hi < ranking.length; hi++) {
          if (hits.indexOf(ranking[hi].surname) >= 0) { mChosen = ranking[hi].surname; break; }
        }
        return finish(mChosen, 'meaning', null,
          hits.map(function (sn) { return sn.hangul; }),
          function (alts) {
            return "뜻 '" + ctx.surname_meaning + "' → 뜻이 이어지는 성씨 " + altString(mChosen) + ' 후보를 골랐습니다.' +
              (alts.length ? ' 다른 후보: ' + alts.map(altString).join('·') + '.' : '');
          },
          function (alts) {
            return 'Meaning "' + ctx.surname_meaning + '" → chose ' + altStringEn(mChosen) + ' as the surname whose meaning connects.' +
              (alts.length ? ' Other candidates: ' + alts.map(altStringEn).join(' · ') + '.' : '');
          });
      }
    }

    var best = ranking[0].surname;
    return finish(best, 'default', null,
      surnames.map(function (sn) { return sn.hangul; }),
      function () {
        if (key) {
          return "'" + original + "'은(는) 25개 한국 성씨 로마자와 음차·동원 에코가 없어, 기본 성씨 풀에서 이름과 가장 잘 어울리는 " +
            altString(best) + ' 후보를 골랐습니다.';
        }
        return '성씨 미지정 → 기본 성씨 풀에서 이름과 가장 잘 어울리는 ' + altString(best) + ' 후보를 골랐습니다.';
      },
      function () {
        if (key) {
          return '"' + original + '" has no phonetic or cognate echo among the 25 Korean surnames, so the default pool suggested ' +
            altStringEn(best) + ', the best harmony with the given name.';
        }
        return 'No surname given → the default pool suggested ' + altStringEn(best) + ', the best harmony with the given name.';
      });
  }

  function soundElementsFor(full, ctx) {
    var eff = effectiveChosung(full, ctx.pronunciation === 'link');
    var out = [];
    for (var i = 0; i < eff.length; i++) out.push(soundElement(eff[i], ctx.dialect));
    return out;
  }
  function clamp01(v) { return Math.max(0.0, Math.min(1.0, v)); }

  function componentsOf(cand, ctx, kb) {
    var sur = ctx.surname ? ctx.surname.hangul : '';
    var given = cand.given;
    var full = sur + given;
    var nG = given.length;

    // --- sound harmony
    var els = soundElementsFor(full, ctx);
    var pairs = [];
    for (var i = 0; i + 1 < els.length; i++) pairs.push([els[i], els[i + 1]]);
    var raw = 0.0;
    for (var pi = 0; pi < pairs.length; pi++) raw += pairScore(pairs[pi][0], pairs[pi][1]);
    var avg = pairs.length ? raw / pairs.length : 0.0;
    var soundFrac = clamp01((avg + 2.0) / 4.0);
    var sound = { applicable: pairs.length > 0, fraction: soundFrac, avg: avg, pairs: pairs, raw: raw, elements: els };

    // --- saju balance
    var sajuC;
    if (ctx.saju) {
      var defi = ctx.saju.deficient_ordered;
      var primary = defi.length ? defi[0] : null;
      var exc = ctx.saju.excess;
      var pts = 5.0;
      var givenEls = nG ? els.slice(els.length - nG) : els;
      for (var gi = 0; gi < givenEls.length; gi++) {
        var e = givenEls[gi];
        if (e === primary) pts += 4.0;
        else if (defi.indexOf(e) >= 0) pts += 3.0;
        else if (exc.indexOf(e) >= 0) pts -= 3.0;
      }
      for (var hi = 0; hi < cand.hanja.length; hi++) {
        var hInfo = kb.hanja[cand.hanja[hi]];
        var el = hInfo ? hInfo.element : null;
        if (!el) continue;
        if (el === primary) pts += 8.0;
        else if (defi.indexOf(el) >= 0) pts += 5.0;
        else if (exc.indexOf(el) >= 0) pts -= 5.0;
      }
      var rawS = Math.max(0.0, Math.min(25.0, pts));
      sajuC = { applicable: true, raw: rawS, fraction: rawS / 25.0 };
    } else {
      sajuC = { applicable: false, raw: 0.0, fraction: 0.0 };
    }

    // --- suri
    var suriC;
    if (cand.is_native || cand.hanja.length !== 2) {
      suriC = { applicable: false, fraction: 0.0, na_reason: 'native' };
    } else {
      var sStr = ctx.surname ? surnameStrokes(ctx.surname, kb.hanja, ctx.strokes_basis) : null;
      var gStr = strokesFromHanja(cand.hanja, kb.hanja, ctx.strokes_basis);
      if (!sStr || !gStr || gStr.length !== 2) {
        suriC = { applicable: false, fraction: 0.0, na_reason: 'surname' };
      } else {
        var ev = evaluate(sStr, gStr, kb.stroke81, ctx.strokes_basis);
        suriC = { applicable: true, fraction: ev.fraction, eval: ev };
      }
    }

    // --- meaning & tone
    var vibeMatch = !!(ctx.vibe && cand.vibes && cand.vibes.indexOf(ctx.vibe) >= 0);
    var meaningRaw = 7.5 + 2.5 + (vibeMatch ? 5.0 : 0.0);
    var meaning = { applicable: true, fraction: meaningRaw / 15.0, vibe_match: vibeMatch, raw: meaningRaw };

    // --- fluency
    var fl = 10.0;
    var joints = [];
    for (var ji = 0; ji + 1 < given.length; ji++) joints.push([given.charAt(ji), given.charAt(ji + 1)]);
    if (ctx.surname) joints = [[ctx.surname.hangul.charAt(ctx.surname.hangul.length - 1), given.charAt(0)]].concat(joints);
    for (var jj = 0; jj < joints.length; jj++) {
      var a = joints[jj][0], b = joints[jj][1];
      var ja = jongseongOf(a), jb = jongseongOf(b), cb = chosungOf(b);
      if (ja && jb) fl -= 2.0;
      if (ja === 'ㄴ' && cb === 'ㄹ') fl -= 2.0;
      if (ja === 'ㄹ' && cb === 'ㄴ') fl -= 2.0;
      if (jungseongOf(a) === jungseongOf(b)) fl -= 1.0;
    }
    if (ctx.audience === 'foreign') {
      for (var fi = 0; fi < given.length; fi++) {
        var fch = given.charAt(fi);
        if (jongseongOf(fch)) fl -= 1.5;
        var fcho = chosungOf(fch);
        if (fcho === 'ㄹ' || fcho === 'ㅎ') fl -= 1.0;
      }
    }
    fl = Math.max(0.0, Math.min(10.0, fl));
    var fluency = { applicable: true, fraction: fl / 10.0, raw: fl };

    // --- phonetic echo (global)
    var phoneticC;
    if (ctx.mode === 'global') {
      var word = ctx.given_word || '';
      var hintNames = kb.echo_hints[phonNormalize(word)] || [];
      var roman = phonNormalize(prettyRomanized(given));
      var ph = scorePhonetic(word, chosungList(given), roman, hintNames, given);
      phoneticC = { applicable: true, fraction: ph.score / 30.0, raw: ph.score, detail: ph };
    } else {
      phoneticC = { applicable: false, fraction: 0.0, raw: 0.0 };
    }

    return {
      phonetic: phoneticC, saju: sajuC, sound: sound, suri: suriC, meaning: meaning, fluency: fluency,
      _full: full, _els: els
    };
  }

  function scoreCandidate(cand, ctx, kb, light) {
    var comps = componentsOf(cand, ctx, kb);
    var w = WEIGHTS[ctx.mode];
    var num = 0.0, den = 0.0;
    var breakdown = {}, breakdown100 = {}, max = {}, max100 = {}, status = {};
    var keys = Object.keys(w);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i], weight = w[key];
      if (weight <= 0) continue;
      var c = comps[key];
      status[key] = c.applicable ? 'ok' : 'not_applicable';
      if (!c.applicable) continue;
      num += weight * c.fraction;
      den += weight;
    }
    for (var k2 = 0; k2 < keys.length; k2++) {
      var key2 = keys[k2], weight2 = w[key2];
      if (weight2 <= 0 || !comps[key2].applicable) continue;
      breakdown[key2] = pyRound(weight2 * comps[key2].fraction, 1);
      max[key2] = weight2;
      breakdown100[key2] = den ? pyRound(100.0 * weight2 * comps[key2].fraction / den, 1) : 0;
      max100[key2] = den ? pyRound(100.0 * weight2 / den, 1) : 0;
    }
    var total = den ? Math.min(100.0, 100.0 * num / den) : 0.0;
    if (ctx.mode === 'global') {
      var ph = comps.phonetic || {};
      var det = ph.applicable ? ph.detail : null;
      if (det && det.hint) total = Math.min(100.0, total + HINT_TOTAL_BONUS);
    }
    var out = {
      given: cand.given, hanja: cand.hanja.slice(), is_native: cand.is_native,
      hangul_only: !!cand.hangul_only,
      gender: cand.gender, vibes: cand.vibes, source: cand.source,
      score: pyRound(total, 1), score_max: 100, breakdown: breakdown, max: max,
      breakdown_100: breakdown100, max_100: max100, status: status, components: comps,
      hint_char: cand.hint_char || null, meaning_ko: cand.meaning_ko || null,
      meaning_en: cand.meaning_en || null,
      hangryeol_position: cand.hangryeol_position || null
    };
    if (light) return out;
    var pres = present(cand, ctx, kb, comps, out);
    for (var pk in pres) { if (Object.prototype.hasOwnProperty.call(pres, pk)) out[pk] = pres[pk]; }
    return out;
  }

  function present(cand, ctx, kb, comps, scored) {
    var sur = ctx.surname;
    var given = cand.given;
    var fullHangul = (sur ? sur.hangul : '') + given;
    var fullHanja;
    if (cand.hanja.length) fullHanja = ((sur && sur.hanja) ? sur.hanja : '?') + cand.hanja.join('');
    else if (cand.hangul_only) fullHanja = ''; // 한글 전용 이름 — 성씨 한자만 남겨 한자 이름처럼 보이지 않게 한다
    else fullHanja = sur ? (sur.hanja || '') : '';
    var sRom, gRom;
    if (ctx.roman_style === 'revised') {
      sRom = sur ? sur.romanized.revised : '';
      gRom = prettyRomanized(given);
    } else {
      sRom = sur ? sur.romanized.common : '';
      gRom = cand.romanized || prettyRomanized(given);
    }
    var romanized = sur ? (sRom + ' ' + gRom).trim() : gRom;

    var reasons = [], warnings = [], reasonsEn = [], warningsEn = [];
    var detail = {};

    // phonetic
    if (ctx.mode === 'global' && comps.phonetic.applicable) {
      var ph = comps.phonetic.detail;
      var tokens = ph.tokens;
      var parts = tokens.map(function (t) { return (t.onset_letter || '∅') + '(' + t.chosung.join('/') + ')'; });
      // EN reasons carry no Hangul jamo: onsets are romanized instead.
      var partsEn = tokens.map(function (t) {
        var rom = t.chosung.map(function (c) { return CHO_ROM[CHOSUNG.indexOf(c)] || '∅'; });
        return (t.onset_letter || '∅') + '(' + rom.join('/') + ')';
      });
      var notes = [], notesEn = [];
      if (ph.first) { notes.push('첫 음절 초성 일치(+15)'); notesEn.push('first-syllable onset match (+15)'); }
      if (ph.flow) { notes.push('이어지는 음절 초성 일치(+' + ph.flow + ')'); notesEn.push('next-syllable onset match (+' + ph.flow + ')'); }
      var sim = ph.similarity;
      notes.push('로마자 유사도 ' + fmtFixed(sim, 2) + '(+' + fmtFixed(10 * sim, 1) + ')');
      notesEn.push('romanized similarity ' + fmtFixed(sim, 2) + ' (+' + fmtFixed(10 * sim, 1) + ')');
      if (ph.hint) { notes.push('수작업 에코 힌트 적용(최소 26)'); notesEn.push('curated echo hint applied (floor 26)'); }
      detail.phonetic = { score: ph.score, tokens: tokens.map(function (t) {
        return { text: t.text, chosung: t.chosung, chosung_romanized: t.chosung.map(function (c) { return CHO_ROM[CHOSUNG.indexOf(c)] || '∅'; }) };
      }) };
      reasons.push('영문 음소 ' + parts.join(' · ') + ' → ' + given + ' (' + notes.join(', ') + ')');
      reasonsEn.push('English sounds ' + partsEn.join(' · ') + ' → ' + prettyRomanized(given) + ' (' + notesEn.join(', ') + ')');
    }

    // saju
    if (ctx.saju && comps.saju.applicable) {
      var j = ctx.saju;
      var defi = j.deficient_ordered;
      var prim = defi.length ? defi[0] : null;
      var exc = j.excess;
      var givenEls = comps._els.slice(comps._els.length - given.length);
      var hanjaEls = cand.hanja.map(function (ch) { var h = kb.hanja[ch]; return [ch, h ? h.element : null]; });
      var bits = [], bitsEn = [];
      if (prim) {
        var sw = givenEls.filter(function (e) { return e === prim; });
        var hw = hanjaEls.filter(function (x) { return x[1] === prim; }).map(function (x) { return x[0]; });
        if (hw.length) { bits.push('한자 ' + hw.join('·') + '(' + ELEMENT_HANJA[prim] + ')로 보완'); bitsEn.push('Hanja ' + hw.join('·') + ' (' + ELEMENT_HANJA[prim] + ') supplements'); }
        if (sw.length) { bits.push('이름 초성 ' + ELEMENT_KO[prim] + ' 보완'); bitsEn.push('name initial sound supplements ' + ELEMENT_EN[prim]); }
        if (!hw.length && !sw.length) { bits.push('부족 오행 ' + ELEMENT_HANJA[prim] + ' 직접 보완 없음'); bitsEn.push('no direct supplement for the deficient ' + ELEMENT_HANJA[prim]); }
      }
      if (exc.length) {
        bits.push('과다 ' + exc.map(function (e) { return ELEMENT_HANJA[e]; }).join('/') + ' 회피');
        bitsEn.push('avoid excess ' + exc.map(function (e) { return ELEMENT_HANJA[e]; }).join('/'));
      }
      var p = j.pillars;
      var plist = ['year', 'month', 'day', 'hour'].filter(function (k) { return p[k]; }).map(function (k) { return p[k]; }).join('·');
      var tag = j.time_included ? '' : '시주 제외 ';
      reasons.push('사주(' + tag + plist + ') — ' + bits.join(', '));
      reasonsEn.push('Saju (' + (j.time_included ? '' : 'hour pillar excluded — ') + plist + ') — ' + bitsEn.join(', '));
      detail.saju = { pillars: p, deficient: defi, excess: exc };
    }

    // sound harmony
    if (comps.sound.applicable) {
      var els = comps.sound.elements;
      var sylls = [];
      for (var si = 0; si < fullHangul.length; si++) { if (isSyllable(fullHangul.charAt(si))) sylls.push(fullHangul.charAt(si)); }
      var eff = effectiveChosung(fullHangul, ctx.pronunciation === 'link');
      var desc = [], descEn = [];
      for (var i = 1; i < els.length; i++) {
        var a = els[i - 1], b = els[i];
        var rel = relation(a, b);
        desc.push(sylls[i - 1] + '(' + eff[i - 1] + ELEMENT_HANJA[a] + ')→' + sylls[i] + '(' + eff[i] + ELEMENT_HANJA[b] + ') ' + RELATION_KO[rel]);
        var romA = CHO_ROM[CHOSUNG.indexOf(eff[i - 1])] || '∅';
        var romB = CHO_ROM[CHOSUNG.indexOf(eff[i])] || '∅';
        descEn.push(romanizeSyllable(sylls[i - 1]) + ' (' + romA + ' ' + ELEMENT_EN[a] + ') → ' + romanizeSyllable(sylls[i]) + ' (' + romB + ' ' + ELEMENT_EN[b] + ') ' + RELATION_EN[rel]);
      }
      reasons.push('음령오행: ' + desc.join(', '));
      reasonsEn.push('Sound elements: ' + descEn.join('; '));
      detail.sound = { avg: pyRound(comps.sound.avg, 2), elements: els };
    }

    // suri
    var sc = comps.suri;
    if (sc.applicable) {
      var ev = sc.eval;
      var grids = ev.grids;
      var gridKeys = ['won', 'hyeong', 'i', 'jeong'];
      var gs = gridKeys.map(function (k) { return grids[k].label + ' ' + grids[k].number + ' ' + grids[k].grade + (grids[k].disputed ? '(갈림)' : ''); }).join(', ');
      var gsEn = gridKeys.map(function (k) { return GRID_LABEL_EN[k] + ' ' + grids[k].number + ' ' + (GRADE_EN[grids[k].grade] || grids[k].grade) + (grids[k].disputed ? ' (disputed)' : ''); }).join(', ');
      var basisKo = ctx.strokes_basis === 'won' ? '원획' : '필획';
      var basisEn = ctx.strokes_basis === 'won' ? 'won-stroke basis' : 'fil-stroke basis';
      reasons.push('수리(' + basisKo + ' 기준): ' + gs);
      reasonsEn.push('Numerology (' + basisEn + '): ' + gsEn);
      detail.suri = { basis: ctx.strokes_basis, basis_en: basisEn, grids: { won: grids.won.number, hyeong: grids.hyeong.number, i: grids.i.number, jeong: grids.jeong.number }, grades: { won: grids.won.grade, hyeong: grids.hyeong.grade, i: grids.i.grade, jeong: grids.jeong.grade }, grades_en: { won: GRADE_EN[grids.won.grade] || grids.won.grade, hyeong: GRADE_EN[grids.hyeong.grade] || grids.hyeong.grade, i: GRADE_EN[grids.i.grade] || grids.i.grade, jeong: GRADE_EN[grids.jeong.grade] || grids.jeong.grade }, disputed: (ev.disputed_numbers || []).slice() };
      warnings.push('수리는 ' + basisKo + ' 기준, 유파에 따라 다름');
      warningsEn.push('Numerology uses the ' + basisEn + '; schools differ');
      if (ev.disputed_numbers && ev.disputed_numbers.length) {
        warnings.push('81수리 ' + ev.disputed_numbers.join('·') + '은 출처에 따라 길·흉 분류가 갈리는 수(disputed) — 단정하지 않음');
        warningsEn.push('81-stroke number ' + ev.disputed_numbers.join('·') + ' is disputed across sources (good/bad classification differs) — not asserted');
      }
    } else if (sur && sur.hanja_status === 'ambiguous') {
      warnings.push('성씨 한자 미확정(' + sur.hangul + ': ' + (sur.hanja_candidates || []).join('·') + ') — 한자를 --hanja로 지정하면 수리를 계산합니다');
      warningsEn.push('Surname Hanja unconfirmed (' + sur.romanized.common + ': ' + (sur.hanja_candidates || []).join('·') + ') — specify the surname Hanja to calculate 4-grid numerology');
    } else if (sc.na_reason === 'surname' || !sur || !sur.strokes) {
      warnings.push('수리 해당 없음(성씨 한자·획수 미확정) — 점수 항목에서 제외하고 나머지 항목으로 정규화');
      warningsEn.push('4-grid numerology not applicable (surname Hanja/strokes unconfirmed) — excluded from scoring; remaining components normalized to 100');
    } else {
      warnings.push('수리 해당 없음(순우리말·한자 없음) — 점수 항목에서 제외하고 나머지 항목으로 정규화');
      warningsEn.push('4-grid numerology not applicable (pure Korean / no Hanja) — excluded from scoring; remaining components normalized to 100');
    }

    // hangryeol (fixed generational syllable) — after suri, before tone (matches engine.py)
    if (ctx.hangryeol && cand.hangryeol_position) {
      var hPos = cand.hangryeol_position;
      var hIdx = hPos === 'second' ? 1 : 0;
      var hHanja = cand.is_native ? '' : (cand.hanja[hIdx] || '');
      reasons.push("돌림자 '" + ctx.hangryeol + "'" + (hHanja ? ' ' + hHanja : '') + ' ' +
        (hPos === 'second' ? '둘째' : '첫째') + ' 글자 고정 — 나머지 글자를 사주·음령오행·수리 기준으로 조합');
      reasonsEn.push("Hangryeol '" + prettyRomanized(ctx.hangryeol) + "'" + (hHanja ? ' ' + hHanja : '') +
        ' fixed at the ' + hPos + ' syllable — the other syllable is composed by saju, sound-element and stroke-number criteria');
      if (ctx.hangryeol_native_fallback && !cand.is_native) {
        warnings.push(HANGRYEOL_NATIVE_FALLBACK_KO);
        warningsEn.push(HANGRYEOL_NATIVE_FALLBACK_EN);
      }
    }

    // meaning
    if (ctx.vibe && VIBES[ctx.vibe]) {
      if (comps.meaning.vibe_match) {
        reasons.push("톤 '" + VIBES[ctx.vibe].title_ko + "'과 일치");
        reasonsEn.push("matches the '" + VIBES[ctx.vibe].title_en + "' tone");
      } else {
        warnings.push("톤 '" + VIBES[ctx.vibe].title_ko + "'과는 부분 일치");
        warningsEn.push("only partially matches the '" + VIBES[ctx.vibe].title_en + "' tone");
      }
    }

    if (cand.is_native) {
      warnings.push('순우리말 이름 — 한자 이름이 아님(hint_char는 뜻 참고용)');
      warningsEn.push('Pure Korean name — not a Hanja name (hint_char is a meaning reference only)');
    }
    if (cand.hangul_only) {
      var noHj = [];
      for (var nhi = 0; nhi < given.length; nhi++) { if (!kb.syl_hanja.has(given.charAt(nhi))) noHj.push(given.charAt(nhi)); }
      if (noHj.length) {
        warnings.push("한글 전용 이름 — 인명용 한자표에 '" + noHj.join('·') + "' 음이 없어 한자 없이 제시합니다");
        warningsEn.push('Hangul-only name — the inmyeong-yong Hanja table has no reading for this syllable, so it is shown without Hanja');
      } else {
        warnings.push('한글 전용 이름 — 한자 없이 제시합니다');
        warningsEn.push('Hangul-only name — shown without Hanja');
      }
    }
    if (ctx.saju) {
      warnings.push('사주 오행은 간이 계산이며 용신을 확정하지 않음');
      warningsEn.push('Five-element balance is a simplified calculation and does not determine a yongsin');
      if (!ctx.saju.time_included) { warnings.push('시주 제외'); warningsEn.push('hour pillar excluded'); }
      if (ctx.saju.boundary) { warnings.push('절입 경계일 — 출생 시각에 따라 월주가 달라질 수 있음'); warningsEn.push('Solar-term boundary day — the month pillar may differ with the birth time'); }
    }

    // Dedupe warnings as ko/en pairs so the two lists stay 1:1 aligned.
    var seenWarn = {}, dedupedKo = [], dedupedEn = [];
    for (var wi = 0; wi < warnings.length; wi++) {
      if (seenWarn[warnings[wi]]) continue;
      seenWarn[warnings[wi]] = true;
      dedupedKo.push(warnings[wi]);
      dedupedEn.push(warningsEn[wi]);
    }
    warnings = dedupedKo;
    warningsEn = dedupedEn;

    return {
      full_hangul: fullHangul, full_hanja: fullHanja, romanized: romanized,
      reasons: reasons, warnings: warnings, reasons_en: reasonsEn, warnings_en: warningsEn, detail: detail
    };
  }

  function rankCandidates(pool, ctx, kb, count) {
    if (count === undefined) count = 5;
    var scored = [];
    for (var i = 0; i < pool.length; i++) {
      var c = pool[i];
      if (ctx.surname && c.given.indexOf(ctx.surname.hangul) >= 0) continue;
      if (ctx.surname && blockedFull(ctx.surname.hangul + c.given, kb)) continue;
      scored.push(scoreCandidate(c, ctx, kb, false));
    }
    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var pa = a.breakdown.phonetic || 0, pb = b.breakdown.phonetic || 0;
      if (pb !== pa) return pb - pa;
      var sa = a.breakdown.saju || 0, sb = b.breakdown.saju || 0;
      if (sb !== sa) return sb - sa;
      if (a.given !== b.given) return a.given < b.given ? -1 : 1;
      var ha = a.hanja.join(''), hb = b.hanja.join('');
      return ha < hb ? -1 : (ha > hb ? 1 : 0);
    });
    var out = [], seen = new Set();
    for (var j = 0; j < scored.length; j++) {
      var r = scored[j];
      if (seen.has(r.given)) continue;
      seen.add(r.given);
      out.push(r);
      if (out.length >= count) break;
    }
    return out;
  }

  /* ------------------------------------------------------------------ public API */

  function publicSaju(j) {
    return {
      pillars: j.pillars, pillar_count: j.pillar_count, saju_year: j.saju_year,
      month_term: j.month_term, time_included: j.time_included, boundary: j.boundary,
      elements: j.elements, ratios: j.ratios, deficient: j.deficient,
      deficient_ordered: j.deficient_ordered, excess: j.excess,
      month_branch_element: j.month_branch_element, day_master_element: j.day_master_element,
      strength_note: j.strength_note, strength_note_en: j.strength_note_en, method: j.method, method_en: j.method_en || null,
      notes: j.notes, notes_en: j.notes_en, note: j.note, note_en: j.note_en
    };
  }

  function candidatePublic(c, rank, kb) {
    var hanjaInfo = c.hanja.map(function (ch) {
      var h = kb.hanja[ch];
      if (!h) return { char: ch };
      return { char: ch, reading: h.reading, hun: h.hun, meaning_en: h.meaning_en, strokes: h.strokes, element: h.element || null, tags: h.tags || [] };
    });
    var out = {
      rank: rank, full_hangul: c.full_hangul, full_hanja: c.full_hanja, romanized: c.romanized,
      gender: c.gender, vibes: c.vibes, score: c.score, score_max: c.score_max,
      breakdown: c.breakdown, max: c.max, breakdown_100: c.breakdown_100, max_100: c.max_100,
      status: c.status,
      reasons: c.reasons, warnings: c.warnings, reasons_en: c.reasons_en, warnings_en: c.warnings_en,
      source: c.source, is_native: c.is_native, hangul_only: !!c.hangul_only, hanja_info: hanjaInfo,
      hangryeol_position: c.hangryeol_position || null,
      meaning_en: c.meaning_en || null, detail: c.detail || {}
    };
    if (c.is_native) { out.hint_char = c.hint_char || null; out.meaning_ko = c.meaning_ko || null; }
    return out;
  }

  // Result meta for the hangryeol; null when unused (issue #3 contract).
  // hanja_candidates are in table order with a specified Hanja first.
  function hangryeolMeta(kb, ctx) {
    if (!ctx.hangryeol) return null;
    var ordered = (kb.syl_hanja.get(ctx.hangryeol) || []).filter(function (c) { return !ctx.avoid.has(c); });
    if (ctx.hangryeol_hanja) {
      ordered = [ctx.hangryeol_hanja].concat(ordered.filter(function (c) { return c !== ctx.hangryeol_hanja; }));
    }
    return {
      input: ctx.hangryeol_input,
      syllable: ctx.hangryeol,
      hanja: ctx.hangryeol_hanja || null,
      hanja_candidates: ordered,
      position: ctx.hangryeol_pos,
      native_fallback: !!ctx.hangryeol_native_fallback
    };
  }

  function validTime(t) {
    var m = /^(\d{2}):(\d{2})$/.exec(String(t || '').trim());
    if (!m) return false;
    var hh = parseInt(m[1], 10), mm = parseInt(m[2], 10);
    return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
  }

  function parseAvoidArg(v) {
    if (!v) return new Set();
    if (v instanceof Set) return v;
    if (Array.isArray(v)) return new Set(v.filter(Boolean));
    var s = String(v).replace(/ /g, '');
    var parts = s.split(',');
    var out = new Set();
    for (var i = 0; i < parts.length; i++) { var t = parts[i].trim(); if (t) out.add(t); }
    return out;
  }

  function copySurname(sn) {
    return {
      hangul: sn.hangul, hanja: sn.hanja, hanja_alt: (sn.hanja_alt || []).slice(),
      romanized: { common: sn.romanized.common, revised: sn.romanized.revised },
      roman_echo: (sn.roman_echo || []).slice(), roman_cognate: (sn.roman_cognate || []).slice(),
      meaning_en: (sn.meaning_en || []).slice(), meaning_ko: sn.meaning_ko || '',
      cho: sn.cho, element: sn.element, strokes: sn.strokes ? { fil: sn.strokes.fil, won: sn.strokes.won } : null,
      rank: sn.rank, custom: sn.custom || false
    };
  }

  function surnameObj(kb, surnameArg, hanjaArg) {
    var s = String(surnameArg == null ? '' : surnameArg).trim();
    var sn;
    if (s && Object.prototype.hasOwnProperty.call(kb.surname_by_hangul, s)) {
      sn = copySurname(kb.surname_by_hangul[s]);
    } else {
      var key = phonNormalize(s);
      if (key && Object.prototype.hasOwnProperty.call(kb.surname_echo, key)) {
        sn = copySurname(kb.surname_by_hangul[kb.surname_echo[key]]);
      } else if (s.length === 1 && isSyllable(s)) {
        var cho = chosungOf(s);
        sn = {
          hangul: s, hanja: '', hanja_alt: [],
          romanized: { common: prettyRomanized(s), revised: prettyRomanized(s) },
          roman_echo: [], roman_cognate: [], meaning_en: [], meaning_ko: '', cho: cho,
          element: soundElement(cho), strokes: null, rank: 999, custom: true
        };
      } else {
        throw codedError('BAD_SURNAME', 'surname must be one Hangul syllable (예: 김) or a romanized name from the table (예: Kim)');
      }
    }
    // Hanja confirmation state: a homophonous surname (hanja_alt non-empty) is
    // never silently confirmed to the table's first Hanja.
    var tableHanja = sn.custom ? '' : sn.hanja;
    sn.hanja_candidates = tableHanja ? [tableHanja].concat(sn.hanja_alt || []) : [];
    if (hanjaArg) {
      var hjRaw = String(hanjaArg).trim();
      var hjChars = Array.from(hjRaw);
      if (hjChars.length !== 1) throw codedError('BAD_HANJA', 'surname hanja must be a single character (예: 金)');
      var hj = hjChars[0];
      sn.hanja = hj;
      sn.hanja_status = 'specified';
      sn.hanja_confirmed = true;
      if (sn.hanja_candidates.indexOf(hj) < 0) sn.hanja_candidates.push(hj);
      var info = kb.hanja[hj];
      sn.strokes = info ? { fil: info.strokes.fil, won: info.strokes.won } : null;
      sn.reason = '입력한 성씨 한자(' + hj + ')를 사용합니다.';
      sn.reason_en = 'Using the surname Hanja you entered (' + hj + ').';
    } else if (sn.custom) {
      sn.hanja = '';
      sn.hanja_status = 'unknown';
      sn.hanja_confirmed = false;
      sn.strokes = null;
      sn.reason = '표에 없는 성씨 — 한자·수리 해당 없음.';
      sn.reason_en = 'Surname not in the table — no Hanja or 4-grid numerology.';
    } else if ((sn.hanja_alt || []).length) {
      sn.hanja = '';
      sn.hanja_status = 'ambiguous';
      sn.hanja_confirmed = false;
      sn.strokes = null;
      sn.reason = '성씨 한자 미확정 — 정의 한자 후보: ' + sn.hanja_candidates.join('·') +
        '. --hanja로 지정하기 전에는 수리(원형이정)를 계산하지 않습니다.';
      sn.reason_en = 'Surname Hanja unconfirmed — candidates: ' + sn.hanja_candidates.join('·') +
        '. 4-grid numerology is not calculated until you specify the Hanja.';
    } else {
      sn.hanja_status = 'resolved_unique';
      sn.hanja_confirmed = true;
      sn.reason = '성씨 한자(' + sn.hanja + ')는 표의 유일한 표기라 그대로 사용합니다.';
      sn.reason_en = 'The surname Hanja (' + sn.hanja + ') is the only spelling in the table, so it is used as is.';
    }
    return sn;
  }

  function koreanSurnameError(message) { return codedError('BAD_KOREAN_SURNAME', message); }

  // Parse a directly chosen Korean surname for global mode (김, 박, 정(丁)).
  // Hanja confirmation follows ko mode: a single-Hanja surname is resolved_unique,
  // a homophonous surname (정 鄭/丁, 유 柳/兪/劉/庾 …) stays ambiguous with hanja ''
  // and no strokes unless its Hanja is given (specified).
  function koreanSurnameObj(kb, text) {
    var raw = String(text == null ? '' : text).trim();
    if (!raw) throw koreanSurnameError('한국 성씨를 입력하세요 (예: 김 또는 김(金))');
    var chars = Array.from(raw);
    var syl = null, hj = null;
    if (chars.length === 1 && isSyllable(chars[0])) {
      syl = chars[0];
    } else {
      var m = /^(.)\s*\(\s*(.)\s*\)$/.exec(raw);
      if (m) {
        var a = m[1], b = m[2];
        if (isSyllable(a) && !isSyllable(b)) { syl = a; hj = b; }
        else if (!isSyllable(a) && isSyllable(b)) { syl = b; hj = a; }
      }
    }
    if (!syl) throw koreanSurnameError("한국 성씨는 한글 한 글자(예: 김) 또는 김(金) 형식이어야 합니다");
    if (!Object.prototype.hasOwnProperty.call(kb.surname_by_hangul, syl)) {
      throw koreanSurnameError("한국 성씨 '" + syl + "'은(는) 지원하는 성씨 목록에 없습니다 (예: 김, 이, 박, 최 …)");
    }
    var sn = copySurname(kb.surname_by_hangul[syl]);
    var cands = [sn.hanja].concat(sn.hanja_alt || []);
    sn.hanja_candidates = cands;
    if (hj) {
      if (cands.indexOf(hj) < 0) {
        throw koreanSurnameError("성씨 '" + syl + "'의 한자로 '" + hj + "'는 쓸 수 없습니다 (후보: " + cands.join('·') + ")");
      }
      sn.hanja = hj;
      var info = kb.hanja[hj];
      sn.strokes = info ? { fil: info.strokes.fil, won: info.strokes.won } : null;
      sn.hanja_status = 'specified';
      sn.hanja_confirmed = true;
    } else if (cands.length === 1) {
      sn.hanja_status = 'resolved_unique';
      sn.hanja_confirmed = true;
    } else {
      sn.hanja = '';
      sn.strokes = null;
      sn.hanja_status = 'ambiguous';
      sn.hanja_confirmed = false;
    }
    return sn;
  }

  function filterWeights(w) {
    var out = {};
    Object.keys(w).forEach(function (k) { if (w[k] > 0) out[k] = w[k]; });
    return out;
  }

  function normOpt(v, allowed, dflt) {
    return (v && allowed.indexOf(v) >= 0) ? v : dflt;
  }

  function buildCtxFromOpts(opts, mode, kb) {
    var o = opts || {};
    // o.seed is accepted for compatibility but ignored: tie-break jitter was
    // removed and ranking is deterministic (Issue #5).
    kb = kb || getKB();
    var ctx = makeContext({
      mode: mode,
      gender: normOpt(o.gender, ['male', 'female', 'unisex'], null),
      vibe: normOpt(o.vibe, ['kdrama', 'kpop', 'royal', 'native', 'global'], null),
      script: normOpt(o.script, ['hanja', 'native', 'any'], 'any'),
      dialect: normOpt(o.dialect, ['mainstream', 'haerye'], 'mainstream'),
      pronunciation: normOpt(o.pronunciation, ['link', 'surface'], 'link'),
      strokes_basis: normOpt(o.strokes_basis, ['won', 'fil'], 'won'),
      audience: o.audience === 'foreign' ? 'foreign' : null,
      roman_style: normOpt(o.roman_style, ['common', 'revised'], 'common'),
      avoid: parseAvoidArg(o.avoid),
      lang: o.lang === 'en' ? 'en' : 'ko',
      hangryeol_pos: normOpt(o.hangryeol_pos, ['first', 'second', 'any'], 'first')
    });
    var parsedHangryeol = parseHangryeol(o.hangryeol, kb);
    if (parsedHangryeol) {
      ctx.hangryeol = parsedHangryeol.syllable;
      ctx.hangryeol_hanja = parsedHangryeol.hanja;
      ctx.hangryeol_input = parsedHangryeol.input;
      var conflict = null;
      ctx.avoid.forEach(function (token) {
        if (conflict) return;
        if (String(token).indexOf(ctx.hangryeol) >= 0) conflict = ctx.hangryeol;
        else if (ctx.hangryeol_hanja && String(token).indexOf(ctx.hangryeol_hanja) >= 0) conflict = ctx.hangryeol_hanja;
      });
      if (conflict) {
        throw hangryeolError("돌림자 '" + ctx.hangryeol_input + "'와(과) 피할 글자 '" + conflict +
          "'이(가) 겹칩니다. 피할 글자에서 빼 주세요 (hangryeol conflicts with the avoid list)");
      }
    }
    if (o.birth) {
      ctx.birth = parseBirth(o.birth);
      if (o.time) {
        if (!validTime(o.time)) throw codedError('BAD_TIME', 'time must be HH:MM (24h)');
        ctx.birth_time = String(o.time).trim();
      }
      ctx.saju = analyze(ctx.birth, ctx.birth_time);
    } else if (o.time) {
      throw codedError('BAD_TIME', 'time requires a birth date');
    }
    return ctx;
  }

  function clampCount(c) {
    var n = parseInt(c, 10);
    if (!(n > 0)) n = 5;
    return Math.max(1, Math.min(20, n));
  }

  function knameKo(opts) {
    opts = opts || {};
    var kb = getKB();
    var ctx = buildCtxFromOpts(opts, 'ko', kb);
    ctx.surname = surnameObj(kb, opts.surname, opts.hanja);
    var pool = buildPool(kb, ctx);
    if (!pool.length) throw codedError('EMPTY_POOL', 'no candidates left after filters (gender/script/avoid/hangryeol). Try fewer filters.');
    var ranked = rankCandidates(pool, ctx, kb, clampCount(opts.count));
    if (!ranked.length) throw codedError('EMPTY_POOL', 'no candidates left after filters (gender/script/avoid/hangryeol). Try fewer filters.');
    var sn = ctx.surname;
    var lang = ctx.lang;
    var meta = hangryeolMeta(kb, ctx);
    return {
      skill: 'k-name-skill', version: VERSION, mode: 'ko',
      schema_version: '1.0', rules_version: 'simple-v1', score_max: 100, rules_meta: rulesMeta(),
      input: { surname: sn.hangul, hangryeol: meta ? meta.input : null, hangryeol_pos: meta ? meta.position : null },
      surname: {
        hangul: sn.hangul, hanja: sn.hanja || '',
        hanja_candidates: (sn.hanja_candidates || []).slice(),
        hanja_status: sn.hanja_status, hanja_confirmed: sn.hanja_confirmed,
        hanja_alt: (sn.hanja_alt || []).slice(),
        romanized: sn.romanized.common,
        element: sn.element || null, strokes: sn.strokes || null, step: 'given',
        meaning_en: (sn.meaning_en || []).slice(), meaning_ko: sn.meaning_ko || '',
        reason: sn.reason,
        reason_en: sn.reason_en
      },
      hangryeol: meta,
      hangryeol_position: meta ? meta.position : null,
      warnings: meta && meta.native_fallback ? [HANGRYEOL_NATIVE_FALLBACK_KO] : [],
      warnings_en: meta && meta.native_fallback ? [HANGRYEOL_NATIVE_FALLBACK_EN] : [],
      saju: ctx.saju ? publicSaju(ctx.saju) : null,
      weights: filterWeights(WEIGHTS.ko),
      candidates: ranked.map(function (c, i) { return candidatePublic(c, i + 1, kb); }),
      disclaimer: lang === 'en' ? DISCLAIMER_EN : DISCLAIMER_KO,
      disclaimer_ko: DISCLAIMER_KO, disclaimer_en: DISCLAIMER_EN
    };
  }

  function knameGlobal(opts) {
    opts = opts || {};
    var kb = getKB();
    var ctx = buildCtxFromOpts(opts, 'global', kb);
    var given = String(opts.given == null ? '' : opts.given).trim();
    if (!phonNormalize(given)) throw codedError('BAD_GIVEN', 'enter an English given name (예: Sophia)');
    ctx.given_word = given;
    ctx.surname_input = opts.surname ? String(opts.surname).trim() : null;
    ctx.surname_meaning = opts.surname_meaning ? String(opts.surname_meaning).trim() : null;
    if (opts.korean_surname) {
      ctx.korean_surname_input = String(opts.korean_surname).trim();
      ctx.korean_surname = koreanSurnameObj(kb, ctx.korean_surname_input);
    }
    var pool = buildPool(kb, ctx);
    if (!pool.length) throw codedError('EMPTY_POOL', 'no candidates left after filters (gender/script/avoid/hangryeol). Try fewer filters.');
    var snInfo = selectSurname(kb, ctx, pool);
    if (ctx.surname) {
      // The surname is only known now; no candidate in any pool may reuse
      // the surname syllable (surname-syllable echo filter).
      pool = pool.filter(function (c) { return c.given.indexOf(ctx.surname.hangul) < 0; });
      if (!pool.length) throw codedError('EMPTY_POOL', 'no candidates left after filters (gender/script/avoid/hangryeol). Try fewer filters.');
    }
    var ranked = rankCandidates(pool, ctx, kb, clampCount(opts.count));
    if (!ranked.length) throw codedError('EMPTY_POOL', 'no candidates left after filters (gender/script/avoid/hangryeol). Try fewer filters.');
    var sn = ctx.surname;
    var lang = ctx.lang;
    var meta = hangryeolMeta(kb, ctx);
    var snOut = {
      hangul: sn.hangul, hanja: sn.hanja || '', hanja_alt: (sn.hanja_alt || []).slice(),
      romanized: ctx.roman_style === 'revised' ? sn.romanized.revised : sn.romanized.common,
      element: sn.element || null, strokes: sn.strokes || null,
      meaning_en: (sn.meaning_en || []).slice(), meaning_ko: sn.meaning_ko || '',
      step: snInfo.step, echo_type: snInfo.echo_type, suggested: snInfo.suggested,
      reason: snInfo.reason, reason_en: snInfo.reason_en,
      matched: snInfo.candidates.slice(0, 25),
      alternatives: snInfo.alternatives.slice(),
      alternatives_en: snInfo.alternatives_en.slice()
    };
    if (snInfo.step === 'user_selected') {
      snOut.hanja_status = sn.hanja_status;
      snOut.hanja_confirmed = !!sn.hanja_confirmed;
      snOut.hanja_candidates = (sn.hanja_candidates || []).slice();
    }
    var inputOut = { given: given, hangryeol: meta ? meta.input : null, hangryeol_pos: meta ? meta.position : null };
    if (ctx.korean_surname_input) inputOut.korean_surname = ctx.korean_surname_input;
    return {
      skill: 'k-name-skill', version: VERSION, mode: 'global',
      schema_version: '1.0', rules_version: 'simple-v1', score_max: 100, rules_meta: rulesMeta(),
      input: inputOut,
      surname: snOut,
      hangryeol: meta,
      hangryeol_position: meta ? meta.position : null,
      warnings: meta && meta.native_fallback ? [HANGRYEOL_NATIVE_FALLBACK_KO] : [],
      warnings_en: meta && meta.native_fallback ? [HANGRYEOL_NATIVE_FALLBACK_EN] : [],
      saju: ctx.saju ? publicSaju(ctx.saju) : null,
      weights: filterWeights(WEIGHTS.global),
      candidates: ranked.map(function (c, i) { return candidatePublic(c, i + 1, kb); }),
      disclaimer: lang === 'en' ? DISCLAIMER_EN : DISCLAIMER_KO,
      disclaimer_ko: DISCLAIMER_KO, disclaimer_en: DISCLAIMER_EN
    };
  }

  function hanjaLookup(ch) {
    var kb = getKB();
    ch = Array.from(String(ch || '').trim())[0] || '';
    if (!ch) throw codedError('BAD_HANJA', 'char must be a single character');
    var h = kb.hanja[ch];
    if (!h) return { char: ch, in_pool: false };
    return { char: ch, in_pool: true, reading: h.reading, hun: h.hun, meaning_en: h.meaning_en, strokes: h.strokes, radical: h.radical, element: h.element, tags: h.tags };
  }

  function stats() {
    var kb = getKB();
    return {
      hanja: Object.keys(kb.hanja).length, curated: kb.curated.length, native: kb.native.length,
      surnames: kb.surnames.length, stroke81: Object.keys(kb.stroke81).length,
      echo_hints: Object.keys(kb.echo_hints).length, syllables: kb.syl_hanja.size,
      version: VERSION
    };
  }

  return {
    VERSION: VERSION,
    setData: setData, getKB: getKB,
    ko: knameKo, global: knameGlobal, hanjaLookup: hanjaLookup, stats: stats,
    getHanjaBySyllable: getHanjaBySyllable, getReadsByHanja: getReadsByHanja, getSurnames: getSurnames,
    publicSaju: publicSaju, parseHangryeol: parseHangryeol,
    hangul: hangul, ohaeng: ohaeng, saju: saju, suri: suri, phonetics: phonetics,
    engine: {
      WEIGHTS: WEIGHTS, VIBES: VIBES, COMPONENT_EN: COMPONENT_EN, COMPONENT_KO: COMPONENT_KO,
      buildPool: buildPool, selectSurname: selectSurname, scoreCandidate: scoreCandidate,
      rankCandidates: rankCandidates, blockedWord: blockedWord, blockedFull: blockedFull,
      parseHangryeol: parseHangryeol, hangryeolCandidates: hangryeolCandidates,
      hangryeolMeta: hangryeolMeta, NATIVE_MEANING_EN: NATIVE_MEANING_EN,
      DISCLAIMER_KO: DISCLAIMER_KO, DISCLAIMER_EN: DISCLAIMER_EN, GRADE_EN: GRADE_EN
    }
  };
});
