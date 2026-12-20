// Un service worker ne peut pas créer d'URL blob: : ce document invisible s'en charge.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.target !== 'offscreen') return false;
  fetch(message.fileUrl)
    .then((response) => response.blob())
    .then((blob) => reply({ url: URL.createObjectURL(blob), size: blob.size }))
    .catch((error) => reply({ error: String(error) }));
  return true;
});

// Prévient le service worker du thème de Chrome, au chargement et à chaque changement.
const scheme = matchMedia('(prefers-color-scheme: dark)');
const sendTheme = () => chrome.runtime.sendMessage({ type: 'theme', dark: scheme.matches }).catch(() => {});
scheme.addEventListener('change', sendTheme);
sendTheme();
