// E7 (spec 008, V15): o cupom divulgado no admin chega à faixa, ao checkout e ao painel.
// Usa o forno-alto e a Matriz. O cupom E2E10 fica divulgado depois do teste, de propósito:
// os e2e seguintes têm que passar com a faixa na loja.
import { expect, test } from '@playwright/test';

const PASSWORD = 'foodflow-dev-123';

test('E7: cupom divulgado no admin, aplicado na loja e visto no painel (V15)', async ({
  page,
  browser,
}) => {
  await test.step('1. Admin: o dono cria E2E10 divulgado', async () => {
    await page.goto('/');
    await page.getByLabel('E-mail').fill('dono@forno-alto.test');
    await page.getByLabel('Senha').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();

    await page.getByRole('link', { name: 'Promoções' }).click();
    await expect(page.getByRole('heading', { name: 'Promoções' })).toBeVisible();
    // Lista vazia mostra "Criar cupom"; com cupons, "Novo cupom" no cabeçalho.
    await page.getByRole('button', { name: /^(Novo cupom|Criar cupom)$/ }).click();
    await page.getByLabel('Código').fill('E2E10');
    await page.getByLabel('Percentual', { exact: true }).fill('10');
    await page.getByRole('switch', { name: 'Divulgar na loja' }).click();
    await page.getByRole('button', { name: 'Salvar' }).click();

    const row = page.getByRole('row').filter({ hasText: 'E2E10' });
    await expect(row).toBeVisible();
    await expect(row).toContainText('Divulgado');
  });

  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const store = await context.newPage();

  await test.step('2. Faixa: mostra o cupom e guarda o código ao toque', async () => {
    await store.goto('http://forno-alto.loja.localhost:9002/');
    const banner = store.getByRole('button', { name: /Usar o cupom E2E10/ });
    await expect(banner).toContainText('E2E10');
    await expect(banner).toContainText('10% em qualquer pedido');
    await expect(banner).toContainText('Toque para usar');
    await banner.click();
    await expect(banner).toContainText('Guardado para o checkout');
    await expect(banner).not.toContainText('Toque para usar');
  });

  await test.step('3. Carrinho: meio a meio de R$ 49,90 e Finalizar pedido', async () => {
    await store
      .getByRole('region', { name: 'Pizzas salgadas' })
      .getByRole('link', { name: 'Calabresa', exact: true })
      .click();
    await expect(store.getByRole('heading', { name: 'Monte sua pizza' })).toBeVisible();
    await store.getByRole('button', { name: 'Adicionar Margherita', exact: true }).click();
    await store.getByRole('button', { name: /^Continuar,?\s+R\$\s49,90$/ }).click();
    await store.getByRole('button', { name: /^Adicionar,?\s+R\$\s49,90$/ }).click();

    const column = store.getByRole('complementary', { name: 'Sua sacola' });
    await expect(column).toContainText(/Subtotal\s*R\$\s49,90/);
    await column.getByRole('button', { name: 'Finalizar pedido' }).click();
    await expect(store).toHaveURL(/\/checkout$/);
  });

  await test.step('4. Checkout: o cupom entra sozinho e o resumo mostra o desconto', async () => {
    // Se houver mais de uma unidade aberta, escolhe a Matriz pelo nome.
    const unit = store.getByLabel('Unidade');
    if (await unit.isVisible()) await unit.selectOption({ label: 'Matriz' });

    const summary = store.getByRole('region', { name: 'Resumo' });
    await expect(summary).toContainText('E2E10');
    await expect(summary.getByText('Desconto (E2E10)')).toBeVisible();
    await expect(summary).toContainText(/−\s*R\$\s4,99/);

    await store.getByLabel('Nome').fill('Cliente Cupom');
    await store.getByLabel('Telefone').fill('(11) 98888-0707');
    await store.getByText('Retirada', { exact: true }).click();
    await store.getByRole('radio', { name: 'Pix' }).check();

    await expect(store.getByRole('button', { name: /Fazer pedido/ })).toContainText(/R\$\s44,91/);
  });

  await test.step('5. Envio: a página do pedido mostra o desconto e o total', async () => {
    await store.getByRole('button', { name: /Fazer pedido/ }).click();
    await expect(store).toHaveURL(/\/pedido/);
    await expect(store.getByText('Desconto (E2E10)')).toBeVisible();
    await expect(store.getByText(/−\s*R\$\s4,99/)).toBeVisible();
    await expect(store.getByText(/R\$\s44,91/).first()).toBeVisible();
  });

  await test.step('6. Painel: o pedido novo mostra "Cupom E2E10" e o desconto', async () => {
    await page.getByRole('link', { name: 'Pedidos' }).click();
    await expect(page.getByRole('heading', { name: 'Pedidos', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar sem som' }).click();
    // Se houver mais de uma unidade, o seletor aparece: escolhe a Matriz pelo nome.
    const unitSelect = page.getByLabel('Unidade');
    if (await unitSelect.isVisible()) {
      await unitSelect.click();
      await page.getByRole('option', { name: /Matriz/ }).click();
    }
    await page
      .getByRole('button', { name: /Cliente/ })
      .filter({ hasText: /44,91/ })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Cupom E2E10')).toBeVisible();
    await expect(dialog.getByText(/−\s*R\$\s4,99/)).toBeVisible();
  });

  await context.close();
});
