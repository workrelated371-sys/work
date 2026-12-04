// =============================================
//  EvalHub – Main JavaScript
// =============================================

// ---- Navbar scroll effect ----
window.addEventListener('scroll', () => {
  const navbar = document.getElementById('navbar');
  if (navbar) {
    navbar.classList.toggle('scrolled', window.scrollY > 20);
  }
});

// ---- Mobile menu ----
function toggleMenu() {
  const links = document.getElementById('navLinks');
  if (links) links.classList.toggle('open');
}

// ---- Active nav link highlighting ----
document.addEventListener('DOMContentLoaded', () => {
  const currentPage = window.location.pathname.split('/').pop();
  document.querySelectorAll('.nav-link').forEach(link => {
    const href = link.getAttribute('href').split('/').pop();
    if (href === currentPage || (currentPage === '' && href === 'index.html')) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });
});

// ---- Toast notifications ----
function showToast(message, type = 'info', duration = 3500) {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const icons = { success: 'fa-check-circle', error: 'fa-times-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<i class="fa ${icons[type] || icons.info} toast-icon"></i><span class="toast-msg">${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => { toast.style.opacity = '0'; toast.style.transform = 'translateX(100%)'; toast.style.transition = '0.3s ease'; setTimeout(() => toast.remove(), 300); }, duration);
}

// ---- Modal helpers ----
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('open');
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('open');
}
// Close modal on overlay click
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('open');
  }
});

// ---- Tab switching ----
function switchTab(tabGroup, tabId) {
  const group = document.querySelectorAll(`[data-tab-group="${tabGroup}"]`);
  group.forEach(el => {
    el.classList.toggle('active', el.dataset.tabId === tabId);
  });
  const panels = document.querySelectorAll(`[data-panel-group="${tabGroup}"]`);
  panels.forEach(el => {
    el.classList.toggle('active', el.dataset.panelId === tabId);
  });
}

// ---- Model selection toggle ----
function toggleModel(card) {
  card.classList.toggle('selected');
  updateSelectedCount();
  if (typeof updateSummary === 'function') {
    updateSummary();
  }
}
function updateSelectedCount() {
  const count = document.querySelectorAll('.model-card.selected').length;
  const el = document.getElementById('selectedModelCount');
  if (el) el.textContent = count;
}

