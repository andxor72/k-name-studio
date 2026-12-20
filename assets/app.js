/* K-Name Studio — demo UI (vanilla JS, no dependencies, no storage, no network) */
(function () {
  'use strict';

  var E = window.KNameEngine;
  if (!E) { return; }

  var PAGE_SIZE = 5;
  var MAX_CANDIDATES = 20; // engine clampCount() caps count at 20
  var state = { mode: 'ko', lang: 'ko', last: null, busy: false, errorKey: null, errorField: null, errorCode: null, errorMessage: '', dtDraft: { birth: '', time: '' }, shownCount: PAGE_SIZE, selectedRank: 1 };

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
      'doc.desc': '사주 오행, 음령오행, 영문 음소 음차, 인명용 한자, 원형이정 4격 — k-name-skill의 4기둥 엔진으로 한국인과 외국인의 한국 이름을 브라우저에서 무료로 추천합니다.',
      'a11y.skip': '본문으로 건너뛰기',
      'a11y.nav': '메뉴',
      'a11y.mode': '모드 선택',
      'a11y.lang': '언어 전환',
      'a11y.lang.ko': '한국어',
      'banner.main': '· 개인·연구 무료 / 상업 사이트·SaaS·API 계약 문의:',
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
      'form.vibe.kpop': 'K-pop 무대',
      'form.vibe.royal': '전통·학자',
      'form.vibe.native': '순우리말',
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
      'res.copy_share': '공유 문구 복사',
      'res.copied': '복사됐어요',
      'res.select_name': '이 이름 선택',
      'res.selected': '선택됨',
      'res.show_more': '이름 더 보기 (+5개)',
      'res.shown_count': '{shown} / {total}개 표시 중',
      'res.more_done': '모든 후보를 다 봤어요',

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
      'err.GENERIC': '계산 중 문제가 생겼습니다. 입력값을 확인해 주세요.'
    },
    en: {
      'doc.title': 'K-Name Studio — Free Korean name generator demo · k-name-skill',
      'doc.desc': 'Birth-date five elements, Korean sound-element harmony, English phonetic echo, given-name Hanja and 4-grid numerology — the four-pillar engine of k-name-skill recommends Korean names free in your browser.',
      'a11y.skip': 'Skip to content',
      'a11y.nav': 'Menu',
      'a11y.mode': 'Mode',
      'a11y.lang': 'Switch language',
      'a11y.lang.ko': 'KO',
      'banner.main': '· Free for personal & research use / Commercial website · SaaS · API licensing:',
      'banner.sub': 'k-name-skill open-source release in preparation',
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
      'form.vibe.kpop': 'K-pop stage',
      'form.vibe.royal': 'Royal scholar',
      'form.vibe.native': 'Pure Korean',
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
      'form.privacy': 'Nothing you type leaves your browser, and nothing is stored.',

      'hint.custom': 'Not in the 25-surname table — one Hangul syllable is accepted as is; numerology is not applicable.',
      'hint.strokes': '{n} won strokes',
      'hint.meaning': 'meaning',

      'how.kicker': 'How it works',
      'how.title': 'The four-pillar engine',
      'how.sub': 'A direct JavaScript port of the k-name-skill v0.1.0 algorithm. No server, no API key.',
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
      'res.copy_share': 'Copy share text',
      'res.copied': 'Copied',
      'res.select_name': 'Select this name',
      'res.selected': 'Selected',
      'res.show_more': 'Show more names (+5)',
      'res.shown_count': '{shown} of {total} shown',
      'res.more_done': 'All candidates are shown',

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
      'err.GENERIC': 'Something went wrong while calculating. Please check the inputs.'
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
    function readsOf(ch) { return E.getReadsByHanja ? E.getReadsByHanja(ch) : []; }
    if (chars.length === 1) {
      var ch = chars[0];
      if (HANGUL_SYL_RE.test(ch)) return { kind: 'syllable', syllable: ch };
      var lk = null;
      try { lk = E.hanjaLookup(ch); } catch (e) { lk = null; }
      if (lk && lk.in_pool) return { kind: 'hanja', hanja: ch, reads: readsOf(ch) };
      return { kind: 'other' };
    }
    if (chars.length === 4 && chars[1] === '(' && chars[3] === ')') {
      var a = chars[0], b = chars[2];
      if (HANGUL_SYL_RE.test(a) && !HANGUL_SYL_RE.test(b)) return { kind: 'pair', syllable: a, hanja: b, reads: readsOf(b) };
      if (!HANGUL_SYL_RE.test(a) && HANGUL_SYL_RE.test(b)) return { kind: 'pair', syllable: b, hanja: a, reads: readsOf(a) };
    }
    return { kind: 'other' };
  }

  function hangryeolSyllableDisplay(syllable) {
    if (state.lang === 'en' && E.hangul && E.hangul.prettyRomanized) {
      var r = E.hangul.prettyRomanized(syllable);
      if (r && r !== syllable) return r;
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
    var list = syllable && E.getHanjaBySyllable ? E.getHanjaBySyllable(syllable) : [];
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
      var list = syllable && E.getHanjaBySyllable ? E.getHanjaBySyllable(syllable) : [];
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
    if (p.kind === 'hanja' && p.reads.indexOf(reading) >= 0) {
      inp.value = reading + '(' + p.hanja + ')';
      clearHangryeolError();
      updateHangryeolPicker();
    }
  }

  function fillDatalists() {
    var kb = E.getKB();
    $('surname-list').innerHTML = kb.surnames.map(function (s) {
      if (state.lang === 'en') {
        return '<option value="' + esc(s.romanized.common) + '">' + esc(s.romanized.common + (s.hanja ? ' · ' + s.hanja : '')) + '</option>';
      }
      return '<option value="' + esc(s.hangul) + '">' + esc(s.hangul + ' · ' + s.romanized.common) + '</option>';
    }).join('');
    var keys = Object.keys(kb.echo_hints).sort();
    $('given-list').innerHTML = keys.map(function (k) {
      var label = k.charAt(0).toUpperCase() + k.slice(1);
      return '<option value="' + esc(label) + '"></option>';
    }).join('');
    fillKoreanSurnameSelect();
  }

  // Global mode: populate #gkorean-surname from the read-only surname table helper.
  // Labels: KO `김 (金 · Kim)`, EN `Kim (金)` — EN labels never contain Hangul.
  function fillKoreanSurnameSelect() {
    var sel = $('gkorean-surname');
    if (!sel) return;
    var cur = sel.value || '';
    var list = E.getSurnames ? E.getSurnames() : [];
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
        renderResults(false);
        return;
      }
    }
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
        state.shownCount = PAGE_SIZE;
        state.selectedRank = 1;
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

    html.push('<div class="cand-list">' + shownCands.map(renderCandidate).join('') + '</div>');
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
    if (state.lang === 'en' && E.hangul && E.hangul.prettyRomanized) {
      var rom = E.hangul.prettyRomanized(syllable);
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

    var termName = lang === 'en' ? (E.saju.JIE_EN[saju.month_term.name] || '') : saju.month_term.name;
    var monthName = lang === 'en' ? (E.saju.JIE_MONTH_EN[saju.month_term.month] || '') : saju.month_term.month;
    var termParts = [];
    if (termName) termParts.push(esc(termName) + (monthName ? ' (' + esc(monthName) + ')' : ''));
    if (saju.month_term.at) termParts.push(esc(saju.month_term.at) + ' KST');
    if (termParts.length) out.push('<p class="term-line"><b>' + esc(t('res.term')) + '</b> · ' + termParts.join(' · ') + '</p>');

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

    var strength = lang === 'en' ? (saju.strength_note_en || '') : saju.strength_note;
    if (strength) out.push('<p class="saju-strength"><b>' + esc(t('res.strength')) + '</b> · ' + esc(strength) + '</p>');

    var notes = (lang === 'en' ? saju.notes_en : saju.notes) || [];
    if (notes.length) {
      out.push('<ul class="notes">' + notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul>');
    }
    var sajuNote = lang === 'en' ? (saju.note_en || '') : saju.note;
    if (sajuNote) out.push('<p class="tiny">' + esc(sajuNote) + '</p>');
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


  function sealChars(c) {
    // A leading '?' in full_hanja is an unconfirmed-surname placeholder, not
    // a Hanja character: the seal stamps the given-name Hanja only.
    var hanja = (!c.is_native && c.full_hanja) ? String(c.full_hanja).replace(/^\?/, '') : '';
    var src = hanja || c.full_hangul;
    return String(src || '').split('').filter(function (ch) { return ch.trim() && ch !== '?'; }).slice(0, 3);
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
    if (selected) out.push(sealSvg(c));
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
    } else if (c.hanja_info && c.hanja_info.length) {
      out.push('<p class="sub-head hanja-head">' + esc(t('res.hanja')) + '</p><div class="hanja-row">');
      c.hanja_info.forEach(function (h) {
        if (!h || !h.char) return;
        var reading = (h.reading || []).join(lang === 'en' ? ', ' : '·');
        var line1, line2;
        if (lang === 'en') {
          var romReading = (h.reading || []).map(function (r) {
            return (E.hangul && E.hangul.prettyRomanized) ? E.hangul.prettyRomanized(r) : '';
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

  var SITE_URL = 'https://andxor72.github.io/k-name-studio/';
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
      // A leading '?' stays as a visible placeholder for the unconfirmed
      // surname Hanja on the card text; the seal (drawSealCanvas) omits it.
      ctx.font = '700 92px serif'; ctx.fillStyle = '#574d43';
      ctx.fillText(c.full_hanja.split('').join(' '), W / 2, 620);
    }
    ctx.font = '600 52px sans-serif'; ctx.fillStyle = '#8b8073';
    ctx.fillText(c.romanized, W / 2, 720);
    ctx.font = '700 46px serif'; ctx.fillStyle = '#97271f';
    ctx.fillText(fmtScore(c.score) + ' / ' + (c.score_max || 100), W / 2, 790);
    var reasons = (state.lang === 'en' ? (c.reasons_en || []) : c.reasons) || [];
    if (reasons.length) {
      ctx.font = '400 36px sans-serif'; ctx.fillStyle = '#574d43';
      wrapText(ctx, reasons[0], W / 2 - 90, 848, W - 430, 50, 3);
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
    var c = selectedCandidate(); if (!c) return;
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
      var target = e && e.target;
      var btn = target && target.closest ? target.closest('[data-action]') : null;
      if (btn) {
        var action = btn.getAttribute('data-action');
        if (action === 'save-card') saveNameCard();
        else if (action === 'copy-share') copyShare(btn);
        else if (action === 'select-cand') selectCandidate(btn.getAttribute('data-rank'));
        else if (action === 'show-more') showMore();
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
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
