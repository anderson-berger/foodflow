// E2, E3, E4 e o celular (spec 001, 001c, aceite): o montador de ponta a ponta nos dois tenants,
// com o cardápio novo do dev:seed (spec 013).
import { expect, test, type Browser, type Page } from '@playwright/test';

/** Abre a loja como um visitante: sem a sessão do admin e sem nada em cache. */
async function visitStore(
  browser: Browser,
  slug: string,
  viewport?: { width: number; height: number },
): Promise<Page> {
  const context = await browser.newContext(viewport ? { viewport } : {});
  const page = await context.newPage();
  await page.goto(`http://${slug}.loja.localhost:9002/`);
  return page;
}

// O Playwright roda em Desktop Chrome: o carrinho é a coluna "Sua sacola".
const cartColumn = (page: Page) => page.getByRole('complementary', { name: 'Sua sacola' });
const cartItems = (page: Page) => cartColumn(page).getByRole('listitem');

/** Abre o montador pelo card do produto de grade, que já entra na primeira parte. */
async function openBuilder(page: Page, product = 'Calabresa') {
  await page
    .getByRole('region', { name: 'Pizzas salgadas' })
    .getByRole('link', { name: product, exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Monte sua pizza' })).toBeVisible();
  // A Média é o tamanho inicial.
  await expect(page.getByRole('button', { name: /^Média/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
}

const addFlavor = (page: Page, name: string) =>
  page.getByRole('button', { name: `Adicionar ${name}`, exact: true }).click();

// O preço tem um espaço que não quebra depois do R$: por isso o \s.
const footerButton = (page: Page, label: string, price: string) =>
  page.getByRole('button', { name: new RegExp(`^${label},?\\s+R\\$\\s${price}$`) });

test('E2: monta uma meio a meio no forno-alto e a vê na barra do carrinho', async ({ browser }) => {
  const store = await visitStore(browser, 'forno-alto');
  await openBuilder(store);

  // A Calabresa já está na primeira parte.
  await addFlavor(store, 'Margherita');
  await footerButton(store, 'Continuar', '49,90').click();
  await footerButton(store, 'Adicionar', '49,90').click();

  await expect(store.getByRole('heading', { name: 'Forno Alto' })).toBeVisible();
  await expect(cartItems(store)).toHaveCount(1);
  await expect(cartColumn(store)).toContainText(/Subtotal\s*R\$\s49,90/);
  await store.context().close();
});

test('E4: o carrinho sobrevive a recarregar a página', async ({ browser }) => {
  const store = await visitStore(browser, 'forno-alto');
  await openBuilder(store);

  // A Calabresa já está na primeira parte.
  await addFlavor(store, 'Margherita');
  await footerButton(store, 'Continuar', '49,90').click();
  await footerButton(store, 'Adicionar', '49,90').click();
  await expect(cartItems(store)).toHaveCount(1);

  await store.reload();

  await expect(cartItems(store)).toHaveCount(1);
  await expect(cartColumn(store)).toContainText(/Subtotal\s*R\$\s49,90/);
  await store.context().close();
});

for (const { slug, price, rule } of [
  { slug: 'forno-alto', price: '57,90', rule: 'você paga o preço do sabor mais caro' },
  { slug: 'nonna-verde', price: '53,90', rule: 'você paga a média dos preços' },
]) {
  test(`E3: Calabresa + Quatro queijos na Média custa R$ ${price} no ${slug}`, async ({
    browser,
  }) => {
    const store = await visitStore(browser, slug);
    await openBuilder(store);

    await addFlavor(store, 'Quatro queijos');

    await expect(store.getByText(rule)).toBeVisible();
    await expect(footerButton(store, 'Continuar', price)).toBeVisible();
    await store.context().close();
  });
}

test('no celular, o montador não rola para os lados e o zoom é livre', async ({ browser }) => {
  const store = await visitStore(browser, 'forno-alto', { width: 360, height: 740 });
  await openBuilder(store, 'Frango com catupiry');

  const noSideScroll = async () => {
    // Em texto: o E2E compila sem os tipos do navegador.
    const width = await store.evaluate<number>('document.documentElement.scrollWidth');
    expect(width).toBeLessThanOrEqual(360);
  };

  // Com a pizza cheia: o contador e o resumo são o que mais ocupa a largura.
  await addFlavor(store, 'Parma e rúcula');
  await noSideScroll();
  // O rodapé fica na tela sem o cliente rolar até o fim.
  await expect(footerButton(store, 'Continuar', '57,90')).toBeInViewport();
  await footerButton(store, 'Continuar', '57,90').click();
  await store.getByRole('checkbox', { name: /Bacon/ }).click();
  await expect(store.getByRole('group', { name: 'Onde vai Bacon' })).toBeVisible();
  await noSideScroll();

  const viewport = await store.locator('meta[name="viewport"]').getAttribute('content');
  expect(viewport).not.toMatch(/user-scalable\s*=\s*no/);
  expect(viewport).not.toMatch(/maximum-scale\s*=\s*1(\.0+)?(?![\d.])/);
  await store.context().close();
});
