// 📌 list_script.js
// Handles ALL card expansion and interaction (both static and dynamic cards)

// ============================================
// 🎴 UNIVERSAL CARD EXPANSION
// ============================================
// A card is open when it has the class "expanded". styles.css animates the
// open and close (the card's second grid row goes from 0fr to 1fr), so nothing
// here measures or sets heights.

function toggleCard(card) {
  const body = card.querySelector(".card-body");
  if (!body) return;

  const isExpanded = card.classList.toggle("expanded");
  const header = card.querySelector(".card-header");
  if (header && header.hasAttribute("aria-expanded")) {
    header.setAttribute("aria-expanded", String(isExpanded));
  }
}

// Make a card's header reachable and operable from the keyboard.
function makeHeaderAccessible(card) {
  const header = card.querySelector(".card-header");
  if (!header) return;
  header.setAttribute("role", "button");
  header.setAttribute("tabindex", "0");
  header.setAttribute("aria-expanded", String(card.classList.contains("expanded")));
}

// Enter or Space on a focused card header (or favorite dot) acts like a click.
document.addEventListener("keydown", function (e) {
  if (e.key !== "Enter" && e.key !== " ") return;
  const el = e.target;
  if (!el.matches || !el.matches('.card-header[role="button"], .favorite-icon[role="button"]')) return;
  e.preventDefault();
  el.click();
});


// ============================================
// 🏠 STATIC CARDS (index.html, undercrawl.html, etc.)
// ============================================

function initStaticCards() {
  // Select all cards explicitly marked as static
  const staticCards = document.querySelectorAll(".card[data-static]");

  staticCards.forEach(card => {
    // Skip bookmarks - they never expand
    if (card.classList.contains("bookmark")) return;

    // Avoid double-binding
    if (card.dataset.boundStatic) return;
    card.dataset.boundStatic = "true";
    makeHeaderAccessible(card);

    card.addEventListener("click", function (event) {
      // Don't toggle when clicking buttons or links
      if (event.target.closest("a, button")) return;
      toggleCard(card);
    });
  });
}

// Run on page load
document.addEventListener("DOMContentLoaded", initStaticCards);

// Export for script.js to call after loading license card
window.initStaticCards = initStaticCards;

// ============================================
// 📋 DYNAMIC CARDS (spells, monsters, etc.)
// ============================================

const searchBar = document.getElementById("search-bar");
const favoritesListContainer = document.getElementById("favorites-list");
const cardListContainer = document.getElementById("cards-list");
let favoritesIdList = [];
let currentSearchQuery = "";

// 🎯 Check if item is a Bookmark
function isBookmark(item) {
  return item["Name"] && item["Name"].startsWith("★");
}

// 💾 Load favorites from localStorage
function loadFavorites() {
  const saved = localStorage.getItem('favoritesIdList');
  if (saved) {
    try {
      favoritesIdList = JSON.parse(saved);
    } catch (e) {
      favoritesIdList = [];
    }
  }
}

// 💾 Save favorites to localStorage
function saveFavorites() {
  localStorage.setItem('favoritesIdList', JSON.stringify(favoritesIdList));
}

// Show loading state
function showLoading(message = "Loading...") {
  if (cardListContainer) {
    cardListContainer.innerHTML = '<div class="loading-message">' + message + '</div>';
  }
  if (favoritesListContainer) {
    favoritesListContainer.innerHTML = '';
  }
}

// Show error state
function showError(message = "Failed to load data. Please refresh.") {
  if (cardListContainer) {
    cardListContainer.innerHTML = '<div class="error-message">' + message + '</div>';
  }
}

// Display card lists
function displayList() {
  if (!cardListContainer) return;
  cardListContainer.innerHTML = "";
  let sortedData = getSortedData();
  let filteredData = getFilteredData(sortedData);
  addCardsToList(filteredData, cardListContainer, "", false);
}

function displayFavorites(useAlt = false) {
  if (!favoritesListContainer) return;
  favoritesListContainer.innerHTML = "";
  let sortedData = getSortedData();
  let favoriteData = sortedData.filter(item => favoritesIdList.includes(item["Name"]));
  addCardsToList(favoriteData, favoritesListContainer, "-fav", useAlt);

  updateStackPanel(favoriteData.length);
  refreshPrintAllButton();
}

// "Your stack" panel: say how many cards it holds, or how to add one.
function updateStackPanel(count) {
  const panel = document.getElementById("your-stack");
  if (panel) panel.classList.toggle("is-empty", count === 0);

  const note = document.getElementById("stack-count");
  if (!note) return;
  if (count === 0) {
    note.textContent = "Click the dot on a card to add it here.";
  } else {
    note.textContent = (count === 1 ? "1 card." : count + " cards.") + " They stay here between visits.";
  }
}

// Pages without card_print.js have no print button to update.
function refreshPrintAllButton() {
  if (typeof window.updatePrintAllButton === "function") window.updatePrintAllButton();
}

