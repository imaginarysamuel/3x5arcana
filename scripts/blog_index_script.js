// 📌 blog_index_script.js
// The blog page (blog/index.html): a card index of each post's gameable card.
// It works like the other index pages and uses list_script.js for the list,
// the dots and "Your stack". Each card is the post's card picture: closed, only
// its top strip shows; open, the whole card, the post's title and first lines, "Read more"
// and "Download / print". The data is /blog/cards.json, which Jekyll builds
// from each post's card_image, card_pdf, card_title and teaser.
//
// Printing makes a 5x3 PDF from the card pictures (one card per page), so it
// needs no card_print.js. "Download / print" on a single card downloads the
// post's own card PDF when it has one.

let data = [];

showLoading("Loading...");

fetch("/blog/cards.json")
  .then(r => {
    if (!r.ok) throw new Error(`/blog/cards.json answered ${r.status}`);
    return r.json();
  })
  .then(rows => {
    data = rows;
    loadFavorites();
    displayList();
    displayFavorites(true);
    // The newest card starts open.
    const first = document.querySelector("#cards-list > .card");
    if (first && !new URLSearchParams(location.search).get("q")) toggleCard(first);
  })
  .catch(err => {
    console.error("Error loading blog cards:", err);
    showError("Failed to load posts. Please refresh.");
  });

function blogEscape(text) {
  return String(text || "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ===============================
// 🎨 Card renderer (called by list_script.js)
// ===============================

function getCardInnerHTML(item, cardId) {
  const id = blogEscape(cardId);
  const face = item.Image
    ? `<img class="blog-face" src="${blogEscape(item.Image)}" alt="${blogEscape(item.Name)}, a 3x5 index card" loading="lazy">`
    : "";

  // In "Your stack" a card is just its picture, with the dot to take it out again.
  if (cardId.endsWith("-fav")) {
    return item.Image
      ? `<div class="card-header stack-face">${face}<div class="favorite-icon" id="${id}-favorite-icon">●</div></div>`
      : `<div class="card-header"><div class="card-favorite-title"><div class="favorite-icon" id="${id}-favorite-icon">●</div><div class="card-title">${blogEscape(item.Post)}</div></div></div>`;
  }

  const canPrint = item.Pdf || (item.Image && typeof jspdf !== "undefined");
  return `
    <div class="card-header">
      <div class="card-favorite-title">
        <div class="favorite-icon" id="${id}-favorite-icon">●</div>
        <div class="card-title">${blogEscape(item.Post)}</div>
      </div>
      ${item.Month ? `<div class="blog-card-date">${blogEscape(item.Month)}</div>` : ""}
    </div>
    <div class="card-body" id="${id}-body">
      ${face}
      ${canPrint ? `<div class="row blog-print-row"><button type="button" class="btn2 sm blog-print">Download / print</button></div>` : ""}
      <div class="kick">${blogEscape(item.Date)}${item.Name !== item.Post ? " &middot; card: " + blogEscape(item.Name) : ""}</div>
      <p class="txt">${blogEscape(item.Teaser)}</p>
      <div class="row"><a class="btn" href="${blogEscape(item.Url)}">Read more</a></div>
    </div>`;
}

function getSortedData() {
  return data.slice(); // newest first, as Jekyll lists them
}

function getFilteredData(rows) {
  const q = (currentSearchQuery || "").toLowerCase();
  if (!q) return rows;
  return rows.filter(item => [item.Name, item.Post, item.Teaser].join(" ").toLowerCase().includes(q));
}

// ===============================
// 🖨️ Printing
// ===============================

function itemForCard(card) {
  return data.find(item => item.Name === card.dataset.itemName);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load " + src));
    img.src = src;
  });
}

// One 5x3 page per card picture.
async function printCardImages(items, filename) {
  const doc = new jspdf.jsPDF({ orientation: "landscape", unit: "in", format: [5, 3] });
  let first = true;
  for (const item of items) {
    if (!item.Image) continue;
    const img = await loadImage(item.Image);
    if (!first) doc.addPage([5, 3], "landscape");
    first = false;
    // Fit the picture to the page, centered, without stretching it.
    const scale = Math.min(5 / img.naturalWidth, 3 / img.naturalHeight);
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    doc.addImage(img, img.src.toLowerCase().endsWith(".png") ? "PNG" : "JPEG", (5 - w) / 2, (3 - h) / 2, w, h);
  }
  if (first) { alert("These posts have no card pictures to print."); return; }
  doc.save(filename);
}

function trackPrint(name, count) {
  if (typeof gtag === "function") gtag("event", "blog_card_print", { card_name: name, card_count: count });
}

document.addEventListener("click", async (e) => {
  const btn = e.target.closest(".blog-print");
  if (!btn) return;
  e.stopPropagation();
  const item = itemForCard(btn.closest(".card"));
  if (!item) return;
  trackPrint(item.Name, 1);
  if (item.Pdf) {
    const a = document.createElement("a");
    a.href = item.Pdf;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }
  await printCardImages([item], item.Name.replace(/[^a-z0-9]/gi, "_") + ".pdf");
});

// list_script.js calls this whenever "Your stack" changes.
window.updatePrintAllButton = function () {
  const slot = document.getElementById("stack-actions");
  if (!slot || typeof jspdf === "undefined") return;
  const starred = data.filter(item => favoritesIdList.includes(item.Name) && item.Image);
  let btn = document.getElementById("print-all-favorites-btn");
  if (!starred.length) { if (btn) btn.remove(); return; }
  if (btn) return;
  btn = document.createElement("button");
  btn.id = "print-all-favorites-btn";
  btn.type = "button";
  btn.className = "btn print-all-favorites";
  btn.textContent = "Download / print stack";
  btn.title = "Print every card in your stack, one 3x5 card per page";
  btn.addEventListener("click", async () => {
    const items = data.filter(item => favoritesIdList.includes(item.Name));
    btn.disabled = true;
    btn.textContent = "generating...";
    try {
      trackPrint("stack", items.length);
      await printCardImages(items, "3x5_Blog_Cards_" + new Date().toISOString().slice(0, 10) + ".pdf");
    } finally {
      btn.disabled = false;
      btn.textContent = "Download / print stack";
    }
  });
  slot.appendChild(btn);
};
