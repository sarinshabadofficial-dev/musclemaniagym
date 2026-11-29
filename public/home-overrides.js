(function () {
  var node = document.getElementById('home-editor-overrides');
  if (!node) return;
  try {
    var overrides = JSON.parse(node.getAttribute('data-json') || '{}');
    Object.keys(overrides).forEach(function (selector) {
      var el = document.querySelector(selector), data = overrides[selector];
      if (!el) return;
      if (Object.prototype.hasOwnProperty.call(data, 'text')) el.textContent = data.text;
      if (data.src && el.tagName === 'IMG') el.src = data.src;
      if (data.href && el.tagName === 'A') el.href = data.href;
    });
  } catch (e) { /* Ignore invalid legacy editor data and render the normal homepage. */ }
})();
