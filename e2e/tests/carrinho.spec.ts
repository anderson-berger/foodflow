// O carrinho no desktop (loja/carrinho, K13): a coluna "Sua sacola" ao lado da loja e do montador.
import { expect, test } from '@playwright/test';

test('K13: monta a meio a meio, vê o item na coluna e vai para o checkout', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const store = await context.newPage();
  await store.goto('http://forno-alto.loja.localhost:9002/');

  const column = store.getByRole('complementary', { name: 'Sua sacola' });
  await expect(column).toContainText('Sua sacola está vazia');

  await store.getByRole('link', { name: /Monte sua pizza/ }).click();
  await expect(store.getByRole('heading', { name: 'Monte sua pizza' })).toBeVisible();
  // O montador também tem a coluna, ainda vazia.
  await expect(column).toContainText('Sua sacola está vazia');
  await store.getByRole('button', { name: 'Adicionar Calabresa', exact: true }).click();
  await store.getByRole('button', { name: 'Adicionar Margherita', exact: true }).click();
  await store.getByRole('button', { name: /^Continuar,?\s+R\$\s49,90$/ }).click();
  await store.getByRole('button', { name: /^Adicionar,?\s+R\$\s49,90$/ }).click();

  await expect(store.getByRole('heading', { name: 'Forno Alto' })).toBeVisible();
  await expect(column.getByRole('listitem')).toHaveCount(1);
  await expect(column).toContainText(/Subtotal\s*R\$\s49,90/);

  await column.getByRole('button', { name: 'Finalizar pedido' }).click();
  await expect(store).toHaveURL(/\/checkout$/);
  await context.close();
});
