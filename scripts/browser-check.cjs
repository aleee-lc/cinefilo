const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const { chromium } = require(process.env.CINEFILO_PLAYWRIGHT || 'playwright');

const base = process.argv[2] || 'http://127.0.0.1:8080';
const output = process.argv[3] || 'docs/evidencias';

function responseFor(page, path, params) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return response.ok() && url.pathname === path &&
      Object.entries(params).every(([key, value]) => url.searchParams.get(key) === value);
  });
}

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

    const searchResponse = responseFor(page, '/api/movies', { search: title });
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

    const collectionPage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
    collectionPage.on('pageerror', (error) => errors.push(error.message));
    await collectionPage.goto(base);
    const catalogue = collectionPage.locator('#catalogo');
    const [collectionResponse] = await Promise.all([
      responseFor(collectionPage, '/api/movies', { lgbt: 'true' }),
      catalogue.locator('label.lgbt-filter').click(),
    ]);
    const { movies: collection } = await collectionResponse.json();
    assert.ok(collection.length > 0 && collection.every((movie) => movie.lgbt === true));
    const lgbtRecommendations = collectionPage.locator('#para-ti');
    assert.ok(await lgbtRecommendations.getByRole('checkbox', { name: 'Solo cine LGBT+' }).isChecked());
    const lgbtResponse = responseFor(collectionPage, '/api/recommendations', { genre: 'drama', lgbt: 'true' });
    await lgbtRecommendations.getByRole('button', { name: 'Drama', exact: true }).click();
    const { recommendations: lgbtResults } = await (await lgbtResponse).json();
    assert.ok(lgbtResults.length > 0 && lgbtResults.every(({ movie }) => movie.lgbt === true));
    await lgbtRecommendations.getByRole('button', { name: `Ver detalles de ${lgbtResults[0].movie.title}` }).first().waitFor();
    await lgbtRecommendations.locator('.poster__image').evaluateAll((images) =>
      Promise.allSettled(images.map((image) => image.decode())));
    await lgbtRecommendations.screenshot({ path: join(output, '04-lgbt.png'), animations: 'disabled' });

    const quantityResponse = responseFor(collectionPage, '/api/recommendations', { genre: 'drama', lgbt: 'true', limit: '3' });
    await lgbtRecommendations.getByLabel('Cantidad de recomendaciones').selectOption('3');
    const { recommendations: brief } = await (await quantityResponse).json();
    assert.equal(brief.length, 3);

    await catalogue.locator('summary').filter({ hasText: 'Más filtros' }).click();
    const audienceResponse = responseFor(collectionPage, '/api/movies', { lgbt: 'true', audience: 'family' });
    await catalogue.getByLabel('Público', { exact: true }).selectOption('family');
    await audienceResponse;
    // The genre control is shared and the family collection includes animation.
    await catalogue.getByRole('button', { name: 'Todo', exact: true }).click();
    const [periodResponse] = await Promise.all([
      responseFor(collectionPage, '/api/movies', { lgbt: 'true', audience: 'family', period: '2020plus' }),
      catalogue.locator('#catalog-period').selectOption('2020plus'),
    ]);
    const { movies: familyCollection } = await periodResponse.json();
    assert.ok(familyCollection.length > 0);
    assert.ok(familyCollection.every((movie) => movie.lgbt === true && movie.year >= 2020 && ['G', 'PG'].includes(movie.certification)));
    const combinedResponse = responseFor(collectionPage, '/api/recommendations', {
      genre: 'animation', lgbt: 'true', audience: 'family', period: '2020plus', limit: '3',
    });
    await lgbtRecommendations.getByRole('button', { name: 'Animación', exact: true }).click();
    const { recommendations: familySelection } = await (await combinedResponse).json();
    assert.ok(familySelection.length > 0 && familySelection.length <= 3);
    assert.ok(familySelection.every(({ movie }) => movie.lgbt === true && movie.year >= 2020 && ['G', 'PG'].includes(movie.certification)));
    assert.deepEqual(errors, []);

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await mobile.goto(base);
    await mobile.locator('#catalogo .movie-card').first().waitFor();
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const nav = mobile.getByRole('navigation', { name: 'Navegación móvil' });
    await nav.getByRole('link', { name: 'Inicio', exact: true }).waitFor();
    const box = await nav.boundingBox();
    assert.ok(box && box.y > 700 && box.y + box.height <= 834 && box.x >= 10 && box.x + box.width <= 380,
      'Barra flotante separada de los bordes');
    await nav.getByRole('link', { name: 'Para ti', exact: true }).click();
    await nav.locator('a[aria-current="location"]').filter({ hasText: 'Para ti' }).waitFor();
    await nav.getByRole('link', { name: 'Catálogo', exact: true }).click();
    await nav.locator('a[aria-current="location"]').filter({ hasText: 'Catálogo' }).waitFor();
    await mobile.screenshot({ path: join(output, '03-movil.png'), animations: 'disabled' });

    const mobileCatalog = mobile.locator('#catalogo');
    await mobileCatalog.locator('summary').filter({ hasText: 'Más filtros' }).click();
    const [seasonResponse] = await Promise.all([
      responseFor(mobile, '/api/movies', { season: 'christmas' }),
      mobileCatalog.locator('#catalog-season').selectOption('christmas'),
    ]);
    const { movies: seasonal } = await seasonResponse.json();
    assert.ok(seasonal.length > 0 && seasonal.every(({ seasons }) => seasons.includes('christmas')));
    await mobileCatalog.locator('.movie-card').first().waitFor();
    await mobileCatalog.locator('summary').evaluate((summary) => summary.scrollIntoView({ block: 'start' }));
    await mobileCatalog.locator('.movie-card .poster__image').evaluateAll((images) =>
      Promise.allSettled(images.slice(0, 2).map((image) => image.decode())));
    await mobile.screenshot({ path: join(output, '06-filtros-movil.png'), animations: 'disabled' });

    const mobileRecommender = mobile.locator('#para-ti');
    assert.equal(await mobileRecommender.locator('#recommender-season').inputValue(), 'christmas');
    await mobileCatalog.locator('#catalog-season').selectOption('');
    await nav.getByRole('link', { name: 'Para ti', exact: true }).click();
    await mobileRecommender.getByRole('button', { name: 'Corazón roto', exact: true }).click();
    const [heartbreakResponse] = await Promise.all([
      responseFor(mobile, '/api/recommendations', { mood: 'heartbreak', genre: 'romance' }),
      mobileRecommender.getByRole('button', { name: 'Romance', exact: true }).click(),
    ]);
    const { recommendations: heartbreak } = await heartbreakResponse.json();
    assert.ok(heartbreak.length > 0 && heartbreak.every(({ movie }) => movie.moods.includes('heartbreak')));
    await mobileRecommender.getByRole('button', { name: `Ver detalles de ${heartbreak[0].movie.title}` }).first().click();
    await mobile.getByRole('dialog').getByText(/Explora el desamor/).waitFor();
    await mobile.getByRole('button', { name: 'Cerrar detalles' }).click();

    if (process.env.CINEFILO_AXE) {
      await mobile.addScriptTag({ path: process.env.CINEFILO_AXE });
      const issues = await mobile.evaluate(async () => {
        const { violations } = await window.axe.run();
        return violations.map(({ id, impact, nodes }) => ({ id, impact, targets: nodes.map(({ target }) => target) }));
      });
      assert.deepEqual(issues, [], 'Accesibilidad de la interfaz móvil según axe-core');
    }

    const narrow = await browser.newPage({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await narrow.route('https://image.tmdb.org/**', (route) => route.abort());
    await narrow.goto(base);
    const firstCard = narrow.locator('#catalogo .movie-card').first();
    await firstCard.locator('img[src^="/art/genre-"]').waitFor();
    const narrowFilters = narrow.locator('#catalogo .advanced-filters');
    await narrowFilters.locator('summary').click();
    const controls = await narrowFilters.locator('select').evaluateAll((selects) =>
      selects.map((select) => {
        const { x, right, height } = select.getBoundingClientRect();
        return { x, right, height };
      }));
    assert.equal(controls.length, 3);
    assert.ok(controls.every(({ x, right, height }) => x >= 0 && right <= 320 && height >= 44));
    assert.ok(await narrow.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await firstCard.click();
    const sheet = narrow.getByRole('dialog');
    await sheet.getByRole('button', { name: 'Cerrar detalles' }).click();
    await sheet.waitFor({ state: 'hidden' });
    await narrow.context().close();

    await mobile.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await mobile.context().setOffline(true);
    await mobile.goto(new URL('/?offline-check=1', base).href);
    await mobile.getByRole('heading', { name: 'Cinéfilo está sin conexión' }).waitFor();
    await mobile.context().setOffline(false);
    await mobile.getByRole('link', { name: 'Reintentar conexión' }).click();
    await nav.getByRole('link', { name: 'Inicio', exact: true }).waitFor();
    if (process.env.CINEFILO_LIVE_TMDB === '1') {
      await nav.getByRole('link', { name: 'Para ti', exact: true }).click();
      const horror = mobile.locator('#para-ti');
      await horror.locator('label.lgbt-filter').click();
      await horror.getByRole('button', { name: 'Terror', exact: true }).click();
      await horror.getByRole('button', { name: /Ver detalles de Leviticus/ }).click();
      const film = mobile.getByRole('dialog');
      const imdb = film.getByRole('link', { name: 'Ver en IMDb' });
      await imdb.waitFor();
      assert.equal(await imdb.getAttribute('href'), 'https://www.imdb.com/title/tt39143902/');
      await film.getByText('Clasificación R · EE. UU.', { exact: true }).waitFor();
      await film.locator('.poster--official img').evaluate((poster) => poster.decode());
      await mobile.screenshot({ path: join(output, '05-leviticus.png'), animations: 'disabled' });
    }
    console.log('Cinéfilo OK · filtros de temporada y desamor · navegación móvil · recuperación de conexión');
  } finally {
    await browser.close();
  }
}

verify().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
