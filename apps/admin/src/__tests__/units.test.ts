// Estado das telas de Unidades.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CONFLICT_MESSAGE, useUnitForm, useUnits } from '../modules/units/useUnits';
import { api } from './api-mock';
import { apiError, unit } from './fixtures';

vi.mock('../boot/api', () => import('./api-mock'));

beforeEach(() => {
  vi.resetAllMocks();
});

describe('interruptor Aberta/Fechada', () => {
  async function listWithOneUnit() {
    api.listUnits.mockResolvedValue([unit()]);
    const state = useUnits();
    await state.load();
    return state;
  }

  it('fica em andamento até a resposta e ignora um segundo toque', async () => {
    const { units, toggling, setOpen } = await listWithOneUnit();
    let finish!: () => void;
    api.openUnit.mockReturnValue(
      new Promise((resolve) => (finish = () => resolve(unit({ isOpen: true })))),
    );

    const first = setOpen(units.value[0]!, true);
    expect(toggling.has('unit-1')).toBe(true);
    expect(units.value[0]!.isOpen).toBe(true);
    await setOpen(units.value[0]!, false);

    finish();
    await first;
    expect(toggling.has('unit-1')).toBe(false);
    expect(api.openUnit).toHaveBeenCalledTimes(1);
    expect(api.closeUnit).not.toHaveBeenCalled();
  });

  it('volta ao estado anterior se a chamada falhar', async () => {
    const { units, toggling, error, setOpen } = await listWithOneUnit();
    api.openUnit.mockRejectedValue(new TypeError('sem rede'));

    await setOpen(units.value[0]!, true);

    expect(units.value[0]!.isOpen).toBe(false);
    expect(toggling.size).toBe(0);
    expect(error.value).toBe('Não foi possível falar com o servidor. Tente de novo.');
  });
});

describe('formulário', () => {
  it('criar: campo vazio vai como null, nunca como ""', async () => {
    const { form, save } = useUnitForm();
    Object.assign(form, { name: '  Centro  ', phone: '', addressLine: '   ' });

    await expect(save()).resolves.toBe(true);

    expect(api.createUnit).toHaveBeenCalledWith({
      name: 'Centro',
      phone: null,
      addressLine: null,
    });
  });

  async function editing(current = unit({ phone: '1133334444', addressLine: 'Rua A, 1' })) {
    api.getUnit.mockResolvedValue(current);
    const state = useUnitForm(current.id);
    await state.load();
    return state;
  }

  it('editar: manda só o que mudou, mais o version', async () => {
    const { form, save } = await editing();
    form.name = 'Nova';
    form.addressLine = '';

    await expect(save()).resolves.toBe(true);

    expect(api.updateUnit).toHaveBeenCalledWith('unit-1', {
      version: 1,
      name: 'Nova',
      addressLine: null,
    });
  });

  it('editar sem mudar nada não chama a API', async () => {
    const { save } = await editing();

    await expect(save()).resolves.toBe(true);

    expect(api.updateUnit).not.toHaveBeenCalled();
  });

  it('409 → avisa, recarrega e o próximo salvar usa o version novo', async () => {
    const { form, notice, save } = await editing();
    form.name = 'Minha edição';
    api.updateUnit.mockRejectedValueOnce(apiError(409, 'version_conflict'));
    api.getUnit.mockResolvedValue(unit({ name: 'Da outra pessoa', version: 2 }));

    await expect(save()).resolves.toBe(false);

    expect(notice.value).toBe(CONFLICT_MESSAGE);
    expect(form).toMatchObject({ name: 'Da outra pessoa', phone: '', addressLine: '' });

    form.name = 'De novo';
    await save();
    expect(api.updateUnit).toHaveBeenLastCalledWith('unit-1', { version: 2, name: 'De novo' });
  });

  it('409 com a recarga falhando não deixa salvar sobre dados antigos', async () => {
    const { form, notice, error, ready, save } = await editing();
    form.name = 'Minha edição';
    api.updateUnit.mockRejectedValue(apiError(409, 'version_conflict'));
    api.getUnit.mockRejectedValue(new TypeError('sem rede'));

    await save();

    expect(notice.value).toBeNull();
    expect(error.value).not.toBeNull();
    expect(ready()).toBe(false);
  });

  it('400 → o erro aparece no campo de details[].path', async () => {
    const { fieldErrors, error, save } = useUnitForm();
    api.createUnit.mockRejectedValue(
      apiError(400, 'validation_failed', [{ path: 'phone', issue: 'invalid_format' }]),
    );

    await expect(save()).resolves.toBe(false);

    expect(fieldErrors.value).toEqual({ phone: 'Informe DDD + número, só dígitos.' });
    expect(error.value).toBeNull();
  });

  it('400 sem campo conhecido vira erro geral', async () => {
    const { error, save } = useUnitForm();
    api.createUnit.mockRejectedValue(
      apiError(400, 'validation_failed', [{ path: '', issue: 'custom' }]),
    );

    await save();

    expect(error.value).toBe('erro validation_failed.');
  });

  it('se a edição não carregou, salvar não cria uma unidade nova', async () => {
    api.getUnit.mockRejectedValue(apiError(404, 'not_found'));
    const { form, load, save } = useUnitForm('unit-1');
    await load();
    form.name = 'Qualquer';

    await expect(save()).resolves.toBe(false);

    expect(api.createUnit).not.toHaveBeenCalled();
    expect(api.updateUnit).not.toHaveBeenCalled();
  });
});
