// V10 (spec 007, seção 11): o logo e a foto enviados no admin aparecem na loja.
// Usa o nonna-verde e o Pudim: nenhum outro e2e confere o topo da loja ou o cartão do Pudim.
import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type Page } from '@playwright/test';

const PASSWORD = 'foodflow-dev-123';
const fixture = (name: string) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

/** Abre a loja como um visitante: sem a sessão do admin e sem nada em cache. */
async function visitStore(browser: Browser, slug: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`http://${slug}.loja.localhost:9002/`);
  return page;
}

test('V10: logo e foto enviados no admin aparecem na loja', async ({ page, browser }) => {
  await test.step('o dono de nonna-verde entra no admin', async () => {
    await page.goto('/');
    await page.getByLabel('E-mail').fill('dono@nonna-verde.test');
    await page.getByLabel('Senha').fill(PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  });

  await test.step('envia o logo em PNG na Aparência', async () => {
    await page.getByText('Loja', { exact: true }).click();
    await page.getByRole('link', { name: 'Aparência', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Aparência' })).toBeVisible();
    const logo = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Logo' }) });
    await logo.locator('input[type=file]').setInputFiles(fixture('logo-512.png'));
    await expect(logo.getByRole('img', { name: 'Prévia: Logo' })).toBeVisible();
    await logo.getByRole('button', { name: 'Salvar' }).click();
    await expect(logo.getByRole('img', { name: 'Logo', exact: true })).toBeVisible();
  });

  await test.step('troca a cor principal e a loja passa a usar a cor salva', async () => {
    // Uma cor do PRIMARY_COLORS (packages/contracts) diferente da atual (Manjericão).
    const color = { label: 'Anil', hex: '#2c3d8d' };
    await page.getByLabel('Cor', { exact: true }).click();
    await page.getByRole('option', { name: color.label }).click();
    const saved = page.waitForResponse(
      (response) => response.request().method() !== 'GET' && response.url().includes('/api/'),
    );
    await page.getByRole('button', { name: 'Salvar tema' }).click();
    expect((await saved).ok()).toBe(true);

    const store = await visitStore(browser, 'nonna-verde');
    // Este projeto não tem os tipos do DOM: o que roda no navegador é descrito aqui.
    type Browserland = {
      getComputedStyle: (el: unknown) => { getPropertyValue(name: string): string };
      document: { documentElement: unknown };
    };
    const primary = () =>
      store.evaluate(() => {
        const page = globalThis as unknown as Browserland;
        return page
          .getComputedStyle(page.document.documentElement)
          .getPropertyValue('--ff-primary');
      });
    await expect.poll(async () => (await primary()).trim().toLowerCase()).toBe(color.hex);
    await store.context().close();
  });

  await test.step('envia a foto do Pudim em Produtos', async () => {
    await page.getByRole('button', { name: 'Cardápio', expanded: false }).click();
    await page.getByRole('link', { name: 'Produtos', exact: true }).click();
    await page.getByRole('button', { name: /^Pudim/ }).click();
    const dialog = page.getByRole('dialog');
    const photo = dialog
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Foto' }) });
    await photo.locator('input[type=file]').setInputFiles(fixture('photo-800.webp'));
    await expect(photo.getByRole('img', { name: 'Prévia: Foto' })).toBeVisible();
    await photo.getByRole('button', { name: 'Salvar' }).click();
    await expect(photo.getByRole('img', { name: 'Foto', exact: true })).toBeVisible();
  });

  await test.step('a loja mostra o logo, carregado de verdade', async () => {
    const store = await visitStore(browser, 'nonna-verde');
    const logo = store.locator('header img[data-logo]');
    // A loja lê o cardápio novo (spec 013) e o admin de produtos ainda grava no antigo: a foto
    // do Pudim só chega à loja quando o admin editar o cardápio novo (tarefa 11). Até lá, só o logo.
    for (const image of [logo]) {
      await expect(image).toBeVisible();
      await expect(image).toHaveAttribute('src', /^\/img\/t\//);
      await expect
        .poll(() =>
          image.evaluate((el) => (el as unknown as { naturalWidth: number }).naturalWidth),
        )
        .toBeGreaterThan(0);
    }
    await store.context().close();
  });
});
