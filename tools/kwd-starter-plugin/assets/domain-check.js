/* KWD Starter: live domain check on the request form. Vanilla JS, no prices. Words come from KWD_DOMAIN.labels (stand-ins for Content Writer). */
(function () {
  'use strict';
  var C = window.KWD_DOMAIN; if (!C || !window.fetch) { return; }
  function field(id) { return document.querySelector('[name="wpforms[fields][' + id + ']"]'); }
  function ready(fn) { if (document.readyState !== 'loading') { fn(); } else { document.addEventListener('DOMContentLoaded', fn); } }
  function clean(v) {
    v = String(v || '').trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[\/?#].*$/, '').replace(/^www\./, '').replace(/\.+$/, '');
    if (v && v.indexOf('.') === -1) { v += '.com'; }
    return /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(v) ? v : '';
  }
  ready(function () {
    var input = field(C.inputId), reqd = field(C.requestedId), stat = field(C.statusId);
    if (!input) { return; }
    var box = document.createElement('div'); box.setAttribute('aria-live', 'polite'); box.className = 'kwd-domain-status'; box.style.cssText = 'margin-top:6px;font-weight:600';
    input.parentNode.appendChild(box);
    var timer = null, seq = 0;
    function show(status, text) {
      box.textContent = text || ''; box.style.color = status === 'available' ? '#1a7f37' : (status === 'taken' ? '#b32d2e' : '');
      if (stat) { stat.value = (status === 'checking' || status === 'invalid') ? '' : (status || ''); }
    }
    function check() {
      var name = clean(input.value);
      if (reqd) { reqd.value = name; }
      if (!input.value.trim()) { show('', ''); return; }
      if (!name) { show('invalid', ''); return; }
      var mine = ++seq; show('checking', C.labels.checking);
      fetch(C.endpoint + '?name=' + encodeURIComponent(name) + '&_kwd=' + encodeURIComponent(C.nonce), { credentials: 'same-origin' })
       .then(function (r) { return r.json().catch(function () { return { status: 'unknown' }; }); })
       .then(function (j) { if (mine !== seq) { return; } var s = (j && (j.status === 'available' || j.status === 'taken')) ? j.status : 'unknown'; show(s, C.labels[s]); })
       .catch(function () { if (mine === seq) { show('unknown', C.labels.unknown); } });
    }
    input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(check, 600); });
    input.addEventListener('blur', function () { clearTimeout(timer); if (input.value.trim() && !(stat && stat.value)) { check(); } });
    if (input.value) { check(); }
  });
})();
