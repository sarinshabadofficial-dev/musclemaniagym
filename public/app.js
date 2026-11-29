// Muscle Mania — interactions, animations, lightbox, confirms
(function () {
  'use strict';

  // ---- Confirm dialogs (CSP-safe) ----
  document.addEventListener('submit', function (e) {
    var m = (e.submitter && e.submitter.getAttribute('data-confirm')) ||
            (e.target.getAttribute && e.target.getAttribute('data-confirm'));
    if (m && !window.confirm(m)) e.preventDefault();
  });

  // ---- Scroll reveal animations ----
  function initReveal() {
    var nodes = document.querySelectorAll('.mm-reveal');
    if (!nodes.length) return;

    if (!('IntersectionObserver' in window)) {
      nodes.forEach(function (el) { el.classList.add('mm-revealed'); });
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('mm-revealed');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    nodes.forEach(function (el) { io.observe(el); });
  }

  // ---- Hero video fallback ----
  function initHeroVideo() {
    var video = document.querySelector('.mm-hero-video');
    var photo = document.querySelector('.mm-hero-photo');
    if (!video) return;

    video.addEventListener('error', function () {
      video.style.display = 'none';
      if (photo) photo.style.opacity = '1';
    });

    // If video never starts playing (autoplay blocked / no source), show image
    var shown = false;
    video.addEventListener('playing', function () {
      shown = true;
      video.classList.add('is-playing');
      if (photo) photo.style.opacity = '0';
    });

    setTimeout(function () {
      if (!shown && photo) {
        video.style.display = 'none';
        photo.style.opacity = '1';
      }
    }, 2500);
  }

  // ---- Gallery lightbox ----
  function initLightbox() {
    var lb = document.getElementById('mm-lightbox');
    if (!lb) return;

    var img = lb.querySelector('img');
    var closeBtn = lb.querySelector('.mm-lightbox-close');
    var prevBtn = lb.querySelector('.mm-lightbox-prev');
    var nextBtn = lb.querySelector('.mm-lightbox-next');
    var triggers = Array.prototype.slice.call(document.querySelectorAll('[data-lightbox="gallery"]'));
    var index = 0;

    function open(i) {
      index = i;
      var src = triggers[index].getAttribute('href');
      var alt = triggers[index].getAttribute('data-alt') || '';
      img.src = src;
      img.alt = alt;
      lb.hidden = false;
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(function () { lb.classList.add('is-open'); });
    }

    function close() {
      lb.classList.remove('is-open');
      setTimeout(function () {
        lb.hidden = true;
        img.src = '';
        document.body.style.overflow = '';
      }, 280);
    }

    function nav(dir) {
      index = (index + dir + triggers.length) % triggers.length;
      var src = triggers[index].getAttribute('href');
      var alt = triggers[index].getAttribute('data-alt') || '';
      img.style.opacity = '0';
      setTimeout(function () {
        img.src = src;
        img.alt = alt;
        img.style.opacity = '1';
      }, 120);
    }

    triggers.forEach(function (a, i) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        open(i);
      });
    });

    if (closeBtn) closeBtn.addEventListener('click', close);
    if (prevBtn) prevBtn.addEventListener('click', function () { nav(-1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { nav(1); });

    lb.addEventListener('click', function (e) {
      if (e.target === lb) close();
    });

    document.addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') nav(-1);
      if (e.key === 'ArrowRight') nav(1);
    });
  }

  // ---- Smooth header shrink on scroll ----
  function initHeader() {
    var header = document.querySelector('header.top');
    if (!header) return;
    var last = 0;
    window.addEventListener('scroll', function () {
      var y = window.scrollY || 0;
      if (y > 40) header.classList.add('is-scrolled');
      else header.classList.remove('is-scrolled');
      last = y;
    }, { passive: true });
  }

  // ---- Button press micro-feedback ----
  document.addEventListener('pointerdown', function (e) {
    var btn = e.target.closest('.mm-btn, .btn, button[type="submit"]');
    if (btn) btn.classList.add('is-pressed');
  });
  document.addEventListener('pointerup', function () {
    document.querySelectorAll('.is-pressed').forEach(function (el) {
      el.classList.remove('is-pressed');
    });
  });

  // Init
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      initReveal();
      initHeroVideo();
      initLightbox();
      initHeader();
    });
  } else {
    initReveal();
    initHeroVideo();
    initLightbox();
    initHeader();
  }
})();