// A salmon divider card, like the ★ rows in a stack's spreadsheet.
function createBookmark(label) {
  const bookmark = document.createElement("div");
  bookmark.classList.add("card", "collapsed", "bookmark");
  const header = document.createElement("div");
  header.className = "card-header";
  const title = document.createElement("div");
  title.className = "card-title";
  title.textContent = label;
  header.appendChild(title);
  bookmark.appendChild(header);
  return bookmark;
}

function addCardsToList(list, container, suffix, useAlt = false) {
  // An index page can define getGroupLabel(item) to divide its main list with
  // bookmarks ("Level 0", "Level 1", ...). A new bookmark starts whenever the
  // label changes; items with no label get none.
  const grouped = container === cardListContainer && typeof getGroupLabel === "function";
  let lastLabel = null;

  list.forEach((item, index) => {
    if (grouped) {
      const label = getGroupLabel(item);
      if (label && label !== lastLabel) {
        container.appendChild(createBookmark(label));
        lastLabel = label;
      }
    }

    const card = document.createElement("div");
    card.classList.add("card", "collapsed");

    // Store the item name directly on the element for favorites
    card.dataset.itemName = item["Name"];

    // 🎯 Bookmarks don't expand
    if (isBookmark(item)) {
      card.classList.add("bookmark");
    } else {
      // Regular cards get click listener - element-based, no ID needed
      card.addEventListener("click", (e) => {
        // Prevent expansion if clicking on favorite icon or links
        if (e.target.classList.contains("favorite-icon") ||
            e.target.closest('.card-actions') ||
            e.target.closest("a, button")) {
          return;
        }
        toggleCard(card);
      });
    }

    // Generate unique ID only for the HTML content rendering
    const cardId = `card-${item["Name"] + suffix}`;
    card.innerHTML = getCardInnerHTML(item, cardId, useAlt);

    // 🎯 Only add favorite functionality to non-bookmark cards
    if (!isBookmark(item)) {
      makeHeaderAccessible(card);

      // The Copy / Print row sits at the foot of the open card.
      const actions = card.querySelector(":scope > .card-actions");
      const body = card.querySelector(".card-body");
      if (actions && body) {
        actions.classList.add("in-body");
        body.appendChild(actions);
      }

      const favoriteIcon = card.querySelector(".favorite-icon");
      if (favoriteIcon) {
        favoriteIcon.setAttribute("role", "button");
        favoriteIcon.setAttribute("tabindex", "0");
        favoriteIcon.setAttribute("aria-label", "Add or remove from your stack");
        favoriteIcon.title = "Add to your stack";
        if (favoritesIdList.includes(item["Name"])) {
          favoriteIcon.classList.add("favorited");
        }
        favoriteIcon.addEventListener("click", (e) => {
          e.stopPropagation();
          toggleFavorite(item["Name"], card);
        });
      }
    }

    container.appendChild(card);
  });

  if (container === cardListContainer) openLinkedCard(container);
}

// A front page search result links to ?q=<card name>. The first time the main
// list is drawn, open the card with exactly that name and bring it into view.
let linkedCardName = new URLSearchParams(location.search).get("q");

function openLinkedCard(container) {
  if (!linkedCardName) return;
  const wanted = linkedCardName.trim().toLowerCase();
  const card = Array.from(container.querySelectorAll(".card:not(.bookmark)"))
    .find(c => (c.dataset.itemName || "").trim().toLowerCase() === wanted);
  if (!card) return;
  linkedCardName = null;
  if (!card.classList.contains("expanded")) toggleCard(card);
  requestAnimationFrame(() => card.scrollIntoView({ block: "center" }));
}

// Toggle favorite card - now element-aware
// anchorCard is the card whose dot was clicked. "Your stack" is redrawn on every
// toggle and can change height above that card, so afterwards the page is
// scrolled by however far the card moved: it stays where it was on screen.
function toggleFavorite(name, anchorCard) {
  const anchorTop = anchorCard ? anchorCard.getBoundingClientRect().top : null;

  const idx = favoritesIdList.indexOf(name);
  const isNowFav = idx === -1;

  if (isNowFav) {
    favoritesIdList.push(name);
  } else {
    favoritesIdList.splice(idx, 1);
  }

  // Sync icons in both main and fav lists by finding cards with matching itemName
  document.querySelectorAll(`[data-item-name="${name}"]`).forEach(card => {
    const icon = card.querySelector(".favorite-icon");
    if (icon) {
      icon.classList.toggle('favorited', isNowFav);
    }
  });

  saveFavorites();
  displayFavorites(true);

  refreshPrintAllButton();

  if (anchorCard && anchorCard.isConnected) {
    const moved = anchorCard.getBoundingClientRect().top - anchorTop;
    if (moved) window.scrollBy({ top: moved, left: 0, behavior: "instant" });
  }
}

// ============================================
// 🔍 SEARCH & SORT
// ============================================

function debounce(func, delay) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), delay);
  };
}

