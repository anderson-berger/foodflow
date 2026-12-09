// E1 (spec 000, seção 15): o que o dono faz no admin aparece na loja certa.
import { expect, test, type Browser, type Page } from '@playwright/test';

const PASSWORD = 'foodflow-dev-123';

/** Abre a loja como um visitante: sem a sessão do admin e sem nada em cache. */
async function visitStore(browser: Browser, slug: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`http://${slug}.loja.localhost:9002/`);
  return page;
}

test('E1: criar e abrir uma unidade no admin e vê-la na loja', async ({ page, browser }) => {
  await test.step('o dono de forno-alto entra no admin', async () => {
    await page.goto('/');
    await page.getByLabel('E-mail').fill('dono@forno-alto.test');
    await page.getByLabel('Senha').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  });

  await test.step('cria a unidade Centro', async () => {
    await page.getByText('Loja', { exact: true }).click();
    await page.getByRole('link', { name: 'Unidades' }).click();
    await expect(page.getByRole('heading', { name: 'Unidades' })).toBeVisible();
    await page.getByRole('link', { name: 'Nova unidade' }).click();
    await page.getByLabel('Nome').fill('Centro');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByRole('heading', { name: 'Unidades' })).toBeVisible();
  });

  await test.step('põe um turno 24 horas no domingo e copia para todos os dias', async () => {
    await page.getByRole('link', { name: 'Horários' }).click();
    await expect(page.getByRole('heading', { name: 'Horários' })).toBeVisible();
    // Com duas unidades há o seletor; a Centro é a que recebe o turno.
    await page.getByLabel('Unidade').click();
    await page.getByRole('option', { name: 'Centro' }).click();
    const sunday = page.getByRole('group', { name: 'domingo' });
    await sunday.getByRole('button', { name: '+ turno' }).click();
    await sunday.getByLabel('Abre, turno 1').fill('00:00');
    await sunday.getByLabel('Fecha, turno 1').fill('00:00');
    await sunday.getByRole('button', { name: 'Copiar para todos os dias' }).click();
    await page.getByRole('button', { name: 'Salvar semana' }).click();
    await expect(page.getByText('Semana salva.')).toBeVisible();
  });

  await test.step('a loja forno-alto mostra "Centro · Aberta agora"', async () => {
    const store = await visitStore(browser, 'forno-alto');
    await expect(store.getByRole('heading', { name: 'Forno Alto' })).toBeVisible();
    const centro = store
      .getByRole('listitem')
      .filter({ has: store.getByRole('heading', { name: 'Centro', exact: true }) });
    await expect(centro).toContainText('Aberta agora');
    await store.context().close();
  });

  await test.step('a loja do outro tenant não mostra "Centro"', async () => {
    const store = await visitStore(browser, 'nonna-verde');
    // Primeiro a prova de que a loja carregou; senão, "não aparece" passaria numa tela vazia.
    await expect(store.getByRole('heading', { name: 'Nonna Verde' })).toBeVisible();
    await expect(store.getByRole('heading', { name: 'Nonna Centro' })).toBeVisible();
    await expect(store.getByRole('heading', { name: 'Centro', exact: true })).toHaveCount(0);
    await store.context().close();
  });
});
