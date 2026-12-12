// Spec 013, C7 (admin): criar o ingrediente pelo campo do produto, sem sair da tela.
// Usa a Margherita do forno-alto: nenhum outro e2e confere os ingredientes dela.
import { expect, test } from '@playwright/test';

const PASSWORD = 'foodflow-dev-123';

test('C7: "Alho poró" criado no campo fica no produto depois de salvar', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('E-mail').fill('dono@forno-alto.test');
  await page.getByLabel('Senha').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();

  await page.getByRole('link', { name: 'Produtos', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Produtos', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Editar Margherita' }).click();
  await expect(page.getByRole('heading', { name: 'Margherita' })).toBeVisible();

  // Os ingredientes ficam na seção recolhida "Descrição e ingredientes" (spec 015).
  await page.getByRole('button', { name: /^Descrição e ingredientes/ }).click();
  const ingredients = page.getByLabel('Ingredientes', { exact: true });
  await ingredients.fill('Alho poró');
  await ingredients.press('Enter');
  // O ingrediente nasce na hora, e a barra de salvar aparece com a seleção.
  const chip = page.locator('.q-chip').filter({ hasText: 'Alho poró' });
  await expect(chip).toBeVisible();

  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Alterações salvas.')).toBeVisible();

  await page.reload();
  // Depois de recarregar, a seção volta fechada; o resumo já conta o ingrediente novo.
  await page.getByRole('button', { name: /^Descrição e ingredientes/ }).click();
  await expect(page.locator('.q-chip').filter({ hasText: 'Alho poró' })).toBeVisible();
});

// Spec 017: o rascunho do produto novo. Não cria produto (ele só se desativa, decisão 178).
test('017: o rascunho do produto novo sobrevive a fechar e recarregar, e se descarta', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByLabel('E-mail').fill('dono@forno-alto.test');
  await page.getByLabel('Senha').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();

  await page.getByRole('link', { name: 'Produtos', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Produtos', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Novo produto' }).click();
  const dialog = page.getByRole('dialog', { name: 'Novo produto' });
  await expect(dialog).toBeVisible();
  await expect(page).toHaveURL(/\/cardapio\/produtos\?novo=1/);

  await dialog.getByLabel('Nome', { exact: true }).fill('Rascunho E2E');
  await dialog.getByRole('button', { name: 'Fechar' }).click();
  await expect(dialog).toBeHidden();

  await page.reload();
  await page.getByRole('button', { name: 'Novo produto' }).click();
  await expect(page.getByText('Você tem um produto começado: Rascunho E2E.')).toBeVisible();
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(dialog.getByLabel('Nome', { exact: true })).toHaveValue('Rascunho E2E');

  await dialog.getByRole('button', { name: 'Descartar rascunho' }).click();
  await page.getByRole('button', { name: 'Descartar', exact: true }).click();
  await expect(dialog.getByLabel('Nome', { exact: true })).toHaveValue('');
  await dialog.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByRole('button', { name: 'Novo produto' })).toBeVisible();
});
