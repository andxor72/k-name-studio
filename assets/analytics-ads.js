/* Loads GA4 / AdSense only when site-config.js has real IDs.
   With empty config this file makes zero network requests. */
(function () {
  var cfg = window.KNAME_SITE_CONFIG || {};
  function inject(src, attrs) {
    var s = document.createElement('script');
    s.async = true; s.src = src;
    if (attrs) for (var k in attrs) s.setAttribute(k, attrs[k]);
    document.head.appendChild(s);
    return s;
  }
  if (cfg.ga4MeasurementId) {
    inject('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(cfg.ga4MeasurementId));
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', cfg.ga4MeasurementId);
  }
  window.knameTrack = function (name) {
    if (cfg.ga4MeasurementId && window.gtag) window.gtag('event', name);
  };
  if (cfg.adsenseClient) {
    inject('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' +
      encodeURIComponent(cfg.adsenseClient), { crossorigin: 'anonymous' });
    document.addEventListener('DOMContentLoaded', function () {
      var slots = document.querySelectorAll('.ad-slot[data-ad-slot]');
      Array.prototype.forEach.call(slots, function (el) {
        var slotId = el.getAttribute('data-ad-slot') === 'result'
          ? cfg.adsenseSlotResult : cfg.adsenseSlotContent;
        if (!slotId) return;
        el.hidden = false;
        el.innerHTML = '<p class="ad-label">광고</p>' +
          '<ins class="adsbygoogle" style="display:block" data-ad-client="' + cfg.adsenseClient +
          '" data-ad-slot="' + slotId + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      });
    });
  }
})();
