// 📌 cairn_script.js
// Cards for the Cairn 2e indexes: monsters, spellbooks and relics.
// The page sets CAIRN_DATA_URL (a JSON file in /data/cairn/) and CAIRN_KIND
// ("monster", "spellbook" or "relic") before this script loads.
// The JSON is built from Cairn's own Markdown by tools/cairn_to_json.py.
// CAIRN_KIND "stack" is an adventure's stat cards (stacks/stacks_json/cas-*.json,
// from tools/cairn_adventures_to_json.py): a mix of monsters and relics, kept
// in the file's order, with "★ ..." rows as bookmarks.

let data = [];

showLoading("Loading...");

fetch(CAIRN_DATA_URL)
  .then(r => {
    if (!r.ok) throw new Error(`${CAIRN_DATA_URL} answered ${r.status}`);
    return r.json();
  })
  .then(rows => {
    data = rows;
    loadFavorites();
    displayList();
    displayFavorites(true);
  })
  .catch(err => {
    console.error("Error loading Cairn data:", err);
    showError("Failed to load cards. Please refresh.");
  });

// ===============================
// 🛠️ Text helpers
// ===============================

function cairnEscape(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Cairn's Markdown uses **bold** and _italic_ inline.
function cairnInline(text) {
  return cairnEscape(text)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^\w])_(.+?)_(?=[^\w]|$)/g, "$1<em>$2</em>");
}

// "4 HP, 1 Armor, 8 STR, ..." → bold labels, kept in Cairn's order.
function cairnStatLine(line) {
  return cairnInline(line)
    .replace(/(\d+)\s+(HP|Armor|STR|DEX|WIL)\b/g, "$1&nbsp;<strong>$2</strong>");
}

function cairnSearchText(item) {
  return [
    item.Name, item.Group, item.Effect, item.Book, item.Recharge,
    ...(item.Stats || []), ...(item.Notes || []),
    ...(item.Tags || []), ...(item.Description || [])
  ].join(" ").toLowerCase();
}

// ===============================
// 🎨 Card renderers
// ===============================

function cardHeader(item, cardId, badge) {
  return `
    ${getCardActionButtonsHTML()}
    <div class="card-header">
      <div class="card-favorite-title">
        <div class="favorite-icon" id="${cardId}-favorite-icon">●</div>
        <div class="card-title">${cairnEscape(item.Name)}</div>
      </div>
      ${badge ? `<div class="spell-level">${cairnEscape(badge)}</div>` : ""}
    </div>`;
}

function renderCairnMonster(item, cardId) {
  const stats = (item.Stats || []).map(s => `<p>${cairnStatLine(s)}</p>`).join("");
  const notes = (item.Notes || []).map(n => `<p>${cairnInline(n)}</p>`).join("");
  return `
    ${cardHeader(item, cardId, "")}
    <div class="card-body" id="${cardId}-body">
      ${item.Group ? `<div class="card-kicker">${cairnEscape(item.Group)}</div>` : ""}
      ${stats ? `<div class="statline">${stats}</div>` : ""}
      ${notes ? `${stats ? '<div class="divider"></div>' : ""}<div class="abilities">${notes}</div>` : ""}
    </div>`;
}

function renderCairnSpellbook(item, cardId) {
  return `
    ${cardHeader(item, cardId, String(item.Roll || ""))}
    <div class="card-body" id="${cardId}-body">
      <p>${cairnInline(item.Effect)}</p>
      ${item.Book ? `<div class="divider"></div><p class="flavor-text">${cairnInline(item.Book)}</p>` : ""}
    </div>`;
}

function renderCairnRelic(item, cardId) {
  const tags = (item.Tags || []).join(", ");
  const desc = (item.Description || []).map(d => `<p>${cairnInline(d)}</p>`).join("");
  return `
    ${cardHeader(item, cardId, "")}
    <div class="card-body" id="${cardId}-body">
      ${tags ? `<p><strong>${cairnEscape(tags)}</strong></p><div class="divider"></div>` : ""}
      <div class="abilities">${desc}</div>
      ${item.Recharge ? `<div class="divider"></div><p><strong>Recharge:</strong> ${cairnInline(item.Recharge)}</p>` : ""}
    </div>`;
}

function renderCairnBookmark(item) {
  return `
    <div class="card-header">
      <div class="card-favorite-title">
        <div class="card-title">${cairnEscape(item.Name.substring(1).trim())}</div>
      </div>
    </div>`;
}

function getCardInnerHTML(item, cardId) {
  if (CAIRN_KIND === "stack") {
    if (item.Name && item.Name.startsWith("★")) return renderCairnBookmark(item);
    if (item.Stats) return renderCairnMonster(item, cardId);
    if (item.Effect) return renderCairnSpellbook(item, cardId);
    return renderCairnRelic(item, cardId);
  }
  if (CAIRN_KIND === "monster") return renderCairnMonster(item, cardId);
  if (CAIRN_KIND === "spellbook") return renderCairnSpellbook(item, cardId);
  return renderCairnRelic(item, cardId);
}

// ===============================
// 📊 Sorting, grouping, search
// ===============================

function firstGroup(item) {
  return (item.Group || "Other").split(",")[0].trim() || "Other";
}

function getSortedData() {
  const rows = data.slice();
  if (CAIRN_KIND === "stack") return rows;
  if (CAIRN_KIND === "spellbook") return rows.sort((a, b) => a.Roll - b.Roll);
  if (CAIRN_KIND === "monster" && window.sortMode === "group") {
    return rows.sort((a, b) =>
      firstGroup(a).localeCompare(firstGroup(b)) || a.Name.localeCompare(b.Name));
  }
  return rows.sort((a, b) => a.Name.localeCompare(b.Name));
}

function getFilteredData(sortedData) {
  const q = (currentSearchQuery || "").toLowerCase();
  if (!q) return sortedData;
  return sortedData.filter(item => cairnSearchText(item).includes(q));
}

// Monster page, "Group" sort: a bookmark before each group.
if (CAIRN_KIND === "monster") {
  window.getGroupLabel = item => (window.sortMode === "group" ? firstGroup(item) : null);
}
