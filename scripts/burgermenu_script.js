// 📌 burgermenu_script.js
// Site navigation, loaded on every page. (The file keeps its old name: the nav
// used to be a burger menu.) It also holds the link tracking further down.

// Fetch the nav from /main-menu.html and put it in <div id="menu-container">.
function createMenu() {
  const container = document.getElementById('menu-container');
  if (!container) return;

  fetch('/main-menu.html')
    .then(response => response.text())
    .then(html => { container.innerHTML = html; })
    .catch(error => console.error('Error loading menu:', error));
}

document.addEventListener("DOMContentLoaded", createMenu);

// 📊 Link tracking for Google Analytics
// Every page that loads this file also loads gtag. One listener on the document
// catches links added later too (cards rendered from JSON). Events:
//   shop_click   - links to itch, RPG Trader, Kickstarter, DriveThruRPG, Fantasy Grounds
//   pdf_download - links to any .pdf
//   blog_click   - links to the blog (from pages outside it)
//   subscribe_click - the blog's Subscribe buttons
// link_url and link_text are GA4's built-in parameters, so "Link URL" works as a report dimension.
(function trackLinkClicks() {
  const SHOPS = /(^|\.)(itch\.io|rpgtrader\.[a-z.]+|kickstarter\.com|drivethrurpg\.com|fantasygrounds\.com)$/i;

  document.addEventListener("click", (e) => {
    if (typeof gtag !== "function") return;
    const link = e.target.closest && e.target.closest("a[href]");
    if (!link) return;

    let url;
    try { url = new URL(link.href, location.href); } catch { return; }

    let name = null;
    if (SHOPS.test(url.hostname)) name = "shop_click";
    else if (/\.pdf$/i.test(url.pathname)) name = "pdf_download";
    else if (link.dataset.track === "subscribe") name = "subscribe_click";
    else if (url.hostname === "blog.3x5arcana.com") name = "blog_click";
    else if (url.hostname === location.hostname && url.pathname.startsWith("/blog/") && !location.pathname.startsWith("/blog/")) name = "blog_click";
    if (!name) return;

    gtag("event", name, {
      link_url: url.href,
      link_text: (link.textContent || "").trim().slice(0, 100),
      transport_type: "beacon"
    });
  }, true);
})();
