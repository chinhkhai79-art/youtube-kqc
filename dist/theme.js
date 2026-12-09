(() => {
  const themeKey = "khaiyoutube.theme";
  const root = document.documentElement;
  const browserColor = document.querySelector('meta[name="theme-color"]');
  let theme = "dark";
  try { if (localStorage.getItem(themeKey) === "light") theme = "light"; } catch {}

  function applyTheme() {
    const light = theme === "light";
    root.dataset.theme = theme;
    browserColor.content = light ? "#faf7f1" : "#171411";
    window.KhaiAppearance?.postMessage(theme);
  }

  applyTheme();
  document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("theme-button");
    const label = document.getElementById("theme-label");
    const sun = button.querySelector('[data-icon="sun"]');
    const moon = button.querySelector('[data-icon="moon"]');

    function updateButton() {
      const light = theme === "light";
      sun.hidden = light;
      moon.hidden = !light;
      label.textContent = light ? "Tối" : "Sáng";
      button.title = light ? "Bật giao diện tối" : "Bật giao diện sáng";
      button.setAttribute("aria-label", button.title);
    }

    updateButton();
    button.addEventListener("click", () => {
      theme = theme === "light" ? "dark" : "light";
      applyTheme();
      updateButton();
      try { localStorage.setItem(themeKey, theme); } catch {}
    });
  });
})();
