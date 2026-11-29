(function () {
  var frame = document.getElementById('website-preview');
  var title = document.getElementById('editor-title');
  var body = document.getElementById('editor-body');
  var image = document.getElementById('editor-image');
  var viewport = document.getElementById('editor-viewport');
  if (!frame || !title || !body) return;

  document.querySelectorAll('[data-device]').forEach(function (button) {
    button.addEventListener('click', function () {
      var mode = button.getAttribute('data-device');
      viewport.setAttribute('data-device', mode);
      document.querySelectorAll('[data-device]').forEach(function (b) { b.classList.toggle('active', b === button); });
    });
  });

  function selectorFor(el) {
    var parts = [], node = el;
    while (node && node.nodeType === 1 && node.tagName.toLowerCase() !== 'main') {
      var part = node.tagName.toLowerCase();
      if (node.id) { part += '#' + node.id; parts.unshift(part); break; }
      var parent = node.parentElement;
      if (parent) {
        var same = Array.prototype.filter.call(parent.children, function (x) { return x.tagName === node.tagName; });
        if (same.length > 1) part += ':nth-of-type(' + (same.indexOf(node) + 1) + ')';
      }
      parts.unshift(part); node = parent;
    }
    return 'main > ' + parts.join(' > ');
  }
  function save(selector, kind, value, element) {
    fetch('/admin/editor/override', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ selector: selector, kind: kind, value: value })
    }).then(function (r) { return r.json().then(function (data) { if (!r.ok || !data.ok) throw new Error(data.error || 'Save failed'); return data; }); })
      .then(function () { element.style.outline = '2px solid #38c878'; setTimeout(function () { element.style.outline = ''; }, 900); })
      .catch(function (e) { alert('Could not save this change: ' + e.message); });
  }
  function applyOverrides(doc) {
    var dataNode = document.getElementById('editor-overrides');
    var raw = dataNode ? dataNode.getAttribute('data-json') : '';
    if (!raw) return;
    try {
      var overrides = JSON.parse(raw);
      Object.keys(overrides).forEach(function (selector) {
        var el = doc.querySelector(selector), data = overrides[selector]; if (!el) return;
        if (Object.prototype.hasOwnProperty.call(data, 'text')) el.textContent = data.text;
        if (data.src && el.tagName === 'IMG') el.src = data.src;
        if (data.href && el.tagName === 'A') el.href = data.href;
      });
    } catch (e) {}
  }
  frame.addEventListener('load', function () {
    try {
      var doc = frame.contentDocument;
      applyOverrides(doc);
      doc.addEventListener('click', function (event) {
        var target = event.target.closest('[data-edit-field]');
        if (target) {
          event.preventDefault(); event.stopPropagation();
          var field = target.getAttribute('data-edit-field');
          if (field === 'title') { title.value = target.innerText.trim().replace(/\n{2,}/g, '\n'); title.focus(); }
          if (field === 'body') { body.value = target.innerText.trim(); body.focus(); }
          if (field === 'hero_image' && image) image.click();
          return;
        }
        var el = event.target.closest('main h1, main h2, main h3, main p, main li, main .mm-label, main .mm-kicker, main a, main button, main img');
        if (!el || el.closest('[data-edit-field]')) return;
        event.preventDefault(); event.stopPropagation();
        var selector = selectorFor(el);
        if (el.tagName === 'IMG') {
          var nextImage = prompt('Enter an HTTPS image URL or an existing /uploads/ or /static/ image path:', el.getAttribute('src') || '');
          if (nextImage !== null && nextImage.trim()) { el.src = nextImage.trim(); save(selector, 'image', nextImage.trim(), el); }
        } else {
          var nextText = prompt('Edit this text:', el.innerText.trim());
          if (nextText !== null) { el.textContent = nextText; save(selector, 'text', nextText, el); }
          if (el.tagName === 'A') {
            var nextHref = prompt('Change this link URL (leave unchanged by pressing Cancel):', el.getAttribute('href') || '/');
            if (nextHref !== null && nextHref.trim()) { el.href = nextHref.trim(); save(selector, 'link', nextHref.trim(), el); }
          }
        }
      }, true);
      doc.querySelectorAll('main h1, main h2, main h3, main p, main li, main a, main button, main img, [data-edit-field]').forEach(function (el) {
        el.style.cursor = 'crosshair'; el.title = 'Click to edit in admin';
      });
    } catch (e) { /* Same-origin frame permissions are required for direct editing. */ }
  });
})();
