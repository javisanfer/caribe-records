const { expect } = require("playwright/test");

async function checkEditorialConsent(browser, base) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const bandcamp = "https://bandcamp.com/EmbeddedPlayer/album=1826347578/size=large/bgcol=ffffff/linkcol=0687f5/tracklist=false/transparent=true/";
  const playerUrls = [
    bandcamp,
    "https://www.youtube-nocookie.com/embed/abcdefghijk",
    "https://open.spotify.com/embed/album/albumQA",
    "https://archive.org/embed/disco-qa",
  ];
  const requested = new Set();
  try {
    await ctx.route("**/*", route => {
      const url = new URL(route.request().url());
      if (playerUrls.includes(url.href)) {
        requested.add(url.href);
        return route.fulfill({ contentType: "text/html", body: "Reproductor de prueba" });
      }
      if (url.origin !== base) return route.abort();
      if (url.pathname.startsWith("/api/v1/editorials/slug/")) {
        return route.fulfill({ json: { slug: url.pathname.split("/").pop(), title: "Artículo de prueba",
          blocks: playerUrls.map(url => ({ type: "embed", embed: url === bandcamp
            ? `<iframe style="border: 0; width: 350px; height: 470px;" src="${url}" seamless><a href="https://cariberecords.bandcamp.com/album/caribe-records-ii">Caribe Records II by V.V. A.A.</a></iframe>`
            : url })) } });
      }
      if (url.pathname.startsWith("/api/")) return route.fulfill({ json: null });
      return route.continue();
    });
    const page = await ctx.newPage();
    await page.goto(base + "/legal");
    await page.evaluate(() => localStorage.setItem("caribe.analytics.v1", JSON.stringify({ value: "yes", until: Date.now() + 3600000 })));
    await page.goto(base + "/editorial/primer-articulo");
    const frames = page.locator("iframe.editorial-player");
    const manual = page.getByRole("button", { name: /Cargar reproductor de/ });
    await expect(manual).toHaveCount(playerUrls.length);
    await expect(frames).toHaveCount(0);
    expect(requested.size).toBe(0);
    await page.getByRole("button", { name: "Aceptar", exact: true }).click();
    await expect(frames).toHaveCount(playerUrls.length);
    const bandcampFrame = page.getByTitle("Reproductor de Bandcamp");
    await expect(bandcampFrame).toHaveAttribute("src", bandcamp);
    await expect(bandcampFrame).toHaveCSS("max-width", "350px");
    await expect(bandcampFrame).toHaveCSS("height", "470px");
    await expect(manual).toHaveCount(0);
    for (const frame of await frames.all()) await frame.scrollIntoViewIfNeeded();
    await expect.poll(() => requested.size).toBe(playerUrls.length);
    await page.goto(base + "/editorial/otro-articulo");
    await expect(frames).toHaveCount(playerUrls.length);
    await page.reload();
    await expect(frames).toHaveCount(playerUrls.length);
    const settings = await ctx.newPage();
    await settings.goto(base + "/legal");
    await settings.getByRole("button", { name: "Preferencias de cookies" }).click();
    await settings.getByRole("button", { name: "Rechazar", exact: true }).click();
    await page.bringToFront();
    await expect(manual).toHaveCount(playerUrls.length);
    await expect(frames).toHaveCount(0);
    await page.getByRole("button", { name: "Cargar reproductor de Bandcamp" }).click();
    await expect(frames).toHaveCount(1);
    await page.reload();
    await expect(manual).toHaveCount(playerUrls.length);
  } finally {
    await ctx.close();
  }
}
module.exports = { checkEditorialConsent };
