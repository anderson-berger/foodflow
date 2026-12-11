-- migrate:up

-- Tira a cor do produto (decisão 182, que substitui a 63). A cor só servia ao desenho em
-- fatias da loja, que saiu: a montagem mostra a foto de cada parte.
-- É seguro: stage e prod ainda não têm cardápio em uso (decisão 177).
-- Regras do squawk desligadas só neste arquivo:
-- Só apaga uma coluna que nenhum código lê mais: não há tráfego para travar.
-- squawk-ignore-file require-lock-timeout, require-statement-timeout
-- O drop é o objetivo da migration.
-- squawk-ignore-file ban-drop-column
alter table menu_products drop column color;

-- migrate:down

-- A coluna volta vazia: as cores apagadas não voltam.
alter table menu_products
  add column color text check (color ~ '^#[0-9a-f]{6}$');
