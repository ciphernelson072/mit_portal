function initPhotoViewer() {
  if (document.documentElement.dataset.photoViewerInitialized === 'true') return;
  const dialog = document.getElementById('photoViewerDialog');
  const preview = document.getElementById('photoViewerImage');
  const caption = document.getElementById('photoViewerCaption');
  if (!dialog || !preview || !caption) return;
  document.documentElement.dataset.photoViewerInitialized = 'true';

  function openPhoto(image) {
    if (!image?.src || image.src.startsWith('data:image/svg+xml')) return;
    preview.src = image.src;
    preview.alt = image.alt || 'Profile photo';
    caption.textContent = image.dataset.photoCaption || image.alt || 'Profile photo';
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('[data-photo-viewer-close]')?.focus();
  }

  function bindPhotoImage(image) {
    if (!(image instanceof HTMLImageElement) || image.dataset.photoViewerBound === 'true') return;
    image.dataset.photoViewerBound = 'true';
    image.addEventListener('click', () => openPhoto(image));
    image.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      openPhoto(image);
    });
  }

  document.querySelectorAll('img[data-photo-viewer]').forEach(bindPhotoImage);

  const observer = new MutationObserver(records => {
    records.forEach(record => {
      record.addedNodes.forEach(node => {
        if (!(node instanceof Element)) return;
        if (node.matches?.('img[data-photo-viewer]')) bindPhotoImage(node);
        node.querySelectorAll?.('img[data-photo-viewer]').forEach(bindPhotoImage);
      });
    });
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  document.addEventListener('click', event => {
    const image = event.target.closest('img[data-photo-viewer]');
    if (image) openPhoto(image);
    if (event.target === dialog) dialog.close();
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const image = event.target.closest?.('img[data-photo-viewer]');
    if (!image) return;
    event.preventDefault();
    openPhoto(image);
  });

  dialog.querySelector('[data-photo-viewer-close]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    preview.removeAttribute('src');
    caption.textContent = '';
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initPhotoViewer, { once: true });
} else {
  initPhotoViewer();
}
