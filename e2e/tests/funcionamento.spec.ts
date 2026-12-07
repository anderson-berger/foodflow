// E6 (spec 005, 13.4): o funcionamento na loja, com o cardápio do dev:seed.
import { expect, test } from '@playwright/test';

test('E6: forno-alto aberta 24 h, com a barra de condições e o diálogo', async ({ browser }) => {
  const context = await browser.newContext();
  const store = await context.newPage();
  await store.goto('http://forno-alto.loja.localhost:9002/');

  await expect(store.locator('header')).toContainText(/Aberta/);
  const bar = store.getByRole('region', { name: 'Condições da loja' });
  await expect(bar).toContainText(/Entrega a partir de R\$\s3,00/);
  await expect(bar).toContainText(/Pedido mínimo R\$\s20,00/);
  await expect(bar).toContainText('Retirada no balcão');

  await bar.getByRole('button', { name: 'Horários e pagamento' }).click();
  const dialog = store.getByRole('dialog');
  await expect(dialog).toContainText('24 horas');
  await expect(dialog).toContainText('Vale-refeição');
  await context.close();
});

test('E6: nonna-verde com taxa fixa e sem retirada', async ({ browser }) => {
  const context = await browser.newContext();
  const store = await context.newPage();
  await store.goto('http://nonna-verde.loja.localhost:9002/');

  // Aberta ou fechada depende da hora em que o teste roda: o relógio não é fixado.
  await expect(store.locator('header')).toContainText(/Aberta|Fechada/);
  const bar = store.getByRole('region', { name: 'Condições da loja' });
  await expect(bar).toContainText(/Entrega R\$\s7,00/);
  await expect(bar).not.toContainText('Retirada');
  await context.close();
});
