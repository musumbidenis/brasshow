/* The program now lives in js/. A phone that still holds the page from before asks for this file: it fetches the new page. */
(() => {
  let n = 0;
  try {
    n = +sessionStorage.getItem('bpa-again') || 0;
    sessionStorage.setItem('bpa-again', n + 1);
  } catch (e) {
    n = 9;
  }
  if (n < 4) setTimeout(() => location.reload(), 700 + n * 1500);
})();
