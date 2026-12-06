const email = document.querySelector('.contact-email .contact-link-detail');
const copyButton = document.querySelector('.contact-copy');
const copyStatus = document.querySelector('.contact-copy-status');

if (navigator.clipboard?.writeText) {
  copyButton.hidden = false;
  copyButton.addEventListener('click', async () => {
    copyStatus.textContent = '';
    try {
      await navigator.clipboard.writeText(email.textContent.trim());
      copyStatus.textContent = copyButton.dataset.copied;
    } catch {
      copyStatus.textContent = copyButton.dataset.copyError;
    }
  });
}
