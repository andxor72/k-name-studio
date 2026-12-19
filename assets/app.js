/* K-Name Studio — demo UI (vanilla JS, no dependencies, no storage, no network) */
(function () {
  'use strict';

  var E = window.KNameEngine;
  if (!E) { return; }

  var state = { mode: 'ko', lang: 'ko', last: null, busy: false, errorKey: null, errorField: null };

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
      'banner.sub': 'k-name-skill 오픈소스 공개 준비 중',
      'brand.tag': '한국 이름 스튜디오 · 무료 라이브 데모',
      'nav.how': '엔진 구조',
      'hero.kicker': 'k-name-skill 라이브 데모',
      'hero.title': '이름에는 계산이 있습니다.',
      'hero.sub': '사주 오행, 음령오행, 영문 음소 음차, 인명용 한자, 원형이정 4격까지. k-name-skill의 4기둥 엔진이 브라우저 안에서 그대로 돌아가 한국 이름을 추천합니다.',
      'form.heading': '이름 추천 입력',
      'tab.ko': '한국인',
      'tab.ko.desc': '성씨는 그대로, 이름만 추천',
      'tab.global': '외국인 · 새 이름',
      'tab.global.desc': '성씨와 이름을 함께 추천',
      'form.surname': '성씨 (필수)',
      'form.surname.ph': '김 (또는 Kim)',
      'form.given': '이름 (영문) (필수)',
      'form.given.ph': '예: Sophia',
      'form.gsurname': '원래 성 (선택)',
      'form.gsurname.ph': '예: Rivera',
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
      'form.vibe.kpop': 'K-pop 무대',
      'form.vibe.royal': '전통·학자',
      'form.vibe.native': '순우리말',
      'form.script': '이름 종류',
      'form.script.any': '전체 (한자 + 순우리말)',
      'form.script.hanja': '한자 이름만',
      'form.script.native': '순우리말만',
      'form.avoid': '피할 음절 (선택)',
      'form.avoid.ph': '예: 서, 연',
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
      'form.privacy': '입력한 내용은 브라우저 밖으로 전송되지 않고 어디에도 저장되지 않습니다.',

      'hint.custom': '표에 없는 성씨입니다. 한글 한 글자면 그대로 추천하고, 수리는 "해당 없음"으로 둡니다.',
      'hint.strokes': '원획 {n}획',
      'hint.meaning': '뜻',

      'how.kicker': 'How it works',
      'how.title': '4기둥 엔진',
      'how.sub': 'k-name-skill v0.1.0의 알고리즘을 순수 자바스크립트로 그대로 옮겼습니다. 외부 서버도, API 키도 없습니다.',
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
      'footer.privacy': '모든 계산은 브라우저 안에서만 실행됩니다. 서버 전송·계정·저장 없음.',
      'footer.disclaimer': E.engine.DISCLAIMER_KO,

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
      'res.surname.title': '추천 한국 성씨',
      'res.step.echo': '1단계 · 음차 에코',
      'res.step.echo-partial': '1단계 · 부분 음차 에코',
      'res.step.meaning': '2단계 · 뜻 에코',
      'res.step.default': '3단계 · 기본 성씨 풀',
      'res.surname.kept': '입력한 성씨 그대로',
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
      'res.save_card': '이름 카드 저장',
      'res.copy_share': '공유 문구 복사',
      'res.copied': '복사됐어요',

      'err.NO_SURNAME': '성씨를 입력해 주세요. (예: 김)',
      'err.NO_GIVEN': '영문 이름을 입력해 주세요. (예: Sophia)',
      'err.BAD_SURNAME': '성씨는 한글 한 글자(예: 김) 또는 표에 있는 로마자(예: Kim)여야 합니다.',
      'err.BAD_HANJA': '성씨 한자는 한 글자만 넣을 수 있습니다(예: 金).',
      'err.BAD_TIME': '출생 시각은 생년월일을 넣었을 때만 쓸 수 있습니다.',
      'err.BAD_BIRTH': '생년월일을 다시 확인해 주세요. (양력 1900~2100년)',
      'err.BAD_GIVEN': '영문 이름을 입력해 주세요. (예: Sophia)',
      'err.EMPTY_POOL': '조건을 모두 적용하면 남는 이름이 없습니다. 성별·이름 종류·피할 음절을 줄여 보세요.',
      'err.GENERIC': '계산 중 문제가 생겼습니다. 입력값을 확인해 주세요.'
    },
    en: {
      'doc.title': 'K-Name Studio — Free Korean name generator demo · k-name-skill',
      'banner.sub': 'k-name-skill open-source release in preparation · free for personal & research use; commercial licensing: cgking72@gmail.com',
      'brand.tag': 'Korean Name Studio · free live demo',
      'nav.how': 'How it works',
      'hero.kicker': 'k-name-skill live demo',
      'hero.title': 'Every Korean name has a calculation.',
      'hero.sub': 'Birth-date five elements, Korean sound-element harmony, English phonetic echo, inmyeong-yong Hanja and 4-grid numerology — the four-pillar engine of k-name-skill runs right here in your browser to recommend Korean names.',
      'form.heading': 'Name recommendation input',
      'tab.ko': 'Korean',
      'tab.ko.desc': 'Keep your surname, get given names',
      'tab.global': 'Global · New name',
      'tab.global.desc': 'Surname and given name together',
      'form.surname': 'Surname (required)',
      'form.surname.ph': '김 (or Kim)',
      'form.given': 'Given name (English) (required)',
      'form.given.ph': 'e.g. Sophia',
      'form.gsurname': 'Original surname (optional)',
      'form.gsurname.ph': 'e.g. Rivera',
      'form.surname_meaning': 'Surname meaning hint (optional)',
      'form.surname_meaning.ph': 'e.g. forest',
      'form.audience_foreign': 'Favor names that are easy for non-Korean speakers to pronounce',
      'form.birth': 'Birth date (solar / 양력) (required)',
      'form.time': 'Birth time (optional)',
      'form.gender': 'Gender',
      'form.gender.any': 'Not specified',
      'form.gender.female': 'Female',
      'form.gender.male': 'Male',
      'form.gender.unisex': 'Unisex',
      'form.vibe': 'Name mood',
      'form.vibe.any': 'Any',
      'form.vibe.kdrama': 'K-drama lead',
      'form.vibe.kpop': 'K-pop stage',
      'form.vibe.royal': 'Royal scholar',
      'form.vibe.native': 'Pure Korean',
      'form.script': 'Name script',
      'form.script.any': 'All (Hanja + pure Korean)',
      'form.script.hanja': 'Hanja names only',
      'form.script.native': 'Pure Korean only',
      'form.avoid': 'Syllables to avoid (optional)',
      'form.avoid.ph': 'e.g. 서, 연',
      'form.advanced': 'Advanced — sound table · linking · stroke basis',
      'form.dialect': 'Sound-element table',
      'form.dialect.mainstream': 'Common (ㅇㅎ=土)',
      'form.dialect.haerye': 'Haeryebon (ㅁㅂㅍ=土)',
      'form.pronunciation': 'Linking (연음)',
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
      'form.privacy': 'Nothing you type leaves your browser, and nothing is stored.',

      'hint.custom': 'Not in the 25-surname table — one Hangul syllable is accepted as is; numerology is not applicable.',
      'hint.strokes': '{n} won strokes',
      'hint.meaning': 'meaning',

      'how.kicker': 'How it works',
      'how.title': 'The four-pillar engine',
      'how.sub': 'A direct JavaScript port of the k-name-skill v0.1.0 algorithm. No server, no API key.',
      'how.p1.t': 'Dual mode + 3-step surname engine',
      'how.p1.d': 'Koreans keep their surname and get given names only. For non-Koreans the surname and given name are chosen together: phonetic echo (Lee→이, Zhang→장) → meaning echo → default surname pool.',
      'how.p2.t': 'Saju 4 pillars → deficient element',
      'how.p2.d': 'Year, month, day (and hour) pillars from the solar birth date, with the ipchun and 12 solar-term boundaries and hidden-stem weights. Deficient elements are supplemented and excess ones avoided. A simplified reading — it does not determine a yongsin.',
      'how.p3.t': 'Phonetic echo + sound elements',
      'how.p3.d': 'Multi-letter units such as sh·ch·th·ph are matched as onsets and echoed into Korean syllables, then checked for sound-element harmony by initial consonant (ㄱㅋ Wood · ㄴㄷㄹㅌ Fire · ㅇㅎ Earth · ㅅㅈㅊ Metal · ㅁㅂㅍ Water). Linking is applied by default.',
      'how.p4.t': 'Inmyeong-yong Hanja + 4-grid numerology',
      'how.p4.d1': 'Syllables are composed from the inmyeong-yong Hanja pool by meaning, element and tone, alongside pure Korean names. Won, Hyeong, I and Jeong grids are scored against the 81-numerology table at low weight.',
      'how.license': 'k-name-skill is free for personal, research and educational use; commercial websites, SaaS and APIs require a prior written agreement. The skill repository is being prepared for open-source release.',

      'footer.tag': 'k-name-skill live demo',
      'footer.privacy': 'Everything runs inside your browser. No server calls, no account, nothing stored.',
      'footer.disclaimer': E.engine.DISCLAIMER_EN,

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
      'res.surname.title': 'Recommended Korean surname',
      'res.step.echo': 'Step 1 · phonetic echo',
      'res.step.echo-partial': 'Step 1 · partial phonetic echo',
      'res.step.meaning': 'Step 2 · meaning echo',
      'res.step.default': 'Step 3 · default surname pool',
      'res.surname.kept': 'surname kept as entered',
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
      'res.save_card': 'Save name card',
      'res.copy_share': 'Copy share text',
      'res.copied': 'Copied',

      'err.NO_SURNAME': 'Please enter a surname. (e.g. 김)',
      'err.NO_GIVEN': 'Please enter an English given name. (e.g. Sophia)',
      'err.BAD_SURNAME': 'Surname must be one Hangul syllable (e.g. 김) or a romanized name from the table (e.g. Kim).',
      'err.BAD_HANJA': 'Surname Hanja must be a single character (e.g. 金).',
      'err.BAD_TIME': 'A birth time can be used only together with a birth date.',
      'err.BAD_BIRTH': 'Please check the birth date. (solar, 1900–2100)',
      'err.BAD_GIVEN': 'Please enter an English given name. (e.g. Sophia)',
      'err.EMPTY_POOL': 'No names remain after all filters. Try relaxing gender, name script or avoided syllables.',
      'err.GENERIC': 'Something went wrong while calculating. Please check the inputs.'
    }
  };

  function tr(key) {
    var d = I18N[state.lang] || I18N.ko;
    if (d[key] !== undefined) return d[key];
    if (I18N.ko[key] !== undefined) return I18N.ko[key];
    return key;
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

  /* ------------------------------------------------------------------ static i18n */

  function applyStaticI18n() {
    document.documentElement.lang = state.lang;
    document.title = tr('doc.title');
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) { nodes[i].textContent = tr(nodes[i].getAttribute('data-i18n')); }
    var phs = document.querySelectorAll('[data-i18n-placeholder]');
    for (var j = 0; j < phs.length; j++) { phs[j].setAttribute('placeholder', tr(phs[j].getAttribute('data-i18n-placeholder'))); }
    renderHowCounts();
    updateSurnameHint();
    if (state.errorKey) { $('form-error').textContent = tr(state.errorKey); if (state.errorField && $('err-' + state.errorField)) $('err-' + state.errorField).textContent = tr(state.errorKey); }
    if (state.busy) { $('submit-btn').querySelector('.btn-label').textContent = tr('form.busy'); }
  }

  function renderHowCounts() {
    var st = E.stats();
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

  function updateSurnameHint() {
    var hint = $('surname-hint');
    if (!hint) return;
    if (state.mode !== 'ko') { hint.textContent = ''; return; }
    var raw = $('surname').value.trim();
    if (!raw) { hint.textContent = ''; return; }
    var kb = E.getKB();
    var sn = kb.surname_by_hangul[raw];
    if (!sn) {
      var key = E.phonetics.normalize(raw);
      if (key && kb.surname_echo[key]) sn = kb.surname_by_hangul[kb.surname_echo[key]];
    }
    if (!sn) { hint.textContent = tr('hint.custom'); return; }
    var el = sn.element || 'earth';
    var won = sn.strokes ? sn.strokes.won : null;
    var parts = [];
    parts.push('<b>' + esc(sn.hanja) + '</b>');
    parts.push(esc(sn.romanized.common) + ' (' + esc(sn.romanized.revised) + ')');
    if (won !== null) parts.push(esc(tf('hint.strokes', { n: won })));
    var mean = state.lang === 'en' ? (sn.meaning_en || []).join(', ') : (sn.meaning_ko || '');
    if (mean) parts.push(esc(tr('hint.meaning')) + ': ' + esc(mean));
    hint.innerHTML = esc(sn.hangul) + ' ' + parts.join(' · ') +
      ' · <span class="el-pill el-' + el + '">' + EL_HANJA[el] + ' ' + (state.lang === 'en' ? EL_EN[el] : EL_KO[el]) + '</span>';
  }

  function fillDatalists() {
    var kb = E.getKB();
    $('surname-list').innerHTML = kb.surnames.map(function (s) {
      return '<option value="' + esc(s.hangul) + '">' + esc(s.hangul + ' · ' + s.romanized.common) + '</option>';
    }).join('');
    var keys = Object.keys(kb.echo_hints).sort();
    $('given-list').innerHTML = keys.map(function (k) {
      var label = k.charAt(0).toUpperCase() + k.slice(1);
      return '<option value="' + esc(label) + '"></option>';
    }).join('');
  }

  var SAMPLES = {
    ko: { surname: '김', birth: '1990-05-17', time: '', gender: 'female', vibe: 'kdrama', script: 'any', avoid: '', hanja: '', dialect: 'mainstream', pronunciation: 'link', strokes: 'won' },
    global: { given: 'Sophia', gsurname: 'Rivera', 'surname-meaning': '', 'audience-foreign': false, birth: '1995-03-12', time: '', gender: 'female', vibe: '', script: 'any', avoid: '', dialect: 'mainstream', pronunciation: 'link', strokes: 'won', 'roman-style': 'common' }
  };

  function fillSample() {
    var s = SAMPLES[state.mode];
    Object.keys(s).forEach(function (id) {
      var el = $(id);
      if (!el) return;
      if (el.type === 'checkbox') el.checked = !!s[id];
      else el.value = s[id];
    });
    updateSurnameHint();
  }

  function formError(code) {
    var e = new Error(code);
    e.code = code;
    return e;
  }

  function collectOpts() {
    var opts = {
      birth: $('birth').value || null,
      time: $('time').value || null,
      gender: $('gender').value || null,
      vibe: $('vibe').value || null,
      script: $('script').value || 'any',
      avoid: $('avoid').value || '',
      dialect: $('dialect').value || 'mainstream',
      pronunciation: $('pronunciation').value || 'link',
      strokes_basis: $('strokes').value || 'won',
      count: 5,
      lang: state.lang
    };
    if (state.mode === 'ko') {
      var sn = $('surname').value.trim();
      if (!sn) throw formError('NO_SURNAME');
      opts.surname = sn;
      var hj = $('hanja').value.trim();
      if (hj) opts.hanja = hj;
    } else {
      var gv = $('given').value.trim();
      if (!gv) throw formError('NO_GIVEN');
      opts.given = gv;
      var gs = $('gsurname').value.trim();
      if (gs) opts.surname = gs;
      var sm = $('surname-meaning').value.trim();
      if (sm) opts.surname_meaning = sm;
      opts.roman_style = $('roman-style').value || 'common';
      if ($('audience-foreign').checked) opts.audience = 'foreign';
    }
    if (!opts.birth) throw formError('BAD_BIRTH');
    return opts;
  }

  var ERR_FIELD = { NO_SURNAME: 'surname', BAD_SURNAME: 'surname', NO_GIVEN: 'given', BAD_GIVEN: 'given', BAD_BIRTH: 'birth', BAD_TIME: 'time', BAD_HANJA: 'hanja' };
  function showError(err) {
    var code = err && err.code ? String(err.code) : '';
    var key = (code && I18N.ko['err.' + code]) ? ('err.' + code) : 'err.GENERIC';
    clearError();
    state.errorKey = key;
    var box = $('form-error');
    box.textContent = tr(key);
    box.hidden = false;
    hideResults();
    var fid = ERR_FIELD[code];
    if (fid && $(fid)) {
      state.errorField = fid;
      var input = $(fid);
      input.setAttribute('aria-invalid', 'true');
      var slot = $('err-' + fid);
      if (slot) { slot.textContent = tr(key); slot.hidden = false; input.setAttribute('aria-describedby', 'err-' + fid); }
      if (input.scrollIntoView) { try { input.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { input.scrollIntoView(); } }
      window.setTimeout(function () { if (input.focus) { try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); } } }, 350);
    }
  }
  function clearError() {
    state.errorKey = null; state.errorField = null;
    var box = $('form-error'); if (box) box.hidden = true;
    ['surname', 'given', 'birth', 'time', 'hanja'].forEach(function (fid) {
      var input = $(fid); if (input && input.removeAttribute) input.removeAttribute('aria-invalid');
      var slot = $('err-' + fid); if (slot) { slot.hidden = true; slot.textContent = ''; }
    });
  }
  function hideResults() {
    var r = $('results');
    r.hidden = true;
    r.innerHTML = '';
    state.last = null;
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
    setBusy(true);
    window.setTimeout(function () {
      try {
        var mode = state.mode;
        var result = mode === 'ko' ? E.ko(opts) : E.global(opts);
        state.last = { mode: mode, opts: opts, result: result };
        renderResults(true);
      } catch (err) {
        showError(err);
      } finally {
        setBusy(false);
      }
    }, 20);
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
      var snTxt = result.surname.hangul + (result.surname.hanja ? ' (' + result.surname.hanja + ')' : '');
      meta = tf('res.meta.ko', { surname: snTxt });
    } else {
      meta = tf('res.meta.global', { given: result.input.given });
    }
    html.push('<div class="results-head"><h2>' + esc(t('res.candidates.title')) + '</h2><span class="results-meta">' + esc(meta) + ' · ' + esc(t('res.candidates.sub')) + '</span></div>');

    html.push(renderSaju(result.saju));
    if (last.mode === 'global') html.push(renderSurname(result.surname));

    html.push('<div class="cand-list">' + result.candidates.map(renderCandidate).join('') + '</div>');
    html.push('<p class="disclaimer">' + esc(L(result.disclaimer_ko || result.disclaimer, result.disclaimer_en || result.disclaimer)) + '</p>');
    box.innerHTML = html.join('');
    box.hidden = false;

    if (doScroll) {
      var top = box.getBoundingClientRect().top + window.pageYOffset - 76;
      try { window.scrollTo({ top: top, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, top); }
    }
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

    var termName = lang === 'en' ? (E.saju.JIE_EN[saju.month_term.name] || saju.month_term.name) : saju.month_term.name;
    var monthName = lang === 'en' ? (E.saju.JIE_MONTH_EN[saju.month_term.month] || saju.month_term.month) : saju.month_term.month;
    out.push('<p class="term-line"><b>' + esc(t('res.term')) + '</b> · ' + esc(termName) + ' (' + esc(monthName) + ') · ' + esc(saju.month_term.at) + ' KST</p>');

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

    var strength = lang === 'en' ? (saju.strength_note_en || saju.strength_note) : saju.strength_note;
    if (strength) out.push('<p class="saju-strength"><b>' + esc(t('res.strength')) + '</b> · ' + esc(strength) + '</p>');

    var notes = (lang === 'en' ? saju.notes_en : saju.notes) || [];
    if (notes.length) {
      out.push('<ul class="notes">' + notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>');
    }
    out.push('<p class="tiny">' + esc(lang === 'en' ? (saju.note_en || saju.note) : saju.note) + '</p>');
    out.push('</section>');
    return out.join('');
  }

  function renderSurname(sn) {
    var t = function (k) { return tr(k); };
    var stepLabels = { 'echo': t('res.step.echo'), 'echo-partial': t('res.step.echo-partial'), 'meaning': t('res.step.meaning'), 'default': t('res.step.default') };
    var reason = state.lang === 'en' ? (sn.reason_en || sn.reason) : sn.reason;
    return '<section class="card surname-card">' +
      '<div class="card-head"><h3>' + esc(t('res.surname.title')) + '</h3><span class="badge badge--seal">' + esc(stepLabels[sn.step] || sn.step) + '</span></div>' +
      '<div class="surname-main"><span class="surname-big">' + esc(sn.hangul) + '</span><span class="surname-hanja">' + esc(sn.hanja) + '</span><span class="surname-rom">' + esc(sn.romanized) + '</span></div>' +
      '<p class="surname-reason">' + esc(reason) + '</p></section>';
  }


  function sealChars(c) {
    var src = (!c.is_native && c.full_hanja) ? c.full_hanja : c.full_hangul;
    return String(src || '').split('').filter(function (ch) { return ch.trim(); }).slice(0, 3);
  }
  function sealSvg(c, cls) {
    var chars = sealChars(c);
    var n = Math.max(chars.length, 1);
    var fs = n >= 3 ? 30 : 36;
    var step = n >= 3 ? 34 : 42;
    var y0 = 60 - ((n - 1) * step) / 2;
    var texts = chars.map(function (ch, i) {
      return '<text x="48" y="' + (y0 + i * step) + '" text-anchor="middle" dominant-baseline="central" font-size="' + fs + '" font-weight="700" fill="#f7f1e3" font-family="serif">' + esc(ch) + '</text>';
    }).join('');
    return '<svg class="' + (cls || 'seal-stamp') + '" viewBox="0 0 96 120" aria-hidden="true" focusable="false">' +
      '<defs><filter id="seal-rough" x="-5%" y="-5%" width="110%" height="110%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="n" scale="2.4"/></filter></defs>' +
      '<g filter="url(#seal-rough)"><rect x="4" y="4" width="88" height="112" rx="12" fill="#b8342a"/>' +
      '<rect x="11" y="11" width="74" height="98" rx="8" fill="none" stroke="#f7f1e3" stroke-width="2" opacity="0.75"/>' +
      texts + '</g></svg>';
  }
  function fmtScore(v) {
    var r = Math.round(v * 10) / 10;
    return (r % 1 === 0) ? String(r) : r.toFixed(1);
  }

  function renderCandidate(c) {
    var t = function (k) { return tr(k); };
    var lang = state.lang;
    var reasons = (lang === 'en' ? (c.reasons_en || c.reasons) : c.reasons) || [];
    var warnings = (lang === 'en' ? (c.warnings_en || c.warnings) : c.warnings) || [];

    var tags = [];
    tags.push('<span class="tag">' + esc(t('res.gender.' + c.gender)) + '</span>');
    tags.push('<span class="tag">' + esc(t('res.source.' + c.source)) + '</span>');
    (c.vibes || []).slice(0, 2).forEach(function (v) {
      if (v === 'native') return; // the source tag already says 순우리말 / Pure Korean
      tags.push('<span class="tag">' + esc(t('form.vibe.' + v)) + '</span>');
    });

    var hanjaHtml = '';
    if (!c.is_native && c.full_hanja) {
      hanjaHtml += '<span class="name-hanja">' + esc(c.full_hanja) + '</span>';
    }

    var out = [];
    out.push('<article class="card cand' + (c.rank === 1 ? ' cand--top' : '') + '">');
    out.push('<div class="cand-top">');
    out.push('<span class="rank-seal" role="img" aria-label="' + esc(tf('res.rank.aria', { n: c.rank })) + '">' + esc(c.rank) + '</span>');
    out.push('<div class="cand-name">');
    out.push('<p class="name-line"><span class="name-hangul">' + esc(c.full_hangul) + '</span>' + hanjaHtml + '</p>');
    out.push('<p class="name-rom">' + esc(c.romanized) + '</p>');
    out.push('<div class="cand-tags">' + tags.join('') + '</div>');
    out.push('</div>');
    out.push('<div class="cand-score"><span class="score-num">' + esc(c.score) + '</span><span class="score-max">/ 100</span>' +
      '<span class="score-track"><span class="score-fill" style="width:' + Math.max(0, Math.min(100, Number(c.score) || 0)) + '%"></span></span></div>');
    if (c.rank === 1) out.push(sealSvg(c));
    out.push('</div>');
    if (c.rank === 1) {
      out.push('<div class="share-actions">' +
        '<button type="button" class="btn-share" data-action="save-card">' + esc(t('res.save_card')) + '</button>' +
        '<button type="button" class="btn-share btn-share--ghost" data-action="copy-share">' + esc(t('res.copy_share')) + '</button></div>');
    }

    out.push('<div class="cand-body">');
    out.push('<div class="bd-wrap"><p class="sub-head">' + esc(t('res.breakdown')) + '</p><div class="bd-list">');
    var keys = Object.keys(c.breakdown || {});
    if (!keys.length) {
      out.push('<p class="tiny">—</p>');
    } else {
      var maxSum = keys.reduce(function (a, k) { return a + (Number(c.max[k]) || 0); }, 0);
      var factor = maxSum > 0 ? 100 / maxSum : 1;
      keys.forEach(function (k) {
        var val = (Number(c.breakdown[k]) || 0) * factor;
        var max = (Number(c.max[k]) || 0) * factor;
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

    // Hanja details
    if (c.is_native) {
      var nchip = '';
      if (c.hint_char) {
        nchip = '<p class="sub-head hanja-head">' + esc(t('res.hanja')) + '</p><div class="hanja-row"><span class="hanja-chip native-chip"><span class="hanja-char">' + esc(c.hint_char) + '</span>' +
          '<span class="hanja-meta"><span class="hanja-hun">' + esc(t('res.native.hint')) + '</span>' +
          '<span class="hanja-sub">' + esc(c.meaning_ko || '') + '</span></span></span></div>';
      }
      out.push(nchip + '<p class="native-note">' + esc(t('res.native.note')) + '</p>');
    } else if (c.hanja_info && c.hanja_info.length) {
      out.push('<p class="sub-head hanja-head">' + esc(t('res.hanja')) + '</p><div class="hanja-row">');
      c.hanja_info.forEach(function (h) {
        if (!h || !h.char) return;
        var reading = (h.reading || []).join(lang === 'en' ? ', ' : '·');
        var line1, line2;
        if (lang === 'en') {
          line1 = esc(h.meaning_en || h.hun || '');
          line2 = esc((h.hun || '') + (reading ? ' · ' + reading : ''));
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

  var SITE_URL = 'https://andxor72.github.io/k-name-studio/';
  function topCandidate() {
    return (state.last && state.last.result.candidates && state.last.result.candidates[0]) || null;
  }
  function shareText(c) {
    var hanja = (!c.is_native && c.full_hanja) ? c.full_hanja : '';
    if (state.lang === 'en') {
      return 'My Korean name is ' + c.romanized + ' (' + c.full_hangul + (hanja ? ' ' + hanja : '') + '). Just my name + birthday, and it shows the math. #KoreanName #KName';
    }
    return '내 한국 이름은 ' + c.full_hangul + (hanja ? '(' + hanja + ')' : '') + '. 이름과 생일만 넣으면 계산해서 지어 줍니다. #한국이름 #이름짓기 #KName';
  }
  function drawSealCanvas(ctx, c, cx, cy, w, h) {
    var chars = sealChars(c);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-3 * Math.PI / 180);
    ctx.fillStyle = '#b8342a';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-w / 2, -h / 2, w, h, 18); else ctx.rect(-w / 2, -h / 2, w, h);
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,241,227,.8)'; ctx.lineWidth = 3;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-w / 2 + 12, -h / 2 + 12, w - 24, h - 24, 12); else ctx.rect(-w / 2 + 12, -h / 2 + 12, w - 24, h - 24);
    ctx.stroke();
    ctx.fillStyle = '#f7f1e3';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var n = Math.max(chars.length, 1);
    var fs = n >= 3 ? w * 0.34 : w * 0.44;
    ctx.font = '700 ' + fs + 'px serif';
    var step = h / (n + 0.6);
    chars.forEach(function (ch, i) { ctx.fillText(ch, 0, -h / 2 + step * (i + 0.8)); });
    ctx.restore();
  }
  function makeNameCard(c) {
    var W = 1080, H = 1350;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f6f1e8'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(34,28,23,.05)';
    for (var x = 30; x < W; x += 44) for (var y = 30; y < H; y += 44) { ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#e3d9ca'; ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, W - 96, H - 96);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#97271f';
    ctx.font = '600 34px sans-serif';
    ctx.fillText(state.lang === 'en' ? "WHAT'S YOUR KOREAN NAME?" : '내 한국 이름', W / 2, 190);
    ctx.fillStyle = '#221c17';
    ctx.font = '700 190px serif';
    ctx.fillText(c.full_hangul, W / 2, 470);
    if (!c.is_native && c.full_hanja) {
      ctx.font = '700 92px serif'; ctx.fillStyle = '#574d43';
      ctx.fillText(c.full_hanja.split('').join(' '), W / 2, 620);
    }
    ctx.font = '600 52px sans-serif'; ctx.fillStyle = '#8b8073';
    ctx.fillText(c.romanized, W / 2, 720);
    var reasons = (state.lang === 'en' ? (c.reasons_en || c.reasons) : c.reasons) || [];
    if (reasons.length) {
      ctx.font = '400 38px sans-serif'; ctx.fillStyle = '#574d43';
      wrapText(ctx, reasons[0], W / 2 - 90, 820, W - 430, 54, 3);
    }
    drawSealCanvas(ctx, c, W - 220, H - 285, 170, 212);
    ctx.font = '500 34px sans-serif'; ctx.fillStyle = '#8b8073';
    ctx.fillText('K-Name Studio · ' + SITE_URL.replace('https://', ''), W / 2, H - 120);
    return canvas;
  }
  function wrapText(ctx, text, cx, y, maxW, lh, maxLines) {
    var words = String(text).split(/\s+/), lines = [], line = '';
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
    });
    if (line) lines.push(line);
    lines.slice(0, maxLines).forEach(function (l, i) { ctx.fillText(l, cx, y + i * lh); });
  }
  function saveNameCard() {
    var c = topCandidate(); if (!c) return;
    var canvas = makeNameCard(c);
    window.__knameLastCard = canvas;
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'k-name-' + c.romanized.replace(/\s+/g, '-').toLowerCase() + '.png';
        document.body.appendChild(a); a.click(); a.remove();
        window.setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      }, 'image/png');
    }
  }
  function copyShare(btn) {
    var c = topCandidate(); if (!c) return;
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
    if (state.last) renderResults();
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
    $('results').addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-action]') : null;
      if (!btn) return;
      if (btn.getAttribute('data-action') === 'save-card') saveNameCard();
      if (btn.getAttribute('data-action') === 'copy-share') copyShare(btn);
    });
    ['surname', 'given', 'birth', 'time', 'hanja'].forEach(function (fid) {
      var input = $(fid);
      if (input) input.addEventListener('input', function () {
        if (input.removeAttribute) input.removeAttribute('aria-invalid');
        var slot = $('err-' + fid); if (slot) slot.hidden = true;
      });
    });
    setMode('ko');
    applyStaticI18n();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
