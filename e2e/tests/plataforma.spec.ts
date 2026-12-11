// E8 (spec 010, P15): o operador cadastra o restaurante, o dono entra, o suporte implanta
// e a suspensão tira a loja do ar. Três pessoas, três contextos: o navegador não separa
// cookie por porta, então a plataforma usa 127.0.0.1 e o admin usa localhost.
import { expect, test } from '@playwright/test';

const PASSWORD = 'foodflow-dev-123';
const OWNER_PASSWORD = 'senha-da-dona-1';
const PLATFORM = 'http://127.0.0.1:9100';
const ADMIN = 'http://localhost:9000';
const STORE = 'http://cantina-aceite.loja.localhost:9002/';

test('E8: operador cria o restaurante, o dono entra, o suporte implanta e a suspensão tira a loja do ar (P15)', async ({
  browser,
}) => {
  const operatorContext = await browser.newContext();
  const ownerContext = await browser.newContext();
  const supportContext = await browser.newContext();
  const platform = await operatorContext.newPage();
  const owner = await ownerContext.newPage();
  const support = await supportContext.newPage();
  let inviteUrl = '';

  await test.step('1. Plataforma: o operador cadastra a Cantina Aceite', async () => {
    await platform.goto(`${PLATFORM}/`);
    await platform.getByLabel('E-mail').fill('operador@foodflow.test');
    await platform.getByLabel('Senha').fill(PASSWORD);
    await platform.getByRole('button', { name: 'Entrar' }).click();
    await expect(platform.getByRole('heading', { name: 'Restaurantes' })).toBeVisible();

    await platform.getByRole('link', { name: 'Novo restaurante' }).click();
    await platform.getByLabel('Nome do restaurante').fill('Cantina Aceite');
    await platform.getByLabel('Endereço (slug)').fill('cantina-aceite');
    await platform.getByLabel('Nome do dono').fill('Dona Aceite');
    await platform.getByLabel('E-mail do dono').fill('dona@cantina-aceite.test');
    await platform.getByRole('button', { name: 'Cadastrar' }).click();

    await expect(platform.getByRole('heading', { name: 'Restaurante cadastrado' })).toBeVisible();
    // O link vale 72 h e dá acesso à conta: fica só numa variável, nunca no log.
    inviteUrl = await platform.getByLabel('Link', { exact: true }).inputValue();
    expect(inviteUrl).toContain('/definir-senha');
  });

  await test.step('2. Lista: a Cantina Aceite com "Acesso pendente"', async () => {
    await platform.getByRole('link', { name: 'Voltar à lista' }).click();
    const row = platform.getByRole('row').filter({ hasText: 'Cantina Aceite' });
    await expect(row).toBeVisible();
    await expect(row).toContainText('Acesso pendente');
    // O "Abrir loja" leva à loja local, na porta dela.
    await expect(row.getByRole('link', { name: 'Abrir loja' })).toHaveAttribute(
      'href',
      STORE.replace(/\/$/, ''),
    );
  });

  await test.step('3. Senha: a dona abre o link e define a senha', async () => {
    await owner.goto(inviteUrl);
    await expect(owner.getByText('Olá, Dona Aceite')).toBeVisible();
    await owner.getByLabel('Senha nova').fill(OWNER_PASSWORD);
    await owner.getByLabel('Repita a senha').fill(OWNER_PASSWORD);
    await owner.getByRole('button', { name: 'Definir senha' }).click();
    await expect(owner.getByText('Senha definida.')).toBeVisible();
  });

  await test.step('4. Dono: entra no admin da Cantina Aceite', async () => {
    await owner.getByLabel('E-mail').fill('dona@cantina-aceite.test');
    await owner.getByLabel('Senha').fill(OWNER_PASSWORD);
    await owner.getByRole('button', { name: 'Entrar' }).click();
    await expect(owner.getByRole('heading', { name: 'Início' })).toBeVisible();
  });

  await test.step('5. Suporte: o operador entra como suporte e o selo aparece', async () => {
    await platform.getByRole('link', { name: 'Cantina Aceite' }).click();
    await expect(platform.getByRole('heading', { name: 'Cantina Aceite' })).toBeVisible();
    await platform.getByRole('button', { name: 'Entrar como suporte' }).click();
    await expect(platform.getByRole('link', { name: 'Abrir o admin' })).toBeVisible();

    await platform.getByRole('link', { name: 'Restaurantes' }).click();
    const row = platform.getByRole('row').filter({ hasText: 'Cantina Aceite' });
    await expect(row).toContainText('Suporte ativo');
  });

  await test.step('6. Implantação: o operador entra no admin e cria a unidade Centro', async () => {
    await support.goto(`${ADMIN}/`);
    await support.getByLabel('E-mail').fill('operador@foodflow.test');
    await support.getByLabel('Senha').fill(PASSWORD);
    await support.getByRole('button', { name: 'Entrar' }).click();
    // O operador só tem o vínculo de suporte: o admin já entra na Cantina Aceite.
    await expect(support.getByText('Modo suporte')).toBeVisible();

    await support.getByText('Loja', { exact: true }).click();
    await support.getByRole('link', { name: 'Unidades' }).click();
    await expect(support.getByRole('heading', { name: 'Unidades' })).toBeVisible();
    await support.getByRole('link', { name: 'Nova unidade' }).click();
    await support.getByLabel('Nome').fill('Centro');
    await support.getByRole('button', { name: 'Salvar' }).click();
    await expect(support.getByRole('heading', { name: 'Unidades' })).toBeVisible();
    await expect(support.getByText('Centro', { exact: true })).toBeVisible();
  });

  await test.step('7. Sair: o admin volta ao login e o selo some na plataforma', async () => {
    await support.getByRole('button', { name: 'Sair do suporte' }).click();
    await expect(support.getByText('Você saiu do modo suporte.')).toBeVisible();

    // A plataforma continua na lista do passo 5.
    await platform.reload();
    const row = platform.getByRole('row').filter({ hasText: 'Cantina Aceite' });
    await expect(row).toBeVisible();
    await expect(row).not.toContainText('Suporte ativo');
  });

  await test.step('8. Suspender: a auditoria mostra as quatro ações, da mais nova à mais antiga', async () => {
    // Antes, a loja responde: sem isso, o passo 9 passaria mesmo sem a loja ter existido.
    const store = await (await browser.newContext()).newPage();
    await store.goto(STORE);
    await expect(store.getByRole('heading', { name: 'Cantina Aceite', level: 1 })).toBeVisible();
    await store.context().close();

    await platform.getByRole('link', { name: 'Cantina Aceite' }).click();
    await platform.getByRole('button', { name: 'Suspender' }).click();
    await platform.getByRole('dialog').getByRole('button', { name: 'Suspender' }).click();
    await expect(platform.getByText('Suspenso', { exact: true })).toBeVisible();

    const audit = platform.locator('[data-test="audit"]').getByRole('listitem');
    await expect(audit).toHaveCount(4);
    await expect(audit.nth(0)).toContainText('Suspendeu o restaurante');
    await expect(audit.nth(1)).toContainText('Saiu do suporte');
    await expect(audit.nth(2)).toContainText('Entrou como suporte');
    await expect(audit.nth(3)).toContainText('Cadastrou o restaurante');
  });

  await test.step('9. Loja: some, igual a um endereço que nunca existiu', async () => {
    const context = await browser.newContext();
    const store = await context.newPage();
    await store.goto(STORE);
    await expect(store.getByRole('heading', { name: 'Loja não encontrada' })).toBeVisible();
    const never = await context.newPage();
    await never.goto('http://nunca-existiu.loja.localhost:9002/');
    await expect(never.getByRole('heading', { name: 'Loja não encontrada' })).toBeVisible();
    await context.close();
  });

  await test.step('10. Conta suspensa: o dono não entra', async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`${ADMIN}/`);
    await page.getByLabel('E-mail').fill('dona@cantina-aceite.test');
    await page.getByLabel('Senha').fill(OWNER_PASSWORD);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Esta conta está suspensa. Fale com o suporte.')).toBeVisible();
    await context.close();
  });

  await operatorContext.close();
  await ownerContext.close();
  await supportContext.close();
});
