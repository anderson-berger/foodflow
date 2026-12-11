// Códigos de erro da API (spec 000, seção 9). A mensagem é o texto exibido ao usuário.
export const ERRORS = {
  validation_failed: { status: 400, message: 'Dados inválidos' },
  unauthenticated: { status: 401, message: 'Faça login para continuar' },
  invalid_credentials: { status: 401, message: 'E-mail ou senha incorretos' },
  forbidden: { status: 403, message: 'Acesso negado' },
  tenant_not_selected: { status: 403, message: 'Selecione uma empresa' },
  not_found: { status: 404, message: 'Não encontrado' },
  // Regra de negócio violada numa entrada que passou no Zod (spec 001, 6.5; decisão 59).
  size_not_found: { status: 422, message: 'Tamanho indisponível' },
  no_flavors: { status: 422, message: 'Escolha pelo menos um sabor' },
  too_many_flavors: { status: 422, message: 'Sabores demais para este tamanho' },
  invalid_fraction_positions: { status: 422, message: 'Divisão da pizza inválida' },
  flavor_not_found: { status: 422, message: 'Sabor indisponível' },
  mixed_categories_not_allowed: {
    status: 422,
    message: 'Esta pizzaria não mistura salgadas e doces na mesma pizza',
  },
  price_not_configured: { status: 422, message: 'Preço não configurado' },
  option_not_found: { status: 422, message: 'Opção indisponível' },
  option_duplicated: { status: 422, message: 'Opção repetida' },
  option_not_allowed_per_fraction: {
    status: 422,
    message: 'Esta opção vale só para a pizza inteira',
  },
  // Cardápio unificado (spec 013, 4.6).
  no_parts: { status: 422, message: 'Escolha pelo menos um item para montar' },
  too_many_parts: { status: 422, message: 'Este tamanho não aceita tantas partes' },
  invalid_part_positions: { status: 422, message: 'Partes inválidas' },
  grid_mismatch: { status: 422, message: 'Este produto não tem este tamanho' },
  option_not_allowed_per_part: { status: 422, message: 'Esta opção vale para o item inteiro' },
  option_group_min_not_met: { status: 422, message: 'Falta escolher uma opção obrigatória' },
  option_group_max_exceeded: { status: 422, message: 'Opções demais neste grupo' },
  prices_incomplete: { status: 422, message: 'Preencha o preço de todos os tamanhos' },
  tier_not_found: { status: 422, message: 'Faixa de preço não encontrada' },
  grid_not_found: { status: 422, message: 'Grade de tamanhos não encontrada' },
  category_has_products: {
    status: 422,
    message: 'A categoria tem produtos: a grade não pode mudar',
  },
  ingredient_duplicated: { status: 422, message: 'Já existe um ingrediente com esse nome' },
  price_mode_invalid: { status: 422, message: 'O preço não combina com a categoria' },
  category_grid_mismatch: {
    status: 422,
    message: 'O produto só pode ir para uma categoria com a mesma grade',
  },
  ingredient_not_found: { status: 422, message: 'Ingrediente não encontrado' },
  catalog_limit_reached: { status: 422, message: 'Limite de itens do cardápio atingido' },
  option_group_unsatisfiable: {
    status: 422,
    message:
      'O grupo exigiria mais opções do que as ativas. Reduza o mínimo ou desative o grupo antes',
  },
  // Catálogo geral (spec 004, 9.5).
  product_not_found: { status: 422, message: 'Produto indisponível' },
  product_sold_out: { status: 422, message: 'Produto esgotado hoje' },
  variant_not_found: { status: 422, message: 'Variação indisponível' },
  variant_sold_out: { status: 422, message: 'Esta opção do produto esgotou' },
  option_sold_out: { status: 422, message: 'Um adicional esgotou' },
  flavor_sold_out: { status: 422, message: 'Sabor esgotado hoje' },
  category_not_found: { status: 422, message: 'Categoria não encontrada' },
  option_group_not_found: { status: 422, message: 'Grupo de adicionais não encontrado' },
  option_group_grid_mismatch: {
    status: 422,
    message: 'Este grupo não serve para essa categoria ou produto',
  },
  combo_nesting_not_allowed: { status: 422, message: 'Um combo não pode ter outro combo' },
  menu_not_empty: {
    status: 409,
    message: 'O cardápio já tem itens: o modelo só entra num cardápio vazio',
  },
  product_without_variant: {
    status: 422,
    message: 'O produto precisa de pelo menos uma variação ativa',
  },
  order_mismatch: { status: 422, message: 'A lista mudou. Recarregue e tente de novo' },
  // Funcionamento da loja (spec 005, 9.4).
  shifts_invalid: { status: 422, message: 'Os turnos se sobrepõem ou estão fora do formato' },
  unit_not_in_shift: { status: 422, message: 'Só dá para pausar durante um turno' },
  no_fulfillment_mode: { status: 422, message: 'Ligue a entrega ou a retirada' },
  no_payment_method: { status: 422, message: 'Ligue pelo menos uma forma de pagamento' },
  pix_key_invalid: { status: 422, message: 'Chave Pix inválida para o tipo escolhido' },
  pix_not_configured: { status: 422, message: 'Cadastre a chave Pix antes' },
  neighborhood_duplicated: { status: 422, message: 'Já existe um bairro com esse nome' },
  store_closed: { status: 422, message: 'A loja está fechada agora' },
  unit_not_found: { status: 422, message: 'Unidade não encontrada' },
  fulfillment_unavailable: { status: 422, message: 'Esta forma de entrega não está disponível' },
  neighborhood_not_found: { status: 422, message: 'Não entregamos neste bairro' },
  payment_method_unavailable: {
    status: 422,
    message: 'Esta forma de pagamento não está disponível',
  },
  below_min_order: { status: 422, message: 'O pedido não atingiu o valor mínimo' },
  change_too_small: { status: 422, message: 'O troco precisa ser maior que o total' },
  order_total_changed: { status: 422, message: 'Os valores do pedido mudaram. Confira o total' },
  order_transition_invalid: { status: 422, message: 'O pedido não pode ir para este status' },
  // Imagens (spec 007, 6.2).
  image_format_invalid: { status: 422, message: 'Envie uma imagem WebP ou JPEG' },
  image_dimensions_invalid: {
    status: 422,
    message: 'A imagem não tem o tamanho esperado. Envie de novo',
  },
  // Cupons (spec 008, 4.1).
  coupon_not_found: { status: 422, message: 'Cupom inválido' },
  coupon_not_started: { status: 422, message: 'Este cupom ainda não começou a valer' },
  coupon_expired: { status: 422, message: 'Este cupom expirou' },
  coupon_exhausted: { status: 422, message: 'Este cupom esgotou' },
  coupon_phone_limit: { status: 422, message: 'Você já usou este cupom' },
  coupon_first_order_only: { status: 422, message: 'Este cupom vale só no primeiro pedido' },
  coupon_min_order: { status: 422, message: 'O pedido não atingiu o mínimo do cupom' },
  coupon_code_taken: { status: 409, message: 'Já existe um cupom com esse código' },
  // Restaurantes da plataforma (spec 010, 4.2).
  slug_reserved: { status: 422, message: 'Este endereço é reservado' },
  slug_taken: { status: 409, message: 'Este endereço já está em uso' },
  already_member: { status: 409, message: 'Esta conta já é da equipe deste restaurante' },
  tenant_suspended: { status: 403, message: 'Esta conta está suspensa. Fale com o suporte.' },
  invalid_status: { status: 409, message: 'O restaurante não está neste estado' },
  version_conflict: { status: 409, message: 'O registro foi alterado. Recarregue e tente de novo' },
  invite_invalid: { status: 410, message: 'Este link não vale mais. Peça um novo ao suporte.' },
  too_many_attempts: { status: 429, message: 'Muitas tentativas. Tente mais tarde' },
  internal_error: { status: 500, message: 'Erro interno' },
} as const;

export type ErrorCode = keyof typeof ERRORS;
export type ErrorStatus = (typeof ERRORS)[ErrorCode]['status'];

export interface ErrorDetail {
  path: string;
  issue: string;
}

/** Corpo de toda resposta de erro. */
export interface ErrorBody {
  error: { code: ErrorCode; message: string; details?: readonly ErrorDetail[] };
  requestId: string;
}
