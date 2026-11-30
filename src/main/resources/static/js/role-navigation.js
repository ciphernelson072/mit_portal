(() => {
  const sidebar = document.getElementById('roleSidebar');
  const toggle = document.querySelector('[data-sidebar-toggle]');
  const pin = document.querySelector('[data-sidebar-pin]');
  const backdrop = document.querySelector('[data-sidebar-backdrop]');
  if (!sidebar || !toggle || !backdrop) return;

  const mobileViewport = window.matchMedia('(max-width: 768px)');
  const storageKey = `mitSidebarPinned:${localStorage.getItem('mitUsername') || 'default'}`;

  const setPinned = pinned => {
    document.body.classList.toggle('role-nav-pinned', pinned);
    sidebar.classList.toggle('is-pinned', pinned);
    if (pin) {
      pin.setAttribute('aria-pressed', String(pinned));
      pin.setAttribute('aria-label', pinned ? 'Collapse navigation' : 'Keep navigation expanded');
      pin.title = pinned ? 'Collapse navigation' : 'Keep navigation expanded';
    }
    localStorage.setItem(storageKey, String(pinned));
  };

  const setMobileOpen = open => {
    document.body.classList.toggle('role-nav-mobile-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    sidebar.setAttribute('aria-hidden', String(mobileViewport.matches && !open));
    sidebar.inert = mobileViewport.matches && !open;
    backdrop.hidden = !open || !mobileViewport.matches;
    if (mobileViewport.matches) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    }
  };

  const labelLinks = () => {
    sidebar.querySelectorAll('.nav-item').forEach(link => {
      const label = Array.from(link.querySelectorAll('span'))
        .filter(span => !span.classList.contains('icon') && !span.classList.contains('badge'))
        .map(span => span.textContent.trim())
        .filter(Boolean)
        .join(' ');
      if (label) {
        link.setAttribute('aria-label', label);
        link.title = label;
      }
    });
  };

  const markStudentLocation = () => {
    if (!document.body.classList.contains('student-dashboard')) return;
    const currentPage = window.location.pathname.split('/').pop() || 'dashboard.html';
    sidebar.querySelectorAll('.nav-item').forEach(link => {
      const targetPage = new URL(link.href, window.location.href).pathname.split('/').pop();
      const active = targetPage === currentPage;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  };

  setPinned(localStorage.getItem(storageKey) === 'true');
  labelLinks();
  markStudentLocation();
  setMobileOpen(false);

  document.addEventListener('pointermove', () => {
    document.body.classList.add('role-nav-hover-ready');
  }, { once: true });

  if (pin) {
    pin.addEventListener('click', () => setPinned(!document.body.classList.contains('role-nav-pinned')));
  }

  sidebar.addEventListener('pointerleave', () => {
    if (!sidebar.contains(document.activeElement)) {
      sidebar.classList.remove('is-preview-dismissed');
    }
  });

  sidebar.addEventListener('focusout', event => {
    if (!sidebar.contains(event.relatedTarget)) {
      sidebar.classList.remove('is-preview-dismissed');
    }
  });

  document.addEventListener('focusin', event => {
    if (!mobileViewport.matches
      && !sidebar.contains(event.target)
      && !document.body.classList.contains('role-nav-pinned')) {
      sidebar.classList.add('is-preview-dismissed');
    }
  });

  sidebar.addEventListener('pointerenter', () => {
    if (!document.body.classList.contains('role-nav-pinned')
      && document.body.classList.contains('role-nav-hover-ready')) {
      sidebar.classList.remove('is-preview-dismissed');
    }
  });

  toggle.addEventListener('click', () => {
    if (mobileViewport.matches) {
      const open = !document.body.classList.contains('role-nav-mobile-open');
      setMobileOpen(open);
      if (open) sidebar.querySelector('.nav-item')?.focus();
    } else if (pin) {
      pin.click();
    }
  });

  backdrop.addEventListener('click', () => {
    setMobileOpen(false);
    toggle.focus();
  });

  sidebar.addEventListener('click', event => {
    if (mobileViewport.matches && event.target.closest('a')) {
      setMobileOpen(false);
      toggle.focus();
    } else if (event.detail > 0
      && event.target.closest('.nav-item')
      && !document.body.classList.contains('role-nav-pinned')) {
      sidebar.classList.add('is-preview-dismissed');
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.body.classList.contains('role-nav-mobile-open')) {
      setMobileOpen(false);
      toggle.focus();
    }
  });

  const onViewportChange = () => setMobileOpen(false);
  if (mobileViewport.addEventListener) mobileViewport.addEventListener('change', onViewportChange);
  else mobileViewport.addListener(onViewportChange);
})();