// Sorting mode: 'level' (Level) or 'alpha' (A–Z only)
window.sortMode = window.sortMode || 'level';

// Bind radios if present
const sortRadios = document.querySelectorAll('input[name="sort-mode"]');
if (sortRadios.length) {
  sortRadios.forEach(r => {
    r.addEventListener('change', (e) => {
      window.sortMode = e.target.value;
      displayList();
      displayFavorites(true);
    });
  });
}

if (searchBar) {
  searchBar.addEventListener("input", debounce(function () {
    currentSearchQuery = this.value.toLowerCase();
    displayList();
  }, 300));

  // A link like /monsters.html?q=Goblin (from the front page search) pre-fills the search bar.
  const linkedQuery = new URLSearchParams(location.search).get("q");
  if (linkedQuery) {
    searchBar.value = linkedQuery;
    currentSearchQuery = linkedQuery.toLowerCase();
  }
} else {
  currentSearchQuery = "";
}

// ============================================
// 📋🖨️  CARD ACTION BUTTONS HTML GENERATOR
// ============================================

/**
 * Returns the HTML for card action buttons (copy & print)
 * Print button only appears if the jsPDF library is loaded.
 * addCardsToList moves this row to the foot of the card body.
 */

function getCardActionButtonsHTML() {
  const printBtn = typeof jspdf !== 'undefined'
    ? `<button type="button" class="card-action-btn btn2 sm print-btn" title="Download as a 3x5 PDF to print">Download / print</button>`
    : '';

  return `
    <div class="card-actions">
      <button type="button" class="card-action-btn btn2 sm copy-btn" title="Copy to clipboard">Copy</button>
      ${printBtn}
    </div>
  `;
}

// Export for use by rendering scripts
window.getCardActionButtonsHTML = getCardActionButtonsHTML;

// ============================================
// 📋🖨️ CARD COPY & PRINT EVENT HANDLERS
// ============================================

/**
 * Event delegation for copy and print buttons
 * Single listener handles all dynamically created buttons
 */
(function initCardActionButtons() {
  if (window.cardActionButtonsInitialized) return;
  window.cardActionButtonsInitialized = true;

  document.addEventListener('click', function(e) {
    // Handle Copy Button
    if (e.target.closest('.copy-btn')) {
      e.stopPropagation();
      const card = e.target.closest('.card');
      if (card) copyCardContent(card);
    }

    // Handle Print Button
    if (e.target.closest('.print-btn')) {
      e.stopPropagation();
      const card = e.target.closest('.card');
      if (card) printSingleCard(card);
    }
  });
})();

// ============================================
// 📋 COPY FUNCTIONALITY
// ============================================

/**
 * Copies card content to clipboard as plain text
 */
function copyCardContent(card) {
  try {
    const title = card.querySelector('.card-title')?.textContent || 'Untitled';
    const body = card.querySelector('.card-body');

    if (!body) {
      console.warn('No card body found');
      return;
    }

    let text = `${title}\n${'='.repeat(title.length)}\n\n`;

    // Gather text from common content elements
    const elements = body.querySelectorAll('p, .flavor-text, .statline, .spell-stats p, .ose-stats p, .abilities p, td, th');
    const seen = new Set();

    elements.forEach(el => {
      const content = el.textContent.trim();
      if (content && !seen.has(content)) {
        seen.add(content);
        text += content + '\n\n';
      }
    });

    navigator.clipboard.writeText(text.trim()).then(() => {
      showCopyFeedback(card);
    }).catch(err => {
      console.error('Clipboard API failed:', err);
      fallbackCopyTextToClipboard(text.trim(), card);
    });
  } catch (error) {
    console.error('Error copying card content:', error);
  }
}

/**
 * Visual feedback when copy succeeds
 */
function showCopyFeedback(card) {
  const btn = card.querySelector('.copy-btn');
  if (!btn) return;

  // The button's only child is an <img>, so textContent is '' — capturing and
  // restoring that would wipe the icon permanently. Save innerHTML instead.
  // The guard stops a second copy within the 1.5s window from capturing the
  // checkmark as the "original" and replacing the icon for good.
  if (btn.dataset.copyFeedback === '1') return;
  const originalHTML = btn.innerHTML;
  btn.dataset.copyFeedback = '1';
  btn.textContent = 'Copied';
  btn.classList.add('copied');

  setTimeout(() => {
    btn.innerHTML = originalHTML;
    btn.classList.remove('copied');
    delete btn.dataset.copyFeedback;
  }, 1500);
}

/**
 * Fallback for browsers without clipboard API
 */
function fallbackCopyTextToClipboard(text, card) {
  const textArea = document.createElement('textarea');
  textArea.value = text;
  textArea.style.position = 'fixed';
  textArea.style.left = '-999999px';
  document.body.appendChild(textArea);
  textArea.focus();
  textArea.select();

  try {
    document.execCommand('copy');
    showCopyFeedback(card);
  } catch (err) {
    console.error('Fallback copy failed:', err);
  }

  document.body.removeChild(textArea);
}
