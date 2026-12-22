/* Estes testes conferem estrutura do DOM (atributos, foco, papéis); por isso olham elementos diretamente. */
/* eslint-disable testing-library/no-node-access */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { apiCalls, go, listReply, mockApi, occurrence, reply, startSession } from '../testUtils';

const DRAFT_KEY = 'app193.rascunho.nova-ocorrencia';

const label = (text) => screen.getByLabelText(text);
const draft = () => JSON.parse(sessionStorage.getItem(DRAFT_KEY));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  startSession();
  mockApi({
    'GET /occurrences': listReply([occurrence()]),
    'GET /occurrences/55': reply(200, occurrence({ id: 55 })),
    'POST /occurrences/manual': reply(201, { id: 55 }),
  });
});

async function fillRequired(user) {
  await user.type(label(/^Nome/), 'Maria Souza');
  await user.type(label(/^Telefone/), '66999112233');
  await user.selectOptions(label(/^Tipo/), 'Incêndio');
  await user.type(label(/Rua ou avenida/), 'Rua H2');
}

describe('rascunho da nova ocorrência', () => {
  it('guarda o que foi digitado em sessionStorage e restaura ao abrir de novo', async () => {
    const user = userEvent.setup();
    const first = go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.type(label(/^Nome/), 'Maria Souza');
    await user.type(label(/^Telefone/), '66999112233');
    expect(draft()).toMatchObject({ callerName: 'Maria Souza', callerPhone: '(66) 99911-2233' });

    // Como um F5: a tela some e volta
    first.unmount();
    go('/nova-ocorrencia');
    expect(await screen.findByDisplayValue('Maria Souza')).toBeInTheDocument();
    expect(label(/^Telefone/)).toHaveValue('(66) 99911-2233');
    expect(screen.getByText(/Recuperamos o que você tinha digitado/)).toBeInTheDocument();
  });

  it('formulário vazio não deixa rascunho', async () => {
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
    expect(screen.queryByText(/Recuperamos o que você tinha digitado/)).not.toBeInTheDocument();
  });

  it('"Descartar rascunho" limpa o formulário e o armazenamento', async () => {
    const user = userEvent.setup();
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ callerName: 'Pedro Alves', addressCity: 'Campo Verde' }));
    go('/nova-ocorrencia');
    expect(await screen.findByDisplayValue('Pedro Alves')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Descartar rascunho' }));
    expect(label(/^Nome/)).toHaveValue('');
    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('ignora rascunho com formato estranho', async () => {
    sessionStorage.setItem(DRAFT_KEY, '{"callerName": 123, "hasVictim": "sim"}');
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    expect(label(/^Nome/)).toHaveValue('');
    expect(screen.getByRole('checkbox', { name: /Há vítimas/ })).not.toBeChecked();
  });

  it('registrar com sucesso apaga o rascunho e abre a ocorrência sem pedir confirmação', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await fillRequired(user);
    expect(draft()).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Registrar ocorrência' }));

    expect(await screen.findByRole('heading', { level: 1, name: /#148|#55/ })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
    const body = apiCalls().find((c) => c.path === '/occurrences/manual').body;
    expect(body).toMatchObject({ callerName: 'Maria Souza', callerPhone: '(66) 99911-2233', natOco: 'Incêndio', addressLog: 'Rua H2' });
  });
});

describe('aviso antes de sair com alterações', () => {
  it('ao fechar ou recarregar a aba com alterações, o navegador pede confirmação', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });

    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    await user.type(label(/^Nome/), 'Maria');
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });

  it('trocar de tela pelo menu com alterações pede confirmação; "Continuar preenchendo" fica na tela', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.type(label(/^Nome/), 'Maria Souza');

    await user.click(screen.getByRole('link', { name: 'Viaturas' }));
    const dialog = await screen.findByRole('dialog', { name: 'Sair sem registrar a ocorrência?' });
    await user.click(within(dialog).getByRole('button', { name: 'Continuar preenchendo' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { level: 1, name: 'Nova ocorrência' })).toBeInTheDocument();
    expect(label(/^Nome/)).toHaveValue('Maria Souza');
  });

  it('"Sair e manter o rascunho" troca de tela e o rascunho continua guardado', async () => {
    const user = userEvent.setup();
    mockApi({ 'GET /occurrences': listReply([occurrence()]), 'GET /vehicles': reply(200, { items: [] }) });
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.type(label(/^Nome/), 'Maria Souza');

    await user.click(screen.getByRole('link', { name: 'Viaturas' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Sair e manter o rascunho' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Viaturas' })).toBeInTheDocument();
    expect(draft()).toMatchObject({ callerName: 'Maria Souza' });
  });

  it('sem alterações, trocar de tela não pergunta nada', async () => {
    const user = userEvent.setup();
    mockApi({ 'GET /occurrences': listReply([occurrence()]), 'GET /vehicles': reply(200, { items: [] }) });
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.click(screen.getByRole('link', { name: 'Viaturas' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Viaturas' })).toBeInTheDocument();
  });

  it('"Cancelar" sem alterações volta direto; com alterações pede confirmação e, confirmado, apaga o rascunho', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.type(label(/^Nome/), 'Maria Souza');

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Descartar o que foi digitado?' });
    // Desistir da desistência mantém tudo
    await user.click(within(dialog).getByRole('button', { name: 'Continuar preenchendo' }));
    expect(label(/^Nome/)).toHaveValue('Maria Souza');
    expect(draft()).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Descartar e sair' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Ocorrências' })).toBeInTheDocument();
    expect(sessionStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('"Cancelar" com o formulário vazio volta para a lista sem perguntar', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Ocorrências' })).toBeInTheDocument();
  });
});

