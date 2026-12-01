// Synchronous, same-origin script: applies the saved scheme before paint,
// including Electron's file: page without relaxing its script-src policy.
(() => {
  const key = 'homefolio.appearance';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  // A local Web launcher allocates a new port after restart. Cookies (unlike
  // localStorage) span ports. Only this non-sensitive display choice belongs here.
  const loopback = location.hostname === '127.0.0.1' && location.protocol === 'http:';
  function read() {
    if (loopback) {
      try { return document.cookie.split('; ').find(part => part.startsWith(key + '='))?.split('=')[1]; }
      catch { /* Storage can be disabled. */ }
    }
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function apply(choice) {
    if (choice === 'dark' || choice === 'light') root.dataset.theme = choice;
    else delete root.dataset.theme;
    root.classList.toggle('dark', (root.dataset.theme ?? (system.matches ? 'dark' : 'light')) === 'dark');
    document.querySelector('meta[name="color-scheme"]').content = root.dataset.theme ?? 'light dark';
  }
  apply(read());
  system.addEventListener('change', () => apply(root.dataset.theme));
  addEventListener('storage', event => { if (event.key === key || event.key === null) apply(read()); });
  addEventListener('homefolio:appearance', event => {
    const choice = event.detail;
    apply(choice);
    try {
      if (loopback) document.cookie = key + '=' + (root.dataset.theme ?? '') + '; Path=/; SameSite=Strict; Max-Age=' + (root.dataset.theme ? 31536000 : 0);
      if (root.dataset.theme) localStorage.setItem(key, choice);
      else localStorage.removeItem(key);
    } catch { /* The visual choice still applies to this window. */ }
  });
})();
