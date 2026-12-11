// Spec 013 (C5 e C11): esgotar no admin, na Disponibilidade hoje, aparece na loja; reativar devolve.
import { expect, test, type Browser, type Page } from '@playwright/test';

const PASSWORD = 'foodflow-dev-123';
const STORE = 'http://forno-alto.loja.localhost:9002/';

const toggle = (page: Page) =>
  page
    .getByRole('switch', { name: 'Coca-Cola 2 L: esgotado' })
    .or(page.getByRole('checkbox', { name: 'Coca-Cola 2 L: esgotado' }));

/** Um visitante novo a cada chamada: o cardápio público fica 10 s no cache do navegador. */
async function storeState(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    return await openStoreDialogs(await context.newPage());
  } finally {
    await context.close();
  }
}

async function openStoreDialogs(page: Page) {
  await page.goto(STORE);
  await page
    .getByRole('region', { name: 'Refrigerantes' })
    .getByRole('button', { name: /^Coca-Cola/ })
    .click();
  const coca = page.getByRole('dialog', { name: 'Coca-Cola' });
  const cocaRadio = coca.getByRole('radio', { name: /^2 L/ });
  await expect(cocaRadio).toBeVisible();
  const cocaDisabled = await cocaRadio.isDisabled();
  await page.keyboard.press('Escape');
  await expect(coca).toBeHidden();

  await page
    .getByRole('region', { name: 'Combos' })
    .getByRole('button', { name: /^Combo Calabresa/ })
    .click();
  const combo = page.getByRole('dialog', { name: 'Combo Calabresa' });
  const comboRadio = combo.getByRole('radio', { name: /^Coca-Cola 2 L/ });
  await expect(comboRadio).toBeVisible();
  return { cocaDisabled, comboDisabled: await comboRadio.isDisabled() };
}

test('C5 e C11: esgotar a Coca-Cola 2 L no admin esgota a variação e a opção do combo na loja', async ({
  page,
  browser,
}) => {
  await page.goto('/');
  await page.getByLabel('E-mail').fill('dono@forno-alto.test');
  await page.getByLabel('Senha').fill(PASSWORD);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  await page.goto('/cardapio/disponibilidade');
  await expect(page.getByRole('heading', { name: 'Disponibilidade hoje' })).toBeVisible();

  try {
    await toggle(page).click();
    await expect(page.getByText(/Esgotado · /)).toHaveCount(1);
    expect(await storeState(browser)).toEqual({ cocaDisabled: true, comboDisabled: true });
  } finally {
    // O banco do e2e é compartilhado entre os specs: deixa a Coca-Cola como estava.
    if (await page.getByText(/Esgotado · /).count()) await toggle(page).click();
  }
  await expect(page.getByText(/Esgotado · /)).toHaveCount(0);
  expect(await storeState(browser)).toEqual({ cocaDisabled: false, comboDisabled: false });
});
