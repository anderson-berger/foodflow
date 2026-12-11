// E1 (spec 000, seção 15; spec 014): o que o dono faz no admin aparece na loja certa. O seed já deixa a unidade aberta 24 h.
import { expect, test, type Browser, type Page } from '@playwright/test';

const PASSWORD = 'foodflow-dev-123';

/** Abre a loja como um visitante: sem a sessão do admin e sem nada em cache. */
async function visitStore(browser: Browser, slug: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`http://${slug}.loja.localhost:9002/`);
  return page;
}

test('E1: editar a unidade no admin e ver na loja certa', async ({ page, browser }) => {
  await test.step('o dono de forno-alto entra no admin', async () => {
    await page.goto('/');
    await page.getByLabel('E-mail').fill('dono@forno-alto.test');
    await page.getByLabel('Senha').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  });

  await test.step('preenche o telefone da unidade', async () => {
    await page.getByText('Loja', { exact: true }).click();
    await page.getByRole('link', { name: 'Dados', exact: true }).click();
    await page.getByLabel('Telefone').fill('1133334444');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByText('Dados salvos.')).toBeVisible();
  });

  await test.step('a loja forno-alto mostra "Nossa loja", o telefone e "Aberta agora"', async () => {
    const store = await visitStore(browser, 'forno-alto');
    await expect(store.getByRole('heading', { name: 'Forno Alto' })).toBeVisible();
    await expect(store.getByRole('heading', { name: 'Nossa loja' })).toBeVisible();
    await expect(store.getByText('(11) 3333-4444')).toBeVisible();
    await expect(store.getByText('Aberta agora').last()).toBeVisible();
    await store.context().close();
  });

  await test.step('a loja do outro tenant não mostra o telefone', async () => {
    const store = await visitStore(browser, 'nonna-verde');
    // Primeiro a prova de que a loja carregou; senão, "não aparece" passaria numa tela vazia.
    await expect(store.getByRole('heading', { name: 'Nonna Verde', level: 1 })).toBeVisible();
    await expect(store.getByText('(11) 3333-4444')).toHaveCount(0);
    await store.context().close();
  });
});
