<?xml version="1.0" encoding="UTF-8"?>
<!-- Makes the RSS feed look like the site when someone opens it in a browser.
     Feed readers ignore this file. -->
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html lang="en">
      <head>
        <meta charset="UTF-8"/>
        <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
        <title>RSS feed - 3x5 Arcana</title>
        <link rel="stylesheet" href="/styles.css"/>
        <link rel="stylesheet" href="/blog/blog.css"/>
      </head>
      <body class="blog">
        <header class="header">
          <nav class="site-nav" aria-label="Main">
            <a class="site-logo" href="/" aria-label="3x5 Arcana home"><img src="/files/3_1_Banner_White.png" alt="3x5 Arcana" width="170" height="57"/></a>
            <div class="site-links">
              <a href="/blog/">Blog</a>
              <a href="https://3x5arcana.itch.io/">Shop</a>
            </div>
          </nav>
          <div class="page-head">
            <div class="crumbs"><a href="/blog/">Blog</a></div>
            <h1 class="main-title">RSS feed</h1>
            <p class="header-area">This is the blog's feed. Copy this page's address into a feed reader, such as Feedly, NetNewsWire or Inoreader, to get every new post.</p>
          </div>
        </header>
        <main class="page blog-page">
          <section>
            <div class="tabrow"><h2 class="h2">Latest posts</h2></div>
            <div class="panel">
              <div class="card-grid wide">
                <xsl:for-each select="rss/channel/item">
                  <div class="card is-fixed">
                    <h2 class="card-header"><span class="card-title"><xsl:value-of select="title"/></span></h2>
                    <div class="card-body">
                      <div class="kick"><xsl:value-of select="substring(pubDate, 6, 11)"/></div>
                      <p class="txt"><xsl:value-of select="description"/></p>
                      <div class="row"><a class="btn sm"><xsl:attribute name="href"><xsl:value-of select="link"/></xsl:attribute>Read the post</a></div>
                    </div>
                  </div>
                </xsl:for-each>
              </div>
            </div>
          </section>
        </main>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
