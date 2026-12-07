// E5 (spec 004, 14.3): um produto e uma pizza meio a meio no mesmo carrinho, com o cardápio do dev:seed.
import { expect, test, type Page } from '@playwright/test';

// O Playwright roda em Desktop Chrome: o carrinho é a coluna "Sua sacola".
const cartColumn = (page: Page) => page.getByRole('complementary', { name: 'Sua sacola' });
const cartItems = (page: Page) => cartColumn(page).getByRole('listitem');

test('E5: Coca-Cola 2 L e a meio a meio do E2 no forno-alto somam R$ 63,90', async ({
  browser,
}) => {
  const context = await browser.newContext();
  const store = await context.newPage();
  await store.goto('http://forno-alto.loja.localhost:9002/');

  // A Coca-Cola também aparece em Destaques: a região a distingue.
  const drinks = store.getByRole('region', { name: 'Refrigerantes' });
  await drinks.getByRole('button', { name: /^Coca-Cola/ }).click();
  const dialog = store.getByRole('dialog');
  await dialog.getByRole('radio', { name: /^2 L/ }).click();
  await dialog.getByRole('button', { name: /^Adicionar/ }).click();
  await expect(dialog).toBeHidden();

  await store.getByRole('link', { name: /Monte sua pizza/ }).click();
  await expect(store.getByRole('heading', { name: 'Monte sua pizza' })).toBeVisible();
  await store.getByRole('button', { name: 'Adicionar Calabresa', exact: true }).click();
  await store.getByRole('button', { name: 'Adicionar Margherita', exact: true }).click();
  await store.getByRole('button', { name: /^Continuar,?\s+R\$\s49,90$/ }).click();
  await store.getByRole('button', { name: /^Adicionar,?\s+R\$\s49,90$/ }).click();

  await expect(store.getByRole('heading', { name: 'Forno Alto' })).toBeVisible();
  await expect(cartItems(store)).toHaveCount(2);
  await expect(cartColumn(store)).toContainText(/Subtotal\s*R\$\s63,90/);
  await context.close();
});

test('P10: o voltar do navegador fecha a camada do produto e a loja continua', async ({ page }) => {
  await page.goto('http://forno-alto.loja.localhost:9002/');
  await page
    .getByRole('region', { name: 'Refrigerantes' })
    .getByRole('button', { name: /^Coca-Cola/ })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Coca-Cola' });
  await expect(dialog).toBeVisible();

  await page.goBack();

  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Forno Alto' })).toBeVisible();
});
