(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

  var REAL_TITLE = document.title;
  var AWAY_TITLE = 'the voices won\u2019t stop\u2026';
  document.addEventListener('visibilitychange', function () {
    document.title = document.hidden ? AWAY_TITLE : REAL_TITLE;
  });

  // Pictures: click a small one, or the big one for the next.
  var thumbs = [].slice.call(document.querySelectorAll('.thumb')), at = 0;
  function showSlide(i) {
    at = (i + thumbs.length) % thumbs.length;
    $('preview-img').src = thumbs[at].getAttribute('data-src');
    $('preview-img').alt = thumbs[at].getAttribute('data-alt');
    thumbs.forEach(function (t, n) { t.setAttribute('aria-pressed', String(n === at)); });
  }
  thumbs.forEach(function (t, i) { t.addEventListener('click', function () { showSlide(i); }); });
  $('preview-cycle').addEventListener('click', function () { showSlide(at + 1); });

  // The Windows download, from the manifest the launcher uses too.
  var modal = $('launcher-modal'), get = $('get'), status = $('get-status'), rel = null, busy = false;
  function size(n) { return n >= 1e7 ? Math.round(n / 1048576) + ' MB' : (n / 1048576).toFixed(1) + ' MB'; }
  function link(u) { return /^https?:/i.test(u) ? u : '/launcher/' + u.replace(/^\/+/, ''); }
  function render(m) {
    rel = m.versions.filter(function (v) { return v.version === m.latest_version; })[0] || m.versions[0];
    $('m-title').textContent = 'Version ' + rel.version + ': ' + rel.title + ', ' + rel.date;
    $('m-entry').textContent = rel.entrypoint;
    $('m-sha').textContent = rel.sha256;
    $('m-notes').textContent = ''; $('m-parts').textContent = '';
    (rel.notes || []).forEach(function (t) { $('m-notes').appendChild(document.createElement('li')).textContent = t; });
    rel.urls.forEach(function (u) {
      var a = $('m-parts').appendChild(document.createElement('li')).appendChild(document.createElement('a'));
      a.href = link(u); a.textContent = u.split('/').pop();
    });
    $('m-split').hidden = rel.urls.length < 2;
    get.textContent = 'Download (' + size(rel.size) + ')';
    get.disabled = false;
  }
  fetch('/launcher/manifest.json', { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw r.status; return r.json(); })
    .then(render)
    .catch(function () { $('m-title').textContent = 'The version list didn\u2019t load. Reload the page to try again.'; });

  // Joins the parts, checks them against the manifest and saves one zip.
  get.addEventListener('click', function () {
    if (busy || !rel) return;
    busy = get.disabled = true;
    var parts = [], done = 0, label = get.textContent;
    function next(i) {
      if (i === rel.urls.length) return finish();
      return fetch(link(rel.urls[i])).then(function (r) {
        if (!r.ok) throw r.status;
        if (!r.body) return r.arrayBuffer().then(function (b) { parts.push(b); done += b.byteLength; });
        var rd = r.body.getReader();
        return (function pull() {
          return rd.read().then(function (c) {
            if (c.done) return;
            parts.push(c.value); done += c.value.byteLength;
            get.textContent = 'Downloading, ' + Math.min(100, Math.floor(done / rel.size * 100)) + '%';
            return pull();
          });
        })();
      }).then(function () { return next(i + 1); });
    }
    function finish() {
      var zip = new Blob(parts, { type: 'application/zip' });
      get.textContent = 'Checking';
      return zip.arrayBuffer().then(function (b) { return crypto.subtle.digest('SHA-256', b); }).then(function (h) {
        var hex = [].map.call(new Uint8Array(h), function (n) { return ('0' + n.toString(16)).slice(-2); }).join('');
        if (hex !== rel.sha256) throw 'hash';
        var a = document.createElement('a');
        a.href = URL.createObjectURL(zip); a.download = 'experimental-' + rel.version + '.zip';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
        status.textContent = 'Saved as ' + a.download + '. Unzip it and start ' + rel.entrypoint + '.';
      });
    }
    next(0).catch(function (e) {
      status.textContent = e === 'hash' ? 'The download was damaged on the way, so it wasn\u2019t saved. Try again.' : 'The download stopped. Check your connection and try again.';
    }).then(function () { busy = get.disabled = false; get.textContent = label; });
  });

  $('open-launcher').addEventListener('click', function () { modal.showModal(); });
  $('close-launcher').addEventListener('click', function () { modal.close(); });
  modal.addEventListener('click', function (e) { if (e.target === modal) modal.close(); });
  $('copy-sha').addEventListener('click', function () {
    var b = this;
    navigator.clipboard.writeText($('m-sha').textContent).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); }).catch(function () {});
  });

  // The Library page only opens for visitors who came from here
  var hubLinks = document.querySelectorAll('[data-open-hub]');
  for (var i = 0; i < hubLinks.length; i++) {
    hubLinks[i].addEventListener('click', function () {
      try { sessionStorage.setItem('tvws.k', '1'); } catch (e) {}
    });
  }

  // The old secret way in still works
  var SEQ = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown',
             'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
  var MODS = { shift: 1, control: 1, alt: 1, meta: 1, altgraph: 1, capslock: 1, os: 1, fn: 1, hyper: 1, super: 1 };
  var LEGACY = { up: 'arrowup', down: 'arrowdown', left: 'arrowleft', right: 'arrowright' };
  var buf = [], lastAt = 0;

  window.addEventListener('keydown', function (e) {
    if (e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    var key = String(e.key || '').toLowerCase();
    key = LEGACY[key] || key;
    if (MODS[key]) return;
    var now = Date.now();
    if (now - lastAt > 3000) buf.length = 0;
    lastAt = now;
    buf.push(key);
    if (buf.length > SEQ.length) buf.shift();
    if (buf.length !== SEQ.length) return;
    for (var j = 0; j < SEQ.length; j++) if (buf[j] !== SEQ[j]) return;
    try { sessionStorage.setItem('tvws.k', '1'); } catch (err) {}
    window.location.href = './hub.html';
  });
})();
