/* Render the selected CV from its original PDF, independently of the site's language. */
const resumeScriptUrl = document.currentScript.src;

document.addEventListener('DOMContentLoaded', () => {
  const language = document.documentElement.lang;
  const french = language === 'fr';
  const versions = [...document.querySelectorAll('[data-resume-language]')];
  const download = document.getElementById('resume-download');
  const downloadLabel = document.getElementById('resume-download-label');
  const open = document.getElementById('resume-open');
  const toolbar = document.querySelector('.resume-toolbar');
  const viewport = document.querySelector('.resume-viewport');
  const sheets = document.querySelector('.resume-pages');
  const status = document.querySelector('.resume-status');
  const zoomOut = toolbar.querySelector('[data-resume-zoom="out"]');
  const zoomIn = toolbar.querySelector('[data-resume-zoom="in"]');
  const fit = toolbar.querySelector('[data-resume-zoom="fit"]');
  const scaleLabel = toolbar.querySelector('.resume-zoom-level');
  const formatScale = new Intl.NumberFormat(language, { style: 'percent' });
  const minZoom = 0.75;
  const maxZoom = 2.5;

  let pdfjs;
  let loadingTask;
  let pages = [];
  let renderTasks = [];
  let documentId = 0;
  let renderId = 0;
  let renderedWidth = 0;
  let zoom = 1;

  function cancelRendering() {
    renderId += 1;
    renderTasks.forEach((task) => task.cancel());
    renderTasks = [];
  }

  function showReadError() {
    viewport.hidden = true;
    toolbar.hidden = true;
    status.textContent = french
      ? 'L’aperçu est indisponible. Ouvrez ou téléchargez le PDF ci-dessus.'
      : 'The preview is unavailable. Use the links above to open or download the PDF.';
    status.hidden = false;
  }

  function addDocumentLinks(sheet, layout, annotations) {
    for (const { rect, url } of annotations) {
      if (!rect || !url || !/^(https?:|mailto:)/i.test(url)) continue;
      const [x1, y1] = layout.convertToViewportPoint(rect[0], rect[1]);
      const [x2, y2] = layout.convertToViewportPoint(rect[2], rect[3]);
      const link = document.createElement('a');
      link.className = 'resume-document-link';
      link.href = url;
      link.title = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', url.replace(/^mailto:/i, ''));
      link.style.left = `${Math.min(x1, x2)}px`;
      link.style.top = `${Math.min(y1, y2)}px`;
      link.style.width = `${Math.abs(x2 - x1)}px`;
      link.style.height = `${Math.abs(y2 - y1)}px`;
      sheet.append(link);
    }
  }

  async function render() {
    cancelRendering();
    const id = renderId;
    const width = viewport.clientWidth;
    if (!width || !pages.length) return;
    renderedWidth = width;

    const oldWidth = viewport.scrollWidth;
    const center = (viewport.scrollLeft + width / 2) / oldWidth;
    const content = document.createDocumentFragment();
    const jobs = [];

    try {
      for (const { page, text, annotations } of pages) {
        const original = page.getViewport({ scale: 1 });
        const layout = page.getViewport({ scale: width * zoom / original.width });
        const resolution = Math.min(window.devicePixelRatio || 1, 2,
          Math.sqrt(9_000_000 / (layout.width * layout.height)));
        const sheet = document.createElement('div');
        sheet.className = 'resume-sheet';
        sheet.style.width = `${Math.floor(layout.width)}px`;
        sheet.style.height = `${Math.floor(layout.height)}px`;
        sheet.style.setProperty('--total-scale-factor', layout.scale * layout.userUnit);

        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        canvas.width = Math.floor(layout.width * resolution);
        canvas.height = Math.floor(layout.height * resolution);
        const textContainer = document.createElement('div');
        textContainer.className = 'resume-text';
        sheet.append(canvas, textContainer);
        addDocumentLinks(sheet, layout, annotations);
        content.append(sheet);

        const drawing = page.render({
          canvas,
          viewport: layout,
          transform: [canvas.width / layout.width, 0, 0, canvas.height / layout.height, 0, 0],
        });
        const textLayer = new pdfjs.TextLayer({
          textContentSource: text,
          container: textContainer,
          viewport: layout,
        });
        renderTasks.push(drawing, textLayer);
        jobs.push(drawing.promise, textLayer.render());
      }
      await Promise.all(jobs);
      if (id !== renderId) return;
      renderTasks = [];
      sheets.replaceChildren(content);
      viewport.scrollLeft = center * viewport.scrollWidth - width / 2;
      toolbar.hidden = false;
      status.hidden = true;
    } catch (error) {
      if (id === renderId) {
        cancelRendering();
        console.warn('CV preview could not render.', error);
        showReadError();
      }
    }
  }

  async function selectVersion(button) {
    const id = ++documentId;
    const chosen = button.dataset.resumeLanguage;
    const pdf = button.dataset.pdf;
    versions.forEach((choice) => choice.setAttribute('aria-pressed', String(choice === button)));
    open.href = pdf;
    download.href = pdf;
    download.download = `Mathis_Benchikh_CV_${chosen.toUpperCase()}.pdf`;
    downloadLabel.textContent = `${french ? 'Télécharger le PDF' : 'Download PDF'} (${chosen.toUpperCase()})`;
    sheets.lang = chosen;

    cancelRendering();
    pages = [];
    loadingTask?.destroy().catch(() => {});
    loadingTask = null;
    sheets.replaceChildren();
    viewport.hidden = true;
    toolbar.hidden = true;
    status.textContent = french ? 'Chargement du CV…' : 'Loading the CV…';
    status.hidden = false;

    try {
      pdfjs ??= await import('../vendor/pdfjs/pdf.min.mjs');
      if (id !== documentId) return;
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', resumeScriptUrl).href;
      loadingTask = pdfjs.getDocument({ url: open.href, useWasm: false, enableXfa: false });
      const documentPdf = await loadingTask.promise;
      if (id !== documentId) return;
      const records = await Promise.all(Array.from({ length: documentPdf.numPages }, async (_, index) => {
        const page = await documentPdf.getPage(index + 1);
        const [text, annotations] = await Promise.all([page.getTextContent(), page.getAnnotations()]);
        return { page, text, annotations };
      }));
      if (id !== documentId) return;
      pages = records;
      viewport.hidden = false;
      render();
    } catch (error) {
      if (id === documentId) {
        console.warn('CV preview could not load.', error);
        showReadError();
      }
    }
  }

  function setZoom(value) {
    zoom = value;
    scaleLabel.textContent = formatScale.format(value);
    zoomOut.disabled = value <= minZoom;
    zoomIn.disabled = value >= maxZoom;
    fit.disabled = value === 1;
    if (pages.length) render();
  }

  zoomOut.addEventListener('click', () => setZoom(Math.max(minZoom, zoom - 0.25)));
  zoomIn.addEventListener('click', () => setZoom(Math.min(maxZoom, zoom + 0.25)));
  fit.addEventListener('click', () => setZoom(1));
  new ResizeObserver(() => {
    if (viewport.clientWidth && viewport.clientWidth !== renderedWidth && pages.length) render();
  }).observe(viewport);

  setZoom(1);
  document.querySelector('.resume-language-options').hidden = false;
  versions.forEach((button) => button.addEventListener('click', () => selectVersion(button)));
  selectVersion(versions.find((button) => button.dataset.resumeLanguage === language) || versions[0]);
});
