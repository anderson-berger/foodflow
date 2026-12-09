// Spec 009: o Início de uma loja ainda sem configuração mostra o roteiro.
// Usa o nonna-verde só para ler: o seed não grava telefone nem endereço na unidade.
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