// ---- Download helpers ----
function downloadJSON(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  triggerDownload(blob, filename + '.json');
}
function downloadCSV(rows, filename) {
  if (!rows || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(','), ...rows.map(r => headers.map(h => `"${(r[h] ?? '').toString().replace(/"/g, '""')}"`).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  triggerDownload(blob, filename + '.csv');
}
function downloadText(text, filename) {
  const blob = new Blob([text], { type: 'text/plain' });
  triggerDownload(blob, filename + '.txt');
}
function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}

// ---- Generate mock results data ----
function getMockResults() {
  return {
    runId: 'RUN-' + Math.random().toString(36).substr(2,8).toUpperCase(),
    timestamp: new Date().toISOString(),
    dataset: 'enterprise-qa-150',
    totalPrompts: 150,
    models: [
      { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', provider: 'Anthropic', accuracy: 95.2, latency: 320, cost: 0.0010, guardrailFlags: 0 },
      { id: 'amazon-nova-lite', name: 'Amazon Nova Lite', provider: 'Amazon', accuracy: 92.6, latency: 210, cost: 0.0003, guardrailFlags: 1 },
      { id: 'deepseek-v3-1', name: 'DeepSeek V3.1', provider: 'DeepSeek', accuracy: 91.8, latency: 440, cost: 0.0007, guardrailFlags: 2 },
      { id: 'llama3-70b', name: 'Llama 3 70B', provider: 'Meta', accuracy: 89.4, latency: 580, cost: 0.0018, guardrailFlags: 4 },
      { id: 'mistral-7b', name: 'Mistral 7B', provider: 'Mistral AI', accuracy: 84.7, latency: 290, cost: 0.0006, guardrailFlags: 3 },
    ]
  };
}

// ---- Format numbers ----
function fmtMs(ms) { return ms >= 1000 ? (ms/1000).toFixed(1)+'s' : ms+'ms'; }
function fmtCost(c) { return '$'+c.toFixed(4); }
function fmtPct(p) { return p.toFixed(1)+'%'; }

// ---- Animate numbers ----
function animateNumber(el, end, duration = 1000, suffix = '') {
  if (!el) return;
  let start = 0; const step = end / (duration / 16);
  const timer = setInterval(() => {
    start = Math.min(start + step, end);
    el.textContent = Math.floor(start) + suffix;
    if (start >= end) clearInterval(timer);
  }, 16);
}

// ---- Smooth scroll to section ----
function scrollToSection(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// =============================================
//  Motion System & Interactive Engine (afternow.co)
// =============================================
(() => {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const REVEAL_SELECTORS = [
    '.section-header',
    '.step-card',
    '.feature-card',
    '.cta-card',
    '.stat-card',
    '.rank-card',
    '.history-card',
    '.model-card',
    '.page-header h1',
    '.page-header p'
  ].join(', ');

  const TILT_CARD_SELECTORS = [
    '.step-card',
    '.feature-card',
    '.stat-card',
    '.cta-badge',
    '.model-card',
    '.rank-card',
    '.history-card'
  ].join(', ');

  let revealObserver = null;

  function registerRevealElements(root = document) {
    const els = root.querySelectorAll(REVEAL_SELECTORS);
    els.forEach(el => {
      if (el.dataset.revealBound) return;
      el.dataset.revealBound = '1';
      el.classList.add('reveal-item');

      const siblings = Array.from(el.parentElement?.children || []);
      const siblingIndex = siblings.indexOf(el);
      if (siblingIndex > 0) {
        el.style.transitionDelay = `${Math.min(siblingIndex * 65, 360)}ms`;
      }

      if (prefersReducedMotion || !revealObserver) {
        el.classList.add('is-visible');
      } else {
        revealObserver.observe(el);
      }
    });
  }

  function bindInteractiveCards(root = document) {
    if (prefersReducedMotion) return;
    const cards = root.querySelectorAll(TILT_CARD_SELECTORS);
    cards.forEach(card => {
      if (card.dataset.tiltBound) return;
      card.dataset.tiltBound = '1';
      card.classList.add('interactive-card');

      const isWideCard = card.classList.contains('rank-card') || card.classList.contains('history-card');
      const maxTilt = isWideCard ? 1.8 : 4.5;

      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);

        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        const rotateX = ((y - centerY) / centerY) * -maxTilt;
        const rotateY = ((x - centerX) / centerX) * maxTilt;
        card.style.transform = `perspective(800px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px)`;
      });

      card.addEventListener('mouseleave', () => {
        card.style.transform = '';
      });
    });
  }

  function initCustomCursor() {
    if (prefersReducedMotion || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      return;
    }

    const ring = document.createElement('div');
    ring.className = 'afternow-cursor-ring';
    document.body.appendChild(ring);

    let mouseX = window.innerWidth / 2;
    let mouseY = window.innerHeight / 2;
    let ringX = mouseX;
    let ringY = mouseY;
    let visible = false;

    const interactiveSelector = 'a, button, .btn, .nav-link, .hero-scroll-down, .step-card, .feature-card, .model-card, .rank-card, .history-card, .tab-btn, .checkbox-item, .radio-item';

    window.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      if (!visible) {
        visible = true;
        ring.classList.add('is-visible');
      }
      const target = e.target.closest(interactiveSelector);
      ring.classList.toggle('is-hovering', Boolean(target));
    }, { passive: true });

    window.addEventListener('mousedown', () => ring.classList.add('is-pressed'));
    window.addEventListener('mouseup', () => ring.classList.remove('is-pressed'));
    document.addEventListener('mouseleave', () => {
      visible = false;
      ring.classList.remove('is-visible');
    });

    function tick() {
      ringX += (mouseX - ringX) * 0.18;
      ringY += (mouseY - ringY) * 0.18;
      ring.style.transform = `translate3d(${ringX.toFixed(1)}px, ${ringY.toFixed(1)}px, 0) translate(-50%, -50%)`;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function initScrollProgress() {
    const progressBar = document.createElement('div');
    progressBar.className = 'scroll-progress-bar';
    document.body.appendChild(progressBar);

    const update = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
      progressBar.style.width = `${Math.min(100, Math.max(0, progress))}%`;
    };

    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  function initHeroInteractions() {
    if (prefersReducedMotion) return;

    const hero = document.querySelector('.hero');
    const heroContent = document.querySelector('.hero-content');
    const shapes = document.querySelectorAll('.hero-bg-shapes .shape');

    if (hero && shapes.length) {
      hero.addEventListener('mousemove', (e) => {
        const rect = hero.getBoundingClientRect();
        const normX = (e.clientX - rect.left) / rect.width - 0.5;
        const normY = (e.clientY - rect.top) / rect.height - 0.5;
        shapes.forEach((shape, i) => {
          const depth = (i + 1) * 20;
          shape.style.transform = `translate(${(normX * depth).toFixed(1)}px, ${(normY * depth).toFixed(1)}px)`;
        });
      });

      hero.addEventListener('mouseleave', () => {
        shapes.forEach(shape => { shape.style.transform = ''; });
      });
    }

    if (hero && heroContent) {
      window.addEventListener('scroll', () => {
        const y = window.scrollY;
        const h = hero.offsetHeight || window.innerHeight;
        if (y <= h) {
          const ratio = Math.min(1, y / h);
          heroContent.style.transform = `translateY(${(y * 0.22).toFixed(1)}px)`;
          heroContent.style.opacity = `${Math.max(0, 1 - ratio * 1.15).toFixed(3)}`;
        }
      }, { passive: true });
    }

    // Smooth Scroll Down Cue in Hero
    const scrollDownBtn = document.getElementById('heroScrollDown');
    if (scrollDownBtn) {
      scrollDownBtn.addEventListener('click', (e) => {
        e.preventDefault();
        scrollToSection('how-it-works');
      });

      scrollDownBtn.addEventListener('mousemove', (e) => {
        const rect = scrollDownBtn.getBoundingClientRect();
        const x = (e.clientX - rect.left - rect.width / 2) * 0.2;
        const y = (e.clientY - rect.top - rect.height / 2) * 0.2;
        scrollDownBtn.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      });

      scrollDownBtn.addEventListener('mouseleave', () => {
        scrollDownBtn.style.transform = '';
      });

      window.addEventListener('scroll', () => {
        scrollDownBtn.classList.toggle('is-hidden', window.scrollY > 120);
      }, { passive: true });
    }

    // Animated counters for hero stats
    const statNumbers = document.querySelectorAll('.hero-stats .stat-number');
    statNumbers.forEach(el => {
      const raw = el.textContent.trim();
      const match = raw.match(/^(\d+)(.*)$/);
      if (!match) return;
      const target = parseInt(match[1], 10);
      const suffix = match[2] || '';
      const duration = 1200;
      const start = performance.now();

      const step = (now) => {
        const elapsed = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - elapsed, 3);
        el.textContent = `${Math.round(target * eased)}${suffix}`;
        if (elapsed < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  function initButtonEffects() {
    if (!prefersReducedMotion) {
      document.querySelectorAll('.hero-actions .btn, .cta-content .btn').forEach(btn => {
        btn.addEventListener('mousemove', (e) => {
          const rect = btn.getBoundingClientRect();
          const x = (e.clientX - rect.left - rect.width / 2) * 0.18;
          const y = (e.clientY - rect.top - rect.height / 2) * 0.18;
          btn.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        });
        btn.addEventListener('mouseleave', () => {
          btn.style.transform = '';
        });
      });
    }

    // Subtle click ripple across all buttons
    document.addEventListener('click', (e) => {
      if (prefersReducedMotion) return;
      const btn = e.target.closest('.btn');
      if (!btn || btn.disabled) return;
      const rect = btn.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const ripple = document.createElement('span');
      ripple.className = 'btn-ripple';
      ripple.style.width = `${size}px`;
      ripple.style.height = `${size}px`;
      ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
      ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
      btn.appendChild(ripple);
      setTimeout(() => ripple.remove(), 600);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initScrollProgress();
    initCustomCursor();
    initHeroInteractions();
    initButtonEffects();

    if ('IntersectionObserver' in window && !prefersReducedMotion) {
      revealObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.1, rootMargin: '0px 0px -30px 0px' });
    }

    registerRevealElements(document);
    bindInteractiveCards(document);

    // Watch dynamic containers (results leaderboard, history list, prompt details)
    const dynamicContainers = ['leaderboard', 'historyList', 'promptTable'];
    dynamicContainers.forEach(id => {
      const target = document.getElementById(id);
      if (!target) return;
      const mo = new MutationObserver(() => {
        registerRevealElements(target);
        bindInteractiveCards(target);
      });
      mo.observe(target, { childList: true, subtree: true });
    });
  });
})();
