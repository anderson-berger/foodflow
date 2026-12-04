# `admin/alarme-pedidos` — Alarme, notificação e turno do painel

> Spec [006](../006-pedido.md): seção 11.1 ("Iniciar turno", alarme, falhas), 14.3 (M2) · Depende de: `admin/acoes-pedido` · Modelo: Sonnet · Revisão Opus: não
> Branch: `feat/admin-alarme-pedidos` · Commit: `feat(admin): alarme e turno do painel de pedidos (admin/alarme-pedidos)`
> Escrita contra a `feat/admin-acoes-pedido` em `ca246da`, que vai para a `main` no mesmo PR deste arquivo.
> **Terceira de três** (ajuste 8 do [README](README.md)). É o risco da fatia: o navegador pode não tocar (riscos do README).

## Objetivo

Ao abrir o painel, o atendente clica em "Iniciar turno". Isso libera o som, pede a permissão de notificação e mantém a tela acesa. Enquanto houver pedido em Novos (`pending`), o alarme toca em loop. Cada pedido novo gera uma notificação do navegador com o número. A perda de conexão toca um som diferente, e a sessão expirada para o alarme e avisa no login.

## Arquivos

```
apps/admin/src/modules/orders/order-alarm.ts                  novo: regras puras
apps/admin/src/modules/orders/browser-alarm.ts                novo: som, notificação e Wake Lock do navegador
apps/admin/src/modules/orders/useOrderAlarm.ts                novo: o turno e o alarme
apps/admin/src/modules/orders/pages/OrdersPage.vue            "Iniciar turno" e o aviso sem som
apps/admin/src/boot/session-errors.ts                         401 vai para /login?aviso=sessao-expirada
apps/admin/src/errors.ts                                      SESSION_EXPIRED_MESSAGE
apps/admin/src/pages/LoginPage.vue                            mostra o aviso
apps/admin/src/__tests__/order-alarm.test.ts                  novo
apps/admin/src/__tests__/session-errors.test.ts               a URL do 401 (ver "Testes que mudam")
```

Sem arquivo de áudio: o som é sintetizado pela Web Audio API (`OscillatorNode`), então não há asset para licenciar nem para carregar.

## Regras puras (`order-alarm.ts`)

```ts
/** M2: toca enquanto houver algum pedido pending. */
export function shouldRing(orders: StaffOrder[]): boolean;

/** Os pending que não estavam em `known`, para notificar. Ordem: number crescente. */
export function newPending(orders: StaffOrder[], known: ReadonlySet<string>): StaffOrder[];

/** Texto da notificação: "Pedido #12", corpo "Maria · Retirada · R$ 54,00". */
export function notificationText(order: StaffOrder): { title: string; body: string };
```

O corpo usa o `cardView` do `order-board.ts` (primeiro nome e lugar) e o `formatCents`. Nada de relógio do aparelho: o `cardView` exige o `now`, e a chamada passa o `order.createdAt`, porque os minutos não entram na notificação (ajuste da condutora, 04/12/2026).

## Navegador (`browser-alarm.ts`)

Três adaptadores, cada um atrás de uma interface, para o composable ser testado em Node com objetos falsos:

```ts
export interface AlarmSound { unlock(): Promise<void>; startLoop(): void; stopLoop(): void; offlineBeep(): void; }
export interface Notifier { request(): Promise<boolean>; notify(title: string, body: string): void; }
export interface ScreenLock { request(): Promise<boolean>; release(): void; }

export function createAlarmSound(): AlarmSound;  // AudioContext; unlock() chama resume()
export function createNotifier(): Notifier;      // Notification; sem suporte ou negada: request() devolve false e notify não faz nada
export function createScreenLock(): ScreenLock;  // navigator.wakeLock; sem suporte: request() devolve false
```

- **Loop do alarme:** dois bipes (880 Hz e 660 Hz, 0,2 s cada) a cada 1,5 s, até `stopLoop`. `startLoop` com o loop já ligado não faz nada.
- **Sem conexão:** um bipe grave e longo (220 Hz, 0,8 s), uma vez por chamada.
- **Wake Lock:** o navegador solta o bloqueio quando a aba fica oculta. O `createScreenLock` pede de novo no `visibilitychange` quando a aba volta a ficar visível, se o turno estiver ativo e houver suporte.
- Nada aqui é testado em Node: entra no roteiro manual. Qualquer erro do navegador é engolido com `try`, e o painel segue sem som.

## Turno e alarme (`useOrderAlarm.ts`)

```ts
export interface AlarmDeps { sound: AlarmSound; notifier: Notifier; screenLock: ScreenLock; }

export function useOrderAlarm(
  board: { orders: Ref<StaffOrder[]>; offline: Ref<boolean>; loaded: Ref<boolean> },
  deps?: AlarmDeps,                  // padrão: os três create*() do browser-alarm
): {
  shiftStarted: Ref<boolean>;
  notificationsAllowed: Ref<boolean>;
  screenLocked: Ref<boolean>;
  startShift(): Promise<void>;
  stop(): void;
};
```

1. **`startShift`:** `sound.unlock()`, `notifier.request()` e `screenLock.request()`, cada um com `try` próprio (um que falhar não impede os outros). Depois, `shiftStarted = true`, e o alarme passa a seguir a regra 2 imediatamente.
2. **Alarme:** só com `shiftStarted`. Um `watch` nos `orders`: `shouldRing` verdadeiro liga o `startLoop`; falso, `stopLoop`.
3. **Notificação:** um `Set` de ids já vistos. Na primeira carga da unidade (`loaded` passa a `true`), os pending que já estão lá entram no `Set` sem notificar: o loop basta. Depois, cada `newPending` gera um `notify` e entra no `Set`. Só com `shiftStarted` e `notificationsAllowed`.
4. **Sem conexão:** quando `offline` passa de `false` para `true` com o turno ativo, um `offlineBeep`. Não repete enquanto continuar `offline`.
5. **`stop`:** `stopLoop` e `screenLock.release()`. A página chama no `onUnmounted`, junto com o `stop` do painel. Assim, o `401` (que leva ao login e desmonta a página) também para o alarme.
6. **Troca de unidade:** o `Set` zera, e a próxima primeira carga volta à regra 3.

