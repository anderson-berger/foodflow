// E5 (spec 004, 14.3): um produto e uma pizza meio a meio no mesmo carrinho, com o cardápio do dev:seed.
import { expect, test } from '@playwright/test';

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
  await expect(store.getByRole('button', { name: /Ver carrinho/ })).toHaveText(
    /^\s*2\s*Ver carrinho\s*R\$\s63,90\s*$/,
  );
  await context.close();
});
