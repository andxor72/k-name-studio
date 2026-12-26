/* Share enhancements without editing app.js (PR #10 owns that file):
   - name-card PNG gets the site URL + QR drawn before download
   - copied/shared text gets a one-line result summary appended */
(function () {
  var SITE_URL = 'https://kname.chorokong.com/';
  function summary() {
    var card = document.querySelector('#results .cand.is-selected') ||
               document.querySelector('#results .cand');
    if (!card) return '';
    var hangul = (card.querySelector('.name-hangul') || {}).textContent || '';
    var hanja = (card.querySelector('.name-hanja') || {}).textContent || '';
    var score = (card.querySelector('.score-num') || {}).textContent || '';
    if (!hangul) return '';
    var en = document.documentElement.lang === 'en';
    return hangul.trim() + (hanja ? ' ' + hanja.trim() : '') +
      (score ? ' — ' + (en ? 'score ' : '총점 ') + score.trim() : '') +
      (en ? ' · saju elements, sound elements, numerology balanced'
          : ' · 사주 오행·음령오행·수리 균형');
  }
  function augment(text) {
    var s = summary();
    if (!s || text.indexOf(s) >= 0) return text;
    return text + '\n' + s + '\n' + SITE_URL;
  }
  if (navigator.clipboard && navigator.clipboard.writeText) {
    var origWrite = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = function (text) { return origWrite(augment(String(text))); };
  }
  if (navigator.share) {
    var origShare = navigator.share.bind(navigator);
    navigator.share = function (data) {
      if (data && data.text) data = Object.assign({}, data, { text: augment(String(data.text)), url: SITE_URL });
      return origShare(data);
    };
  }
  function decorate(canvas) {
    if (!canvas || canvas.width !== 1080 || canvas.height !== 1700 || canvas.__knameQrDone) return;
    canvas.__knameQrDone = true;
    var ctx = canvas.getContext('2d');
    if (window.KNAME_QR) window.KNAME_QR.draw(ctx, 70, canvas.height - 330, 190);
    ctx.save();
    ctx.textAlign = 'left'; ctx.font = '500 26px sans-serif'; ctx.fillStyle = '#8b8073';
    ctx.fillText(SITE_URL, 70, canvas.height - 105);
    ctx.restore();
  }
  if (window.HTMLCanvasElement) {
    var origToBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function () {
      decorate(this);
      return origToBlob.apply(this, arguments);
    };
    var origToDataURL = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function () {
      decorate(this);
      return origToDataURL.apply(this, arguments);
    };
  }
  window.KNAME_SHARE = { summary: summary, augment: augment, SITE_URL: SITE_URL };
})();
