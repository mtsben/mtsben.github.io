document.querySelectorAll('.group-photo').forEach((photo) => {
  const image = photo.querySelector('img');
  const marker = photo.querySelector('.group-photo-marker');
  const sourceX = Number(photo.dataset.photoX);
  const sourceY = Number(photo.dataset.photoY);
  const sourceSize = Number(photo.dataset.photoSize);

  function positionMarker() {
    const { width, height } = image.getBoundingClientRect();
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const scaledWidth = image.naturalWidth * scale;
    const scaledHeight = image.naturalHeight * scale;
    const [positionX, positionY] = getComputedStyle(image).objectPosition
      .split(' ').map((value) => parseFloat(value) / 100);

    // Project the source coordinates and diameter into the visible crop.
    marker.style.setProperty('--marker-x', (sourceX * scaledWidth + (width - scaledWidth) * positionX) + 'px');
    marker.style.setProperty('--marker-y', (sourceY * scaledHeight + (height - scaledHeight) * positionY) + 'px');
    marker.style.setProperty('--marker-size', (sourceSize * scaledWidth) + 'px');
  }

  function observePhoto() {
    if (!image.naturalWidth) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || entry.intersectionRatio < 0.45) return;

      positionMarker();
      marker.hidden = false;
      new ResizeObserver(positionMarker).observe(image);
      observer.disconnect();
    }, { threshold: 0.45 });

    observer.observe(photo);
  }

  if (image.complete) observePhoto();
  else image.addEventListener('load', observePhoto, { once: true });
});
