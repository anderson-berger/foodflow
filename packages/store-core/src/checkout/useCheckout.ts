// O checkout sem visual (spec 006, 10.2): junta a loja, o carrinho, o formulário e a
// tentativa, e faz o pedido. A página só desenha.
import { ApiError, createApiClient } from '@foodflow/api-client';
import {
  CouponCode,
  couponDiscount,
  ERRORS,
  type ErrorCode,
  type PublicCoupon,
} from '@foodflow/contracts';
import { computed, reactive, readonly, shallowRef, watch } from 'vue';
import { useCartStore } from '../cart/cart.js';
import { formatCents } from '../format.js';
import { primaryUnit } from '../operation/status-text.js';
import { useStorefrontStore } from '../storefront/storefront.js';
import {
  applyAreaResult,
  applyCep,
  storeCityState,
  suggestNeighborhood,
  type AreaStatus,
  type NeighborhoodSuggestion,
} from './address-lookup.js';
import { useAttemptStore } from './attempt.js';
import { forgetCustomer, loadCustomer, saveCustomer } from './customer-storage.js';
import {
  completePostalCode,
  emptyForm,
  maskPostalCode,
  MAX_ITEMS,
  toPlaceOrderInput,
  validateForm,
  type CheckoutForm,
  type FormErrors,
} from './form.js';
import { couponMessage, minOrderMessage } from './coupon.js';
import { addOrder } from './orders-storage.js';
import {
  feeCents,
  fulfillmentOptions,
  minutesOf,
  paymentOptions,
  shortfallCents,
  totalCents,
  type StoreUnit,
} from './options.js';

const RELOAD_STORE_CODES: readonly string[] = [
  'store_closed',
  'below_min_order',
  'neighborhood_not_found',
  'fulfillment_unavailable',
  'payment_method_unavailable',
  'unit_not_found',
];
const TOO_MANY = 'Muitos pedidos seguidos. Tente em alguns minutos.';
const NETWORK = 'Não foi possível enviar. Tente de novo.';
const CHANGED = 'Os valores mudaram. Confira o total.';
const COUPON_TOO_MANY = 'Muitas tentativas. Tente em alguns minutos.';
const COUPON_FAILED = 'O cupom não pôde ser usado. Confira o total.';

/** Os dígitos do telefone, se ele está completo (10 ou 11); senão null. */
const completePhone = (phone: string): string | null => {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 10 || digits.length === 11 ? digits : null;
};

const messageOf = (code: string) => (code in ERRORS ? ERRORS[code as ErrorCode].message : NETWORK);

/** O índice do item num erro de `details` com path `items.<i>`. */
function itemIndexOf(error: ApiError): number | null {
  for (const detail of error.details ?? []) {
    const match = /^items\.(\d+)/.exec(detail.path);
    if (match) return Number(match[1]);
  }
  return null;
}

