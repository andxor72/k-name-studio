/* K-Name Studio — demo UI (vanilla JS, no dependencies).
 *
 * The calculation engine no longer ships in this repository (Issue #9):
 * name calculation and lookups go to the chorokong skill API. While
 * API_BASE is '' the bundled mock (assets/mock.js) answers instead, so the
 * demo works locally before the API is deployed. When the API address is
 * announced, set API_BASE to it and remove assets/mock.js + its script tag.
 * Inputs (birth date/time, names) are sent to the API for calculation and
 * are not stored server-side; localStorage holds only an anonymous ID.
 */
(function () {
  'use strict';

  var API_BASE = ''; // 배포 후 API 주소를 여기에 넣음 (빈 문자열 = 로컬 목 사용)
  if (window.__KNAME_API_BASE__) API_BASE = window.__KNAME_API_BASE__; // test hook (ui_smoke_test.py)

  var PAGE_SIZE = 5;
  var MAX_CANDIDATES = 20; // server caps count at 20
  var state = { mode: 'ko', lang: 'ko', last: null, busy: false, errorKey: null, errorField: null, errorCode: null, errorMessage: '', dtDraft: { birth: '', time: '' }, shownCount: PAGE_SIZE, selectedRank: 1, stamp: { shape: 'square', font: 'serif', text: 'hangul' }, sealAnimRank: null, quotaRemaining: null, quotaMode: 'trial', quotaUnavailable: false, apiKey: '', meta: null, romanCache: {}, surnameHintCache: {}, hrCache: { byReading: {}, byChar: {} } };

  /* ------------------------------------------------------------------ API client */

  function clientId() {
    var KEY = 'kname-client-id';
    var id = null;
    try { id = window.localStorage && window.localStorage.getItem(KEY); } catch (e) { id = null; }
    if (!id || !/^[A-Za-z0-9_-]{16,64}$/.test(id)) {
      var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
      id = '';
      var buf = null;
      try {
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
          buf = new Uint8Array(32);
          window.crypto.getRandomValues(buf);
        }
      } catch (e) { buf = null; }
      for (var i = 0; i < 32; i++) {
        var n = buf ? buf[i] : Math.floor(Math.random() * 256);
        id += chars.charAt(n % chars.length);
      }
      try { window.localStorage && window.localStorage.setItem(KEY, id); } catch (e) {}
    }
    return id;
  }

  function apiError(status, data) {
    var err = (data && data.error) || {};
    var e = new Error(err.message || ('HTTP ' + status));
    e.code = err.code || 'GENERIC';
    e.status = status;
    e.claimEndpoint = err.claim_endpoint || '';
    e.anonymousId = err.anonymous_id || '';
    return e;
  }

  // One API call. Resolves with the parsed JSON body; rejects with an
  // Error carrying .code/.status from the API error shape. Updates the
  // remaining-quota display from X-Quota-Remaining whenever present.
  function apiRequest(path, opts) {
    opts = opts || {};
    var headers = { 'X-Client-Id': clientId() };
    if (state.apiKey) headers['Authorization'] = 'Bearer ' + state.apiKey;
    var init = { method: opts.method || 'GET', headers: headers };
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    var pending;
    if (!API_BASE && window.__KNAME_MOCK__) {
      pending = window.__KNAME_MOCK__.fetch(path, init);
    } else if (typeof fetch === 'function') {
      pending = fetch(API_BASE + path, init);
    } else {
      pending = Promise.reject(new Error('fetch unavailable'));
    }
    return pending.then(function (res) {
      var remaining = res.headers && res.headers.get ? res.headers.get('X-Quota-Remaining') : null;
      if (remaining !== null && remaining !== undefined && remaining !== '') {
        state.quotaRemaining = parseInt(remaining, 10);
        var mode = res.headers.get('X-Quota-Mode');
        if (mode) state.quotaMode = mode;
        renderQuota();
      }
      return res.json().then(function (data) {
        if (res.status >= 200 && res.status < 300) return data;
        throw apiError(res.status, data);
      }, function () {
        throw apiError(res.status, null);
      });
    }, function () {
      var e = new Error('network');
      e.code = 'NETWORK';
      throw e;
    });
  }

  function loadQuota() {
    return apiRequest('/v1/quota?app=kname').then(function (data) {
      state.quotaUnavailable = false;
      if (data && typeof data.remaining === 'number') {
        state.quotaRemaining = data.remaining;
        state.quotaMode = data.mode || 'trial';
      }
      renderQuota();
      return data;
    }).catch(function (err) {
      state.quotaUnavailable = true;
      renderQuota();
      throw err;
    });
  }

  function renderQuota() {
    var el = $('quota-remaining');
    if (!el) return;
    if (state.quotaUnavailable) {
      el.textContent = tr('quota.unavailable');
    } else if (state.quotaRemaining === null || isNaN(state.quotaRemaining)) {
      el.textContent = tr('quota.checking');
    } else if (state.quotaMode === 'key') {
      el.textContent = tf('quota.remaining.key', { n: state.quotaRemaining });
    } else {
      el.textContent = tf('quota.remaining', { n: state.quotaRemaining });
    }
  }

  // Meta lookups (stats, disclaimers, solar-term names, surname table,
  // echo hints) are fetched once at startup and cached in memory.
  function loadMeta() {
    return Promise.all([
      apiRequest('/v1/kname/meta'),
      apiRequest('/v1/kname/meta/surnames')
    ]).then(function (parts) {
      var meta = parts[0] || {};
      var surnames = parts[1] || {};
      state.meta = {
        stats: meta.stats || null,
        disclaimers: meta.disclaimers || {},
        jie_en: meta.jie_en || {},
        jie_month_en: meta.jie_month_en || {},
        surnames: surnames.surnames || [],
        echo_hints: surnames.echo_hints || []
      };
      if (state.meta.disclaimers.ko) I18N.ko['footer.disclaimer'] = state.meta.disclaimers.ko;
      if (state.meta.disclaimers.en) I18N.en['footer.disclaimer'] = state.meta.disclaimers.en;
      applyStaticI18n();
    }).catch(function () { /* static fallbacks stay; calculation errors surface on submit */ });
  }

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ------------------------------------------------------------------ i18n */

  var I18N = {
    ko: {
      'doc.title': 'K-Name Studio — 한국 이름 추천 무료 라이브 데모 · k-name-skill',
      'doc.desc': '사주 오행, 음령오행, 영문 음소 음차, 인명용 한자, 원형이정 4격 — k-name-skill의 4개의 뼈대 엔진으로 한국인과 외국인의 한국 이름을 무료로 추천합니다. 로그인 없이 100회까지 무료.',
      'a11y.skip': '본문으로 건너뛰기',
      'a11y.nav': '메뉴',
      'a11y.mode': '모드 선택',
      'a11y.lang': '언어 전환',
      'a11y.lang.ko': '한국어',
      'banner.main': '· 개인·연구 무료 / 상업 사이트·SaaS·API 계약 문의:',
      'banner.sub': 'k-name-skill 오픈소스 공개 준비 중',
      'brand.tag': '한국 이름 스튜디오 · 무료 라이브 데모',
      'nav.how': '엔진 구조',
      'nav.saju': '사주 스튜디오',
      'nav.saju.title': '사주 스튜디오로 이동 (새 창)',
      'hero.kicker': 'k-name-skill 라이브 데모',
      'hero.title': '이름 하나가 인생의 결을 바로잡습니다.',
      'hero.sub': '사주 오행, 음령오행, 영문 음소 음차, 인명용 한자, 원형이정 4격까지. k-name-skill의 4개의 뼈대 엔진으로 한국 이름을 추천합니다.',
      'form.heading': '이름 추천 입력',
      'tab.ko': '한국인',
      'tab.ko.desc': '성씨는 그대로, 이름만 추천',
      'tab.global': '외국인 · 새 이름',
      'tab.global.desc': '성씨와 이름을 함께 추천',
      'form.surname': '성씨 (필수)',
      'form.surname.ph': '김 (또는 Kim)',
      'form.hangryeol': '돌림자 (선택)',
      'form.hangryeol.ph': '예: 재 · 在 · 재(在)',
      'form.hangryeol.hint': '항렬자 1음절. 한글(재)을 넣으면 옆에서 인명용 한자를 고를 수 있고, 한자(在)나 재(在) 직접 입력도 됩니다.',
      'form.hangryeol_readings': '돌림자 음 선택',
      'form.hangryeol_hanja': '돌림자 한자',
      'form.hangryeol_hanja.auto': '한자 자동 (전체 후보)',
      'form.hangryeol_hanja.hint': '돌림자 한글을 입력하면 고를 수 있는 인명용 한자가 여기에 표시됩니다.',
      'hr.hanja.hint.syll': "'{syllable}' 인명용 한자 {n}자 — 자동이면 엔진이 사주·수리로 고르고, 하나를 고르면 그 한자로 고정합니다.",
      'hr.hanja.hint.empty': "'{syllable}' 음으로 쓸 수 있는 인명용 한자가 없습니다. 다른 글자를 입력해 보세요.",
      'hr.hanja.hint.selected': '선택한 한자: {label} — 이 한자로 돌림자를 고정합니다.',
      'hr.hanja.hint.multi': "'{hanja}'은(는) 음이 여러 개입니다. 아래에서 돌림자로 쓸 음을 고르세요.",
      'hr.readings.prompt': "'{hanja}' 음 고르기:",
      'hr.reading.aria': '{syllable}({hanja}) 음으로 선택',
      'form.hangryeol_pos': '돌림자 위치',
      'form.hangryeol_pos.first': '첫째 글자 (재○)',
      'form.hangryeol_pos.second': '둘째 글자 (○현)',
      'form.hangryeol_pos.any': '무관 (둘 다 탐색)',
      'form.given': '이름 (영문) (필수)',
      'form.given.ph': '예: Sophia',
      'form.gsurname': '원래 성 (선택)',
      'form.gsurname.ph': '예: Rivera',
      'form.korean_surname': '한국 성씨 직접 선택 (선택)',
      'form.korean_surname.auto': '자동 추천 (영문 성·뜻 기준)',
      'form.korean_surname.hint': '성씨를 직접 고르면 원래 성·성의 뜻 힌트보다 우선 적용합니다. 한자가 여럿인 성씨(정·유 등)는 한자를 지정하기 전까지 수리(원형이정)를 계산하지 않습니다.',
      'form.surname_meaning': '성의 뜻 힌트 (선택, 영문)',
      'form.surname_meaning.ph': '예: forest',
      'form.audience_foreign': '외국인이 발음하기 쉬운 이름 우대',
      'form.birth': '생년월일 (양력) (필수)',
      'form.time': '출생 시각 (선택)',
      'form.gender': '성별',
      'form.gender.any': '선택 없음',
      'form.gender.female': '여성',
      'form.gender.male': '남성',
      'form.gender.unisex': '중성',
      'form.vibe': '이름 분위기',
      'form.vibe.any': '상관없음',
      'form.vibe.kdrama': '드라마 주인공',
      'form.vibe.kpop': 'K-pop 스타',
      'form.vibe.royal': '전통·학자',
      'form.vibe.native': '순우리말',
      'form.vibe.global': '글로벌',
      'form.script': '이름 종류',
      'form.script.any': '전체 (한자 + 순우리말)',
      'form.script.hanja': '한자 이름만',
      'form.script.native': '순우리말만',
      'form.avoid': '피할 음절 (선택)',
      'form.avoid.ph': '예: 서, 연',
      'form.avoid.hint': '한글 음절을 쉼표로 구분해 입력하세요.',
      'form.advanced': '고급 설정 — 음령오행 표 · 연음 · 획수 기준',
      'form.dialect': '음령오행 표',
      'form.dialect.mainstream': '다수설 (ㅇㅎ=土)',
      'form.dialect.haerye': '해례본 (ㅁㅂㅍ=土)',
      'form.pronunciation': '연음 반영',
      'form.pronunciation.link': '반영 (기본)',
      'form.pronunciation.surface': '표기 그대로',
      'form.strokes': '수리 획수 기준',
      'form.strokes.won': '원획 (기본)',
      'form.strokes.fil': '필획',
      'form.hanja': '성씨 한자 직접 입력 (선택)',
      'form.hanja.ph': '예: 金',
      'form.roman_style': '로마자 표기',
      'form.roman_style.common': '관용 (Kim, Lee)',
      'form.roman_style.revised': '개정 (Gim, I)',
      'form.submit': '이름 추천받기',
      'form.busy': '계산 중…',
      'form.sample': '예시로 채우기',
      'form.privacy': '계산을 위해 생년월일·시각·이름이 API로 전송되며, 서버에 저장하지 않습니다. 이 브라우저에는 익명 ID만 보관합니다.',

      'hint.custom': '표에 없는 성씨입니다. 한글 한 글자면 그대로 추천하고, 수리는 "해당 없음"으로 둡니다.',
      'hint.strokes': '원획 {n}획',
      'hint.meaning': '뜻',

      'how.kicker': 'How it works',
      'how.title': '4개의 뼈대 엔진',
      'how.sub': 'k-name-skill의 4개의 뼈대 알고리즘으로 계산합니다. 계산 엔진은 공개 저장소 밖의 API에서 실행되고, 이 페이지는 결과만 보여 줍니다.',
      'how.p1.t': '이중 모드 + 성씨 3단계',
      'how.p1.d': '한국인은 성씨를 고정하고 이름만 추천합니다. 외국인은 음차 에코(Lee→이, Zhang→장) → 뜻 에코 → 기본 성씨 풀 순으로 성씨와 이름을 함께 고릅니다.',
      'how.p2.t': '사주 4주 → 부족 오행',
      'how.p2.d': '양력 생일로 연·월·일(·시) 간지를 세우고(입춘·12절 경계, 지장간 가중) 오행 분포에서 부족한 오행은 보완, 과다한 오행은 회피합니다. 용신을 확정하지 않는 간이 계산입니다.',
      'how.p3.t': '음차 음소 + 음령오행',
      'how.p3.d': 'sh·ch·th·ph 같은 다중문자를 음소 단위로 초성 에코하고, 초성의 음령오행(ㄱㅋ 木 · ㄴㄷㄹㅌ 火 · ㅇㅎ 土 · ㅅㅈㅊ 金 · ㅁㅂㅍ 水)이 상생하는지 봅니다. 연음 반영이 기본입니다.',
      'how.p4.t': '인명용 한자 + 원형이정 4격',
      'how.p4.d1': '인명용 한자 풀에서 뜻·자원오행·톤으로 음절을 조합하고, 순우리말 이름을 함께 제시합니다. 원격·형격·이격·정격을 81수리 표로 참고 점수화합니다(낮은 가중치).',
      'how.license': 'k-name-skill은 개인·연구·교육 목적에 무료이고, 상업 사이트·SaaS·API에는 사전 서면 계약이 필요합니다. 저장소는 오픈소스 공개 준비 중입니다.',

      'footer.tag': 'k-name-skill 라이브 데모',
      'footer.saju': '사주 스튜디오 — 사주풀이 · 내 이름 진단 · 2027 운세 보기',
      'footer.privacy': '계산을 위해 생년월일·시각·이름이 API로 전송되며 서버에 저장하지 않습니다. 로그인·계정은 없고, 이 브라우저에는 익명 ID만 보관합니다.',
      'footer.disclaimer': '이 스킬은 한국어 이름과 전통 성명학 요소를 문화적으로 안내하는 참고 도구입니다. 작명·개명·운세 판단의 전문 조언이 아닙니다. 수리·오행 해석은 유파에 따라 다릅니다.',

      'res.saju.title': '사주 오행 분석',
      'res.saju.badge3': '3주 · 시주 제외',
      'res.saju.badge4': '4주',
      'res.saju.absent': '생년월일을 넣지 않아 사주 오행 보완 항목을 빼고 계산했습니다.',
      'res.pillar.year': '연주',
      'res.pillar.month': '월주',
      'res.pillar.day': '일주',
      'res.pillar.hour': '시주',
      'res.pillar.excluded': '제외',
      'res.pillar.stem': '천간',
      'res.pillar.branch': '지지',
      'res.term': '월주 기준 절기',
      'res.elements': '오행 분포',
      'res.deficient': '부족 — 보완',
      'res.excess': '과다 — 회피',
      'res.none': '없음',
      'res.primary': '1순위',
      'res.strength': '일간 참고',
      'res.saju_note': '간이 계산이며 유파에 따라 다를 수 있음. 용신을 확정하지 않음.',
      'res.saju.daymaster': '일간 기질',
      'res.saju.season': '태어난 계절',
      'res.saju.balance': '오행 균형과 보완 이유',
      'res.saju.strength': '강점',
      'res.reading': '종합 이름 해설',
      'res.reading.meaning': '글자 뜻',
      'res.reading.saju': '사주 보완',
      'res.reading.sound': '음령오행',
      'res.reading.suri': '수리 4격',
      'res.surname.title': '추천 한국 성씨',
      'res.step.echo': '1단계 · 음차 에코',
      'res.step.echo-partial': '1단계 · 부분 음차 에코',
      'res.step.meaning': '2단계 · 뜻 에코',
      'res.step.default': '3단계 · 기본 성씨 풀',
      'res.step.user_selected': '직접 선택',
      'res.surname.kept': '입력한 성씨 그대로',
      'res.surname.ko.title': '성씨 한자 확인',
      'res.surname.unconfirmed': '한자 미확정 — 수리 미계산',
      'res.surname.candidates': '한자 후보',
      'res.surname.suggested': '후보 1순위 제안 (확정 아님)',
      'res.surname.alternatives': '다른 후보',
      'res.echo.phonetic': '음차 에코',
      'res.echo.cognate': '동원 에코',
      'res.echo.partial': '부분 음차 에코',
      'hint.unconfirmed': '한자 미확정',
      'res.meta.ko': '한국인 모드 · 성씨 {surname}',
      'res.meta.global': '외국인 모드 · {given}',
      'res.candidates.title': '추천 이름',
      'res.candidates.sub': '100점 만점 · 같은 입력이면 같은 결과',
      'res.rank.aria': '{n}순위',
      'res.breakdown': '점수 구성',
      'res.reasons': '추천 근거',
      'res.warnings': '참고 · 주의',
      'res.hanja': '한자 풀이',
      'res.hanja.won': '원',
      'res.hanja.fil': '필',
      'res.native.hint': '뜻 참고 글자',
      'res.native.note': '순우리말 이름입니다 — 한자 이름이 아니며, 글자는 뜻을 참고하라고 붙인 것입니다.',
      'res.hangul_only.note': '한글 전용 이름입니다 — 인명용 한자표에 이 음의 한자가 없어 한자 없이 제시합니다(수리 4격 제외).',
      'res.source.curated': '큐레이션 이름',
      'res.source.native': '순우리말',
      'res.source.dynamic': '인명용 한자 조합',
      'res.gender.male': '남',
      'res.gender.female': '여',
      'res.gender.unisex': '중성',
      'comp.phonetic': '음차·음운 에코',
      'comp.saju': '사주 보완 오행',
      'comp.sound': '음령오행 상생',
      'comp.suri': '수리 4격',
      'comp.meaning': '뜻·톤',
      'comp.fluency': '발음 용이',
      'res.hangryeol.line': "돌림자: '{syllable}' {position} 고정",
      'res.hangryeol.line_any': "돌림자: '{syllable}' 첫째·둘째 글자 모두 탐색",
      'res.hangryeol.pos.first': '첫째 글자',
      'res.hangryeol.pos.second': '둘째 글자',
      'res.hangryeol.hanja': '한자 {hanja}',
      'res.hangryeol.candidates': '한자 후보 {list}',
      'res.hangryeol.native_fallback': '순우리말 대체',
      'res.hangryeol.badge.first': '첫째 글자',
      'res.hangryeol.badge.second': '둘째 글자',
      'res.save_card': '이름 카드 저장',
      'res.save_stamp': '도장 PNG 저장',
      'res.copy_share': '공유 문구 복사',
      'res.copied': '복사됐어요',
      'res.select_name': '이 이름 선택',
      'res.selected': '선택됨',
      'res.show_more': '이름 더 보기 (+5개)',
      'res.shown_count': '{shown} / {total}개 표시 중',
      'res.more_done': '모든 후보를 다 봤어요',
      'stamp.bar.aria': '도장 꾸미기',
      'stamp.shape': '모양',
      'stamp.shape.aria': '도장 모양',
      'stamp.shape.square': '사각',
      'stamp.shape.circle': '원형',
      'stamp.shape.octagon': '팔각',
      'stamp.font': '서체',
      'stamp.font.aria': '도장 서체',
      'stamp.font.serif': '명조',
      'stamp.font.songmyung': '송명',
      'stamp.font.brush': '붓글씨',
      'stamp.text': '글자',
      'stamp.text.aria': '도장 글자',
      'stamp.text.hangul': '한글(인)',
      'stamp.text.hanja': '한자',
      'stamp.text.hanja_native': '순우리말 이름은 한글 도장만 쓸 수 있습니다.',
      'stamp.native_only': '순우리말 — 한글 전용',
      'stamp.preview.aria': '낙관 도장 미리보기',

      'err.NO_SURNAME': '성씨를 입력해 주세요. (예: 김)',
      'err.NO_GIVEN': '영문 이름을 입력해 주세요. (예: Sophia)',
      'err.BAD_SURNAME': '성씨는 한글 한 글자(예: 김) 또는 표에 있는 로마자(예: Kim)여야 합니다.',
      'err.BAD_HANJA': '성씨 한자는 한 글자만 넣을 수 있습니다(예: 金).',
      'err.BAD_KOREAN_SURNAME': '지원하는 한국 성씨 목록에서 골라 주세요 (예: 김, 박, 정).',
      'err.BAD_TIME': '출생 시각은 생년월일을 넣었을 때만 쓸 수 있습니다.',
      'err.BAD_BIRTH': '생년월일을 다시 확인해 주세요. (양력 1900~2100년)',
      'err.BAD_GIVEN': '영문 이름을 입력해 주세요. (예: Sophia)',
      'err.EMPTY_POOL': '조건을 모두 적용하면 남는 이름이 없습니다. 성별·이름 종류·피할 음절을 줄여 보세요.',
      'err.BAD_TIME_FORMAT': '출생 시각은 HH:MM 형식(00:00~23:59)으로 입력해 주세요.',
      'err.BAD_HANGRYEOL': '돌림자를 확인해 주세요. 한글(재), 한자(在), 또는 재(在) 형식의 한 글자만 입력할 수 있습니다.',
      'err.hangryeol.format': '돌림자는 한글(재), 한자(在), 또는 재(在) 형식으로 한 글자만 입력해 주세요.',
      'err.hangryeol.no_hanja': '해당 돌림자로 쓸 수 있는 인명용 한자가 없습니다. 다른 글자를 입력해 보세요.',
      'err.hangryeol.empty': '돌림자 조건으로 만들 수 있는 이름이 없습니다. 위치를 무관으로 바꾸거나 다른 조건을 줄여 보세요.',
      'err.hangryeol.mismatch': '돌림자 한글 음과 한자가 맞지 않습니다. 재(在)처럼 음에 맞는 한자로 입력해 주세요.',
      'err.hangryeol.ambiguous': '음이 여러 개인 한자입니다. 재(在)처럼 한글과 한자를 함께 입력해 주세요.',
      'err.GENERIC': '계산 중 문제가 생겼습니다. 입력값을 확인해 주세요.',
      'err.RATE_LIMITED': '요청이 너무 잦아요. 잠시 후 다시 시도해 주세요.',
      'err.NETWORK': '계산 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.',
      'err.INVALID_KEY': 'API 키가 올바르지 않습니다. 키를 다시 확인해 주세요.',
      'err.KEY_INACTIVE': '이 API 키는 더 이상 쓸 수 없습니다.',
      'err.KEY_EXPIRED': '이 API 키는 만료됐습니다.',
      'err.KEY_SCOPE': '이 API 키는 이 사이트에서 쓸 수 없습니다.',
      'err.INVALID_EMAIL': '이메일 주소를 확인해 주세요.',
      'err.TRIAL_NOT_EXHAUSTED': '아직 무료 체험이 남아 있습니다.',

      'quota.aria': '무료 체험 안내',
      'quota.notice': '지금은 안내 없이 바로 쓸 수 있습니다. 100회까지 무료 · 로그인 없음 · 이 사이트에서 100회(사주 스튜디오와 따로 셈)',
      'quota.remaining': '남은 무료 체험 {n}회',
      'quota.remaining.key': 'API 키 남은 횟수 {n}회',
      'quota.checking': '남은 무료 체험 확인 중…',
      'quota.unavailable': '남은 횟수를 확인할 수 없습니다',
      'claim.title': '무료 체험 100회를 다 쓰셨습니다',
      'claim.desc': '이메일을 넣으면 무료 API 키(100회, 사주 스튜디오와 공용)를 바로 발급해 드립니다.',
      'claim.email': '이메일',
      'claim.email.ph': '예: you@example.com',
      'claim.submit': '무료 API 키 받기',
      'claim.busy': '발급 중…',
      'claim.key.title': '무료 API 키가 발급됐습니다',
      'claim.key.once': '이 키는 다시 보이지 않습니다. 복사해서 안전하게 보관해 주세요.',
      'claim.key.copy': '키 복사',
      'claim.key.applied': '이 키를 넣으면 계속 쓸 수 있습니다. 지금 이 화면에는 이미 적용해 뒀으니, 이름 추천을 다시 눌러 보세요.',
      'claim.key.input': '이미 받은 키가 있으면 여기에 넣으세요',
      'claim.key.ph': 'ck_free_…',
      'claim.key.apply': '키 적용',
      'claim.key.applied.toast': '키가 적용됐습니다. 이름 추천을 다시 눌러 보세요.'
    },
    en: {
      'doc.title': 'K-Name Studio — Free Korean name generator demo · k-name-skill',
      'doc.desc': 'Birth-date five elements, Korean sound-element harmony, English phonetic echo, given-name Hanja and 4-grid numerology — the four-pillar engine of k-name-skill recommends Korean names. Free for up to 100 calculations, no sign-up.',
      'a11y.skip': 'Skip to content',
      'a11y.nav': 'Menu',
      'a11y.mode': 'Mode',
      'a11y.lang': 'Switch language',
      'a11y.lang.ko': 'KO',
      'banner.main': '· Free for personal & research use / Commercial website · SaaS · API licensing:',
      'banner.sub': 'k-name-skill open-source release in preparation',
      'brand.tag': 'Korean Name Studio · free live demo',
      'nav.how': 'How it works',
      'nav.saju': 'Saju Studio',
      'nav.saju.title': 'Open Saju Studio (new tab)',
      'hero.kicker': 'k-name-skill live demo',
      'hero.title': 'The right name sets the course of a life.',
      'hero.sub': 'Birth-date five elements, Korean sound-element harmony, English phonetic echo, inmyeong-yong Hanja and 4-grid numerology — the four-pillar engine of k-name-skill recommends Korean names.',
      'form.heading': 'Name recommendation input',
      'tab.ko': 'Korean',
      'tab.ko.desc': 'Keep your surname, get given names',
      'tab.global': 'Global · New name',
      'tab.global.desc': 'Surname and given name together',
      'form.surname': 'Surname (required)',
      'form.surname.ph': 'e.g. Kim',
      'form.hangryeol': 'Generational syllable / hangryeol (optional)',
      'form.hangryeol.ph': 'e.g. Jae / 在 / Jae(在)',
      'form.hangryeol.hint': 'One generational syllable. Type the Hangul syllable (or enter Hanja like 在 or Jae(在) directly) and pick the naming Hanja beside it — the other syllable is composed from the birth elements, sound harmony and numerology.',
      'form.hangryeol_readings': 'Choose the hangryeol reading',
      'form.hangryeol_hanja': 'Generational Hanja',
      'form.hangryeol_hanja.auto': 'Automatic (all Hanja)',
      'form.hangryeol_hanja.hint': 'Type the generational syllable to see the available naming Hanja here.',
      'hr.hanja.hint.syll': "{n} naming Hanja for '{syllable}' — Automatic lets the engine pick the best Hanja from birth elements and numerology; picking one fixes it.",
      'hr.hanja.hint.empty': "No naming Hanja is read '{syllable}'. Try another syllable.",
      'hr.hanja.hint.selected': 'Selected: {label} — the generational Hanja is fixed to this character.',
      'hr.hanja.hint.multi': "'{hanja}' has multiple readings. Choose the hangryeol syllable below.",
      'hr.readings.prompt': "Choose the reading of {hanja}:",
      'hr.reading.aria': 'Choose the reading {syllable} for {hanja}',
      'form.hangryeol_pos': 'Position',
      'form.hangryeol_pos.first': 'First syllable',
      'form.hangryeol_pos.second': 'Second syllable',
      'form.hangryeol_pos.any': 'Either syllable (both)',
      'form.given': 'Given name (English) (required)',
      'form.given.ph': 'e.g. Sophia',
      'form.gsurname': 'Original surname (optional)',
      'form.gsurname.ph': 'e.g. Rivera',
      'form.korean_surname': 'Choose a Korean surname (optional)',
      'form.korean_surname.auto': 'Automatic (from sound / meaning)',
      'form.korean_surname.hint': 'Choosing a surname here takes priority over the original surname and meaning hint. Homophonous surnames (e.g. Jung, Yoo) skip 4-grid numerology until a Hanja is specified.',
      'form.surname_meaning': 'Surname meaning hint (optional)',
      'form.surname_meaning.ph': 'e.g. forest',
      'form.audience_foreign': 'Favor names that are easy for non-Korean speakers to pronounce',
      'form.birth': 'Birth date (solar calendar) (required)',
      'form.time': 'Birth time (optional)',
      'form.gender': 'Gender',
      'form.gender.any': 'Not specified',
      'form.gender.female': 'Female',
      'form.gender.male': 'Male',
      'form.gender.unisex': 'Unisex',
      'form.vibe': 'Name mood',
      'form.vibe.any': 'Any',
      'form.vibe.kdrama': 'K-drama lead',
      'form.vibe.kpop': 'K-pop star',
      'form.vibe.royal': 'Royal scholar',
      'form.vibe.native': 'Pure Korean',
      'form.vibe.global': 'Global',
      'form.script': 'Name script',
      'form.script.any': 'All (Hanja + pure Korean)',
      'form.script.hanja': 'Hanja names only',
      'form.script.native': 'Pure Korean only',
      'form.avoid': 'Syllables to avoid (optional)',
      'form.avoid.ph': 'Syllables to avoid',
      'form.avoid.hint': 'Type the Hangul syllables themselves, separated by commas.',
      'form.advanced': 'Advanced — sound table · linking · stroke basis',
      'form.dialect': 'Sound-element table',
      'form.dialect.mainstream': 'Common (ng/h = Earth)',
      'form.dialect.haerye': 'Haeryebon (m/b/p = Earth)',
      'form.pronunciation': 'Linking (pronunciation)',
      'form.pronunciation.link': 'Applied (default)',
      'form.pronunciation.surface': 'As spelled',
      'form.strokes': 'Numerology stroke basis',
      'form.strokes.won': 'Won (original, default)',
      'form.strokes.fil': 'Fil (actual strokes)',
      'form.hanja': 'Surname Hanja override (optional)',
      'form.hanja.ph': 'e.g. 金',
      'form.roman_style': 'Romanization',
      'form.roman_style.common': 'Common (Kim, Lee)',
      'form.roman_style.revised': 'Revised (Gim, I)',
      'form.submit': 'Find names',
      'form.busy': 'Calculating…',
      'form.sample': 'Fill an example',
      'form.privacy': 'Your birth date, time and name are sent to the API for the calculation and are not stored on the server. This browser keeps only an anonymous ID.',

      'hint.custom': 'Not in the 25-surname table — one Hangul syllable is accepted as is; numerology is not applicable.',
      'hint.strokes': '{n} won strokes',
      'hint.meaning': 'meaning',

      'how.kicker': 'How it works',
      'how.title': 'The four-pillar engine',
      'how.sub': 'Calculated with the four-pillar algorithm of k-name-skill. The engine runs in an API outside this public repository; this page only shows the results.',
      'how.p1.t': 'Dual mode + 3-step surname engine',
      'how.p1.d': 'Koreans keep their surname and get given names only. For non-Koreans the surname and given name are chosen together: phonetic echo (Lee to I, Zhang to Jang) → meaning echo → default surname pool.',
      'how.p2.t': 'Saju 4 pillars → deficient element',
      'how.p2.d': 'Year, month, day (and hour) pillars from the solar birth date, with the ipchun and 12 solar-term boundaries and hidden-stem weights. Deficient elements are supplemented and excess ones avoided. A simplified reading — it does not determine a yongsin.',
      'how.p3.t': 'Phonetic echo + sound elements',
      'how.p3.d': 'Multi-letter units such as sh·ch·th·ph are matched as onsets and echoed into Korean syllables, then checked for sound-element harmony by initial consonant (g/k Wood · n/d/r/t Fire · ng/h Earth · s/j/ch Metal · m/b/p Water). Linking is applied by default.',
      'how.p4.t': 'Inmyeong-yong Hanja + 4-grid numerology',
      'how.p4.d1': 'Syllables are composed from the inmyeong-yong Hanja pool by meaning, element and tone, alongside pure Korean names. Won, Hyeong, I and Jeong grids are scored against the 81-numerology table at low weight.',
      'how.license': 'k-name-skill is free for personal, research and educational use; commercial websites, SaaS and APIs require a prior written agreement. The skill repository is being prepared for open-source release.',

      'footer.tag': 'k-name-skill live demo',
      'footer.saju': 'Saju Studio — saju reading, name check, 2027 fortune',
      'footer.privacy': 'Your birth date, time and name are sent to the API for the calculation and are not stored on the server. No sign-up or account; this browser keeps only an anonymous ID.',
      'footer.disclaimer': 'This skill is a cultural reference for Korean names and traditional naming elements. It is not professional naming, legal, or fortune-telling advice; numerology and five-element readings differ between schools.',

      'res.saju.title': 'Five-element balance (saju)',
      'res.saju.badge3': '3 pillars · hour excluded',
      'res.saju.badge4': '4 pillars',
      'res.saju.absent': 'No birth date was entered, so birth-element weighting was left out of the score.',
      'res.pillar.year': 'Year',
      'res.pillar.month': 'Month',
      'res.pillar.day': 'Day',
      'res.pillar.hour': 'Hour',
      'res.pillar.excluded': 'excluded',
      'res.pillar.stem': 'stem',
      'res.pillar.branch': 'branch',
      'res.term': 'Month pillar solar term',
      'res.elements': 'Five-element distribution',
      'res.deficient': 'Deficient — supplement',
      'res.excess': 'Excess — avoid',
      'res.none': 'none',
      'res.primary': 'primary',
      'res.strength': 'Day master',
      'res.saju_note': 'Simplified calculation; schools may differ. No yongsin is determined.',
      'res.saju.daymaster': 'Day master',
      'res.saju.season': 'Season of birth',
      'res.saju.balance': 'Element balance & why',
      'res.saju.strength': 'Strengths',
      'res.reading': 'Name reading',
      'res.reading.meaning': 'Characters',
      'res.reading.saju': 'Saju balance',
      'res.reading.sound': 'Sound elements',
      'res.reading.suri': 'Numerology',
      'res.surname.title': 'Recommended Korean surname',
      'res.step.echo': 'Step 1 · phonetic echo',
      'res.step.echo-partial': 'Step 1 · partial phonetic echo',
      'res.step.meaning': 'Step 2 · meaning echo',
      'res.step.default': 'Step 3 · default surname pool',
      'res.step.user_selected': 'Your selection',
      'res.surname.kept': 'surname kept as entered',
      'res.surname.ko.title': 'Surname Hanja',
      'res.surname.unconfirmed': 'Hanja unconfirmed — numerology not calculated',
      'res.surname.candidates': 'Hanja candidates',
      'res.surname.suggested': 'Suggested first candidate (not a confirmation)',
      'res.surname.alternatives': 'Other candidates',
      'res.echo.phonetic': 'phonetic echo',
      'res.echo.cognate': 'cognate echo',
      'res.echo.partial': 'partial echo',
      'hint.unconfirmed': 'Hanja unconfirmed',
      'res.meta.ko': 'Korean mode · surname {surname}',
      'res.meta.global': 'Global mode · {given}',
      'res.candidates.title': 'Recommended names',
      'res.candidates.sub': 'Scored out of 100 · same input, same result',
      'res.rank.aria': 'rank {n}',
      'res.breakdown': 'Score breakdown',
      'res.reasons': 'Why this name',
      'res.warnings': 'Notes & cautions',
      'res.hanja': 'Hanja',
      'res.hanja.won': 'won',
      'res.hanja.fil': 'fil',
      'res.native.hint': 'Meaning reference',
      'res.native.note': 'This is a pure Korean name — not a Hanja name. The character is a meaning reference only.',
      'res.hangul_only.note': 'A Hangul-only name — the inmyeong-yong Hanja table has no character for this syllable, so it is shown without Hanja (4-grid numerology excluded).',
      'res.source.curated': 'Curated name',
      'res.source.native': 'Pure Korean',
      'res.source.dynamic': 'Hanja composition',
      'res.gender.male': 'male',
      'res.gender.female': 'female',
      'res.gender.unisex': 'unisex',
      'comp.phonetic': 'Phonetic echo',
      'comp.saju': 'Birth-element balance',
      'comp.sound': 'Sound-element harmony',
      'comp.suri': '4-grid numerology',
      'comp.meaning': 'Meaning & tone',
      'comp.fluency': 'Pronunciation ease',
      'res.hangryeol.line': "Generational syllable (hangryeol): '{syllable}' fixed as the {position}",
      'res.hangryeol.line_any': "Generational syllable (hangryeol): '{syllable}' in either syllable",
      'res.hangryeol.pos.first': 'first syllable',
      'res.hangryeol.pos.second': 'second syllable',
      'res.hangryeol.hanja': 'Hanja: {hanja}',
      'res.hangryeol.candidates': 'Hanja candidates: {list}',
      'res.hangryeol.native_fallback': 'pure Korean fallback',
      'res.hangryeol.badge.first': 'first syllable',
      'res.hangryeol.badge.second': 'second syllable',
      'res.save_card': 'Save name card',
      'res.save_stamp': 'Save stamp PNG',
      'res.copy_share': 'Copy share text',
      'res.copied': 'Copied',
      'res.select_name': 'Select this name',
      'res.selected': 'Selected',
      'res.show_more': 'Show more names (+5)',
      'res.shown_count': '{shown} of {total} shown',
      'res.more_done': 'All candidates are shown',
      'stamp.bar.aria': 'Stamp style',
      'stamp.shape': 'Shape',
      'stamp.shape.aria': 'Stamp shape',
      'stamp.shape.square': 'Square',
      'stamp.shape.circle': 'Circle',
      'stamp.shape.octagon': 'Octagon',
      'stamp.font': 'Font',
      'stamp.font.aria': 'Stamp font',
      'stamp.font.serif': 'Serif',
      'stamp.font.songmyung': 'Song Myung',
      'stamp.font.brush': 'Brush',
      'stamp.text': 'Text',
      'stamp.text.aria': 'Stamp text',
      'stamp.text.hangul': 'Hangul',
      'stamp.text.hanja': 'Hanja',
      'stamp.text.hanja_native': 'Pure Korean names can use only the Hangul stamp.',
      'stamp.native_only': 'Pure Korean — Hangul only',
      'stamp.preview.aria': 'Korean seal preview',

      'err.NO_SURNAME': 'Please enter a surname. (e.g. Kim)',
      'err.NO_GIVEN': 'Please enter an English given name. (e.g. Sophia)',
      'err.BAD_SURNAME': 'Surname must be one Hangul syllable or a romanized name from the table (e.g. Kim).',
      'err.BAD_HANJA': 'Surname Hanja must be a single character (e.g. 金).',
      'err.BAD_KOREAN_SURNAME': 'Please choose a Korean surname from the list (e.g. Kim, Park, Jung).',
      'err.BAD_TIME': 'A birth time can be used only together with a birth date.',
      'err.BAD_BIRTH': 'Please enter a real birth date as YYYY-MM-DD (solar calendar, 1900–2100).',
      'err.BAD_GIVEN': 'Please enter an English given name. (e.g. Sophia)',
      'err.EMPTY_POOL': 'No names remain after all filters. Try relaxing gender, name script or avoided syllables.',
      'err.BAD_TIME_FORMAT': 'Please enter the birth time as HH:MM (00:00–23:59), or leave it blank.',
      'err.BAD_HANGRYEOL': 'Please check the generational syllable: enter one syllable as Hangul, Hanja, or syllable(Hanja) — for example Jae, 在, or Jae(在).',
      'err.hangryeol.format': 'Enter one generational syllable as Hangul, Hanja, or syllable(Hanja) — for example Jae, 在, or Jae(在).',
      'err.hangryeol.no_hanja': 'No usable given-name Hanja was found for that generational syllable. Try a different syllable.',
      'err.hangryeol.empty': 'No names can be built with that generational syllable. Try the either-syllable position or relax other filters.',
      'err.hangryeol.mismatch': 'The generational syllable and its Hanja do not match. Enter a Hanja read with that syllable, for example Jae(在).',
      'err.hangryeol.ambiguous': 'That Hanja has multiple readings. Enter syllable(Hanja) together, for example Jae(在).',
      'err.GENERIC': 'Something went wrong while calculating. Please check the inputs.',
      'err.RATE_LIMITED': 'Too many requests. Please wait a moment and try again.',
      'err.NETWORK': 'Could not reach the calculation server. Please try again shortly.',
      'err.INVALID_KEY': 'That API key is not valid. Please check the key.',
      'err.KEY_INACTIVE': 'That API key can no longer be used.',
      'err.KEY_EXPIRED': 'That API key has expired.',
      'err.KEY_SCOPE': 'That API key cannot be used on this site.',
      'err.INVALID_EMAIL': 'Please check the email address.',
      'err.TRIAL_NOT_EXHAUSTED': 'Free trial calculations still remain.',

      'quota.aria': 'Free trial',
      'quota.notice': 'You can start right away — free for up to 100 calculations · no sign-up · 100 on this site (counted separately from Saju Studio)',
      'quota.remaining': 'Free trial remaining: {n}',
      'quota.remaining.key': 'API key remaining: {n}',
      'quota.checking': 'Checking remaining free trial…',
      'quota.unavailable': 'Could not check the remaining count',
      'claim.title': 'You have used all 100 free trial calculations',
      'claim.desc': 'Enter your email and we will issue a free API key right away (100 calculations, shared with Saju Studio).',
      'claim.email': 'Email',
      'claim.email.ph': 'e.g. you@example.com',
      'claim.submit': 'Get my free API key',
      'claim.busy': 'Issuing…',
      'claim.key.title': 'Your free API key is ready',
      'claim.key.once': 'This key will not be shown again. Copy it and keep it somewhere safe.',
      'claim.key.copy': 'Copy key',
      'claim.key.applied': 'Enter this key to keep going. It is already applied on this page, so just run the name search again.',
      'claim.key.input': 'Already have a key? Enter it here',
      'claim.key.ph': 'ck_free_…',
      'claim.key.apply': 'Apply key',
      'claim.key.applied.toast': 'Key applied. Run the name search again.'
    }
  };

  function tr(key) {
    var d = I18N[state.lang] || I18N.ko;
    if (d[key] !== undefined) return d[key];
    return key; // never leak the other language's UI text
  }
  function tf(key, vars) {
    var s = tr(key);
    if (!vars) return s;
    Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  }

  var EL_HANJA = { wood: '木', fire: '火', earth: '土', metal: '金', water: '水' };
  var EL_KO = { wood: '목', fire: '화', earth: '토', metal: '금', water: '수' };
  var EL_EN = { wood: 'Wood', fire: 'Fire', earth: 'Earth', metal: 'Metal', water: 'Water' };
  var GAN_EL = { '甲': 'wood', '乙': 'wood', '丙': 'fire', '丁': 'fire', '戊': 'earth', '己': 'earth', '庚': 'metal', '辛': 'metal', '壬': 'water', '癸': 'water' };
  var JI_EL = { '子': 'water', '丑': 'earth', '寅': 'wood', '卯': 'wood', '辰': 'earth', '巳': 'fire', '午': 'fire', '未': 'earth', '申': 'metal', '酉': 'metal', '戌': 'earth', '亥': 'water' };
  var ELEMENTS = ['wood', 'fire', 'earth', 'metal', 'water'];

  function elLabel(e) {
    return state.lang === 'en' ? (EL_EN[e] + ' ' + EL_HANJA[e]) : (EL_HANJA[e] + ' ' + EL_KO[e]);
  }

  /* ------------------------------------------------------------------ saju reading data */

  // Ten heavenly stems as Day Master (일간) — temperament, image and strengths.
  var DAY_MASTER = {
    '甲': {
      rom: 'Gap', yy: 'Yang', el: 'wood',
      ko: { image: '큰 나무', desc: '곧게 하늘로 뻗는 큰 나무처럼, 목표를 세우면 곧은 길로 밀고 나가는 기질입니다. 성장하려는 기운이 크고, 주변에 그늘을 드리워 사람을 품는 넉넉함이 있습니다.', strength: '큰 그림을 보는 기획력과 앞장서는 리더십, 끝까지 밀고 나가는 추진력' },
      en: { image: 'tall tree', desc: 'Like a tall tree reaching straight for the sky, a person born on a 甲 day moves along a straight path once a goal is set. The drive to grow is strong, with the generosity to shelter others in its shade.', strength: 'big-picture planning, leadership that steps forward, and steady drive' }
    },
    '乙': {
      rom: 'Eul', yy: 'Yin', el: 'wood',
      ko: { image: '덩굴과 화초', desc: '덩굴과 화초가 바람에 따라 유연하게 자라듯, 부드럽고 섬세하게 주변과 어울리는 기질입니다. 겉은 여리지만 어려움 속에서도 끈질기게 살아남는 유연함이 있습니다.', strength: '유연한 적응력과 끈기, 사람의 마음을 읽는 섬세함' },
      en: { image: 'vine and flower', desc: 'Like a vine or flower bending with the wind, a person born on a 乙 day is gentle, delicate and attuned to their surroundings. Soft on the outside, they have the flexibility to endure and keep growing.', strength: 'adaptive flexibility, persistence, and sensitivity to people' }
    },
    '丙': {
      rom: 'Byeong', yy: 'Yang', el: 'fire',
      ko: { image: '태양', desc: '태양이 온 세상을 비추듯, 밝고 열정적인 기질입니다. 솔직하고 표현이 분명해 주변 분위기를 환하게 밝히며, 먼저 다가가는 사교성이 있습니다.', strength: '사람을 밝히는 에너지와 솔직한 표현력, 시원한 추진력' },
      en: { image: 'sun', desc: 'Like the sun lighting the whole world, a person born on a 丙 day is bright and passionate. Honest and expressive, they brighten the mood around them and reach out to people first.', strength: 'energy that lifts others, candid expression, and bold drive' }
    },
    '丁': {
      rom: 'Jeong', yy: 'Yin', el: 'fire',
      ko: { image: '촛불과 등불', desc: '어둠 속 촛불처럼 은은하지만 꺼지지 않는 열정을 가진 기질입니다. 겉으로는 차분해 보여도 안쪽에 집중력과 섬세한 감각이 살아 있습니다.', strength: '한 곳을 깊게 비추는 집중력, 섬세한 배려와 직관' },
      en: { image: 'candle flame', desc: 'Like a candle in the dark, a person born on a 丁 day holds a quiet warmth that does not easily go out. Calm on the surface, they keep deep focus and a delicate inner sense.', strength: 'deep focus, considerate care, and intuition' }
    },
    '戊': {
      rom: 'Mu', yy: 'Yang', el: 'earth',
      ko: { image: '큰 산과 대지', desc: '큰 산이나 넓은 대지처럼 묵직하고 듬직한 기질입니다. 쉽게 흔들리지 않는 안정감으로 사람을 품고, 맡은 일을 끝까지 지켜냅니다.', strength: '흔들리지 않는 안정감과 책임감, 사람을 중재하는 포용력' },
      en: { image: 'mountain', desc: 'Like a mountain or a broad plain, a person born on a 戊 day is solid and dependable. Steady and hard to shake, they shelter people and see responsibilities through.', strength: 'steadiness, responsibility, and a mediating embrace' }
    },
    '己': {
      rom: 'Gi', yy: 'Yin', el: 'earth',
      ko: { image: '기름진 밭', desc: '곡식을 키우는 기름진 밭처럼 부드럽고 실용적인 기질입니다. 현실 감각이 좋고, 주변 사람을 돌보며 자라게 하는 힘이 있습니다.', strength: '현실적인 감각, 사람을 살리는 배려와 조율 능력' },
      en: { image: 'garden field', desc: 'Like fertile soil that feeds the harvest, a person born on a 己 day is gentle and practical. Grounded in reality, they have a way of caring for people and helping them grow.', strength: 'practical sense, nurturing care, and skill at harmonizing' }
    },
    '庚': {
      rom: 'Gyeong', yy: 'Yang', el: 'metal',
      ko: { image: '무쇠와 칼', desc: '단단한 무쇠와 날카로운 칼처럼 결단력 있고 의리가 강한 기질입니다. 옳고 그름이 분명하고, 한번 정한 일은 물러서지 않는 추진력이 있습니다.', strength: '맺고 끊는 결단력과 의리, 목표를 향한 강한 추진력' },
      en: { image: 'steel blade', desc: 'Like forged steel and a sharp blade, a person born on a 庚 day is decisive and loyal. With a clear sense of right and wrong, they push a decision through without backing down.', strength: 'decisiveness, loyalty, and strong follow-through' }
    },
    '辛': {
      rom: 'Sin', yy: 'Yin', el: 'metal',
      ko: { image: '보석과 진주', desc: '빛을 받아 반짝이는 보석처럼 섬세하고 세련된 감각을 지닌 기질입니다. 눈썰미가 좋고, 작은 결까지 다듬으려는 완성도에 대한 자존심이 있습니다.', strength: '정교한 완성도와 세련된 심미안, 예리한 판단력' },
      en: { image: 'jewel', desc: 'Like a jewel catching the light, a person born on a 辛 day is refined and finely tuned. Keenly observant, they take pride in finishing every small detail.', strength: 'craftsmanship, aesthetic sense, and sharp judgment' }
    },
    '壬': {
      rom: 'Im', yy: 'Yang', el: 'water',
      ko: { image: '바다와 큰 강', desc: '넓은 바다와 큰 강처럼 마음이 넓고 흐름을 읽는 지혜가 있는 기질입니다. 포부가 크고, 상황에 맞춰 유연하게 나아가는 힘이 있습니다.', strength: '큰 흐름을 읽는 지혜와 포용력, 유연한 추진력' },
      en: { image: 'ocean and great river', desc: 'Like the sea and a great river, a person born on a 壬 day has a broad mind and the wisdom to read the flow. Ambitious, they move forward flexibly as situations change.', strength: 'wisdom to see the bigger flow, openness, and flexible drive' }
    },
    '癸': {
      rom: 'Gye', yy: 'Yin', el: 'water',
      ko: { image: '이슬과 샘물', desc: '이슬과 샘물처럼 조용하고 맑은 기질입니다. 생각이 깊고 공감이 섬세하며, 눈에 띄지 않아도 꾸준히 흐르는 힘이 있습니다.', strength: '섬세한 관찰력과 공감력, 조용히 꾸준한 지혜' },
      en: { image: 'dew and spring water', desc: 'Like dew and a clear spring, a person born on a 癸 day is quiet and clear. A deep thinker with delicate empathy, they keep flowing steadily even when unnoticed.', strength: 'fine observation, empathy, and quiet, steady wisdom' }
    }
  };

  // Month branch (월지) → season: 寅卯辰 spring · 巳午未 summer · 申酉戌 autumn · 亥子丑 winter.
  var SEASON_OF_BRANCH = { '寅': 'spring', '卯': 'spring', '辰': 'spring', '巳': 'summer', '午': 'summer', '未': 'summer', '申': 'autumn', '酉': 'autumn', '戌': 'autumn', '亥': 'winter', '子': 'winter', '丑': 'winter' };
  var SEASON_NAME = { spring: { ko: '봄', en: 'Spring' }, summer: { ko: '여름', en: 'Summer' }, autumn: { ko: '가을', en: 'Autumn' }, winter: { ko: '겨울', en: 'Winter' } };
  var SEASON_LINE = {
    spring: { ko: '봄은 싹이 트고 자라는 계절 — 새것을 시작하고 뻗어 나가는 기운이 강한 때입니다.', en: 'Spring is when life sprouts and grows — a time with a strong drive to begin and branch out.' },
    summer: { ko: '여름은 양기가 한껏 오르는 계절 — 뜨거운 열정과 표현, 활발한 활동의 기운이 넘칩니다.', en: 'Summer is when yang energy peaks — abundant warmth, expression and lively activity.' },
    autumn: { ko: '가을은 거두어들이고 정리하는 계절 — 결실을 맺고 단단하게 마무리하는 기운이 강합니다.', en: 'Autumn is the season to gather and settle — a time of fruition and firm completion.' },
    winter: { ko: '겨울은 감추고 저장하는 계절 — 조용히 안을 채우며 지혜를 쌓는 기운이 깃듭니다.', en: 'Winter is the season to store and conserve — energy turns inward to gather wisdom.' }
  };

  function elTag(e) {
    if (!e) return '';
    return state.lang === 'en' ? (EL_EN[e] + ' (' + EL_HANJA[e] + ')') : (EL_HANJA[e] + '(' + EL_KO[e] + ')');
  }
  // Romanization comes from GET /v1/kname/meta/romanize and is cached;
  // rendering uses the cache and fills misses in the background.
  function fetchRomanized(str) {
    if (state.romanCache[str] !== undefined) return Promise.resolve(state.romanCache[str]);
    return apiRequest('/v1/kname/meta/romanize?s=' + encodeURIComponent(str)).then(function (data) {
      state.romanCache[str] = (data && data.romanized) || '';
      return state.romanCache[str];
    }).catch(function () { return ''; });
  }
  function romSyllable(s) {
    var str = String(s == null ? '' : s);
    if (state.lang !== 'en') return str;
    if (state.romanCache[str] !== undefined) return state.romanCache[str];
    fetchRomanized(str).then(function () {
      if (state.lang === 'en' && state.last) renderResults(false);
    });
    return '';
  }
  // Pre-fetch romanization for every syllable a result render will ask for.
  function ensureRomanized(result) {
    if (state.lang !== 'en' || !result) return Promise.resolve();
    var want = {};
    (result.candidates || []).forEach(function (c) {
      String(c.full_hangul || '').split('').forEach(function (ch) { want[ch] = true; });
      (c.hanja_info || []).forEach(function (h) {
        (h.reading || []).forEach(function (r) { want[r] = true; });
      });
    });
    if (result.hangryeol && result.hangryeol.syllable) want[result.hangryeol.syllable] = true;
    return Promise.all(Object.keys(want).map(fetchRomanized));
  }
  function lowerFirst(s) { s = String(s || ''); return s ? s.charAt(0).toLowerCase() + s.slice(1) : s; }
  function hasBatchim(ch) {
    if (!ch) return false;
    var code = ch.charCodeAt(0);
    if (code < 0xAC00 || code > 0xD7A3) return false;
    return (code - 0xAC00) % 28 !== 0;
  }
  function koJoinQuoted(items) {
    if (!items.length) return '';
    if (items.length === 1) return "'" + items[0] + "'";
    var out = "'" + items[0] + "'";
    for (var i = 1; i < items.length - 1; i++) out += ", '" + items[i] + "'";
    var prevLast = items[items.length - 2];
    out += (hasBatchim(String(prevLast).slice(-1)) ? '과' : '와') + " '" + items[items.length - 1] + "'";
    return out;
  }
  function enQuotedAnd(items) {
    if (!items.length) return '';
    if (items.length === 1) return '"' + items[0] + '"';
    return items.slice(0, -1).map(function (x) { return '"' + x + '"'; }).join(', ') + ' and "' + items[items.length - 1] + '"';
  }
  function joinEls(list) {
    var l = list || [];
    if (!l.length) return '';
    if (state.lang === 'en') {
      var parts = l.map(elTag);
      if (parts.length === 1) return parts[0];
      return parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
    }
    return l.map(elTag).join(' · ');
  }
  function shortMeaningEn(m) {
    var t = String(m || '').split(';')[0].trim();
    return t || String(m || '');
  }
  function pctOf(v) { return Math.round((Number(v) || 0) * 100) + '%'; }

  function buildBalancePanel(saju) {
    var lang = state.lang;
    var defi = saju.deficient_ordered || [];
    var exc = saju.excess || [];
    var els = saju.elements || {};
    var ratios = saju.ratios || {};
    var top = [], maxR = -1;
    ELEMENTS.forEach(function (e) {
      var r = Number(ratios[e]) || 0;
      if (r > maxR + 1e-9) { maxR = r; top = [e]; }
      else if (Math.abs(r - maxR) <= 1e-9) top.push(e);
    });
    var zero = defi.filter(function (e) { return (Number(els[e]) || 0) === 0; });
    var primary = defi.length ? defi[0] : null;
    var topTxt = top.map(function (e) { return elTag(e) + ' ' + pctOf(ratios[e]); }).join(' · ');
    var lowTxt = defi.map(elTag).join(' · ');
    var out = [];
    out.push('<div class="saju-panel saju-balance">');
    out.push('<div class="saju-panel-head"><span class="panel-kicker">' + esc(tr('res.saju.balance')) + '</span></div>');
    if (lang === 'en') {
      var leadEn = 'Strongest: <b>' + esc(topTxt) + '</b> · ' + (zero.length ? 'Empty: ' : 'Least: ') + '<b>' + esc(lowTxt || '—') + '</b>';
      if (primary) leadEn += ' — the first element to supplement in the name is <b>' + esc(elTag(primary)) + '</b>.';
      out.push('<p class="balance-lead">' + leadEn + '</p>');
      if (primary) {
        out.push('<p class="balance-why">' + esc('Adding ' + elTag(primary) + ' energy through the name is thought to restore an even circulation among the five elements, so the day master’s temperament can express itself comfortably. Korean names carry this energy through each Hanja’s own element and through the sound element of the name’s initial consonants.') + '</p>');
      } else {
        out.push('<p class="balance-why">' + esc('All five elements are fairly even, so there is little to supplement in the name.') + '</p>');
      }
      if (exc.length) {
        out.push('<p class="balance-why">' + esc(exc.map(elTag).join(' · ') + (exc.length > 1 ? ' are at 30% or more (excess), so the name avoids adding more of them.' : ' is at 30% or more (excess), so the name avoids adding more of it.')) + '</p>');
      } else {
        out.push('<p class="balance-why">' + esc('No element goes past the 30% excess threshold.') + '</p>');
      }
    } else {
      var leadKo = '가장 왕성한 오행 · <b>' + esc(topTxt) + '</b> / ' + (zero.length ? '비어 있는 오행' : '가장 적은 오행') + ' · <b>' + esc(lowTxt || '없음') + '</b>';
      if (primary) leadKo += ' — 이름에서 1순위로 보완할 오행은 <b>' + esc(elTag(primary)) + '</b>입니다.';
      out.push('<p class="balance-lead">' + leadKo + '</p>');
      if (primary) {
        out.push('<p class="balance-why">' + esc('이름에 ' + elTag(primary) + ' 기운을 보태면 한쪽으로 쏠린 오행 사이의 흐름이 고르게 돌아, 타고난 일간의 기질이 한결 편안하게 발휘된다고 봅니다. 이름에서는 한자의 자원오행과 이름 첫소리의 음령오행으로 이 기운을 보탭니다.') + '</p>');
      } else {
        out.push('<p class="balance-why">' + esc('다섯 오행이 비교적 고르게 갖춰져 있어 이름에서 크게 보완할 오행은 없습니다.') + '</p>');
      }
      if (exc.length) {
        out.push('<p class="balance-why">' + esc(exc.map(elTag).join(' · ') + ' 기운은 30% 이상으로 과다해, 이름에서는 더하지 않고 피합니다.') + '</p>');
      } else {
        out.push('<p class="balance-why">' + esc('과다 기준(30%)을 넘는 오행은 없습니다.') + '</p>');
      }
    }
    out.push('</div>');
    return out.join('');
  }

  function givenSyllables(c) {
    var full = String((c && c.full_hangul) || '');
    if (full.length <= 1) return full.split('');
    return full.slice(1).split('');
  }
  function firstReadingFor(h, syllable) {
    var reads = (h && h.reading) || [];
    if (syllable && reads.indexOf(syllable) >= 0) return syllable;
    return reads.length ? reads[0] : '';
  }
  function soundChainParts(c) {
    var detail = c.detail || {};
    var els = (detail.sound && detail.sound.elements) || [];
    var sylls = String(c.full_hangul || '').split('');
    if (!els.length || els.length !== sylls.length) return null;
    var pairs = [];
    var counts = { forward: 0, reverse: 0, same: 0, control: 0, controlled: 0 };
    for (var i = 0; i + 1 < els.length; i++) {
      var rel = ((detail.sound && detail.sound.relations) || [])[i] || 'same';
      counts[rel] = (counts[rel] || 0) + 1;
      pairs.push({ a: els[i], b: els[i + 1], rel: rel });
    }
    return { els: els, sylls: sylls, pairs: pairs, counts: counts };
  }
  function suriSummary(c) {
    var detail = c.detail || {};
    var s = detail.suri;
    if (!s || !s.grids) return null;
    var lang = state.lang;
    var keys = ['won', 'hyeong', 'i', 'jeong'];
    var koLabels = { won: '원격', hyeong: '형격', i: '이격', jeong: '정격' };
    var enLabels = { won: 'Won', hyeong: 'Hyeong', i: 'I', jeong: 'Jeong' };
    var good = 0, fair = 0, caution = 0;
    var parts = keys.map(function (k) {
      var g = lang === 'en' ? ((s.grades_en || {})[k] || (s.grades || {})[k] || '') : ((s.grades || {})[k] || '');
      var rank = lang === 'en'
        ? ((g === 'excellent' || g === 'good' || g === 'fair-good') ? 'good' : (g === 'fair' ? 'fair' : 'caution'))
        : ((g === '대길' || g === '길' || g === '반길') ? 'good' : (g === '평' ? 'fair' : 'caution'));
      if (rank === 'good') good++; else if (rank === 'fair') fair++; else caution++;
      return (lang === 'en' ? enLabels[k] : koLabels[k]) + ' ' + s.grids[k] + ' ' + g;
    });
    return { parts: parts, good: good, fair: fair, caution: caution, disputed: s.disputed || [], nums: s.grids };
  }

  // 종합 이름 해설 — shared by the on-screen card and the PNG name card.
  function buildNameReading(c) {
    var lang = state.lang;
    var detail = c.detail || {};
    var given = givenSyllables(c);
    var hanjaInfo = (c.hanja_info || []).filter(function (h) { return h && h.char; });
    var sound = soundChainParts(c);
    var suri = suriSummary(c);
    var sj = detail.saju || null;
    var defi = (sj && sj.deficient) || [];
    var exc = (sj && sj.excess) || [];
    var primary = defi.length ? defi[0] : null;
    var soundEls = (detail.sound && detail.sound.elements) || [];
    var offset = String(c.full_hangul || '').length - given.length;
    var hanjaHits = [], soundHits = [];
    if (primary) {
      hanjaInfo.forEach(function (h) { if (h.element === primary) hanjaHits.push(h.char); });
      for (var i = 0; i < given.length; i++) { if (soundEls[offset + i] === primary) soundHits.push(given[i]); }
    }
    var excHits = false;
    if (exc.length) {
      hanjaInfo.forEach(function (h) { if (exc.indexOf(h.element) >= 0) excHits = true; });
      for (var j = 0; j < given.length; j++) { if (exc.indexOf(soundEls[offset + j]) >= 0) excHits = true; }
    }
    var chars = hanjaInfo.map(function (h) { return h.char; });
    var huns = hanjaInfo.map(function (h) { return h.hun || h.char; });
    var shortM = hanjaInfo.map(function (h) { return shortMeaningEn(h.meaning_en); });

    // --- 글자 뜻
    var meaningSentence = '', meaningLead = '';
    if (c.is_native) {
      var mko = c.meaning_ko || '';
      var men = c.meaning_en || '';
      if (lang === 'en') {
        meaningSentence = 'Pure Korean name ' + (c.romanized || '') + (men ? ' — a native Korean word meaning "' + men + '"' : '') + (c.hint_char ? ' (the reference character ' + c.hint_char + ' marks the meaning).' : '.');
        meaningLead = men ? ('Pure Korean "' + men + '"') : 'Pure Korean';
      } else {
        meaningSentence = '순우리말 ‘' + c.full_hangul + '’' + (mko ? ' — ‘' + mko + '’의 뜻을 담은 우리말 이름입니다' : ' — 우리말 이름입니다') + (c.hint_char ? '(뜻 참고 글자 ' + c.hint_char + ').' : '.');
        meaningLead = mko ? ('순우리말 ‘' + mko + '’') : ('순우리말 ‘' + c.full_hangul + '’');
      }
    } else if (c.hangul_only) {
      if (lang === 'en') {
        meaningSentence = 'A Hangul-only name (' + (c.romanized || '') + ') — the inmyeong-yong Hanja table has no character for this syllable, so no Hanja is attached.';
        meaningLead = 'Hangul-only name';
      } else {
        meaningSentence = '한글로만 쓰는 이름입니다 — 인명용 한자표에 이 음의 한자가 없어 한자를 붙이지 않았습니다.';
        meaningLead = '한글 전용 이름';
      }
    } else if (hanjaInfo.length) {
      if (lang === 'en') {
        var detailsEn = hanjaInfo.map(function (h, idx) {
          var syl = given[idx] || '';
          var rd = firstReadingFor(h, syl);
          var rdEn = rd ? lowerFirst(romSyllable(rd)) : '';
          return h.char + ' (' + shortMeaningEn(h.meaning_en) + (rdEn ? ', ' + rdEn : '') + ')';
        });
        meaningSentence = detailsEn.join(' + ') + ' — the name combines the meanings ' + enQuotedAnd(shortM) + '.';
        meaningLead = chars.join('·') + ' (' + shortM.join(', ') + ')';
      } else {
        var detailsKo = hanjaInfo.map(function (h, idx) {
          var syl = given[idx] || '';
          var rd = firstReadingFor(h, syl);
          return h.char + '(' + (h.hun || '') + (rd ? ' ' + rd : '') + ')';
        });
        meaningSentence = detailsKo.join(' + ') + ' — ' + koJoinQuoted(huns) + '의 뜻을 모아 지은 이름입니다.';
        meaningLead = '한자 ' + chars.join('·') + '(' + huns.join('·') + ')';
      }
    } else {
      meaningSentence = lang === 'en' ? 'A name made from Hanja.' : '한자로 지은 이름입니다.';
      meaningLead = c.full_hangul || '';
    }

    // --- 사주 보완
    var sajuSentence = '';
    if (sj) {
      if (lang === 'en') {
        if (!primary) {
          sajuSentence = 'All five elements are fairly even, so there is nothing particular to supplement in the name.';
        } else {
          var srcEn = '';
          if (hanjaHits.length && soundHits.length) srcEn = 'the element of Hanja ' + hanjaHits.join('·') + ' and the sound element of ' + soundHits.map(romSyllable).join(', ');
          else if (hanjaHits.length) srcEn = 'the element of Hanja ' + hanjaHits.join('·');
          else if (soundHits.length) srcEn = 'the sound element of ' + soundHits.map(romSyllable).join(', ');
          sajuSentence = srcEn
            ? ('The saju is short of ' + elTag(primary) + ', which the name supplies through ' + srcEn + '.')
            : ('No character directly supplies the lacking ' + elTag(primary) + '; the name balances the chart in its other factors.');
          if (defi.length > 1) sajuSentence += ' The deficient elements are ' + joinEls(defi) + ', with ' + elTag(primary) + ' coming first.';
        }
        if (exc.length) {
          sajuSentence += excHits
            ? ' Some excess ' + joinEls(exc) + ' still appears and is treated as a penalty in the score.'
            : ' Excess ' + joinEls(exc) + ' (30% or more) is avoided rather than added.';
        }
      } else {
        if (!primary) {
          sajuSentence = '다섯 오행이 비교적 고르게 갖춰져 있어, 이름에서 특별히 보완할 오행은 없습니다.';
        } else {
          var el = elTag(primary);
          if (hanjaHits.length && soundHits.length) sajuSentence = '사주에서 부족한 ' + el + ' 기운을 한자 ' + hanjaHits.join('·') + '의 자원오행과 이름 소리(' + soundHits.join('·') + ')의 초성으로 함께 보완합니다.';
          else if (hanjaHits.length) sajuSentence = '사주에서 부족한 ' + el + ' 기운을 한자 ' + hanjaHits.join('·') + '의 자원오행으로 보완합니다.';
          else if (soundHits.length) sajuSentence = '사주에서 부족한 ' + el + ' 기운을 이름 소리(' + soundHits.join('·') + ')의 초성(음령오행)으로 보완합니다.';
          else sajuSentence = '사주에서 부족한 ' + el + ' 기운을 글자에서 직접 채우지는 못했지만, 이름의 다른 요소로 균형을 맞췄습니다.';
          if (defi.length > 1) sajuSentence += ' 부족 오행은 ' + defi.map(elTag).join(' · ') + '이며, 1순위는 ' + el + '입니다.';
        }
        if (exc.length) {
          sajuSentence += excHits
            ? ' 과다한 ' + exc.map(elTag).join(' · ') + ' 기운이 일부 들어 있어 점수에서는 감점으로 다룹니다.'
            : ' 과다한 ' + exc.map(elTag).join(' · ') + ' 기운(30% 이상)은 이름에서 더하지 않도록 피했습니다.';
        }
      }
    }

    // --- 음령오행
    var soundSentence = '';
    var gen = 0, same = 0, ctrl = 0;
    if (sound) {
      gen = (sound.counts.forward || 0) + (sound.counts.reverse || 0);
      same = sound.counts.same || 0;
      ctrl = (sound.counts.control || 0) + (sound.counts.controlled || 0);
      var chain = sound.sylls.map(function (s, i) {
        return lang === 'en'
          ? (romSyllable(s) + ' (' + EL_EN[sound.els[i]] + ')')
          : (s + '(' + EL_HANJA[sound.els[i]] + ')');
      }).join(' → ');
      if (lang === 'en') {
        if (ctrl === 0 && gen > 0 && same === 0) soundSentence = chain + ' — every step generates the next element.';
        else if (ctrl === 0 && gen > 0) soundSentence = chain + ' — ' + gen + ' generating and ' + same + ' same-element steps, with no overcoming.';
        else if (ctrl === 0) soundSentence = chain + ' — the same element repeats evenly.';
        else soundSentence = chain + ' — ' + gen + ' generating, ' + same + ' same-element and ' + ctrl + ' overcoming steps are mixed.';
      } else {
        if (ctrl === 0 && gen > 0 && same === 0) soundSentence = chain + ' — 모두 상생으로 이어지는 흐름입니다.';
        else if (ctrl === 0 && gen > 0) soundSentence = chain + ' — 상생 ' + gen + '곳, 상비 ' + same + '곳으로 고르게 이어집니다.';
        else if (ctrl === 0) soundSentence = chain + ' — 같은 기운끼리 고르게 이어집니다.';
        else soundSentence = chain + ' — 상생 ' + gen + '곳, 상비 ' + same + '곳, 상극 ' + ctrl + '곳이 섞여 있습니다.';
      }
    }

    // --- 수리 4격
    var suriSentence = '';
    if (suri) {
      var gs = suri.parts.join(' · ');
      if (lang === 'en') {
        var tailEn = suri.good === 4 ? 'all 4 grids are favourable.' : (suri.good === 0 ? 'none of the 4 grids is favourable, so they stay a reference only.' : suri.good + ' of the 4 grids are favourable.');
        suriSentence = gs + ' — ' + tailEn;
        if (suri.disputed.length) suriSentence += ' 81-stroke number ' + suri.disputed.join('·') + ' is disputed across schools.';
      } else {
        var tailKo = suri.good === 4 ? '네 격 모두 길한 수입니다.' : (suri.good === 0 ? '길한 수가 적어 참고 지표로만 봅니다.' : '네 격 가운데 ' + suri.good + '격이 길한 수입니다.');
        suriSentence = gs + ' — ' + tailKo;
        if (suri.disputed.length) suriSentence += ' 81수리 ' + suri.disputed.join('·') + '은 유파에 따라 길·흉이 갈리는 수입니다.';
      }
    } else if (c.is_native) {
      suriSentence = lang === 'en' ? 'This is a pure Korean name, so 4-grid numerology is not calculated from Hanja strokes.' : '순우리말 이름이라 수리 4격은 한자 획수로 계산하지 않습니다.';
    } else if (c.hangul_only) {
      suriSentence = lang === 'en' ? 'This is a Hangul-only name, so 4-grid numerology is not calculated from Hanja strokes.' : '한글 전용 이름이라 수리 4격은 한자 획수로 계산하지 않습니다.';
    } else {
      suriSentence = lang === 'en' ? 'The surname Hanja or its strokes are unconfirmed, so 4-grid numerology is not calculated.' : '성씨 한자·획수가 확정되지 않아 수리 4격은 계산하지 않았습니다.';
    }

    // --- 한 줄 종합 (lead)
    var lead = '';
    var hh = hanjaHits.join('·');
    var shKo = soundHits.join('·');
    var shEn = soundHits.map(romSyllable).join(', ');
    if (lang === 'en') {
      var first;
      if (c.is_native) first = 'The name is a pure Korean word' + (c.meaning_en ? ' meaning "' + c.meaning_en + '"' : '');
      else if (c.hangul_only) first = 'The name is a Hangul-only Korean name with no Hanja';
      else if (!hanjaInfo.length) first = 'The name is a Korean name';
      else first = 'The name carries the meanings of ' + chars.join('·') + ' (' + shortM.join(', ') + ')';
      if (!sj || !primary) {
        first += ' and keeps the five elements in balance.';
      } else if (hanjaHits.length || soundHits.length) {
        var srcLead = (hanjaHits.length && soundHits.length)
          ? ('the element of Hanja ' + hh + ' and the sound element of ' + shEn)
          : (hanjaHits.length ? ('the element of Hanja ' + hh) : ('the sound element of ' + shEn));
        first += ' and supplies the saju’s lacking ' + elTag(primary) + ' through ' + srcLead + '.';
      } else {
        first += ' and balances the saju’s lacking ' + elTag(primary) + ' by avoiding excess elements.';
      }
      var second = '';
      if (sound) {
        var soundClauseEn = (ctrl === 0 && gen > 0 && same === 0) ? 'Its sound elements generate one another'
          : (ctrl === 0 && gen > 0) ? ('Its sound elements flow through ' + gen + ' generating and ' + same + ' same-element steps')
          : (ctrl === 0) ? 'Its sound elements keep to the same element'
          : ('Its sound elements mix ' + gen + ' generating and ' + ctrl + ' overcoming steps');
        if (suri) {
          var suriLeadEn = suri.good === 4 ? 'all 4 numerology grids are favourable' : (suri.good === 0 ? 'none of the 4 numerology grids is favourable' : (suri.good + ' of the 4 numerology grids are favourable'));
          second = soundClauseEn + ', and ' + suriLeadEn + '.';
        } else if (c.is_native) {
          second = soundClauseEn + ', and 4-grid numerology is not calculated for a pure Korean name.';
        } else if (c.hangul_only) {
          second = soundClauseEn + ', and 4-grid numerology is not calculated for a Hangul-only name.';
        } else {
          second = soundClauseEn + ', and 4-grid numerology is skipped because the surname Hanja is unconfirmed.';
        }
      } else {
        if (suri) second = suri.good === 4 ? 'All 4 numerology grids are favourable.' : (suri.good === 0 ? 'None of the 4 numerology grids is favourable, so they stay a reference only.' : (suri.good + ' of the 4 numerology grids are favourable.'));
        else if (c.is_native) second = '4-grid numerology is not calculated for a pure Korean name.';
        else if (c.hangul_only) second = '4-grid numerology is not calculated for a Hangul-only name.';
        else second = '4-grid numerology is skipped because the surname Hanja is unconfirmed.';
      }
      lead = first + ' ' + second;
    } else {
      var s1a;
      if (c.is_native) s1a = '순우리말 ‘' + (c.meaning_ko || c.full_hangul) + '’의 뜻을 담고';
      else if (c.hangul_only) s1a = '한글 전용 이름 ‘' + c.full_hangul + '’이고';
      else if (!hanjaInfo.length) s1a = '한국 이름 ‘' + c.full_hangul + '’이고';
      else s1a = '한자 ' + chars.join('·') + '(' + huns.join('·') + ')의 뜻을 담고';
      var s1b;
      if (!sj || !primary) {
        s1b = '다섯 오행이 고르게 갖춰져 있습니다';
      } else if (hanjaHits.length || soundHits.length) {
        var srcLeadKo = (hanjaHits.length && soundHits.length)
          ? ('한자 ' + hh + '의 자원오행과 이름 소리(' + shKo + ')의 초성')
          : (hanjaHits.length ? ('한자 ' + hh + '의 자원오행') : ('이름 소리(' + shKo + ')의 초성'));
        s1b = '사주에서 부족한 ' + elTag(primary) + ' 기운을 ' + srcLeadKo + '으로 보완했습니다';
      } else {
        s1b = '사주에서 부족한 ' + elTag(primary) + ' 기운은 직접 채우지 못했지만, 이름의 다른 요소로 균형을 맞췄습니다';
      }
      var s2;
      if (sound) {
        var soundStemKo = (ctrl === 0 && gen > 0 && same === 0) ? '음령오행은 상생 흐름을 이루고'
          : (ctrl === 0 && gen > 0) ? ('음령오행은 상생 ' + gen + '곳, 상비 ' + same + '곳으로 이어지고')
          : (ctrl === 0) ? '음령오행은 상비로 고르게 이어지고'
          : ('음령오행은 상생 ' + gen + '곳과 상극 ' + ctrl + '곳이 섞여 있고');
        if (suri) {
          var suriLeadKo = suri.good === 4 ? '네 격 모두 길한 수입니다' : (suri.good === 0 ? '길한 수가 적어 참고 지표로만 봅니다' : ('네 격 가운데 ' + suri.good + '격이 길한 수입니다'));
          s2 = soundStemKo + ', 수리 4격은 ' + suriLeadKo + '.';
        } else if (c.is_native) {
          s2 = soundStemKo + ', 수리 4격은 순우리말 이름이라 계산하지 않습니다.';
        } else if (c.hangul_only) {
          s2 = soundStemKo + ', 수리 4격은 한글 전용 이름이라 계산하지 않습니다.';
        } else {
          s2 = soundStemKo + ', 수리 4격은 성씨 한자 미확정으로 계산하지 않았습니다.';
        }
      } else {
        if (suri) s2 = (suri.good === 4 ? '수리 4격은 네 격 모두 길한 수입니다.' : (suri.good === 0 ? '수리 4격은 길한 수가 적어 참고 지표로만 봅니다.' : ('수리 4격은 네 격 가운데 ' + suri.good + '격이 길한 수입니다.')));
        else if (c.is_native) s2 = '수리 4격은 순우리말 이름이라 계산하지 않습니다.';
        else if (c.hangul_only) s2 = '수리 4격은 한글 전용 이름이라 계산하지 않습니다.';
        else s2 = '수리 4격은 성씨 한자 미확정으로 계산하지 않았습니다.';
      }
      lead = s1a + ', ' + s1b + '. ' + s2;
    }

    // --- PNG 이름 카드용 데이터
    var cardChars = [];
    if (c.is_native) {
      var refText = lang === 'en'
        ? ('Pure Korean' + (c.meaning_en ? ' · "' + c.meaning_en + '"' : ''))
        : (c.meaning_ko ? '순우리말 · ‘' + c.meaning_ko + '’' : '순우리말');
      cardChars.push({ char: c.hint_char || '', text: refText });
    } else if (c.hangul_only) {
      cardChars.push({ char: '', text: lang === 'en' ? 'Hangul-only · no inmyeong-yong Hanja for this syllable' : '한글 전용 · 이 음의 인명용 한자 없음' });
    } else {
      hanjaInfo.forEach(function (h, idx) {
        var syl = given[idx] || '';
        var rd = firstReadingFor(h, syl);
        var bits = [];
        if (lang === 'en') {
          var rdEn = rd ? lowerFirst(romSyllable(rd)) : '';
          bits.push(shortMeaningEn(h.meaning_en) + (rdEn ? ' (' + rdEn + ')' : ''));
          if (h.element) bits.push(elTag(h.element));
          if (h.strokes && h.strokes.won != null) bits.push('won-stroke ' + h.strokes.won);
        } else {
          bits.push((h.hun || '') + (rd ? ' ' + rd : ''));
          if (h.element) bits.push(elTag(h.element));
          if (h.strokes && h.strokes.won != null) bits.push('원획 ' + h.strokes.won + '획');
        }
        cardChars.push({ char: h.char, text: bits.join(' · ') });
      });
    }
    var cardSummary = [];
    if (lang === 'en') {
      if (sj && primary) {
        var supEn = (hh && shEn) ? ('Hanja ' + hh + ' + sounds ' + shEn + ' supply') : hh ? ('Hanja ' + hh + ' supply') : shEn ? ('sounds ' + shEn + ' supply') : 'no direct supply';
        var sajuLineEn = 'Saju · lacks ' + elTag(primary) + ' → ' + supEn;
        if (exc.length) sajuLineEn += ' · avoids ' + exc.map(function (e) { return EL_HANJA[e]; }).join('/');
        cardSummary.push(sajuLineEn);
      } else {
        cardSummary.push('Saju · five elements fairly even');
      }
      if (sound) {
        var chainEn = sound.sylls.map(function (s, i) { return romSyllable(s) + ' (' + EL_EN[sound.els[i]] + ')'; }).join(' → ');
        var relEn = (ctrl === 0 && gen > 0 && same === 0) ? 'generating' : (ctrl === 0 && gen > 0) ? (gen + ' generating, ' + same + ' same') : (ctrl === 0) ? 'same element' : (gen + ' generating, ' + ctrl + ' overcoming');
        cardSummary.push('Sound · ' + chainEn + ' — ' + relEn);
      }
      if (suri) cardSummary.push('Numerology · ' + suri.good + '/4 good (' + [suri.nums.won, suri.nums.hyeong, suri.nums.i, suri.nums.jeong].join('·') + ')');
      else cardSummary.push(c.is_native ? 'Numerology · not calculated (pure Korean)' : (c.hangul_only ? 'Numerology · not calculated (Hangul-only)' : 'Numerology · skipped (surname Hanja unconfirmed)'));
    } else {
      if (sj && primary) {
        var supKo = (hh && shKo) ? ('한자 ' + hh + ' + 소리 ' + shKo + ' 보완') : hh ? ('한자 ' + hh + ' 보완') : shKo ? ('소리 ' + shKo + ' 보완') : '직접 보완 없음';
        var sajuLineKo = '사주 · 부족 ' + elTag(primary) + ' → ' + supKo;
        if (exc.length) sajuLineKo += ' · 과다 ' + exc.map(function (e) { return EL_HANJA[e]; }).join('·') + ' 회피';
        cardSummary.push(sajuLineKo);
      } else {
        cardSummary.push('사주 · 오행 고른 분포');
      }
      if (sound) {
        var chainKo = sound.sylls.map(function (s, i) { return s + '(' + EL_HANJA[sound.els[i]] + ')'; }).join('→');
        var relKo = (ctrl === 0 && gen > 0 && same === 0) ? '상생' : (ctrl === 0 && gen > 0) ? ('상생 ' + gen + '·상비 ' + same) : (ctrl === 0) ? '상비' : ('상생 ' + gen + '·상극 ' + ctrl);
        cardSummary.push('음령 · ' + chainKo + ' ' + relKo);
      }
      if (suri) cardSummary.push('수리 · ' + suri.parts.join(' · '));
      else cardSummary.push(c.is_native ? '수리 · 순우리말이라 계산하지 않음' : (c.hangul_only ? '수리 · 한글 전용이라 계산하지 않음' : '수리 · 성씨 한자 미확정으로 제외'));
    }

    return {
      lead: lead, meaning: meaningSentence, saju: sajuSentence, sound: soundSentence, suri: suriSentence,
      meaningLead: meaningLead, cardChars: cardChars, cardSummary: cardSummary
    };
  }

  /* ------------------------------------------------------------------ static i18n */

  function applyStaticI18n() {
    document.documentElement.lang = state.lang;
    document.title = tr('doc.title');
    var metaDesc = $('meta-description');
    if (metaDesc) metaDesc.setAttribute('content', tr('doc.desc'));
    var ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', tr('doc.desc'));
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) { nodes[i].textContent = tr(nodes[i].getAttribute('data-i18n')); }
    var phs = document.querySelectorAll('[data-i18n-placeholder]');
    for (var j = 0; j < phs.length; j++) { phs[j].setAttribute('placeholder', tr(phs[j].getAttribute('data-i18n-placeholder'))); }
    var arias = document.querySelectorAll('[data-i18n-aria]');
    for (var k = 0; k < arias.length; k++) { arias[k].setAttribute('aria-label', tr(arias[k].getAttribute('data-i18n-aria'))); }
    var titles = document.querySelectorAll('[data-i18n-title]');
    for (var m = 0; m < titles.length; m++) { titles[m].setAttribute('title', tr(titles[m].getAttribute('data-i18n-title'))); }
    syncDateTimeInputs();
    fillDatalists();
    renderHowCounts();
    renderQuota();
    updateSurnameHint();
    updateHangryeolPicker();
    if (state.errorKey) {
      var msg = errorText(state.errorCode, state.errorMessage);
      $('form-error').textContent = msg;
      if (state.errorField && $('err-' + state.errorField)) $('err-' + state.errorField).textContent = msg;
    }
    if (state.busy) { $('submit-btn').querySelector('.btn-label').textContent = tr('form.busy'); }
  }

  /* EN mode: native date/time pickers render in the browser locale, so swap
     them for plain text inputs (YYYY-MM-DD / HH:MM). Values (including an
     invalid draft typed in EN) survive toggling in both directions. */
  function syncDateTimeInputs() {
    [['birth', 'YYYY-MM-DD', '[0-9]{4}-[0-9]{2}-[0-9]{2}', '10'],
     ['time', 'HH:MM', '[0-9]{2}:[0-9]{2}', '5']].forEach(function (cfg) {
      var input = $(cfg[0]);
      if (!input) return;
      var current = input.value || state.dtDraft[cfg[0]] || '';
      if (state.lang === 'en') {
        input.type = 'text';
        input.setAttribute('inputmode', 'numeric');
        input.setAttribute('placeholder', cfg[1]);
        input.setAttribute('pattern', cfg[2]);
        input.setAttribute('maxlength', cfg[3]);
        input.removeAttribute('min'); input.removeAttribute('max');
      } else {
        input.type = cfg[0] === 'birth' ? 'date' : 'time';
        input.removeAttribute('inputmode');
        input.removeAttribute('placeholder');
        input.removeAttribute('pattern');
        input.removeAttribute('maxlength');
        if (cfg[0] === 'birth') { input.setAttribute('min', '1900-01-01'); input.setAttribute('max', '2100-12-31'); }
      }
      if (current && input.value !== current) {
        input.value = current; // native pickers blank invalid drafts; the draft is restored on the way back
        if (input.value !== current) state.dtDraft[cfg[0]] = current;
      }
      if (input.value) state.dtDraft[cfg[0]] = input.value;
    });
  }
  function validBirth(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    if (!m) return false;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    var dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }
  function validTimeText(v) {
    var m = /^(\d{2}):(\d{2})$/.exec(v || '');
    return !!m && +m[1] <= 23 && +m[2] <= 59;
  }

  function renderHowCounts() {
    var st = state.meta && state.meta.stats;
    if (!st) { $('how-counts').textContent = ''; return; }
    var s = state.lang === 'en'
      ? 'Data: inmyeong-yong Hanja ' + st.hanja + ' · curated names ' + st.curated + ' · pure Korean names ' + st.native + ' · surnames ' + st.surnames + ' · 81-numerology table ' + st.stroke81 + ' · echo hints ' + st.echo_hints + ' · syllables ' + st.syllables
      : '데이터: 인명용 한자 ' + st.hanja + '자 · 큐레이션 이름 ' + st.curated + '개 · 순우리말 ' + st.native + '개 · 성씨 ' + st.surnames + '개 · 81수리 표 ' + st.stroke81 + ' · 에코 힌트 ' + st.echo_hints + ' · 음절 ' + st.syllables;
    $('how-counts').textContent = s;
  }

  /* ------------------------------------------------------------------ form */

  function setMode(mode) {
    state.mode = mode;
    var tabs = document.querySelectorAll('.mode-tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-mode') === mode;
      tabs[i].classList.toggle('is-active', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    var blocks = document.querySelectorAll('[data-mode-only]');
    for (var j = 0; j < blocks.length; j++) {
      blocks[j].hidden = blocks[j].getAttribute('data-mode-only') !== mode;
    }
    clearError();
    hideResults();
    updateSurnameHint();
  }

  var surnameHintToken = 0;
  function renderSurnameHint(sn) {
    var hint = $('surname-hint');
    if (!hint) return;
    if (!sn) { hint.textContent = tr('hint.custom'); return; }
    var el = sn.element || 'earth';
    var ambiguous = (sn.hanja_alt || []).length > 0;
    var won = (!ambiguous && sn.strokes) ? sn.strokes.won : null;
    var hanjaTxt = ambiguous ? [sn.hanja].concat(sn.hanja_alt).join('·') : sn.hanja;
    var parts = [];
    if (state.lang === 'en') {
      parts.push(esc(sn.romanized.common) + ' (' + esc(sn.romanized.revised) + ')');
      if (hanjaTxt) parts.push('<b>' + esc(hanjaTxt) + '</b>');
    } else {
      parts.push('<b>' + esc(hanjaTxt) + '</b>');
      parts.push(esc(sn.romanized.common) + ' (' + esc(sn.romanized.revised) + ')');
    }
    if (ambiguous) parts.push(esc(tr('hint.unconfirmed')));
    if (won !== null) parts.push(esc(tf('hint.strokes', { n: won })));
    var mean = state.lang === 'en' ? (sn.meaning_en || []).join(', ') : (sn.meaning_ko || '');
    if (mean) parts.push(esc(tr('hint.meaning')) + ': ' + esc(mean));
    hint.innerHTML = (state.lang === 'en' ? '' : esc(sn.hangul) + ' ') + parts.join(' · ') +
      ' · <span class="el-pill el-' + el + '">' + EL_HANJA[el] + ' ' + (state.lang === 'en' ? EL_EN[el] : EL_KO[el]) + '</span>';
  }
  function updateSurnameHint() {
    var hint = $('surname-hint');
    if (!hint) return;
    if (state.mode !== 'ko') { hint.textContent = ''; return; }
    var raw = $('surname').value.trim();
    if (!raw) { hint.textContent = ''; return; }
    if (state.surnameHintCache[raw] !== undefined) { renderSurnameHint(state.surnameHintCache[raw]); return; }
    var token = ++surnameHintToken;
    apiRequest('/v1/kname/meta/surname?q=' + encodeURIComponent(raw)).then(function (data) {
      var sn = (data && data.matched) ? data.surname : null;
      state.surnameHintCache[raw] = sn;
      if (token === surnameHintToken && $('surname').value.trim() === raw) renderSurnameHint(sn);
    }).catch(function () { /* hint is best-effort */ });
  }

  /* ------------------------------------------------------------------ hangryeol Hangul + Hanja picker */

  var HANGUL_SYL_RE = /^[\uAC00-\uD7A3]$/;

  // Parse what the user typed in #hangryeol without throwing:
  //   ''            -> { kind: 'empty' }
  //   '재'          -> { kind: 'syllable', syllable }
  //   '在'          -> { kind: 'hanja', hanja, reads: [...] }
  //   '재(在)'/'在(재)' -> { kind: 'pair', syllable, hanja }
  //   anything else -> { kind: 'other' }
  function parseHangryeolInput(raw) {
    var s = String(raw == null ? '' : raw).replace(/\s+/g, '').replace(/（/g, '(').replace(/）/g, ')');
    if (!s) return { kind: 'empty' };
    var chars = Array.from(s);
    if (chars.length === 1) {
      var ch = chars[0];
      if (HANGUL_SYL_RE.test(ch)) return { kind: 'syllable', syllable: ch };
      var cached = state.hrCache.byChar[ch];
      if (cached) {
        return (cached.lookup && cached.lookup.in_pool)
          ? { kind: 'hanja', hanja: ch, reads: cached.reads || [] }
          : { kind: 'other' };
      }
      return { kind: 'hanja-pending', hanja: ch };
    }
    if (chars.length === 4 && chars[1] === '(' && chars[3] === ')') {
      var a = chars[0], b = chars[2];
      if (HANGUL_SYL_RE.test(a) && !HANGUL_SYL_RE.test(b)) return { kind: 'pair', syllable: a, hanja: b };
      if (!HANGUL_SYL_RE.test(a) && HANGUL_SYL_RE.test(b)) return { kind: 'pair', syllable: b, hanja: a };
    }
    return { kind: 'other' };
  }

  function fetchHanjaByReading(syllable) {
    if (state.hrCache.byReading[syllable]) return Promise.resolve(state.hrCache.byReading[syllable]);
    return apiRequest('/v1/kname/meta/hanja?reading=' + encodeURIComponent(syllable)).then(function (data) {
      state.hrCache.byReading[syllable] = (data && data.items) || [];
      return state.hrCache.byReading[syllable];
    }).catch(function () { return []; });
  }
  function fetchHanjaByChar(ch) {
    if (state.hrCache.byChar[ch]) return Promise.resolve(state.hrCache.byChar[ch]);
    return apiRequest('/v1/kname/meta/hanja?char=' + encodeURIComponent(ch)).then(function (data) {
      state.hrCache.byChar[ch] = data || { lookup: null, reads: [] };
      return state.hrCache.byChar[ch];
    }).catch(function () { return { lookup: null, reads: [] }; });
  }

  function hangryeolSyllableDisplay(syllable) {
    if (state.lang === 'en') {
      var r = romSyllable(syllable);
      if (r && r !== syllable) return r;
      if (!r) return syllable;
    }
    return syllable;
  }

  function shortEn(text, max) {
    var s = String(text || '').split(';')[0].split(',')[0].trim();
    if (max && s.length > max) s = s.slice(0, max).replace(/\s+\S*$/, '') + '…';
    return s;
  }

  // One <option> label for a Hanja: KO `在 · 있을 재 (土·6획)`, EN `在 · Jae — be at (Earth · 6 strokes)`.
  function hanjaOptionLabel(info, syllable) {
    var st = info.strokes || {};
    var won = st.won != null ? st.won : st.fil;
    if (state.lang === 'en') {
      var parts = [];
      if (info.element) parts.push(EL_EN[info.element]);
      if (won != null) parts.push(won + ' strokes');
      var mean = shortEn(info.meaning_en, 30);
      return info.char + ' · ' + hangryeolSyllableDisplay(syllable) + (mean ? ' — ' + mean : '') +
        (parts.length ? ' (' + parts.join(' · ') + ')' : '');
    }
    var meta = [];
    if (info.element) meta.push(EL_HANJA[info.element]);
    if (won != null) meta.push(won + '획');
    return info.char + ' · ' + (info.hun || '') + ' ' + syllable + (meta.length ? ' (' + meta.join('·') + ')' : '');
  }

  function setHangryeolHanjaOptions(syllable, selected) {
    var sel = $('hangryeol-hanja');
    if (!sel) return;
    var html = ['<option value="">' + esc(tr('form.hangryeol_hanja.auto')) + '</option>'];
    var list = syllable ? (state.hrCache.byReading[syllable] || []) : [];
    list.forEach(function (info) {
      html.push('<option value="' + esc(info.char) + '">' + esc(hanjaOptionLabel(info, syllable)) + '</option>');
    });
    sel.innerHTML = html.join('');
    sel.value = selected || '';
    if (sel.value !== (selected || '')) sel.value = ''; // selected Hanja not in this syllable's pool -> automatic
    sel.disabled = !syllable;
  }

  // Keeps #hangryeol-hanja, the reading chips and the hint in step with the
  // text in #hangryeol. Called on input, picker changes and language switches.
  function updateHangryeolPicker() {
    var inp = $('hangryeol');
    var sel = $('hangryeol-hanja');
    if (!inp || !sel) return;
    // Meta lookups are async now: fetch what this input needs, then render.
    var rawNow = inp.value;
    var p0 = parseHangryeolInput(rawNow);
    var need = null;
    if (p0.kind === 'hanja-pending') need = fetchHanjaByChar(p0.hanja);
    else if (p0.kind === 'syllable' || p0.kind === 'pair') {
      if (!state.hrCache.byReading[p0.syllable]) need = fetchHanjaByReading(p0.syllable);
      if (state.lang === 'en' && state.romanCache[p0.syllable] === undefined) {
        need = Promise.all([need || Promise.resolve(), fetchRomanized(p0.syllable)]);
      }
    }
    if (need) {
      need.then(function () { if (inp.value === rawNow) updateHangryeolPicker(); });
      if (p0.kind === 'hanja-pending') return; // wait for reads before rendering chips
    }
    var hint = $('hangryeol-hanja-hint');
    var chips = $('hangryeol-readings');
    var p = parseHangryeolInput(inp.value);
    var syllable = '';
    var selected = '';
    var multi = null;

    if (p.kind === 'syllable') {
      syllable = p.syllable;
    } else if (p.kind === 'pair') {
      syllable = p.syllable;
      selected = p.hanja;
    } else if (p.kind === 'hanja') {
      if (p.reads.length === 1) {
        syllable = p.reads[0];
        selected = p.hanja;
      } else if (p.reads.length > 1) {
        multi = p;
      }
    }

    setHangryeolHanjaOptions(syllable, selected);

    if (chips) {
      if (multi) {
        var chtml = ['<span class="hr-readings-label">' + esc(tf('hr.readings.prompt', { hanja: multi.hanja })) + '</span>'];
        multi.reads.forEach(function (r) {
          var label = state.lang === 'en' ? hangryeolSyllableDisplay(r) : r;
          chtml.push('<button type="button" class="hr-chip" data-reading="' + esc(r) + '" aria-label="' +
            esc(tf('hr.reading.aria', { syllable: r, hanja: multi.hanja })) + '">' + esc(label) + '</button>');
        });
        chips.innerHTML = chtml.join('');
        chips.hidden = false;
      } else {
        chips.innerHTML = '';
        chips.hidden = true;
      }
    }

    if (hint) {
      var list = syllable ? (state.hrCache.byReading[syllable] || []) : [];
      var sylTxt = syllable ? hangryeolSyllableDisplay(syllable) : '';
      if (p.kind === 'empty' || p.kind === 'other') {
        hint.textContent = tr('form.hangryeol_hanja.hint');
      } else if (multi) {
        hint.textContent = tf('hr.hanja.hint.multi', { hanja: multi.hanja });
      } else if (!list.length) {
        hint.textContent = tf('hr.hanja.hint.empty', { syllable: sylTxt });
      } else if (selected) {
        var info = null;
        for (var i = 0; i < list.length; i++) { if (list[i].char === selected) { info = list[i]; break; } }
        hint.textContent = info
          ? tf('hr.hanja.hint.selected', { label: hanjaOptionLabel(info, syllable) })
          : tf('hr.hanja.hint.syll', { syllable: sylTxt, n: list.length });
      } else {
        hint.textContent = tf('hr.hanja.hint.syll', { syllable: sylTxt, n: list.length });
      }
    }
  }

  function clearHangryeolError() {
    var inp = $('hangryeol');
    if (inp && inp.removeAttribute) inp.removeAttribute('aria-invalid');
    var slot = $('err-hangryeol');
    if (slot) slot.hidden = true;
  }

  // User picked a Hanja (or Automatic) in #hangryeol-hanja -> rewrite #hangryeol
  // as 재(在) (or back to the bare syllable 재 for Automatic).
  function onHangryeolHanjaChange() {
    var inp = $('hangryeol');
    var sel = $('hangryeol-hanja');
    if (!inp || !sel) return;
    var p = parseHangryeolInput(inp.value);
    var hanja = sel.value || '';
    if (!hanja) {
      if (p.kind === 'pair') inp.value = p.syllable;
      else if (p.kind === 'hanja' && p.reads.length === 1) inp.value = p.reads[0];
    } else {
      var syl = '';
      if (p.kind === 'pair' || p.kind === 'syllable') syl = p.syllable;
      else if (p.kind === 'hanja' && p.reads.length === 1) syl = p.reads[0];
      if (syl) inp.value = syl + '(' + hanja + ')';
    }
    clearHangryeolError();
    updateHangryeolPicker();
  }

  // Reading chip for a multi-reading Hanja typed bare (e.g. 樂) -> 악(樂).
  function onHangryeolReadingPick(e) {
    var btn = e && e.target && e.target.closest ? e.target.closest('[data-reading]') : null;
    if (!btn) return;
    var reading = btn.getAttribute('data-reading');
    var inp = $('hangryeol');
    if (!inp || !reading) return;
    var p = parseHangryeolInput(inp.value);
    if (p.kind === 'hanja' && (p.reads || []).indexOf(reading) >= 0) {
      inp.value = reading + '(' + p.hanja + ')';
      clearHangryeolError();
      updateHangryeolPicker();
    }
  }

  function fillDatalists() {
    var surnames = (state.meta && state.meta.surnames) || [];
    $('surname-list').innerHTML = surnames.map(function (s) {
      if (state.lang === 'en') {
        return '<option value="' + esc(s.romanized.common) + '">' + esc(s.romanized.common + (s.hanja ? ' · ' + s.hanja : '')) + '</option>';
      }
      return '<option value="' + esc(s.hangul) + '">' + esc(s.hangul + ' · ' + s.romanized.common) + '</option>';
    }).join('');
    var hints = ((state.meta && state.meta.echo_hints) || []).slice().sort();
    $('given-list').innerHTML = hints.map(function (label) {
      return '<option value="' + esc(label) + '"></option>';
    }).join('');
    fillKoreanSurnameSelect();
  }

  // Global mode: populate #gkorean-surname from the meta surname table.
  // Labels: KO `김 (金 · Kim)`, EN `Kim (金)` — EN labels never contain Hangul.
  function fillKoreanSurnameSelect() {
    var sel = $('gkorean-surname');
    if (!sel) return;
    var cur = sel.value || '';
    var list = (state.meta && state.meta.surnames) || [];
    var html = ['<option value="">' + esc(tr('form.korean_surname.auto')) + '</option>'];
    list.forEach(function (s) {
      var cands = s.hanja_candidates || [];
      var hj = cands.length > 1 ? cands.join('/') : (s.hanja || '');
      var label;
      if (state.lang === 'en') {
        label = s.romanized.common + (hj ? ' (' + hj + ')' : '');
      } else {
        label = s.hangul + ' (' + (hj || '-') + ' · ' + s.romanized.common + ')';
      }
      html.push('<option value="' + esc(s.hangul) + '">' + esc(label) + '</option>');
    });
    sel.innerHTML = html.join('');
    sel.value = cur;
    if (sel.value !== cur) sel.value = '';
  }

  var SAMPLES = {
    ko: {
      ko: { surname: '김', hangryeol: '', 'hangryeol-pos': 'first', birth: '1990-05-17', time: '', gender: 'female', vibe: 'kdrama', script: 'any', avoid: '', hanja: '', dialect: 'mainstream', pronunciation: 'link', strokes: 'won' },
      en: { surname: 'Kim', hangryeol: '', 'hangryeol-pos': 'first', birth: '1990-05-17', time: '', gender: 'female', vibe: 'kdrama', script: 'any', avoid: '', hanja: '', dialect: 'mainstream', pronunciation: 'link', strokes: 'won' }
    },
    global: {
      ko: { given: 'Sophia', gsurname: 'Rivera', 'gkorean-surname': '', 'surname-meaning': '', 'audience-foreign': false, birth: '1995-03-12', time: '', gender: 'female', vibe: '', script: 'any', avoid: '', dialect: 'mainstream', pronunciation: 'link', strokes: 'won', 'roman-style': 'common' },
      en: { given: 'Sophia', gsurname: 'Rivera', 'gkorean-surname': '', 'surname-meaning': '', 'audience-foreign': false, birth: '1995-03-12', time: '', gender: 'female', vibe: '', script: 'any', avoid: '', dialect: 'mainstream', pronunciation: 'link', strokes: 'won', 'roman-style': 'common' }
    }
  };

  function fillSample() {
    var s = SAMPLES[state.mode][state.lang] || SAMPLES[state.mode].ko;
    Object.keys(s).forEach(function (id) {
      var el = $(id);
      if (!el) return;
      if (el.type === 'checkbox') el.checked = !!s[id];
      else el.value = s[id];
    });
    state.dtDraft.birth = $('birth').value || '';
    state.dtDraft.time = $('time').value || '';
    updateSurnameHint();
    updateHangryeolPicker();
  }

  function formError(code) {
    var e = new Error(code);
    e.code = code;
    return e;
  }

  function collectOpts() {
    var birthVal = ($('birth').value || '').trim();
    var timeVal = ($('time').value || '').trim();
    var opts = {
      birth: birthVal,
      time: timeVal || null,
      gender: $('gender').value || null,
      vibe: $('vibe').value || null,
      script: $('script').value || 'any',
      avoid: $('avoid').value || '',
      dialect: $('dialect').value || 'mainstream',
      pronunciation: $('pronunciation').value || 'link',
      strokes_basis: $('strokes').value || 'won',
      count: MAX_CANDIDATES,
      lang: state.lang
    };
    if (state.mode === 'ko') {
      var sn = $('surname').value.trim();
      if (!sn) throw formError('NO_SURNAME');
      opts.surname = sn;
      var hj = $('hanja').value.trim();
      if (hj) opts.hanja = hj;
      var hr = $('hangryeol').value.trim();
      if (hr) {
        // A Hanja picked in #hangryeol-hanja is passed as 재(在); Automatic passes 재.
        var hrSel = $('hangryeol-hanja');
        if (hrSel && hrSel.value && HANGUL_SYL_RE.test(hr)) hr = hr + '(' + hrSel.value + ')';
        opts.hangryeol = hr;
        opts.hangryeol_pos = $('hangryeol-pos').value || 'first';
      }
    } else {
      var gv = $('given').value.trim();
      if (!gv) throw formError('NO_GIVEN');
      opts.given = gv;
      var gs = $('gsurname').value.trim();
      if (gs) opts.surname = gs;
      var sm = $('surname-meaning').value.trim();
      if (sm) opts.surname_meaning = sm;
      var ksEl = $('gkorean-surname');
      var ks = ksEl ? ksEl.value.trim() : '';
      if (ks) opts.korean_surname = ks;
      opts.roman_style = $('roman-style').value || 'common';
      if ($('audience-foreign').checked) opts.audience = 'foreign';
    }
    if (!validBirth(birthVal)) throw formError('BAD_BIRTH');
    if (timeVal && !validTimeText(timeVal)) throw formError('BAD_TIME_FORMAT');
    return opts;
  }

  var ERR_FIELD = { NO_SURNAME: 'surname', BAD_SURNAME: 'surname', NO_GIVEN: 'given', BAD_GIVEN: 'given', BAD_BIRTH: 'birth', BAD_TIME: 'time', BAD_TIME_FORMAT: 'time', BAD_HANJA: 'hanja', BAD_HANGRYEOL: 'hangryeol', BAD_KOREAN_SURNAME: 'gkorean-surname' };
  function hangryeolErrorKey(code, message) {
    var msg = String(message || '');
    if (code === 'EMPTY_POOL') return 'err.hangryeol.empty';
    if (/맞지|mismatch|does not match/i.test(msg)) return 'err.hangryeol.mismatch';
    if (/여러 개|multiple readings/i.test(msg)) return 'err.hangryeol.ambiguous';
    if (/한자|hanja/i.test(msg) && /없|후보|not|no |none|missing|unavailable/i.test(msg)) return 'err.hangryeol.no_hanja';
    if (/형식|format|괄호|paren|두 글자|한 글자|길이|length|single|one syllable|음절|syllable/i.test(msg)) return 'err.hangryeol.format';
    return 'err.BAD_HANGRYEOL';
  }
  /* Localized error text. EN never shows the engine's raw (Korean) message:
     known codes/patterns map to English strings. KO may append the detail. */
  function errorText(code, message) {
    code = code ? String(code) : '';
    var hrInput = $('hangryeol') ? $('hangryeol').value.trim() : '';
    var isHangryeol = code === 'BAD_HANGRYEOL' ||
      /hangryeol|돌림자|항렬/i.test(String(message || '')) ||
      (code === 'EMPTY_POOL' && state.mode === 'ko' && !!hrInput);
    if (isHangryeol) {
      var hkey = hangryeolErrorKey(code, message);
      var htxt = tr(hkey);
      if (state.lang !== 'en' && message && String(message) !== code && htxt.indexOf(String(message)) < 0) {
        htxt += ' (' + String(message) + ')';
      }
      return htxt;
    }
    var key = (code && I18N.en['err.' + code] && I18N.ko['err.' + code]) ? ('err.' + code) : 'err.GENERIC';
    return tr(key);
  }
  function showError(err) {
    var code = err && err.code ? String(err.code) : '';
    var message = err && err.message ? String(err.message) : '';
    if (!code && /hangryeol|돌림자|항렬/i.test(message)) code = 'BAD_HANGRYEOL';
    var hrInput = $('hangryeol') ? $('hangryeol').value.trim() : '';
    var isHangryeol = code === 'BAD_HANGRYEOL' ||
      /hangryeol|돌림자|항렬/i.test(message) ||
      (code === 'EMPTY_POOL' && state.mode === 'ko' && !!hrInput);
    clearError();
    state.errorCode = code;
    state.errorMessage = message;
    state.errorKey = isHangryeol ? hangryeolErrorKey(code, message)
      : ((code && I18N.ko['err.' + code]) ? ('err.' + code) : 'err.GENERIC');
    var text = errorText(code, message);
    var box = $('form-error');
    box.textContent = text;
    box.hidden = false;
    hideResults();
    var fid = isHangryeol ? 'hangryeol' : ERR_FIELD[code];
    if (fid && $(fid)) {
      state.errorField = fid;
      var input = $(fid);
      input.setAttribute('aria-invalid', 'true');
      var slot = $('err-' + fid);
      if (slot) { slot.textContent = text; slot.hidden = false; input.setAttribute('aria-describedby', 'err-' + fid); }
      if (input.scrollIntoView) { try { input.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { input.scrollIntoView(); } }
      window.setTimeout(function () { if (input.focus) { try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } } }, 350);
    }
  }
  var HINT_DESCRIBEDBY = { surname: 'surname-hint', hangryeol: 'hangryeol-hint' };
  function clearError() {
    state.errorKey = null; state.errorField = null; state.errorCode = null; state.errorMessage = '';
    var box = $('form-error'); if (box) box.hidden = true;
    ['surname', 'given', 'birth', 'time', 'hanja', 'hangryeol', 'gkorean-surname'].forEach(function (fid) {
      var input = $(fid);
      if (input && input.removeAttribute) {
        input.removeAttribute('aria-invalid');
        if (HINT_DESCRIBEDBY[fid]) input.setAttribute('aria-describedby', HINT_DESCRIBEDBY[fid]);
        else input.removeAttribute('aria-describedby');
      }
      var slot = $('err-' + fid); if (slot) { slot.hidden = true; slot.textContent = ''; }
    });
  }
  function hideResults() {
    var r = $('results');
    r.hidden = true;
    r.innerHTML = '';
    state.last = null;
    state.shownCount = PAGE_SIZE;
    state.selectedRank = 1;
    state.sealAnimRank = null;
  }

  function showMore() {
    if (!state.last) return;
    var total = (state.last.result.candidates || []).length;
    if (state.shownCount >= total) return;
    state.shownCount = Math.min(total, state.shownCount + PAGE_SIZE);
    renderResults(false);
  }

  function selectCandidate(rank) {
    if (!state.last) return;
    rank = parseInt(rank, 10);
    if (!(rank > 0) || rank === state.selectedRank) return;
    var cands = state.last.result.candidates || [];
    for (var i = 0; i < cands.length; i++) {
      if (cands[i].rank === rank) {
        state.selectedRank = rank;
        state.sealAnimRank = null;
        renderResults(false);
        return;
      }
    }
  }

  function syncStampBar(bar, c) {
    if (!bar || !bar.querySelectorAll) return;
    var tm = stampTextModeFor(c);
    var btns = bar.querySelectorAll('.stamp-opt');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      var k = b.getAttribute('data-stamp-key');
      var v = b.getAttribute('data-stamp-value');
      var on = (k === 'shape' && v === state.stamp.shape) ||
        (k === 'font' && v === state.stamp.font) ||
        (k === 'text' && v === tm);
      b.classList.toggle('is-active', !!on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function setStampOption(key, value) {
    if (!value) return;
    if (key === 'shape') {
      if (STAMP_SHAPES.indexOf(value) < 0) return;
      state.stamp.shape = value;
    } else if (key === 'font') {
      var ok = false;
      for (var i = 0; i < STAMP_FONTS.length; i++) { if (STAMP_FONTS[i].id === value) ok = true; }
      if (!ok) return;
      state.stamp.font = value;
    } else if (key === 'text') {
      if (value !== 'hangul' && value !== 'hanja') return;
      if (value === 'hanja') {
        var c0 = selectedCandidate();
        if (!c0 || !hasHanjaStamp(c0)) return;
      }
      state.stamp.text = value;
    } else {
      return;
    }
    if (!state.last) return;
    // Update the bar and the seal canvas in place (keeps focus on the button);
    // fall back to a full re-render where the DOM cannot be queried (test shim).
    var box = $('results');
    var c = selectedCandidate();
    var bar = box && box.querySelector ? box.querySelector('.cand.is-selected .stamp-bar') : null;
    if (c && bar && bar.querySelectorAll) {
      syncStampBar(bar, c);
      drawSelectedSeal(box);
      return;
    }
    renderResults(false);
  }

  function setBusy(b) {
    state.busy = b;
    var btn = $('submit-btn');
    btn.disabled = b;
    btn.querySelector('.btn-label').textContent = b ? tr('form.busy') : tr('form.submit');
  }

  function submitForm() {
    if (state.busy) return;
    clearError();
    var opts;
    try {
      opts = collectOpts();
    } catch (err) {
      showError(err);
      return;
    }
    var mode = state.mode;
    setBusy(true);
    apiRequest(mode === 'ko' ? '/v1/kname/ko' : '/v1/kname/global', { method: 'POST', body: opts })
      .then(function (result) {
        state.last = { mode: mode, opts: opts, result: result };
        state.shownCount = PAGE_SIZE;
        state.selectedRank = 1;
        state.sealAnimRank = null;
        return ensureRomanized(result).then(function () { renderResults(true); });
      })
      .catch(function (err) {
        if (err && err.code === 'QUOTA_EXCEEDED') showClaimPanel();
        else showError(err);
      })
      .then(function () { setBusy(false); });
  }

  /* ------------------------------------------------------------------ free key claim */

  function showClaimPanel() {
    var box = $('results');
    state.last = null;
    box.innerHTML =
      '<section class="card claim-card">' +
      '<div class="card-head"><h3>' + esc(tr('claim.title')) + '</h3></div>' +
      '<p class="claim-desc">' + esc(tr('claim.desc')) + '</p>' +
      '<div class="claim-row">' +
      '<label class="claim-label" for="claim-email">' + esc(tr('claim.email')) + '</label>' +
      '<input type="email" id="claim-email" class="claim-input" autocomplete="email" placeholder="' + esc(tr('claim.email.ph')) + '">' +
      '<button type="button" class="btn-primary claim-submit" data-action="claim-submit">' + esc(tr('claim.submit')) + '</button>' +
      '</div>' +
      '<p id="claim-error" class="field-error" role="alert" hidden></p>' +
      '<div id="claim-key-box" class="claim-key-box" hidden>' +
      '<p class="claim-key-title">' + esc(tr('claim.key.title')) + '</p>' +
      '<div class="claim-row">' +
      '<input type="text" id="claim-key" class="claim-input claim-key-input" readonly>' +
      '<button type="button" class="btn-share" data-action="claim-copy">' + esc(tr('claim.key.copy')) + '</button>' +
      '</div>' +
      '<p class="claim-note">' + esc(tr('claim.key.once')) + '</p>' +
      '<p class="claim-note">' + esc(tr('claim.key.applied')) + '</p>' +
      '</div>' +
      '<div class="claim-row claim-row--key">' +
      '<label class="claim-label" for="api-key-input">' + esc(tr('claim.key.input')) + '</label>' +
      '<input type="text" id="api-key-input" class="claim-input" placeholder="' + esc(tr('claim.key.ph')) + '">' +
      '<button type="button" class="btn-share btn-share--ghost" data-action="key-apply">' + esc(tr('claim.key.apply')) + '</button>' +
      '</div>' +
      '<p id="claim-applied" class="claim-note" role="status" hidden></p>' +
      '</section>';
    box.hidden = false;
    var email = $('claim-email');
    if (email && email.focus) { try { email.focus({ preventScroll: true }); } catch (e) { email.focus(); } }
  }

  function claimError(text) {
    var slot = $('claim-error');
    if (slot) { slot.textContent = text; slot.hidden = !text; }
  }

  function submitClaim(btn) {
    var emailEl = $('claim-email');
    var email = emailEl ? emailEl.value.trim() : '';
    claimError('');
    if (btn) { btn.disabled = true; btn.textContent = tr('claim.busy'); }
    apiRequest('/v1/keys/claim', { method: 'POST', body: { email: email, app: 'kname' } })
      .then(function (data) {
        if (data && data.key) {
          state.apiKey = data.key; // memory only — localStorage keeps just the anonymous ID
          state.quotaMode = 'key';
          if (typeof data.remaining === 'number') state.quotaRemaining = data.remaining;
          renderQuota();
          var keyBox = $('claim-key-box');
          var keyInput = $('claim-key');
          if (keyInput) keyInput.value = data.key;
          if (keyBox) keyBox.hidden = false;
        }
      })
      .catch(function (err) {
        claimError(errorText(err && err.code, err && err.message));
      })
      .then(function () {
        if (btn) { btn.disabled = false; btn.textContent = tr('claim.submit'); }
      });
  }

  function copyClaimKey(btn) {
    var keyInput = $('claim-key');
    var key = keyInput ? keyInput.value : '';
    if (!key) return;
    function done() {
      if (!btn) return;
      var orig = btn.textContent;
      btn.textContent = tr('res.copied');
      window.setTimeout(function () { btn.textContent = orig; }, 1800);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(key).then(done).catch(function () { fallbackCopy(key); done(); });
    } else { fallbackCopy(key); done(); }
  }

  function applyApiKey() {
    var input = $('api-key-input');
    var key = input ? input.value.trim() : '';
    if (!key) return;
    var prevKey = state.apiKey;
    var prevMode = state.quotaMode;
    var prevRemaining = state.quotaRemaining;
    state.apiKey = key;
    claimError('');
    var note = $('claim-applied');
    if (note) note.hidden = true;
    loadQuota().then(function () {
      state.quotaMode = 'key';
      state.quotaUnavailable = false;
      renderQuota();
      if (note) { note.textContent = tr('claim.key.applied.toast'); note.hidden = false; }
    }).catch(function (err) {
      // Invalid/unreachable key: revert so later calls keep the old identity.
      state.apiKey = prevKey;
      state.quotaMode = prevMode;
      state.quotaRemaining = prevRemaining;
      if (err && (err.status === 401 || err.status === 403)) state.quotaUnavailable = false;
      renderQuota();
      claimError(errorText(err && err.code, err && err.message));
    });
  }

  /* ------------------------------------------------------------------ results */

  function renderResults(doScroll) {
    var box = $('results');
    if (!state.last) { box.hidden = true; box.innerHTML = ''; return; }
    var last = state.last;
    var result = last.result;
    var lang = state.lang;
    var t = function (k) { return tr(k); };
    var L = function (ko, en) { return lang === 'en' ? en : ko; };
    var html = [];

    var meta;
    if (last.mode === 'ko') {
      var snName = lang === 'en' ? (result.surname.romanized || result.surname.hangul) : result.surname.hangul;
      var snTxt = snName + (result.surname.hanja ? ' (' + result.surname.hanja + ')' : '');
      meta = tf('res.meta.ko', { surname: snTxt });
    } else {
      meta = tf('res.meta.global', { given: result.input.given });
    }
    html.push('<div class="results-head"><h2>' + esc(t('res.candidates.title')) + '</h2><span class="results-meta">' + esc(meta) + ' · ' + esc(t('res.candidates.sub')) + '</span></div>');
    html.push(renderHangryeol(result));

    html.push(renderSaju(result.saju));
    if (last.mode === 'global') html.push(renderSurname(result.surname));
    else if (result.surname && !result.surname.hanja) html.push(renderKoSurname(result.surname));

    var allCands = result.candidates || [];
    if (!allCands.length) { box.hidden = true; box.innerHTML = ''; return; }
    // Keep the selected candidate valid (fallback to rank 1) and keep the
    // visible page within the fetched candidate list.
    var hasSelected = false;
    for (var ci = 0; ci < allCands.length; ci++) { if (allCands[ci].rank === state.selectedRank) { hasSelected = true; break; } }
    if (!hasSelected) state.selectedRank = allCands[0].rank;
    if (state.shownCount < PAGE_SIZE) state.shownCount = PAGE_SIZE;
    var shownCands = allCands.slice(0, Math.min(state.shownCount, allCands.length));
    var animSeal = (state.sealAnimRank !== state.selectedRank);
    state.sealAnimRank = state.selectedRank;

    html.push('<div class="cand-list">' + shownCands.map(function (c) { return renderCandidate(c, animSeal); }).join('') + '</div>');
    if (allCands.length > shownCands.length) {
      html.push('<div class="more-wrap">' +
        '<button type="button" class="btn-more" data-action="show-more">' + esc(t('res.show_more')) + '</button>' +
        '<p class="more-count">' + esc(tf('res.shown_count', { shown: shownCands.length, total: allCands.length })) + '</p></div>');
    } else if (allCands.length > PAGE_SIZE) {
      html.push('<p class="more-done" role="status">' + esc(t('res.more_done')) + '</p>');
    }
    var disclaimer = lang === 'en' ? (result.disclaimer_en || '') : (result.disclaimer_ko || result.disclaimer || '');
    if (disclaimer) html.push('<p class="disclaimer">' + esc(disclaimer) + '</p>');
    box.innerHTML = html.join('');
    box.hidden = false;
    drawSelectedSeal(box);

    if (doScroll) {
      var top = box.getBoundingClientRect().top + window.pageYOffset - 76;
      try { window.scrollTo({ top: top, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, top); }
    }
  }

  function normHangryeolPos(v) {
    if (v === 1 || v === '1' || v === 'first' || v === 'first_syllable' || v === '1st') return 'first';
    if (v === 2 || v === '2' || v === 'second' || v === 'second_syllable' || v === '2nd') return 'second';
    if (v === 'any' || v === 'either' || v === 'both') return 'any';
    return null;
  }
  function renderHangryeol(result) {
    var meta = result.meta || {};
    var h = meta.hangryeol || result.hangryeol || (result.input && result.input.hangryeol) || null;
    if (!h || typeof h !== 'object') return '';
    var syllable = h.syllable || h.input || '';
    if (!syllable) return '';
    var pos = normHangryeolPos(h.position) ||
      normHangryeolPos(meta.hangryeol_position) ||
      normHangryeolPos(result.hangryeol_position) ||
      normHangryeolPos(state.last && state.last.opts && state.last.opts.hangryeol_pos) || 'first';
    var syllableTxt = syllable;
    if (state.lang === 'en') {
      var rom = romSyllable(syllable);
      if (rom && rom !== syllable) syllableTxt = syllable + ' (' + rom + ')';
    }
    var line = pos === 'any'
      ? tf('res.hangryeol.line_any', { syllable: syllableTxt })
      : tf('res.hangryeol.line', { syllable: syllableTxt, position: tr('res.hangryeol.pos.' + pos) });
    var extras = [];
    if (h.hanja) extras.push(tf('res.hangryeol.hanja', { hanja: h.hanja }));
    var cands = (h.hanja_candidates || []).map(function (c) {
      return typeof c === 'string' ? c : (c && (c.char || c.hanja)) || '';
    }).filter(Boolean);
    if (cands.length) extras.push(tf('res.hangryeol.candidates', { list: cands.join(' ') }));
    if (h.native_fallback) extras.push(tr('res.hangryeol.native_fallback'));
    if (extras.length) line += ' (' + extras.join(' · ') + ')';
    return '<p class="hangryeol-line" role="note">' + esc(line) + '</p>';
  }

  function renderSaju(saju) {
    var t = function (k) { return tr(k); };
    var lang = state.lang;
    if (!saju) {
      return '<section class="card saju-card"><div class="card-head"><h3>' + esc(t('res.saju.title')) + '</h3></div><p class="saju-absent">' + esc(t('res.saju.absent')) + '</p></section>';
    }
    var out = [];
    out.push('<section class="card saju-card">');
    out.push('<div class="card-head"><h3>' + esc(t('res.saju.title')) + '</h3><span class="badge ' + (saju.time_included ? 'badge--ok' : '') + '">' + esc(saju.time_included ? t('res.saju.badge4') : t('res.saju.badge3')) + '</span></div>');

    var pillarDefs = [['year', 'res.pillar.year'], ['month', 'res.pillar.month'], ['day', 'res.pillar.day'], ['hour', 'res.pillar.hour']];
    out.push('<div class="pillars-grid">');
    pillarDefs.forEach(function (pd) {
      var key = pd[0];
      var gz = saju.pillars[key];
      var label = t(pd[1]);
      if (!gz) {
        out.push('<div class="pillar pillar--empty"><span class="pillar-label">' + esc(label) + '</span><span class="pillar-empty-text">' + esc(t('res.pillar.excluded')) + '</span></div>');
        return;
      }
      var se = GAN_EL[gz.charAt(0)], be = JI_EL[gz.charAt(1)];
      out.push('<div class="pillar"><span class="pillar-label">' + esc(label) + '</span><span class="pillar-gz">' + esc(gz) + '</span>' +
        '<span class="pillar-els"><span class="el-pill el-' + se + '" title="' + esc(t('res.pillar.stem')) + ': ' + esc(elLabel(se)) + '">' + EL_HANJA[se] + '</span>' +
        '<span class="el-pill el-' + be + '" title="' + esc(t('res.pillar.branch')) + ': ' + esc(elLabel(be)) + '">' + EL_HANJA[be] + '</span></span></div>');
    });
    out.push('</div>');

    var jieEn = (state.meta && state.meta.jie_en) || {};
    var jieMonthEn = (state.meta && state.meta.jie_month_en) || {};
    var termName = lang === 'en' ? (jieEn[saju.month_term.name] || '') : saju.month_term.name;
    var monthName = lang === 'en' ? (jieMonthEn[saju.month_term.month] || '') : saju.month_term.month;
    var termParts = [];
    if (termName) termParts.push(esc(termName) + (monthName ? ' (' + esc(monthName) + ')' : ''));
    if (saju.month_term.at) termParts.push(esc(saju.month_term.at) + ' KST');
    if (termParts.length) out.push('<p class="term-line"><b>' + esc(t('res.term')) + '</b> · ' + termParts.join(' · ') + '</p>');

    // Day master (일간) and season of birth (월지) readings
    var dayStem = saju.pillars && saju.pillars.day ? saju.pillars.day.charAt(0) : '';
    var monthBranch = saju.pillars && saju.pillars.month ? saju.pillars.month.charAt(1) : '';
    var dmDef = DAY_MASTER[dayStem] || null;
    var seasonKey = SEASON_OF_BRANCH[monthBranch] || null;
    if (dmDef || seasonKey) {
      out.push('<div class="saju-panels">');
      if (dmDef) {
        var dml = dmDef[lang] || dmDef.ko;
        var dmEl = GAN_EL[dayStem] || dmDef.el;
        var dmBadge = lang === 'en'
          ? (dmDef.rom + ' · ' + dmDef.yy + ' ' + EL_EN[dmEl])
          : (dayStem + ' · ' + EL_HANJA[dmEl] + '(' + EL_KO[dmEl] + ')');
        out.push('<div class="saju-panel saju-daymaster">' +
          '<div class="saju-panel-head"><span class="panel-kicker">' + esc(t('res.saju.daymaster')) + '</span><span class="panel-badge">' + esc(dmBadge) + '</span></div>' +
          '<div class="dm-main"><span class="dm-glyph el-' + esc(dmEl) + '" aria-hidden="true">' + esc(dayStem) + '</span>' +
          '<div class="dm-text"><p class="dm-image">' + esc(dml.image) + '</p>' +
          '<p class="dm-desc">' + esc(dml.desc) + '</p></div></div>' +
          '<p class="dm-strength"><b>' + esc(t('res.saju.strength')) + '</b> · ' + esc(dml.strength) + '</p>' +
          '</div>');
      }
      if (seasonKey) {
        var sl = SEASON_LINE[seasonKey][lang] || SEASON_LINE[seasonKey].ko;
        var seasonName = SEASON_NAME[seasonKey][lang] || SEASON_NAME[seasonKey].ko;
        var monthLabel = lang === 'en'
          ? (saju.month_term.month_en || '')
          : ((saju.month_term.month || '') + (monthBranch ? '(' + monthBranch + '月)' : ''));
        var seasonBadge = monthLabel ? (seasonName + ' · ' + monthLabel) : seasonName;
        var branchEl = JI_EL[monthBranch] || saju.month_branch_element || '';
        out.push('<div class="saju-panel saju-season">' +
          '<div class="saju-panel-head"><span class="panel-kicker">' + esc(t('res.saju.season')) + '</span><span class="panel-badge">' + esc(seasonBadge) + '</span></div>' +
          '<div class="dm-main"><span class="dm-glyph el-' + esc(branchEl) + '" aria-hidden="true">' + esc(monthBranch) + '</span>' +
          '<div class="dm-text"><p class="season-line">' + esc(sl) + '</p></div></div>' +
          '</div>');
      }
      out.push('</div>');
    }

    out.push('<div class="el-bars" role="list">');
    ELEMENTS.forEach(function (e) {
      var ratio = Math.max(0, Math.min(1, Number(saju.ratios[e]) || 0));
      var pct = Math.round(ratio * 100);
      out.push('<div class="el-row" role="listitem"><span class="el-name' + (lang === 'en' ? ' en' : '') + '">' + esc(elLabel(e)) + '</span>' +
        '<span class="el-track"><span class="el-fill el-' + e + '" style="width:' + (ratio * 100) + '%"></span></span>' +
        '<span class="el-val">' + esc(saju.elements[e]) + ' · ' + pct + '%</span></div>');
    });
    out.push('</div>');

    var defi = saju.deficient_ordered || [];
    var exc = saju.excess || [];
    var defTxt = defi.length ? defi.map(function (e) { return EL_HANJA[e]; }).join(' ') : t('res.none');
    var excTxt = exc.length ? exc.map(function (e) { return EL_HANJA[e]; }).join(' ') : t('res.none');
    out.push('<div class="saju-chips">');
    out.push('<span class="chip chip--def">' + esc(t('res.deficient')) + ': ' + esc(defTxt) + (defi.length > 1 && saju.primary_deficient ? ' · ' + esc(t('res.primary')) + ' ' + EL_HANJA[saju.primary_deficient] : '') + '</span>');
    out.push('<span class="chip chip--exc">' + esc(t('res.excess')) + ': ' + esc(excTxt) + '</span>');
    out.push('</div>');

    out.push(buildBalancePanel(saju));

    var strength = lang === 'en' ? (saju.strength_note_en || '') : saju.strength_note;
    if (strength) out.push('<p class="saju-strength"><b>' + esc(t('res.strength')) + '</b> · ' + esc(strength) + '</p>');

    var notes = (lang === 'en' ? saju.notes_en : saju.notes) || [];
    if (notes.length) {
      out.push('<ul class="notes">' + notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>');
    }
    var sajuNote = lang === 'en' ? (saju.note_en || '') : saju.note;
    if (!sajuNote) sajuNote = t('res.saju_note');
    if (sajuNote) out.push('<p class="tiny saju-note">' + esc(sajuNote) + '</p>');
    out.push('</section>');
    return out.join('');
  }

  function renderSurname(sn) {
    var t = function (k) { return tr(k); };
    var stepLabels = { 'echo': t('res.step.echo'), 'echo-partial': t('res.step.echo-partial'), 'meaning': t('res.step.meaning'), 'default': t('res.step.default'), 'user_selected': t('res.step.user_selected') };
    var reason = state.lang === 'en' ? (sn.reason_en || '') : sn.reason;
    var echoLabel = sn.echo_type ? t('res.echo.' + sn.echo_type) : '';
    var alts = (state.lang === 'en' && sn.alternatives_en && sn.alternatives_en.length)
      ? sn.alternatives_en : (sn.alternatives || []);
    var ambiguous = sn.hanja_status === 'ambiguous';
    var hjCands = sn.hanja_candidates || [];
    var hanjaTxt = sn.hanja || (ambiguous ? hjCands.join('·') : '');
    var extra = '';
    if (sn.suggested) {
      extra += '<p class="surname-suggested">' + esc(t('res.surname.suggested')) +
        (echoLabel ? ' · ' + esc(echoLabel) : '') + '</p>';
    }
    if (ambiguous) {
      extra += '<p class="surname-suggested">' + esc(t('res.surname.unconfirmed')) +
        (hjCands.length ? ' · ' + esc(t('res.surname.candidates')) + ': ' + esc(sn.hangul + ' ' + hjCands.join('·')) : '') + '</p>';
    }
    if (alts.length) {
      extra += '<p class="surname-alt">' + esc(t('res.surname.alternatives')) + ': ' + esc(alts.join(' · ')) + '</p>';
    }
    return '<section class="card surname-card">' +
      '<div class="card-head"><h3>' + esc(t('res.surname.title')) + '</h3><span class="badge badge--seal">' + esc(stepLabels[sn.step] || sn.step) + '</span></div>' +
      '<div class="surname-main"><span class="surname-big">' + esc(sn.hangul) + '</span><span class="surname-hanja">' + esc(hanjaTxt) + '</span><span class="surname-rom">' + esc(sn.romanized) + '</span></div>' +
      extra +
      (reason ? '<p class="surname-reason">' + esc(reason) + '</p>' : '') + '</section>';
  }

  // ko mode with an unconfirmed surname Hanja (ambiguous / unknown): show the
  // candidates and reason; the '?' in full_hanja marks the empty surname slot.
  function renderKoSurname(sn) {
    var t = function (k) { return tr(k); };
    var reason = state.lang === 'en' ? (sn.reason_en || '') : sn.reason;
    var cands = sn.hanja_candidates || [];
    var main = '<span class="surname-big">' + esc(sn.hangul) + '</span>' +
      '<span class="surname-hanja">' + esc(cands.length ? cands.join('·') : '?') + '</span>' +
      '<span class="surname-rom">' + esc(sn.romanized) + '</span>';
    var candLine = cands.length
      ? '<p class="surname-alt">' + esc(t('res.surname.candidates')) + ': ' + esc(sn.hangul) + ' ' + esc(cands.join('·')) + '</p>'
      : '';
    return '<section class="card surname-card">' +
      '<div class="card-head"><h3>' + esc(t('res.surname.ko.title')) + '</h3><span class="badge badge--seal">' + esc(t('res.surname.unconfirmed')) + '</span></div>' +
      '<div class="surname-main">' + main + '</div>' + candLine +
      (reason ? '<p class="surname-reason">' + esc(reason) + '</p>' : '') + '</section>';
  }


  /* ------------------------------------------------------------------ Korean seal (canvas stamp)
     한글도장 스타일: 이중 테두리 · 안쪽 선 · 살짝 번진 double-strike 질감 ·
     2×2 배열(왼쪽→오른쪽, 위→아래: [0][1] / [2][3]). 3음절 이름은 4번째 칸에
     한글 '인'(한자 모드 '印')을 붙인다. 기법 참고: 예전 KNAME_STUDIO stamp.html. */

  var STAMP_SHAPES = ['square', 'circle', 'octagon'];
  var STAMP_FONTS = [
    { id: 'serif', css: 'Noto Serif KR', weight: '900', scale: 0.262 },
    { id: 'songmyung', css: 'Song Myung', weight: '400', scale: 0.270 },
    { id: 'brush', css: 'Nanum Brush Script', weight: '400', scale: 0.400 }
  ];
  var STAMP_FONT_STACK = '"Noto Serif KR", "Nanum Myeongjo", "Batang", serif';
  var SEAL_INK = '#b8342a';

  function stampFontById(id) {
    for (var i = 0; i < STAMP_FONTS.length; i++) { if (STAMP_FONTS[i].id === id) return STAMP_FONTS[i]; }
    return STAMP_FONTS[0];
  }
  function hasHanjaStamp(c) {
    return !!(c && !c.is_native && !c.hangul_only && c.full_hanja && String(c.full_hanja).replace(/\?/g, '').trim());
  }
  function buildSealChars(c, textMode) {
    var chars = [];
    if (textMode === 'hanja') {
      chars = Array.from(String(c.full_hanja || '').replace(/\?/g, '')).filter(function (ch) { return ch && ch.trim(); });
    }
    if (!chars.length) {
      textMode = 'hangul';
      chars = Array.from(String(c.full_hangul || '')).filter(function (ch) { return ch && ch.trim(); });
    }
    chars = chars.slice(0, 4);
    if (chars.length === 3) chars.push(textMode === 'hanja' ? '印' : '인');
    return { chars: chars, textMode: textMode };
  }
  function stampTextModeFor(c) {
    return (state.stamp.text === 'hanja' && hasHanjaStamp(c)) ? 'hanja' : 'hangul';
  }
  function stampInfoFor(c) {
    var tm = stampTextModeFor(c);
    var built = buildSealChars(c, tm);
    return { chars: built.chars, text: built.textMode, shape: state.stamp.shape, font: state.stamp.font };
  }
  function stampSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function stampRnd(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function sealRoundRect(ctx, x, y, w, h, r) {
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); return; }
    var rr = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y); ctx.lineTo(x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr); ctx.lineTo(x + w - rr, y + h); ctx.lineTo(x + rr, y + h);
    ctx.lineTo(x, y + h - rr); ctx.lineTo(x, y + rr);
    ctx.closePath();
  }
  function sealPolygon(ctx, cx, cy, r, sides, rot) {
    ctx.beginPath();
    for (var i = 0; i < sides; i++) {
      var ang = rot + i * (Math.PI * 2 / sides);
      var x = cx + r * Math.cos(ang), y = cy + r * Math.sin(ang);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
  function applySealTexture(ctx, S, rnd, strength) {
    if (!(strength > 0)) return;
    var k = (S / 256) * (S / 256);
    var unit = S / 256;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000'; ctx.strokeStyle = '#000';
    var fine = Math.floor((300 + 700 * strength) * k);
    for (var i = 0; i < fine; i++) {
      ctx.globalAlpha = 0.08 + rnd() * 0.34 * strength;
      ctx.beginPath();
      ctx.arc(rnd() * S, rnd() * S, (0.3 + rnd() * 1.3 * (0.5 + strength)) * unit, 0, Math.PI * 2);
      ctx.fill();
    }
    var patches = Math.floor((8 + 30 * strength) * k);
    for (var j = 0; j < patches; j++) {
      ctx.globalAlpha = 0.05 + rnd() * 0.14 * strength;
      ctx.beginPath();
      ctx.arc(rnd() * S, rnd() * S, (1.4 + rnd() * 4.0 * strength) * unit, 0, Math.PI * 2);
      ctx.fill();
    }
    var scratches = Math.floor(10 * strength * k);
    ctx.lineWidth = 0.8 * unit;
    for (var s = 0; s < scratches; s++) {
      ctx.globalAlpha = 0.10 * strength;
      var x = rnd() * S, y = rnd() * S, len = (6 + rnd() * 22) * unit, ang = rnd() * Math.PI;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  function drawSeal(ctx, S, info, opts) {
    opts = opts || {};
    var shape = STAMP_SHAPES.indexOf(info.shape) >= 0 ? info.shape : 'square';
    var font = stampFontById(info.font);
    var chars = (info.chars || []).slice(0, 4);
    var rnd = stampRnd(stampSeed(chars.join('') + '|' + shape + '|' + font.id));
    var jit = function (amt) { return (rnd() - 0.5) * amt * S; };
    var cx = S / 2, cy = S / 2;
    var outerR = shape === 'circle' ? 0.445 * S : (shape === 'octagon' ? 0.478 * S : 0.440 * S);

    function pathShape(rad) {
      if (shape === 'circle') { ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.closePath(); }
      else if (shape === 'octagon') { sealPolygon(ctx, cx, cy, rad, 8, -Math.PI / 8); }
      else { sealRoundRect(ctx, cx - rad, cy - rad, rad * 2, rad * 2, rad * 0.20); }
    }
    function strokeShape(rad, lw, alpha, ox, oy) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = lw;
      if (ox || oy) ctx.translate(ox, oy);
      pathShape(rad);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = SEAL_INK; ctx.fillStyle = SEAL_INK;

    // 1. 겉의 굵은 테두리만 (살짝 어긋난 두 번 찍기 — 안쪽 얇은 테두리 선 없음)
    strokeShape(outerR, 0.048 * S, 0.96, jit(0.012), jit(0.012));
    strokeShape(outerR * 0.994, 0.030 * S, 0.40, jit(0.020), jit(0.020));

    // 2. 글자 (2×2 또는 세로 배열, double-strike)
    function fontSpec(size) { return font.weight + ' ' + size + 'px "' + font.css + '", ' + STAMP_FONT_STACK; }
    function fitChar(ch, base, maxW) {
      var size = base;
      while (size > S * 0.05) {
        ctx.font = fontSpec(size);
        if (ctx.measureText(ch).width <= maxW) break;
        size -= Math.max(1, size * 0.04);
      }
      return size;
    }
    function drawChar(ch, x, y, size) {
      ctx.font = fontSpec(size);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = SEAL_INK;
      ctx.save();
      ctx.globalAlpha = 0.97;
      ctx.fillText(ch, x, y);
      // 살짝 번진 두 번째 찍기
      ctx.globalAlpha = 0.30;
      ctx.fillText(ch, x + jit(0.010), y + jit(0.010));
      ctx.restore();
    }

    var n = chars.length;
    var baseSize = font.scale * S;
    if (n >= 3) {
      var four = chars.slice(0, 4);
      while (four.length < 4) four.push('');
      var colOff = 0.176 * S, rowOff = 0.170 * S;
      var cellW = 0.295 * S;
      var size4 = baseSize;
      for (var i = 0; i < four.length; i++) { if (four[i]) size4 = Math.min(size4, fitChar(four[i], baseSize, cellW)); }
      // 읽기 순서: 왼쪽 위 → 오른쪽 위 → 왼쪽 아래 → 오른쪽 아래 ([0][1] / [2][3])
      var pos = [[cx - colOff, cy - rowOff], [cx + colOff, cy - rowOff], [cx - colOff, cy + rowOff], [cx + colOff, cy + rowOff]];
      for (var p = 0; p < 4; p++) { if (four[p]) drawChar(four[p], pos[p][0], pos[p][1], size4); }
    } else if (n === 2) {
      var size2 = Math.min(fitChar(chars[0], baseSize * 1.05, 0.62 * S), fitChar(chars[1], baseSize * 1.05, 0.62 * S));
      drawChar(chars[0], cx, cy - 0.175 * S, size2);
      drawChar(chars[1], cx, cy + 0.175 * S, size2);
    } else if (n === 1) {
      drawChar(chars[0], cx, cy, fitChar(chars[0], baseSize * 1.45, 0.62 * S));
    }

    // 3. 번짐 질감 (투명 잉크 여백)
    if (opts.texture !== 0) applySealTexture(ctx, S, rnd, opts.texture == null ? 0.78 : opts.texture);
    ctx.restore();
  }
  function makeStampCanvas(c, size, texture) {
    var S = size || 520;
    var info = stampInfoFor(c);
    var canvas = document.createElement('canvas');
    canvas.width = S; canvas.height = S;
    var ctx = canvas.getContext ? canvas.getContext('2d') : null;
    if (ctx) drawSeal(ctx, S, info, { texture: texture });
    return { canvas: canvas, info: info };
  }
  function renderSealToCanvas(canvas, c) {
    if (!canvas || !canvas.getContext) return null;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;
    var S = canvas.width || 256;
    if (ctx.clearRect) ctx.clearRect(0, 0, S, S);
    var info = stampInfoFor(c);
    drawSeal(ctx, S, info, { texture: 0.72 });
    return info;
  }
  var stampFontsRequested = {};
  function loadStampFonts(text) {
    if (!text || !document.fonts || !document.fonts.load) return;
    if (stampFontsRequested[text]) return;
    stampFontsRequested[text] = true;
    var specs = ['900 64px "Noto Serif KR"', '400 64px "Song Myung"', '400 64px "Nanum Brush Script"'];
    var pending = [];
    for (var i = 0; i < specs.length; i++) {
      try { pending.push(document.fonts.load(specs[i], text)); } catch (e) {}
    }
    if (!pending.length || typeof Promise === 'undefined' || !Promise.all) return;
    Promise.all(pending).then(function () {
      var box = $('results');
      if (!box || box.hidden) return;
      var c = selectedCandidate();
      var canvas = box.querySelector ? box.querySelector('.cand.is-selected canvas.seal-canvas') : null;
      if (c && canvas && canvas.getContext) renderSealToCanvas(canvas, c);
    }).catch(function () {});
  }
  function drawSelectedSeal(box) {
    var c = selectedCandidate();
    if (!c) return;
    var info = stampInfoFor(c);
    window.__knameStampPreview = info;
    var canvas = box && box.querySelector ? box.querySelector('.cand.is-selected canvas.seal-canvas') : null;
    if (canvas && canvas.getContext) renderSealToCanvas(canvas, c);
    loadStampFonts(info.chars.join(''));
  }
  function fmtScore(v) {
    var r = Math.round(v * 10) / 10;
    return (r % 1 === 0) ? String(r) : r.toFixed(1);
  }

  function renderStampBar(c) {
    var t = function (k) { return tr(k); };
    var st = state.stamp;
    var canHanja = hasHanjaStamp(c);
    var shapeBtns = STAMP_SHAPES.map(function (s) {
      var on = st.shape === s;
      return '<button type="button" class="stamp-opt' + (on ? ' is-active' : '') + '" data-action="stamp-set" data-stamp-key="shape" data-stamp-value="' + s + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(t('stamp.shape.' + s)) + '</button>';
    }).join('');
    var fontBtns = STAMP_FONTS.map(function (f) {
      var on = st.font === f.id;
      return '<button type="button" class="stamp-opt' + (on ? ' is-active' : '') + '" data-action="stamp-set" data-stamp-key="font" data-stamp-value="' + f.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(t('stamp.font.' + f.id)) + '</button>';
    }).join('');
    var textMode = stampTextModeFor(c);
    var hangulOn = textMode === 'hangul';
    var hanjaOn = textMode === 'hanja';
    var textBtns = '<button type="button" class="stamp-opt' + (hangulOn ? ' is-active' : '') + '" data-action="stamp-set" data-stamp-key="text" data-stamp-value="hangul" aria-pressed="' + (hangulOn ? 'true' : 'false') + '">' + esc(t('stamp.text.hangul')) + '</button>' +
      '<button type="button" class="stamp-opt' + (hanjaOn ? ' is-active' : '') + '" data-action="stamp-set" data-stamp-key="text" data-stamp-value="hanja" aria-pressed="' + (hanjaOn ? 'true' : 'false') + '"' +
      (canHanja ? '' : ' disabled title="' + esc(t('stamp.text.hanja_native')) + '"') + '>' + esc(t('stamp.text.hanja')) + '</button>';
    return '<div class="stamp-bar" role="group" aria-label="' + esc(t('stamp.bar.aria')) + '">' +
      '<div class="stamp-row"><span class="stamp-label">' + esc(t('stamp.shape')) + '</span>' +
        '<div class="stamp-opts" role="group" aria-label="' + esc(t('stamp.shape.aria')) + '">' + shapeBtns + '</div></div>' +
      '<div class="stamp-row"><span class="stamp-label">' + esc(t('stamp.font')) + '</span>' +
        '<div class="stamp-opts" role="group" aria-label="' + esc(t('stamp.font.aria')) + '">' + fontBtns + '</div></div>' +
      '<div class="stamp-row"><span class="stamp-label">' + esc(t('stamp.text')) + '</span>' +
        '<div class="stamp-opts" role="group" aria-label="' + esc(t('stamp.text.aria')) + '">' + textBtns + '</div>' +
        (canHanja ? '' : '<span class="stamp-note">' + esc(t('stamp.native_only')) + '</span>') + '</div>' +
      '<div class="stamp-save-row"><button type="button" class="btn-share btn-share--ghost stamp-save" data-action="save-stamp">' + esc(t('res.save_stamp')) + '</button></div>' +
      '</div>';
  }

  function renderCandidate(c, animateSeal) {
    var t = function (k) { return tr(k); };
    var lang = state.lang;
    var reasons = (lang === 'en' ? (c.reasons_en || []) : c.reasons) || [];
    var warnings = (lang === 'en' ? (c.warnings_en || []) : c.warnings) || [];

    var tags = [];
    tags.push('<span class="tag">' + esc(t('res.gender.' + c.gender)) + '</span>');
    tags.push('<span class="tag">' + esc(t('res.source.' + c.source)) + '</span>');
    var hrPos = normHangryeolPos(c.hangryeol_position);
    if (hrPos === 'first' || hrPos === 'second') {
      tags.push('<span class="tag tag--hangryeol">' + esc(t('res.hangryeol.badge.' + hrPos)) + '</span>');
    }
    (c.vibes || []).slice(0, 2).forEach(function (v) {
      if (v === 'native') return; // the source tag already says 순우리말 / Pure Korean
      tags.push('<span class="tag">' + esc(t('form.vibe.' + v)) + '</span>');
    });

    var hanjaHtml = '';
    if (!c.is_native && c.full_hanja) {
      hanjaHtml += '<span class="name-hanja">' + esc(c.full_hanja) + '</span>';
    }

    var selected = (c.rank === state.selectedRank);
    var out = [];
    out.push('<article class="card cand' + (selected ? ' is-selected' : '') + '" data-rank="' + esc(c.rank) + '">');
    out.push('<div class="cand-top">');
    out.push('<span class="rank-seal" role="img" aria-label="' + esc(tf('res.rank.aria', { n: c.rank })) + '">' + esc(c.rank) + '</span>');
    out.push('<div class="cand-name">');
    out.push('<p class="name-line"><span class="name-hangul">' + esc(c.full_hangul) + '</span>' + hanjaHtml + '</p>');
    out.push('<p class="name-rom">' + esc(c.romanized) + '</p>');
    out.push('<div class="cand-tags">' + tags.join('') + '</div>');
    out.push('</div>');
    out.push('<div class="cand-score"><span class="score-num">' + esc(c.score) + '</span><span class="score-max">/ ' + esc(c.score_max || 100) + '</span>' +
      '<span class="score-track"><span class="score-fill" style="width:' + Math.max(0, Math.min(100, Number(c.score) || 0)) + '%"></span></span></div>');
    if (selected) {
      var sealLabel = t('stamp.preview.aria') + ' ' + (lang === 'en' ? c.romanized : c.full_hangul);
      out.push('<canvas class="seal-stamp seal-canvas' + (animateSeal ? ' seal-anim' : '') + '" width="256" height="256" role="img" aria-label="' + esc(sealLabel) + '"></canvas>');
    }
    out.push('</div>');
    out.push('<div class="share-actions">');
    if (selected) {
      out.push('<span class="selected-badge" role="status">' + esc(t('res.selected')) + '</span>' +
        '<button type="button" class="btn-share" data-action="save-card">' + esc(t('res.save_card')) + '</button>' +
        '<button type="button" class="btn-share btn-share--ghost" data-action="copy-share">' + esc(t('res.copy_share')) + '</button>');
    } else {
      out.push('<button type="button" class="btn-share btn-share--ghost btn-select" data-action="select-cand" data-rank="' + esc(c.rank) + '">' + esc(t('res.select_name')) + '</button>');
    }
    out.push('</div>');
    if (selected) out.push(renderStampBar(c));

    out.push('<div class="cand-body">');
    out.push('<div class="bd-wrap"><p class="sub-head">' + esc(t('res.breakdown')) + '</p><div class="bd-list">');
    // Bars use the 100-point normalized breakdown; not-applicable components
    // are absent from breakdown_100, so no bar is drawn for them.
    var bd = c.breakdown_100 || c.breakdown || {};
    var bdMax = c.max_100 || c.max || {};
    var keys = Object.keys(bd);
    if (!keys.length) {
      out.push('<p class="tiny">—</p>');
    } else {
      keys.forEach(function (k) {
        var val = Number(bd[k]) || 0;
        var max = Number(bdMax[k]) || 0;
        var pct = max > 0 ? Math.max(0, Math.min(100, (val / max) * 100)) : 0;
        out.push('<div class="bd-row"><span class="bd-label" title="' + esc(t('comp.' + k)) + '">' + esc(t('comp.' + k)) + '</span>' +
          '<span class="bd-track"><span class="bd-fill is-' + esc(k) + '" style="width:' + pct + '%"></span></span>' +
          '<span class="bd-val">' + esc(fmtScore(val)) + '/' + esc(fmtScore(max)) + '</span></div>');
      });
    }
    out.push('</div></div>');

    out.push('<div class="reason-wrap"><p class="sub-head">' + esc(t('res.reasons')) + '</p><ul class="reason-list">');
    reasons.forEach(function (r) { out.push('<li>' + esc(r) + '</li>'); });
    out.push('</ul>');
    if (warnings.length) {
      out.push('<p class="sub-head warn-head">' + esc(t('res.warnings')) + '</p><ul class="reason-list warn-list">');
      warnings.forEach(function (w) { out.push('<li>' + esc(w) + '</li>'); });
      out.push('</ul>');
    }
    out.push('</div></div>');

    // 종합 이름 해설 — 한눈에 읽는 글자 뜻·사주 보완·음령오행·수리 4격 요약
    var read = buildNameReading(c);
    out.push('<div class="name-reading">');
    out.push('<p class="sub-head">' + esc(t('res.reading')) + '</p>');
    out.push('<p class="reading-lead">' + esc(read.lead) + '</p>');
    out.push('<ul class="reading-list">');
    out.push('<li><span class="rd-key">' + esc(t('res.reading.meaning')) + '</span><span class="rd-val">' + esc(read.meaning) + '</span></li>');
    out.push('<li><span class="rd-key">' + esc(t('res.reading.saju')) + '</span><span class="rd-val">' + esc(read.saju) + '</span></li>');
    if (read.sound) out.push('<li><span class="rd-key">' + esc(t('res.reading.sound')) + '</span><span class="rd-val">' + esc(read.sound) + '</span></li>');
    out.push('<li><span class="rd-key">' + esc(t('res.reading.suri')) + '</span><span class="rd-val">' + esc(read.suri) + '</span></li>');
    out.push('</ul></div>');

    // Hanja details
    if (c.is_native) {
      var nchip = '';
      if (c.hint_char) {
        var nativeMeaning = lang === 'en' ? (c.meaning_en || '') : (c.meaning_ko || '');
        nchip = '<p class="sub-head hanja-head">' + esc(t('res.hanja')) + '</p><div class="hanja-row"><span class="hanja-chip native-chip"><span class="hanja-char">' + esc(c.hint_char) + '</span>' +
          '<span class="hanja-meta"><span class="hanja-hun">' + esc(t('res.native.hint')) + '</span>' +
          (nativeMeaning ? '<span class="hanja-sub">' + esc(nativeMeaning) + '</span>' : '') + '</span></span></div>';
      }
      out.push(nchip + '<p class="native-note">' + esc(t('res.native.note')) + '</p>');
    } else if (c.hangul_only) {
      out.push('<p class="native-note">' + esc(t('res.hangul_only.note')) + '</p>');
    } else if (c.hanja_info && c.hanja_info.length) {
      out.push('<p class="sub-head hanja-head">' + esc(t('res.hanja')) + '</p><div class="hanja-row">');
      c.hanja_info.forEach(function (h) {
        if (!h || !h.char) return;
        var reading = (h.reading || []).join(lang === 'en' ? ', ' : '·');
        var line1, line2;
        if (lang === 'en') {
          var romReading = (h.reading || []).map(function (r) {
            return romSyllable(r);
          }).filter(Boolean).join(', ');
          line1 = esc(h.meaning_en || '');
          line2 = esc(romReading);
        } else {
          line1 = esc((h.hun || '') + (reading ? ' ' + reading : ''));
          line2 = esc(h.meaning_en || '');
        }
        var meta = [];
        if (h.strokes) meta.push(esc(h.strokes.won) + ' ' + (lang === 'en' ? 'won' : '원') + ' · ' + esc(h.strokes.fil) + ' ' + (lang === 'en' ? 'fil' : '필'));
        var elSpan = '';
        if (h.element) {
          elSpan = ' <span class="hanja-el el-' + h.element + '"><span class="hanja-dot"></span>' + esc(elLabel(h.element)) + '</span>';
        }
        out.push('<span class="hanja-chip"><span class="hanja-char">' + esc(h.char) + '</span><span class="hanja-meta">' +
          '<span class="hanja-hun">' + line1 + '</span>' +
          (line2 ? '<span class="hanja-sub">' + line2 + '</span>' : '') +
          '<span class="hanja-sub">' + meta.join(' · ') + elSpan + '</span></span></span>');
      });
      out.push('</div>');
    }
    out.push('</article>');
    return out.join('');
  }


  /* ------------------------------------------------------------------ name card / share */

  var SITE_URL = 'https://kname.chorokong.com/';
  function selectedCandidate() {
    var cands = (state.last && state.last.result && state.last.result.candidates) || [];
    for (var i = 0; i < cands.length; i++) {
      if (cands[i].rank === state.selectedRank) return cands[i];
    }
    return cands[0] || null;
  }
  function shareText(c) {
    var hanja = (!c.is_native && c.full_hanja) ? c.full_hanja : '';
    var score = fmtScore(c.score) + ' / ' + (c.score_max || 100);
    if (state.lang === 'en') {
      return 'My Korean name is ' + c.romanized + ' (' + c.full_hangul + (hanja ? ' ' + hanja : '') + ') — ' + score + '. Just my name + birthday, and it shows the math. #KoreanName #KName';
    }
    return '내 한국 이름은 ' + c.full_hangul + (hanja ? '(' + hanja + ')' : '') + ' — ' + score + '. 이름과 생일만 넣으면 계산해서 지어 줍니다. #한국이름 #이름짓기 #KName';
  }
  function drawSealOnCard(ctx, c, cx, cy, size) {
    var made = makeStampCanvas(c, 400, 0.75);
    window.__knameLastCardSeal = made.info;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-3 * Math.PI / 180);
    if (ctx.drawImage) ctx.drawImage(made.canvas, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  function makeNameCard(c) {
    var W = 1080, H = 1700;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var lang = state.lang;
    // ① 글자별 한자 풀이, ② 사주·음령·수리 요약, ③ 종합 이름 해설
    var read = buildNameReading(c);
    ctx.fillStyle = '#f6f1e8'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(34,28,23,.05)';
    for (var x = 30; x < W; x += 44) for (var y = 30; y < H; y += 44) { ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#e3d9ca'; ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, W - 96, H - 96);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#97271f';
    ctx.font = '600 34px sans-serif';
    ctx.fillText(lang === 'en' ? "WHAT'S YOUR KOREAN NAME?" : '내 한국 이름', W / 2, 150);
    ctx.fillStyle = '#221c17';
    ctx.font = '700 190px serif';
    ctx.fillText(c.full_hangul, W / 2, 400);
    if (!c.is_native && c.full_hanja) {
      // A leading '?' stays as a visible placeholder for the unconfirmed
      // surname Hanja on the card text; the seal stamp (buildSealChars) omits it.
      ctx.font = '700 84px serif'; ctx.fillStyle = '#574d43';
      ctx.fillText(c.full_hanja.split('').join(' '), W / 2, 520);
    }
    ctx.font = '600 48px sans-serif'; ctx.fillStyle = '#8b8073';
    ctx.fillText(c.romanized, W / 2, 600);
    ctx.font = '700 42px serif'; ctx.fillStyle = '#97271f';
    ctx.fillText(fmtScore(c.score) + ' / ' + (c.score_max || 100), W / 2, 660);

    // divider between the header block and the readings
    ctx.strokeStyle = '#e3d9ca'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(90, 700); ctx.lineTo(W - 90, 700); ctx.stroke();

    // ① character-by-character Hanja reading (hun-eum · element · won strokes)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#97271f'; ctx.font = '700 24px sans-serif';
    ctx.fillText(lang === 'en' ? 'CHARACTER MEANINGS' : '글자 풀이', 90, 752);
    var rowY = 806;
    (read ? read.cardChars : []).forEach(function (row) {
      ctx.font = '700 54px serif';
      var cw = row.char ? ctx.measureText(row.char).width : 0;
      ctx.font = '400 29px sans-serif';
      var tw = ctx.measureText(row.text).width;
      var gap = row.char ? 22 : 0;
      var total = cw + gap + tw;
      var sx = Math.max(90, (W - total) / 2);
      if (row.char) {
        ctx.fillStyle = '#221c17'; ctx.font = '700 54px serif';
        ctx.fillText(row.char, sx, rowY);
      }
      ctx.fillStyle = '#574d43'; ctx.font = '400 29px sans-serif';
      ctx.fillText(row.text, sx + cw + gap, rowY - 4);
      rowY += 72;
    });

    // ② saju · sound elements · numerology summary
    ctx.fillStyle = '#97271f'; ctx.font = '700 24px sans-serif';
    ctx.fillText(lang === 'en' ? 'SAJU · SOUND · NUMEROLOGY' : '사주 · 음령 · 수리', 90, 952);
    ctx.fillStyle = '#574d43'; ctx.font = '400 25px sans-serif';
    var y2 = 1004;
    (read ? read.cardSummary : []).slice(0, 3).forEach(function (line) {
      var n = wrapText(ctx, line, 90, y2, W - 180, 38, 2);
      y2 += 38 * Math.max(1, n) + 6;
    });

    // ③ overall name reading — kept clear of the seal at the bottom right
    var cLabelY = Math.max(1152, y2 + 24);
    ctx.fillStyle = '#97271f'; ctx.font = '700 24px sans-serif';
    ctx.fillText(lang === 'en' ? 'NAME READING' : '종합 이름 해설', 90, cLabelY);
    ctx.fillStyle = '#574d43'; ctx.font = '400 30px sans-serif';
    var bodyY = cLabelY + 52;
    var sealTop = H - 200 - 210 / 2;
    var room = Math.max(1, Math.floor((sealTop - 12 - bodyY) / 44) + 1);
    if (read) wrapText(ctx, read.lead, 90, bodyY, W - 180, 44, Math.min(5, room));

    drawSealOnCard(ctx, c, W - 170, H - 200, 210);
    ctx.textAlign = 'center';
    ctx.font = '500 30px sans-serif'; ctx.fillStyle = '#8b8073';
    ctx.fillText('K-Name Studio · ' + SITE_URL.replace('https://', ''), W / 2, H - 58);
    return canvas;
  }
  function wrapText(ctx, text, cx, y, maxW, lh, maxLines) {
    var words = String(text).split(/\s+/), lines = [], line = '';
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    });
    if (line) lines.push(line);
    var drawn = lines.slice(0, maxLines);
    drawn.forEach(function (l, i) { ctx.fillText(l, cx, y + i * lh); });
    return drawn.length;
  }
  function triggerPngDownload(canvas, filename) {
    function clickUrl(url) {
      var a = document.createElement('a');
      a.href = url; a.download = filename;
      if (a.style) a.style.display = 'none';
      if (document.body && document.body.appendChild) document.body.appendChild(a);
      if (a.click) a.click();
      if (a.remove) a.remove();
      if (String(url).indexOf('blob:') === 0 && typeof URL !== 'undefined' && URL.revokeObjectURL) {
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      }
    }
    try {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (!blob) { clickUrl(canvas.toDataURL('image/png')); return; }
          clickUrl(URL.createObjectURL(blob));
        }, 'image/png');
      } else if (canvas.toDataURL) {
        clickUrl(canvas.toDataURL('image/png'));
      }
    } catch (e) {}
  }
  function saveNameCard() {
    var c = selectedCandidate(); if (!c) return;
    var canvas = makeNameCard(c);
    window.__knameLastCard = canvas;
    triggerPngDownload(canvas, 'k-name-' + c.romanized.replace(/\s+/g, '-').toLowerCase() + '.png');
  }
  function saveStampPng() {
    var c = selectedCandidate(); if (!c) return;
    var made = makeStampCanvas(c, 520, 0.82);
    window.__knameLastStamp = made.canvas;
    var base = String(c.romanized || c.full_hangul || 'k-name').replace(/\s+/g, '-').toLowerCase();
    triggerPngDownload(made.canvas, 'k-name-stamp-' + base + (made.info.text === 'hanja' ? '-hanja' : '') + '.png');
  }
  function copyShare(btn) {
    var c = selectedCandidate(); if (!c) return;
    var text = shareText(c);
    function done() {
      if (!btn) return;
      var orig = btn.textContent;
      btn.textContent = tr('res.copied');
      window.setTimeout(function () { btn.textContent = orig; }, 1800);
    }
    if (navigator.share) {
      navigator.share({ title: 'K-Name Studio', text: text, url: SITE_URL }).then(done).catch(function () {});
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    ta.remove();
  }

  /* ------------------------------------------------------------------ init */

  function toggleLang() {
    state.lang = state.lang === 'ko' ? 'en' : 'ko';
    applyStaticI18n();
    if (state.last) {
      ensureRomanized(state.last.result).then(function () { renderResults(false); });
      renderResults(false);
    } else if (!$('results').hidden && $('claim-email') && (!$('claim-key-box') || $('claim-key-box').hidden)) {
      showClaimPanel(); // not after a key is shown: it is displayed only once
    }
  }

  function init() {
    fillDatalists();
    $('lang-toggle').addEventListener('click', toggleLang);
    document.querySelectorAll('.mode-tab').forEach(function (btn) {
      btn.addEventListener('click', function () { setMode(btn.getAttribute('data-mode')); });
    });
    $('name-form').addEventListener('submit', function (e) { e.preventDefault(); submitForm(); });
    $('sample-btn').addEventListener('click', function () { fillSample(); submitForm(); });
    $('surname').addEventListener('input', updateSurnameHint);
    $('results').addEventListener('keydown', function (e) {
      if (!e || e.key !== 'Enter') return;
      var id = e.target && e.target.id;
      if (id === 'claim-email') { e.preventDefault(); submitClaim(null); }
      else if (id === 'api-key-input') { e.preventDefault(); applyApiKey(); }
    });
    $('results').addEventListener('click', function (e) {
      var target = e && e.target;
      var btn = target && target.closest ? target.closest('[data-action]') : null;
      if (btn) {
        var action = btn.getAttribute('data-action');
        if (action === 'save-card') saveNameCard();
        else if (action === 'copy-share') copyShare(btn);
        else if (action === 'select-cand') selectCandidate(btn.getAttribute('data-rank'));
        else if (action === 'show-more') showMore();
        else if (action === 'stamp-set') setStampOption(btn.getAttribute('data-stamp-key'), btn.getAttribute('data-stamp-value'));
        else if (action === 'save-stamp') saveStampPng();
        else if (action === 'claim-submit') submitClaim(btn);
        else if (action === 'claim-copy') copyClaimKey(btn);
        else if (action === 'key-apply') applyApiKey();
        return;
      }
      // Clicking anywhere else on a candidate card selects that name too.
      var card = target && target.closest ? target.closest('.cand[data-rank]') : null;
      if (card) selectCandidate(card.getAttribute('data-rank'));
    });
    ['surname', 'given', 'birth', 'time', 'hanja', 'hangryeol'].forEach(function (fid) {
      var input = $(fid);
      if (input) input.addEventListener('input', function () {
        if (fid === 'birth' || fid === 'time') state.dtDraft[fid] = input.value || '';
        if (input.removeAttribute) input.removeAttribute('aria-invalid');
        var slot = $('err-' + fid); if (slot) slot.hidden = true;
        if (fid === 'hangryeol') updateHangryeolPicker();
      });
      if (input && (fid === 'birth' || fid === 'time')) {
        input.addEventListener('change', function () { state.dtDraft[fid] = input.value || ''; });
      }
    });
    var gks = $('gkorean-surname');
    if (gks) gks.addEventListener('change', function () {
      if (gks.removeAttribute) gks.removeAttribute('aria-invalid');
      var slot = $('err-gkorean-surname'); if (slot) slot.hidden = true;
    });
    var hrHanja = $('hangryeol-hanja');
    if (hrHanja) hrHanja.addEventListener('change', onHangryeolHanjaChange);
    var hrReadings = $('hangryeol-readings');
    if (hrReadings) hrReadings.addEventListener('click', onHangryeolReadingPick);
    $('hangryeol-pos').addEventListener('change', function () {
      var slot = $('err-hangryeol'); if (slot) slot.hidden = true;
      var input = $('hangryeol'); if (input) input.removeAttribute('aria-invalid');
    });
    setMode('ko');
    applyStaticI18n();
    clientId(); // mint + persist the anonymous ID on first open
    loadMeta();
    loadQuota().catch(function () { /* unavailable text already shown */ });
    if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
      try {
        document.fonts.ready.then(function () {
          var box = $('results');
          if (box && !box.hidden) drawSelectedSeal(box);
        });
      } catch (e) {}
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
