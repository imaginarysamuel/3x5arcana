// 📌 burgermenu_script.js
// Burger Menu Functionality with centralized menu from HTML file

// Fetch and inject menu HTML from separate file
function createMenu() {
  fetch('/main-menu.html')
    .then(response => response.text())
    .then(html => {
      const container = document.getElementById('menu-container');
      if (container) {
        container.innerHTML = html;
        initBurgerMenu();
      }
    })
    .catch(error => console.error('Error loading menu:', error));
}

// Initialize burger menu event listeners
function initBurgerMenu() {
  const burgerIcon = document.getElementById("burger-icon");
  const menuOverlay = document.getElementById("menu-overlay");
  const menuCloseIcon = document.getElementById("menu-close-icon");
  const menuCard = document.querySelector(".menu-card");

  if (!burgerIcon || !menuOverlay || !menuCloseIcon || !menuCard) return;

  function openMenu() {
    menuOverlay.classList.add("open");
    menuCard.classList.remove("closing");
  }

  function closeMenu() {
    menuCard.classList.add("closing");
    menuCard.addEventListener("animationend", () => {
      menuOverlay.classList.remove("open");
    }, { once: true });
  }

  burgerIcon.addEventListener("click", openMenu);
  menuCloseIcon.addEventListener("click", closeMenu);
  menuOverlay.addEventListener("click", (e) => {
    if (!menuCard.contains(e.target)) {
      closeMenu();
    }
  });
}

// Auto-load menu when DOM is ready
document.addEventListener("DOMContentLoaded", createMenu);

// 📊 Link tracking for Google Analytics
// Every page that loads this file also loads gtag. One listener on the document
// catches links added later too (cards rendered from JSON). Events:
//   shop_click   - links to itch, RPG Trader, Kickstarter, DriveThruRPG, Fantasy Grounds
//   pdf_download - links to any .pdf
//   blog_click   - links to the blog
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
    else if (url.hostname === "blog.3x5arcana.com") name = "blog_click";
    if (!name) return;

    gtag("event", name, {
      link_url: url.href,
      link_text: (link.textContent || "").trim().slice(0, 100),
      transport_type: "beacon"
    });
  }, true);
})();
