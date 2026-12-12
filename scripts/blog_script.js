// 📌 blog_script.js
// Turns card stacks written in a post into real index cards.
//
// In a post's Markdown, a stack looks like this:
//
//   :::cards
//   ### Goblin
//   HD 1, AC 12. Hates the sun.
//   ### Wolf
//   HD 2, AC 13. Hunts in packs.
//   :::
//
// The post layout wraps everything between ":::cards" and ":::" in
// <div class="card-stack-src">. Here each heading becomes a card title and the
// text under it becomes the card's body. Cards open and close with a click,
// like the cards on the index pages (list_script.js binds the clicks).
// Write ":::cards open" to start the stack with every card open.
(function buildCardStacks() {
  document.querySelectorAll(".card-stack-src").forEach((src) => {
    const startOpen = src.dataset.open === "1";
    const stack = document.createElement("div");
    stack.className = "stack card-stack";

    let card = null;
    let body = null;
    Array.from(src.childNodes).forEach((node) => {
      const isHeading = node.nodeType === 1 && /^H[1-6]$/.test(node.tagName);
      if (isHeading) {
        card = document.createElement("div");
        card.className = "card" + (startOpen ? " expanded" : "");
        card.dataset.static = "";
        const header = document.createElement("h3");
        header.className = "card-header";
        const title = document.createElement("span");
        title.className = "card-title";
        title.innerHTML = node.innerHTML;
        header.appendChild(title);
        body = document.createElement("div");
        body.className = "card-body";
        card.append(header, body);
        stack.appendChild(card);
      } else if (body) {
        body.appendChild(node);
      } else if (node.nodeType === 1) {
        // Text before the first heading stays above the stack.
        src.parentNode.insertBefore(node, src);
      }
    });

    src.replaceWith(stack);
  });
})();

// The blog's post list is a card catalog (blog/index.html). Clicking a card,
// or Enter/Space on it, pulls it out to show the whole card and its
// first lines and "Read more" button; clicking the picture again puts it back.
(function catalogCards() {
  function toggle(card) {
    const open = card.classList.toggle("open");
    card.setAttribute("aria-expanded", String(open));
    const btn = card.querySelector(".catalog-actions .btn");
    if (btn) btn.tabIndex = open ? 0 : -1;
  }
  document.querySelectorAll(".catalog-card").forEach((card) => {
    const btn = card.querySelector(".catalog-actions .btn");
    if (btn && card.classList.contains("open")) btn.tabIndex = 0;
    card.addEventListener("click", (e) => {
      if (e.target.closest("a, button, .catalog-more")) return;
      toggle(card);
    });
    card.addEventListener("keydown", (e) => {
      if (e.target !== card || (e.key !== "Enter" && e.key !== " ")) return;
      e.preventDefault();
      toggle(card);
    });
  });
})();
