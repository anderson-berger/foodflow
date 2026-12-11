// Spec 009: o Início de uma loja ainda sem configuração mostra o roteiro.
// Usa o nonna-verde só para ler: o seed não grava telefone nem endereço na unidade.
// Spec 013 (C9 e C12): o roteiro do pedido completo, com o cardápio novo do dev:seed.
import { expect, test } from '@playwright/test';

const PASSWORD = 'foodflow-dev-123';

test('o Início de uma loja sem configuração mostra o roteiro e leva ao primeiro passo', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('E-mail').fill('dono@nonna-verde.test');
  await page.getByLabel('Senha').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();

  await expect(page.getByText(/\d de 6 passos concluídos/)).toBeVisible();
  const dados = page.locator('[data-step="dados"]');
  await expect(dados).toHaveAttribute('data-state', 'pending');
  await dados.getByRole('link', { name: 'Preencher os dados' }).click();
  await expect(page.getByRole('heading', { name: 'Dados da loja' })).toBeVisible();
});

test('C9 e C12: meio a meio, Coca-Cola e combo viram um pedido, e o painel mostra os três', async ({
  page,
  browser,
}) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const store = await context.newPage();
  const column = store.getByRole('complementary', { name: 'Sua sacola' });

  await test.step('1. Meio a meio: Calabresa (preço próprio) e Quatro queijos (faixa Especial)', async () => {
    await store.goto('http://forno-alto.loja.localhost:9002/');
    await store
      .getByRole('region', { name: 'Pizzas salgadas' })
      .getByRole('link', { name: 'Calabresa', exact: true })
      .click();
    await expect(store.getByRole('heading', { name: 'Monte sua pizza' })).toBeVisible();
    await store.getByRole('button', { name: 'Adicionar Quatro queijos', exact: true }).click();
    // A regra da grade cobra o mais caro: Média Especial.
    await store.getByRole('button', { name: /^Continuar,?\s+R\$\s57,90$/ }).click();
    await store.getByRole('button', { name: /^Adicionar,?\s+R\$\s57,90$/ }).click();
    await expect(column.getByRole('listitem')).toHaveCount(1);
  });

  await test.step('2. Coca-Cola 2 L, produto com variação', async () => {
    await store
      .getByRole('region', { name: 'Refrigerantes' })
      .getByRole('button', { name: /^Coca-Cola/ })
      .click();
    const dialog = store.getByRole('dialog', { name: 'Coca-Cola' });
    await dialog.getByRole('radio', { name: /^2 L/ }).click();
    await dialog.getByRole('button', { name: /^Adicionar/ }).click();
    await expect(dialog).toBeHidden();
    await expect(column.getByRole('listitem')).toHaveCount(2);
  });

  await test.step('3. Combo Calabresa com a bebida', async () => {
    await store
      .getByRole('region', { name: 'Combos' })
      .getByRole('button', { name: /^Combo Calabresa/ })
      .click();
    const dialog = store.getByRole('dialog', { name: 'Combo Calabresa' });
    await dialog.getByRole('radio', { name: /^Coca-Cola Lata 350 ml/ }).click();
    await dialog.getByRole('button', { name: /^Adicionar/ }).click();
    await expect(dialog).toBeHidden();
    await expect(column.getByRole('listitem')).toHaveCount(3);
    // 57,90 + 14,00 + 59,90.
    await expect(column).toContainText(/Subtotal\s*R\$\s131,80/);
  });

  await test.step('4. Checkout e envio do pedido', async () => {
    await column.getByRole('button', { name: 'Finalizar pedido' }).click();
    await expect(store).toHaveURL(/\/checkout$/);
    // Se houver mais de uma unidade aberta, escolhe a Matriz pelo nome.
    const unit = store.getByLabel('Unidade');
    if (await unit.isVisible()) await unit.selectOption({ label: 'Matriz' });

    const summary = store.getByRole('region', { name: 'Resumo' });
    await expect(summary).toContainText('Combo Calabresa');
    await expect(summary).toContainText('Coca-Cola Lata 350 ml');

    await store.getByLabel('Nome').fill('Cliente Roteiro');
    await store.getByLabel('Telefone').fill('(11) 98888-0813');
    await store.getByText('Retirada', { exact: true }).click();
    await store.getByRole('radio', { name: 'Pix' }).check();
    await store.getByRole('button', { name: /Fazer pedido/ }).click();

    await expect(store).toHaveURL(/\/pedido/);
    await expect(store.getByText('Combo Calabresa')).toBeVisible();
    await expect(store.getByText(/R\$\s131,80/).first()).toBeVisible();
  });

  await test.step('5. Painel: o pedido mostra os três itens', async () => {
    await page.goto('/');
    await page.getByLabel('E-mail').fill('dono@forno-alto.test');
    await page.getByLabel('Senha').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();

    await page.getByRole('link', { name: 'Pedidos' }).click();
    await expect(page.getByRole('heading', { name: 'Pedidos', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar sem som' }).click();
    const unitSelect = page.getByLabel('Unidade');
    if (await unitSelect.isVisible()) {
      await unitSelect.click();
      await page.getByRole('option', { name: /Matriz/ }).click();
    }
    await page
      .getByRole('button', { name: /131,80/ })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Calabresa');
    await expect(dialog).toContainText('Quatro queijos');
    await expect(dialog).toContainText('Coca-Cola');
    await expect(dialog).toContainText('Combo Calabresa');
  });

  await context.close();
});