export function useCheckout() {
  const api = createApiClient();
  const storefront = useStorefrontStore();
  const cart = useCartStore();
  const attempt = useAttemptStore();
  const host = () => location.hostname;

  const saved = loadCustomer();
  const form = reactive<CheckoutForm>(emptyForm());
  if (saved) {
    form.name = saved.name;
    form.phone = saved.phone;
    if (saved.address) {
      const a = saved.address;
      form.neighborhoodId = a.neighborhoodId;
      Object.assign(form, {
        postalCode: a.postalCode,
        street: a.street,
        number: a.number,
        complement: a.complement,
        district: a.district,
        city: a.city,
        state: a.state,
      });
    }
  }
  /** "Não sei o CEP": os campos ficam à mostra sem o CEP. */
  const cepManual = shallowRef(saved?.address != null && saved.address.postalCode === '');
  const cepStatus = shallowRef<'idle' | 'searching' | 'not_found' | 'unavailable'>('idle');
  const suggestion = shallowRef<NeighborhoodSuggestion | null>(null);
  // A área achada pelo ponto do endereço (spec 030) e a que o sistema marcou sozinho.
  const areaStatus = shallowRef<AreaStatus>('idle');
  const autoId = shallowRef<string | null>(null);
  let locatedKey = '';
  let locateSeq = 0;
  let searchSeq = 0;
  const hasSavedCustomer = shallowRef(saved !== null);

  // Unidade (decisão 110): a principal; com mais de uma aberta, o cliente escolhe.
  const selectedUnitId = shallowRef<string | null>(null);
  const openUnits = computed(() => storefront.store?.units.filter((u) => u.status.open) ?? []);
  const unit = computed<StoreUnit | null>(() => {
    const store = storefront.store;
    if (!store) return null;
    return openUnits.value.find((u) => u.id === selectedUnitId.value) ?? primaryUnit(store);
  });
  const hasUnitChoice = computed(() => openUnits.value.length > 1);

  const fulfillments = computed(() => (unit.value ? fulfillmentOptions(unit.value) : []));
  const payments = computed(() => (unit.value ? paymentOptions(unit.value) : []));

  // Tira do formulário o que a unidade não oferece (troca de unidade ou loja recarregada).
  watch(
    unit,
    (current, previous) => {
      if (!current) return;
      // Cidade e UF da loja, enquanto o cliente não digitou as dele.
      const home = storeCityState(current);
      if (home && form.city === '' && form.state === '') Object.assign(form, home);
      const known =
        current.delivery.mode === 'neighborhoods' &&
        current.delivery.neighborhoods.some((n) => n.id === form.neighborhoodId);
      if (!known || (previous && previous.id !== current.id)) form.neighborhoodId = null;
      const options = fulfillmentOptions(current);
      if (form.fulfillment === null || !options.includes(form.fulfillment)) {
        form.fulfillment = options.length === 1 ? (options[0] ?? null) : null;
      }
      const methods = paymentOptions(current).map((p) => p.value);
      if (form.paymentMethod === null || !methods.includes(form.paymentMethod)) {
        form.paymentMethod = methods.length === 1 ? (methods[0] ?? null) : null;
      }
    },
    { immediate: true },
  );

  const subtotalCents = computed(() => cart.totalCents);
  const fee = computed(() =>
    unit.value ? feeCents(unit.value, form.fulfillment, form.neighborhoodId) : null,
  );

  // Cupom (spec 008, seção 9). A conta é a do contrato: abaixo do mínimo o desconto é 0 e o
  // cupom continua aplicado; se o carrinho crescer, ela volta sozinha (decisão 139).
  const couponInput = shallowRef('');
  const coupon = shallowRef<PublicCoupon | null>(null);
  const couponProblem = shallowRef<string | null>(null);
  const couponStatus = shallowRef<'idle' | 'checking'>('idle');
  /** O telefone completo da última conferência; null se foi sem telefone. */
  const checkedPhone = shallowRef<string | null>(null);
  const couponResult = computed(() =>
    coupon.value ? couponDiscount(coupon.value.rule, subtotalCents.value) : null,
  );
  const discountCents = computed(() =>
    couponResult.value?.ok ? couponResult.value.discountCents : 0,
  );
  const couponError = computed<string | null>(() => {
    if (couponProblem.value) return couponProblem.value;
    if (coupon.value && couponResult.value && !couponResult.value.ok) {
      return minOrderMessage(coupon.value.rule.minOrderCents);
    }
    return null;
  });
  const total = computed(() => totalCents(subtotalCents.value, fee.value, discountCents.value));
  const minutes = computed(() => (unit.value ? minutesOf(unit.value, form.fulfillment) : null));

  const status = shallowRef<'idle' | 'sending'>('idle');
  const errors = shallowRef<FormErrors>({});
  /** Erro de envio, no alto do formulário. */
  const message = shallowRef<string | null>(null);
  /** Aviso de valores que mudaram; o botão passa a "Confirmar pedido". */
  const notice = shallowRef<string | null>(null);
  /** A mensagem de cada item com problema, pelo id do item. */
  const itemErrors = shallowRef<Record<string, string>>({});
  /** Verdadeiro desde o pedido gravado: o carrinho vazio do sucesso não manda voltar para a loja. */
  const placed = shallowRef(false);

  const disabledReason = computed<string | null>(() => {
    const current = unit.value;
    if (!current) return 'Nenhuma unidade disponível no momento';
    if (!current.status.open) return 'A loja está fechada agora';
    if (shortfallCents(current, subtotalCents.value) > 0) {
      return `Pedido mínimo ${formatCents(current.minOrderCents)}`;
    }
    if (cart.count > MAX_ITEMS) return `O pedido leva no máximo ${MAX_ITEMS} itens. Remova alguns.`;
    return null;
  });
  const canSubmit = computed(() => disabledReason.value === null && status.value === 'idle');

  function dropCoupon(problem: string | null) {
    coupon.value = null;
    cart.clearCoupon();
    couponProblem.value = problem;
  }

  /** Confere o cupom na prévia. Recusa tira o cupom; falha de rede ou limite deixa como está. */
  async function applyCoupon(code: string = couponInput.value) {
    const parsed = CouponCode.safeParse(code);
    if (!parsed.success) {
      couponProblem.value = ERRORS.coupon_not_found.message;
      return;
    }
    const phone = completePhone(form.phone);
    couponStatus.value = 'checking';
    try {
      const result = await api.checkCoupon(host(), {
        code: parsed.data,
        ...(phone ? { phone } : {}),
      });
      coupon.value = result;
      checkedPhone.value = phone;
      cart.setCoupon(result.code);
      couponInput.value = '';
      couponProblem.value = null;
    } catch (error) {
      const refusal = error instanceof ApiError ? couponMessage(error) : null;
      if (refusal !== null) dropCoupon(refusal);
      else if (error instanceof ApiError && error.status === 429)
        couponProblem.value = COUPON_TOO_MANY;
      else couponProblem.value = NETWORK;
    } finally {
      couponStatus.value = 'idle';
    }
  }

  function removeCoupon() {
    dropCoupon(null);
  }

  // O telefone completo e diferente do conferido: confere o cupom de novo (seção 9).
  watch(
    () => completePhone(form.phone),
    (phone) => {
      if (coupon.value && phone !== null && phone !== checkedPhone.value) {
        void applyCoupon(coupon.value.code);
      }
    },
  );

  /** Ao abrir a página: carrega a loja, relê o estado dela (pendência 3.2 da 002) e aplica o cupom salvo. */
  async function open() {
    await storefront.load();
    if (storefront.status === 'ready') await storefront.reloadStore();
    if (cart.couponCode && !coupon.value) await applyCoupon(cart.couponCode);
  }

  function selectUnit(id: string) {
    selectedUnitId.value = id;
  }

  function forgetMe() {
    forgetCustomer();
    hasSavedCustomer.value = false;
    form.name = '';
    form.phone = '';
    form.neighborhoodId = null;
    Object.assign(form, {
      postalCode: '',
      street: '',
      number: '',
      complement: '',
      district: '',
      city: '',
      state: '',
    });
    cepManual.value = false;
    cepStatus.value = 'idle';
    suggestion.value = null;
    searchSeq++;
    areaStatus.value = 'idle';
    autoId.value = null;
    locatedKey = '';
    locateSeq++;
    const home = unit.value ? storeCityState(unit.value) : null;
    if (home) Object.assign(form, home);
  }

  /** A área sugerida pelo CEP, e o aviso que a tela mostra: marcada ("suggested") ou sem par ("unmatched"). */
  const areaHint = computed<
    | { kind: 'by_address' }
    | { kind: 'outside' }
    | { kind: 'suggested' }
    | { kind: 'unmatched'; district: string }
    | null
  >(() => {
    // O ponto do endereço vale mais que o nome do bairro do CEP.
    if (areaStatus.value === 'outside') return { kind: 'outside' };
    if (areaStatus.value === 'by_address' && form.neighborhoodId === autoId.value) {
      return { kind: 'by_address' };
    }
    const current = suggestion.value;
    if (!current) return null;
    if ('id' in current) return form.neighborhoodId === current.id ? { kind: 'suggested' } : null;
    return form.neighborhoodId === null ? { kind: 'unmatched', district: current.unmatched } : null;
  });

  /** Compara o bairro do CEP com a lista da loja; não troca a área que o cliente já escolheu. */
  function suggestArea(district: string | null) {
    suggestion.value = null;
    const current = unit.value;
    if (!current || current.delivery.mode !== 'neighborhoods' || form.neighborhoodId) return;
    const found = suggestNeighborhood(district, current.delivery.neighborhoods);
    suggestion.value = found;
    if (found && 'id' in found) {
      form.neighborhoodId = found.id;
      autoId.value = found.id;
    }
  }

  /**
   * Pergunta ao servidor em que bairro cai o endereço. Só na entrega por bairro, com rua, número,
   * cidade e UF, e uma vez por endereço. Qualquer falha vale como "desconhecido": o checkout segue.
   */
  async function locateArea(): Promise<void> {
    const current = unit.value;
    if (!current || form.fulfillment !== 'delivery' || current.delivery.mode !== 'neighborhoods') {
      return;
    }
    const parts = [form.street, form.number, form.city, form.state].map((v) => v.trim());
    if (parts.some((v) => v === '') || parts[3]!.length !== 2) return;
    const key = [current.id, ...parts].join('|').toLowerCase();
    if (key === locatedKey) return;
    locatedKey = key;
    const mine = ++locateSeq;
    try {
      const result = await api.deliveryArea(host(), {
        unitId: current.id,
        street: parts[0]!,
        number: parts[1]!,
        city: parts[2]!,
        state: parts[3]!,
      });
      if (mine !== locateSeq) return;
      const next = applyAreaResult(
        {
          neighborhoodId: form.neighborhoodId,
          autoId: autoId.value,
          knownIds: current.delivery.neighborhoods.map((n) => n.id),
        },
        result,
      );
      form.neighborhoodId = next.neighborhoodId;
      autoId.value = next.autoId;
      areaStatus.value = next.status;
    } catch {
      if (mine === locateSeq) areaStatus.value = 'idle';
    }
  }

  /**
   * Chamada a cada mudança do CEP. Com 8 dígitos busca na API e preenche o endereço. Devolve
   * true se preencheu, para a tela levar o foco ao número. Falha nunca trava o pedido.
   */
  async function setPostalCode(value: string): Promise<boolean> {
    form.postalCode = maskPostalCode(value);
    const mine = ++searchSeq;
    suggestion.value = null;
    const cep = completePostalCode(form.postalCode);
    if (!cep) {
      cepStatus.value = 'idle';
      return false;
    }
    cepStatus.value = 'searching';
    try {
      const result = await api.lookupCep(cep);
      if (mine !== searchSeq) return false; // o cliente já digitou outro CEP
      Object.assign(form, applyCep(result));
      cepStatus.value = 'idle';
      suggestArea(result.district);
      return true;
    } catch (error) {
      if (mine !== searchSeq) return false;
      cepStatus.value =
        error instanceof ApiError && error.code === 'cep_not_found' ? 'not_found' : 'unavailable';
      return false;
    }
  }

  function setCepManual(manual: boolean) {
    cepManual.value = manual;
    if (manual) {
      form.postalCode = '';
      cepStatus.value = 'idle';
      suggestion.value = null;
      searchSeq++;
    }
  }

  function removeItem(id: string) {
    itemErrors.value = Object.fromEntries(
      Object.entries(itemErrors.value).filter(([key]) => key !== id),
    );
    cart.remove(id);
  }

  /** Cota de novo cada item, com o preço de agora, e atualiza o carrinho. */
  async function requote() {
    const next: Record<string, string> = {};
    for (const item of [...cart.items]) {
      try {
        cart.updateQuote(item.id, await api.quoteMenuItem(host(), item.input));
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 422) throw error;
        next[item.id] = messageOf(error.code);
      }
    }
    itemErrors.value = next;
  }

  async function fail(error: unknown) {
    if (!(error instanceof ApiError)) {
      message.value = NETWORK;
      return;
    }
    const refusal = error.status === 422 ? couponMessage(error) : null;
    if (refusal !== null) {
      dropCoupon(refusal);
      notice.value = COUPON_FAILED;
      return;
    }
    if (error.code === 'order_total_changed') {
      await storefront.reloadStore();
      await requote();
      notice.value = CHANGED;
      return;
    }
    const index = itemIndexOf(error);
    const item = index === null ? undefined : cart.items[index];
    if (item) {
      itemErrors.value = { ...itemErrors.value, [item.id]: messageOf(error.code) };
      return;
    }
    if (error.status === 429) {
      message.value = TOO_MANY;
      return;
    }
    if (RELOAD_STORE_CODES.includes(error.code)) await storefront.reloadStore();
    message.value = messageOf(error.code);
  }

  /** Faz o pedido. Devolve o token para a página navegar, ou null se não foi. */
  async function submit(): Promise<string | null> {
    const current = unit.value;
    if (!current || !canSubmit.value) return null;
    errors.value = validateForm(form, cart.items, current, discountCents.value);
    message.value = null;
    if (Object.keys(errors.value).length > 0) return null;

    status.value = 'sending';
    const sent = attempt.ensure();
    try {
      const input = toPlaceOrderInput(
        { ...form, fulfillment: form.fulfillment!, paymentMethod: form.paymentMethod! },
        cart.items,
        sent,
        current,
        coupon.value && discountCents.value > 0
          ? { code: coupon.value.code, discountCents: discountCents.value }
          : undefined,
      );
      const result = await api.placeOrder(host(), input);
      // Nesta ordem (spec 006, 10.2): o aparelho guarda, e só depois a tentativa e o carrinho saem.
      addOrder({
        token: result.trackingToken,
        number: result.number,
        createdAt: new Date().toISOString(),
      });
      saveCustomer({
        name: form.name,
        phone: form.phone,
        ...(form.fulfillment === 'delivery'
          ? {
              address: {
                neighborhoodId: form.neighborhoodId,
                postalCode: form.postalCode,
                street: form.street,
                number: form.number,
                complement: form.complement,
                district: form.district,
                city: form.city,
                state: form.state,
              },
            }
          : {}),
      });
      attempt.discard();
      placed.value = true;
      cart.clear();
      cart.clearCoupon();
      return result.trackingToken;
    } catch (error) {
      await fail(error).catch(() => (message.value = NETWORK));
      return null;
    } finally {
      status.value = 'idle';
    }
  }

  return {
    form,
    unit,
    openUnits,
    hasUnitChoice,
    fulfillments,
    payments,
    subtotalCents,
    feeCents: fee,
    totalCents: total,
    couponInput,
    coupon: readonly(coupon),
    couponError,
    couponStatus: readonly(couponStatus),
    discountCents,
    minutes,
    status: readonly(status),
    errors: readonly(errors),
    message: readonly(message),
    notice: readonly(notice),
    itemErrors: readonly(itemErrors),
    placed: readonly(placed),
    hasSavedCustomer: readonly(hasSavedCustomer),
    cepManual: readonly(cepManual),
    cepStatus: readonly(cepStatus),
    areaHint,
    locateArea,
    setPostalCode,
    setCepManual,
    disabledReason,
    canSubmit,
    open,
    selectUnit,
    forgetMe,
    removeItem,
    applyCoupon,
    removeCoupon,
    submit,
  };
}

export type Checkout = ReturnType<typeof useCheckout>;
