/* Daily name card: KST date-seeded, deterministic, no API calls. */
(function () {
  function kstDate() {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
    } catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function pick(list, seedStr) {
    var h = 0;
    for (var i = 0; i < seedStr.length; i++) h = ((h << 5) - h + seedStr.charCodeAt(i)) | 0;
    return list[Math.abs(h) % list.length];
  }
  window.KNAME_DAILY = { kstDate: kstDate, pick: pick };
  function render() {
    var box = document.getElementById('daily-name');
    if (!box || !window.KNAME_DAILY_NAMES) return;
    var date = kstDate();
    var en = document.documentElement.lang === 'en';
    function card(mode, titleKo, titleEn) {
      var n = pick(window.KNAME_DAILY_NAMES[mode], date + ':' + mode);
      return '<article class="daily-card" data-daily-mode="' + mode + '">' +
        '<h3>' + (en ? titleEn : titleKo) + '</h3>' +
        '<p class="dn-hangul">' + n.hangul + (n.hanja ? ' <span>' + n.hanja + '</span>' : '') + '</p>' +
        '<p>' + n.romanized + ' · ' + (en ? n.meaning_en : n.meaning_ko) + '</p>' +
        '<button type="button" class="fav-btn" data-fav-daily="' + mode + '">♡ ' + (en ? 'Save' : '찜하기') + '</button> ' +
        '<a href="#name-form">' + (en ? 'Get names like this' : '이 이름으로 추천받기') + '</a></article>';
    }
    box.innerHTML = '<h2>' + (en ? "Today's Korean name" : '오늘의 이름') + ' <small>' + date + ' KST</small></h2>' +
      '<div class="daily-grid">' + card('ko', '한국인 모드', 'Korean mode') +
      card('global', '외국인 모드', 'Global mode') + '</div>';
    box.hidden = false;
  }
  document.addEventListener('DOMContentLoaded', render);
  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('#lang-toggle')) setTimeout(render, 50);
  });
})();
