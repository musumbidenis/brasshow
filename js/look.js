/* the dark look is put on before the page is drawn, so that nothing flashes white */
try {
  if (JSON.parse(localStorage.getItem('bpa-view') || '{}').dark)
    document.documentElement.dataset.theme = 'dark';
} catch (e) {}
