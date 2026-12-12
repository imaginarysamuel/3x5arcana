// 🔎 front_search.js - one search box across every index on the front page.
// Loads the same JSON files the index pages use, the first time someone focuses
// or types in the box, and links each match to its index page with ?q=<name>,
// which list_script.js reads to pre-fill that page's own search bar.
(function () {
  const form = document.getElementById("index-search");
  const input = document.getElementById("q");
  const results = document.getElementById("search-results");
  if (!form || !input || !results) return;

  // [file, label, page, how to read names]
  const SOURCES = [
    ["/monsters.json", "Shadowdark monster", "/monsters.html", "list"],
    ["/spells.json", "Shadowdark spell", "/spells.html", "list"],
    ["/magic_items.json", "Shadowdark item", "/magic-items.html", "list"],
    ["/OSE_monsters.json", "OSE monster", "/OSE-monsters.html", "keys"],
    ["/OSE_spells.json", "OSE spell", "/OSE-spells.html", "keys"],
    ["/stacks/stacks_json/knave_spells.json", "Knave spell", "/knave_spells.html", "list"],
    ["/data/cairn/cairn_monsters.json", "Cairn monster", "/cairn-monsters.html", "list"],
    ["/data/cairn/cairn_spellbooks.json", "Cairn spellbook", "/cairn-spellbooks.html", "list"],
    ["/data/cairn/cairn_relics.json", "Cairn relic", "/cairn-relics.html", "list"]
  ];

  let entries = null;
  let loading = null;

  function load() {
    if (loading) return loading;
    loading = Promise.all(SOURCES.map(([url, label, page, shape]) =>
      fetch(url)
        .then(r => r.json())
        .then(data => {
          const names = shape === "keys"
            ? Object.keys(data)
            : data.map(d => d && d.Name).filter(Boolean);
          return names.map(name => ({ name: String(name).trim(), label, page }));
        })
        .catch(() => [])
    )).then(lists => { entries = lists.flat(); return entries; });
    return loading;
  }

  function el(tag, props, text) {
    const node = document.createElement(tag);
    Object.assign(node, props || {});
    if (text) node.textContent = text;
    return node;
  }

  function render(query) {
    results.replaceChildren();
    const q = query.trim().toLowerCase();
    if (!q || !entries) { results.hidden = true; return; }

    const starts = [], contains = [];
    for (const e of entries) {
      const n = e.name.toLowerCase();
      if (n.startsWith(q)) starts.push(e);
      else if (n.includes(q)) contains.push(e);
    }
    const hits = starts.concat(contains).slice(0, 12);

    if (!hits.length) {
      results.append(el("li", { className: "none" }, "Nothing by that name yet."));
    }
    for (const hit of hits) {
      const a = el("a", { href: hit.page + "?q=" + encodeURIComponent(hit.name) });
      a.append(el("strong", null, hit.name), el("span", null, hit.label));
      const li = el("li");
      li.append(a);
      results.append(li);
    }
    results.hidden = false;
  }

  input.addEventListener("focus", load, { once: true });
  input.addEventListener("input", () => load().then(() => render(input.value)));

  // Enter goes to the first match.
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    load().then(() => {
      render(input.value);
      const first = results.querySelector("a");
      if (first) location.href = first.href;
    });
  });

  document.addEventListener("click", (e) => {
    if (!form.parentElement.contains(e.target)) results.hidden = true;
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { results.hidden = true; input.blur(); }
    if (e.key === "ArrowDown") {
      const first = results.querySelector("a");
      if (first) { e.preventDefault(); first.focus(); }
    }
  });
  results.addEventListener("keydown", (e) => {
    const links = [...results.querySelectorAll("a")];
    const i = links.indexOf(document.activeElement);
    if (e.key === "ArrowDown" && i < links.length - 1) { e.preventDefault(); links[i + 1].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); (i > 0 ? links[i - 1] : input).focus(); }
    if (e.key === "Escape") { results.hidden = true; input.focus(); }
  });
})();