No `useOrderBoard`, um `loaded: Ref<boolean>` novo: `false` no início e no `selectUnit`, `true` depois da primeira resposta boa da unidade.

## Página

- **"Iniciar turno":** ao abrir `/pedidos`, um `q-dialog` `persistent` e `maximized` com o botão grande "Iniciar turno" e a frase "Libera o som do alarme e mantém a tela acesa.". Um link "Continuar sem som" fecha o diálogo sem iniciar.
- **Sem turno:** um `q-banner` amarelo acima das colunas, "Sem som: os pedidos novos não vão tocar.", com o botão "Iniciar turno".
- **Com turno, sem notificação** (`notificationsAllowed` falso): um `q-banner` discreto "As notificações estão bloqueadas neste navegador.". Sem botão: a permissão negada só volta pelas configurações do navegador.
- O turno vale enquanto a página estiver aberta. Sair e voltar a `/pedidos` mostra o "Iniciar turno" de novo (o navegador exige um clique novo para o som).

## Sessão expirada

- `createSessionErrorHandler`: no `401`, `router.push({ path: '/login', query: { aviso: 'sessao-expirada' } })` no lugar de `'/login'`. O resto não muda.
- `errors.ts`: `SESSION_EXPIRED_MESSAGE = 'Sessão expirada. Entre de novo.'`.
- `LoginPage.vue`: o `aviso` `sessao-expirada` mostra essa mensagem, no mesmo lugar do `sem-empresa`.

## Critérios

| # | Caso | Esperado |
|---|---|---|
| M2 | `shouldRing` com um `pending` · sem nenhum (só `accepted` e encerrados) | `true` · `false` |
| L1 | `newPending` com dois pending, um já em `known` | Só o outro |
| L2 | `notificationText` de "Maria Souza", retirada, R$ 54,00, `#12` | "Pedido #12" · "Maria · Retirada · R$ 54,00" (conferir o espaço do `formatCents`) |
| L3 | `startShift` com o `screenLock.request` falhando | `unlock` e `request` da notificação chamados; `shiftStarted` true |
| L4 | Sem `startShift`, um pending chega | Nenhum `startLoop` |
| L5 | Turno ativo: um pending chega · ele é aceito (sai de pending) | `startLoop` · `stopLoop` |
| L6 | Turno ativo: a primeira carga traz dois pending; depois chega um terceiro | Nenhum `notify` na carga; um `notify` com o `#` do terceiro |
| L7 | `notificationsAllowed` falso e um pending novo | Nenhum `notify`; o loop toca |
| L8 | `offline` false → true → true → false → true | Dois `offlineBeep` |
| L9 | `stop` com o loop ligado | `stopLoop` e `release` |
| L10 | `401` no `createSessionErrorHandler` | `push` com `{ path: '/login', query: { aviso: 'sessao-expirada' } }` |

Nos testes do composable, `orders`, `offline` e `loaded` são `ref`s criados no teste, e os três adaptadores são objetos com `vi.fn()`. Use `await nextTick()` depois de mudar um `ref`, para o `watch` rodar.

**Validação manual** (é o risco da fatia, faça com calma):

1. `npm run dev`, entrar como dono do forno-alto e abrir `/pedidos`. Clicar em "Iniciar turno" e aceitar a notificação.
2. Fazer um pedido na loja: em até 4 s, o alarme toca em loop e sai a notificação "Pedido #N". Aceitar no detalhe: o alarme para.
3. Com a aba do painel em segundo plano (outra aba na frente), fazer outro pedido: a notificação aparece e o som toca.
4. Parar a API: depois de uns 12 s, "Sem conexão" e o bipe grave. Subir de novo.
5. Apagar o cookie de sessão nas DevTools e esperar a próxima consulta: o alarme para e o login mostra "Sessão expirada. Entre de novo.".
6. Recarregar e clicar em "Continuar sem som": aparece o aviso amarelo, e um pedido novo não toca.
7. No celular (Chrome Android, se houver um à mão; senão, o DevTools): o "Iniciar turno" e o som. A tela não apaga durante 2 minutos parada.

### Testes que mudam

| Arquivo | Mudança |
|---|---|
| `apps/admin/src/__tests__/session-errors.test.ts` | A asserção do `push` no `401` passa a ser `{ path: '/login', query: { aviso: 'sessao-expirada' } }` (L10). Nenhuma outra |
| `apps/admin/src/__tests__/order-board-polling.test.ts` | Pode ganhar asserções do `loaded`; as que existem não mudam |

Nenhum e2e muda: nenhum depende da URL exata do login depois de um `401`. Se outro teste precisar mudar de asserção, pare e relate.

## Fora do escopo

- Escolher o som ou o volume no admin. Tocar arquivo de áudio.
- Notificação push com o navegador fechado (service worker): a v1 exige a aba aberta.
- "cancela em N min" no cartão: `pedidos/cancelamento-automatico`. "Imprimir": `pedidos/comanda`.
- Mudar a API ou o `api-client`.

## Ao terminar

Relatório da etapa 5: M2 e L1 a L10, um a um, e o roteiro manual (que fica para o usuário). Commit local, sem push.