describe('campos: telefone, coordenadas e limites', () => {
  it('telefone colado com +55 vira o número certo', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.click(label(/^Telefone/));
    await user.paste('+55 66 99999-9999');
    expect(label(/^Telefone/)).toHaveValue('(66) 99999-9999');
  });

  it('telefone colado com dígitos demais é recusado com aviso, sem cortar em silêncio', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.click(label(/^Telefone/));
    await user.paste('66 9999-99999999999');
    expect(label(/^Telefone/)).toHaveValue('');
    expect(await screen.findByText('O telefone deve ter no máximo 11 dígitos (DDD + número).')).toBeInTheDocument();
  });

  it('latitude e longitude: teclado de texto (com o sinal de menos no iPhone) e padrão numérico', async () => {
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    ['Latitude (opcional)', 'Longitude (opcional)'].forEach((name) => {
      expect(label(name)).toHaveAttribute('inputmode', 'text');
      expect(label(name)).toHaveAttribute('pattern');
    });
  });

  it.each([
    ['abc-15x,5y4', '-15,54'],
    ['1e1', '11'],
    ['sd-15,5x4', '-15,54'],
    ['1,2,3', '1,23'],
    ['--15..5', '-15.5'],
  ])('coordenada aceita só números, um sinal e um separador: "%s" vira "%s"', async (typed, shown) => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.type(label('Latitude (opcional)'), typed);
    expect(label('Latitude (opcional)')).toHaveValue(shown);
  });

  it.each(['200', '-91,5'])('coordenada "%s" fora do intervalo é recusada, sem chamar a API', async (value) => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await fillRequired(user);
    await user.type(label('Latitude (opcional)'), value);
    await user.type(label('Longitude (opcional)'), '-55,1689');
    await user.click(screen.getByRole('button', { name: 'Registrar ocorrência' }));
    expect(await screen.findByText(/Latitude inválida/)).toBeInTheDocument();
    expect(apiCalls().some((c) => c.path === '/occurrences/manual')).toBe(false);
  });

  it('só a latitude (ou só a longitude) é recusada: as duas vão juntas ou nenhuma', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await fillRequired(user);
    await user.type(label('Latitude (opcional)'), '-15,5457');
    await user.click(screen.getByRole('button', { name: 'Registrar ocorrência' }));
    expect(await screen.findByText(/Informe também a longitude/)).toBeInTheDocument();
    expect(label('Longitude (opcional)')).toHaveFocus();
    expect(apiCalls().some((c) => c.path === '/occurrences/manual')).toBe(false);
  });

  it('coordenadas válidas (vírgula ou ponto, com sinal de menos) vão como número, as duas juntas', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await fillRequired(user);
    await user.type(label('Latitude (opcional)'), '-15,5457');
    await user.type(label('Longitude (opcional)'), '-55.1689');
    await user.click(screen.getByRole('button', { name: 'Registrar ocorrência' }));
    await waitFor(() => expect(apiCalls().some((c) => c.path === '/occurrences/manual')).toBe(true));
    expect(apiCalls().find((c) => c.path === '/occurrences/manual').body).toMatchObject({ geoLat: -15.5457, geoLong: -55.1689 });
  });

  it('mantém os limites de cada campo e mostra o contador na descrição', async () => {
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    expect(label(/^Nome/)).toHaveAttribute('maxlength', '80');
    expect(label(/Rua ou avenida/)).toHaveAttribute('maxlength', '200');
    expect(label(/^Número/)).toHaveAttribute('maxlength', '30');
    expect(label(/^Bairro/)).toHaveAttribute('maxlength', '100');
    expect(label(/^Cidade/)).toHaveAttribute('maxlength', '100');
    expect(label(/Ponto de referência/)).toHaveAttribute('maxlength', '500');
    expect(label(/^Descrição/)).toHaveAttribute('maxlength', '1000');
    expect(screen.getByText('0/1000')).toBeInTheDocument();
  });

  it('nome só com caracteres invisíveis é recusado', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.type(label(/^Nome/), '​​​​');
    await user.click(screen.getByRole('button', { name: 'Registrar ocorrência' }));
    expect(await screen.findByText('Informe o nome de quem ligou.')).toBeInTheDocument();
  });
});

