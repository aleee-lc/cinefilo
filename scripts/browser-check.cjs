const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require(process.env.CINEFILO_PLAYWRIGHT || 'playwright');

const base = process.argv[2] || 'http://127.0.0.1:8080';
const output = process.argv[3] || 'docs/evidencias';

async function verify() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.CINEFILO_BROWSER });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(base);
    await page.locator('#catalogo .movie-card').first().waitFor();
    await page.screenshot({ path: join(output, '01-inicio.png'), animations: 'disabled' });

    const recommender = page.locator('#para-ti');
    await recommender.getByRole('button', { name: 'Que sorprenda' }).click();
    await recommender.locator('#duration-select').selectOption('150');
    const api = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === '/api/recommendations' &&
        url.searchParams.get('genre') === 'sci-fi' &&
        url.searchParams.get('mood') === 'mind-bending' &&
        url.searchParams.get('maxDuration') === '150' && response.ok();
    });
    await recommender.getByRole('button', { name: 'Ciencia ficción' }).click();
    const { recommendations } = await (await api).json();
    assert.ok(recommendations.length > 0);
    const title = recommendations[0].movie.title;
    await recommender.getByText(title, { exact: true }).first().waitFor();
    const posterCount = await recommender.locator('.poster--official img').evaluateAll(async (posters) => {
      const decoded = await Promise.allSettled(posters.map((poster) => poster.decode()));
      return decoded.filter((result) => result.status === 'fulfilled').length;
    });
    if (process.env.CINEFILO_REQUIRE_REAL_POSTERS === '1') {
      assert.equal(posterCount, recommendations.length, 'Carátulas reales cargadas');
    }
    await recommender.screenshot({ path: join(output, '02-recomendaciones.png'), animations: 'disabled' });

    const searchResponse = page.waitForResponse((response) => {
      const url = new URL(response.url());
      return url.pathname === '/api/movies' && url.searchParams.get('search') === title && response.ok();
    });
    await page.getByRole('searchbox').fill(title);
    const { movies } = await (await searchResponse).json();
    assert.ok(movies.some((movie) => movie.title === title));
    const detailResponse = page.waitForResponse((response) =>
      new URL(response.url()).pathname === `/api/movies/${recommendations[0].movie.id}` && response.ok());
    await page.locator('#catalogo').getByRole('button', { name: `Ver detalles de ${title}` }).click();
    await detailResponse;
    const details = page.getByRole('dialog');
    await details.getByRole('heading', { name: title }).waitFor();
    await page.keyboard.press('Escape');
    await details.waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await mobile.route('https://image.tmdb.org/**', (route) => route.abort());
    await mobile.goto(base);
    await mobile.locator('#catalogo .movie-card').first().waitFor();
    await mobile.locator('#catalogo .movie-card').first().locator('img[src^="/art/genre-"]').waitFor();
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const menu = mobile.getByRole('button', { name: 'Abrir menú' });
    await menu.click();
    await mobile.getByRole('navigation', { name: 'Navegación principal' }).getByText('Catálogo', { exact: true }).waitFor();
    await mobile.getByRole('button', { name: 'Cerrar menú' }).click();
    await mobile.screenshot({ path: join(output, '03-movil.png'), animations: 'disabled' });
    console.log('Cinéfilo OK · recomendaciones, búsqueda, detalle y menú móvil en el navegador');
  } finally {
    await browser.close();
  }
}

verify().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
