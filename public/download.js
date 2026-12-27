// Look up the latest release only when a visitor asks to download.
(() => {
  const repository = 'Umbral-Browser/umbral-browser';
  const fallback = `https://github.com/${repository}/releases/latest`;
  const patterns = {
    'linux-flatpak': /^umbral-(?:\d+(?:\.\d+)*-)?linux-x86_64\.flatpak$/i,
    'windows-exe': /^umbral-(?:\d+(?:\.\d+)*-)?windows-x86_64(?:-installer)?\.exe$/i,
  };
  document.addEventListener('click', async event => {
    const link = event.target.closest('a[data-umbral-download]');
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const pattern = patterns[link.dataset.umbralDownload];
    if (!pattern) return;
    event.preventDefault();
    if (link.getAttribute('aria-busy') === 'true') return;
    link.setAttribute('aria-busy', 'true');
    let destination = fallback;
    try {
      const response = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, {
        credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5000),
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (!response.ok) throw new Error('Release lookup failed');
      const release = await response.json();
      if (release.draft || release.prerelease ||
          typeof release.tag_name !== 'string' || !/^v?[0-9]+(?:\.[0-9]+)*$/.test(release.tag_name)) {
        throw new Error('Not a stable release');
      }
      const prefix = `https://github.com/${repository}/releases/download/${release.tag_name}/`;
      const candidates = release.assets.filter(asset =>
        asset.state === 'uploaded' && typeof asset.name === 'string' &&
        pattern.test(asset.name) && asset.browser_download_url === prefix + asset.name);
      if (candidates.length === 1) destination = candidates[0].browser_download_url;
    } catch {
      // Rate limits, offline errors and missing assets go to the release page.
    } finally {
      link.removeAttribute('aria-busy');
      window.location.assign(destination);
    }
  });
})();
