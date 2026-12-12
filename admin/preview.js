// The editor's preview pane: draws a post the way the blog shows it.
// Sveltia CMS supports Decap-style preview templates (React components).
(function () {
  const h = CMS.React.createElement;

  CMS.registerPreviewStyle("/styles.css");
  CMS.registerPreviewStyle("/blog/blog.css");
  CMS.registerPreviewStyle("/admin/preview.css");

  function longDate(value) {
    if (!value) return "";
    const d = new Date(value);
    if (isNaN(d)) return String(value);
    return d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  }

  function asset(getAsset, value) {
    if (!value) return "";
    const a = getAsset(value);
    return a ? String(a) : value;
  }

  function PostPreview({ entry, widgetFor, getAsset }) {
    const get = (k) => entry.getIn(["data", k]);
    const title = get("title") || "";
    const published = get("published");
    const email = get("email");
    const cardImage = asset(getAsset, get("card_image"));
    const cardPdf = get("card_pdf");
    const cardTitle = get("card_title") || title;

    return h("div", { className: "blog blog-post" },
      h("header", { className: "header pv-header" },
        h("div", { className: "main-title blog-masthead" }, "3x5 Arcana Blog"),
        get("description") ? h("p", null, get("description")) : null,
        h("div", { className: "pv-flags" },
          h("span", { className: "pv-flag" + (published ? "" : " is-draft") }, published ? "Published" : "Draft"),
          published && email ? h("span", { className: "pv-flag" }, "Will be emailed") : null,
          !email ? h("span", { className: "pv-flag" }, "Not emailed") : null
        )
      ),
      h("main", { className: "pv-page" },
        h("article", { className: "card is-fixed post-sheet" },
          h("h1", { className: "card-header" },
            h("span", { className: "card-title" }, title || h("span", { className: "pv-empty" }, "Title"))),
          h("div", { className: "card-body post-body" },
            h("div", { className: "post-meta" },
              h("span", { className: "kick" }, longDate(get("date"))),
              cardPdf || cardImage ? h("span", { className: "post-card-jump" }, "Gameable card ", h("span", { className: "jump-arrow" }, "↓")) : null
            ),
            widgetFor("body")
          )
        ),
        cardImage || cardPdf ? h("div", { className: "card is-fixed post-card" },
          h("h2", { className: "card-header" }, h("span", { className: "card-title" }, cardTitle)),
          h("div", { className: "card-body" },
            cardImage ? h("img", { src: cardImage, alt: "" }) : null,
            cardPdf ? h("div", { className: "row" }, h("span", { className: "btn" }, "Download / print the card")) : null
          )
        ) : null
      )
    );
  }

  CMS.registerPreviewTemplate("posts", PostPreview);
})();
