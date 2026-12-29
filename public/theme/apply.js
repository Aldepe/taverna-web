// Runs before anything is painted, so that whoever chose the night does not get a flash of daylight.
// It is a file of its own because the security policy does not allow scripts inside the page.
try {
  const theme = localStorage.getItem('theme');
  if (theme) document.documentElement.dataset.theme = theme;
} catch {
  // Without storage the page follows the browser.
}
