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
    await expect(page.getByRole('heading', { name: 'Unidades' })).toBeVisible();
  });

  await test.step('envia o logo em PNG na Aparência', async () => {
    await page.getByRole('link', { name: 'Aparência' }).click();
    await expect(page.getByRole('heading', { name: 'Aparência' })).toBeVisible();
    const logo = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Logo' }) });
    await logo.locator('input[type=file]').setInputFiles(fixture('logo-512.png'));
    await expect(logo.getByRole('img', { name: 'Prévia: Logo' })).toBeVisible();
    await logo.getByRole('button', { name: 'Salvar' }).click();
    await expect(logo.getByRole('img', { name: 'Logo', exact: true })).toBeVisible();
  });

  await test.step('envia a foto do Pudim em Produtos', async () => {
    await page.getByRole('link', { name: 'Produtos' }).click();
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

  await test.step('a loja mostra o logo e a foto, carregados de verdade', async () => {
    const store = await visitStore(browser, 'nonna-verde');
    const logo = store.locator('header img.header__logo');
    const photo = store.getByRole('button', { name: /^Pudim/ }).locator('img');
    for (const image of [logo, photo]) {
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