describe('erros do formulário', () => {
  it('ao enviar com erro, o foco vai para o primeiro campo inválido', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.click(screen.getByRole('button', { name: 'Registrar ocorrência' }));
    expect(await screen.findByText('Informe o nome de quem ligou.')).toBeInTheDocument();
    await waitFor(() => expect(label(/^Nome/)).toHaveFocus());
    expect(label(/^Nome/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('com o nome certo, o foco vai para o próximo campo inválido (telefone)', async () => {
    const user = userEvent.setup();
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await user.type(label(/^Nome/), 'Maria Souza');
    await user.click(screen.getByRole('button', { name: 'Registrar ocorrência' }));
    await waitFor(() => expect(label(/^Telefone/)).toHaveFocus());
  });

  it('erro de validação da API vai junto do campo indicado, com o foco nele', async () => {
    const user = userEvent.setup();
    mockApi({
      'GET /occurrences': listReply([occurrence()]),
      'POST /occurrences/manual': reply(400, { message: 'O telefone informado não é válido (DDD inexistente).', code: 'VALIDACAO', field: 'callerPhone' }),
    });
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await fillRequired(user);
    await user.click(screen.getByRole('button', { name: 'Registrar ocorrência' }));

    const message = await screen.findByText('O telefone informado não é válido (DDD inexistente).');
    expect(message).toHaveAttribute('role', 'alert');
    expect(label(/^Telefone/)).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(label(/^Telefone/)).toHaveFocus());
  });

  it('erro de validação de um campo que não existe na tela vai para o alerta do formulário', async () => {
    const user = userEvent.setup();
    mockApi({
      'GET /occurrences': listReply([occurrence()]),
      'POST /occurrences/manual': reply(400, { message: 'Algo não está certo com os dados.', code: 'VALIDACAO', field: 'campoQueNaoExiste' }),
    });
    go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    await fillRequired(user);
    await user.click(screen.getByRole('button', { name: 'Registrar ocorrência' }));
    expect(await screen.findByText('Algo não está certo com os dados.')).toHaveAttribute('role', 'alert');
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull();
  });
});
