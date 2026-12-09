// O roteiro do Início (spec 009, fase C): o estado de cada passo, sem Vue e sem api.
import type {
  Appearance,
  StaffPizzaCatalog,
  StaffProductCatalog,
  Unit,
  UnitOperation,
} from '@foodflow/contracts';

/** O que uma chamada devolveu: os dados, ou a falha (o passo vira "Não foi possível verificar"). */
export type Fetched<T> = { status: 'ok'; data: T } | { status: 'error' };

export type StepId = 'dados' | 'horarios' | 'entrega' | 'pagamento' | 'cardapio' | 'aparencia';
export type StepState = 'done' | 'pending' | 'unknown';
/** O que cada passo lê; a tela recarrega só as fontes do passo que falhou. */
export type StepSource = 'units' | 'operation' | 'pizzas' | 'products' | 'appearance';

export interface SetupInput {
  /** A unidade ativa; null: não há unidade (ou a lista ainda não veio). */
  unit: Fetched<Unit | null>;
  operation: Fetched<UnitOperation> | null;
  pizzas: Fetched<StaffPizzaCatalog>;
  products: Fetched<StaffProductCatalog>;
  appearance: Fetched<Appearance>;
}

export interface SetupStep {
  id: StepId;
  title: string;
  description: string;
  to: string;
  /** Texto do botão do passo pendente. */
  action: string;
  state: StepState;
  sources: StepSource[];
}

const STEPS: Omit<SetupStep, 'state'>[] = [
  {
    id: 'dados',
    title: 'Dados da loja',
    description: 'Telefone e endereço da unidade.',
    to: '/loja/dados',
    action: 'Preencher os dados',
    sources: ['units'],
  },
  {
    id: 'horarios',
    title: 'Horários',
    description: 'Os turnos em que a loja recebe pedidos.',
    to: '/loja/horarios',
    action: 'Definir os horários',
    sources: ['units', 'operation'],
  },
  {
    id: 'entrega',
    title: 'Entrega',
    description: 'Entrega, retirada, taxa e tempo de preparo.',
    to: '/loja/entrega',
    action: 'Configurar a entrega',
    sources: ['units', 'operation'],
  },
  {
    id: 'pagamento',
    title: 'Pagamento',
    description: 'As formas de pagamento que você aceita.',
    to: '/loja/pagamento',
    action: 'Escolher os pagamentos',
    sources: ['units', 'operation'],
  },
  {
    id: 'cardapio',
    title: 'Cardápio',
    description: 'Pelo menos um sabor de pizza ou um produto ativo.',
    to: '/cardapio/pizzas',
    action: 'Montar o cardápio',
    sources: ['pizzas', 'products'],
  },
  {
    id: 'aparencia',
    title: 'Aparência',
    description: 'Logo e capa da sua loja online.',
    to: '/loja/aparencia',
    action: 'Enviar logo e capa',
    sources: ['appearance'],
  },
];

const filled = (value: string | null) => value !== null && value.trim() !== '';

function stateOf(id: StepId, input: SetupInput): StepState {
  const onUnit = id === 'dados' || id === 'horarios' || id === 'entrega' || id === 'pagamento';
  if (onUnit && input.unit.status === 'error') return 'unknown';
  const unit = input.unit.status === 'ok' ? input.unit.data : null;

  if (id === 'dados') {
    return unit && filled(unit.phone) && filled(unit.addressLine) ? 'done' : 'pending';
  }
  if (id === 'aparencia') {
    if (input.appearance.status === 'error') return 'unknown';
    const { logoUrl, coverUrl } = input.appearance.data;
    return logoUrl && coverUrl ? 'done' : 'pending';
  }
  if (id === 'cardapio') {
    const pizza =
      input.pizzas.status === 'ok' ? input.pizzas.data.flavors.some((f) => f.active) : null;
    const product =
      input.products.status === 'ok' ? input.products.data.products.some((p) => p.active) : null;
    // Um lado com item basta; sem item, só dá para dizer "pendente" se os dois responderam.
    if (pizza || product) return 'done';
    return pizza === null || product === null ? 'unknown' : 'pending';
  }

  // Horários, entrega e pagamento vivem na operação da unidade.
  if (!unit) return 'pending';
  if (!input.operation || input.operation.status === 'error') return 'unknown';
  const { shifts, settings } = input.operation.data;
  if (id === 'horarios') return shifts.length > 0 ? 'done' : 'pending';
  if (id === 'entrega') {
    return settings.deliveryMode !== 'off' || settings.pickupEnabled ? 'done' : 'pending';
  }
  const { payments, pix } = settings;
  const any =
    payments.cash || payments.pix || payments.credit || payments.debit || payments.mealVoucher;
  return any && (!payments.pix || pix !== null) ? 'done' : 'pending';
}

export function setupSteps(input: SetupInput): SetupStep[] {
  return STEPS.map((step) => ({ ...step, state: stateOf(step.id, input) }));
}

export function doneCount(steps: readonly SetupStep[]): number {
  return steps.filter((step) => step.state === 'done').length;
}

/** O primeiro passo pendente, o que fica em destaque. "Não verificado" não conta como pendente. */
export function currentStep(steps: readonly SetupStep[]): SetupStep | null {
  return steps.find((step) => step.state === 'pending') ?? null;
}

/**
 * Nenhum passo pendente: o Início mostra a operação. Um passo que só falhou ao verificar
 * não tira da operação uma loja que já funciona; o aviso de falha aparece no roteiro.
 */
export function setupComplete(steps: readonly SetupStep[]): boolean {
  return (
    steps.some((step) => step.state === 'done') && !steps.some((step) => step.state === 'pending')
  );
}
