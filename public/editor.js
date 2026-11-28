(function () {
  var frame = document.getElementById('website-preview');
  var title = document.getElementById('editor-title');
  var body = document.getElementById('editor-body');
  var image = document.getElementById('editor-image');
  if (!frame || !title || !body) return;
  frame.addEventListener('load', function () {
    try {
      var doc = frame.contentDocument;
      doc.addEventListener('click', function (event) {
        var target = event.target.closest('[data-edit-field]');
        if (!target) return;
        event.preventDefault();
        event.stopPropagation();
        var field = target.getAttribute('data-edit-field');
        if (field === 'title') { title.value = target.innerText.trim().replace(/\n{2,}/g, '\n'); title.focus(); }
        if (field === 'body') { body.value = target.innerText.trim(); body.focus(); }
        if (field === 'hero_image' && image) image.click();
      }, true);
      doc.querySelectorAll('[data-edit-field]').forEach(function (el) { el.style.cursor = 'crosshair'; el.title = 'Click to edit this item'; });
    } catch (e) { /* Browser will show the preview even if editing is blocked. */ }
  });
})();
