/**
 * Acessibilidade (axe-core via jest-axe) das telas principais. O jsdom não calcula cores nem
 * posições, então contraste e tamanho de alvo são conferidos no navegador (auditoria visual);
 * aqui valem os papéis, nomes, rótulos, ids, landmarks e tabelas.
 */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { configureAxe } from 'jest-axe';
import {
  go,
  internalUser,
  listReply,
  mockApi,
  mockNarrowScreen,
  occurrence,
  reply,
  resetScreen,
  startSession,
  vehicle,
} from './testUtils';

// Mesmas etiquetas da auditoria feita no navegador: WCAG 2.0, 2.1 e 2.2 (A e AA) e boas práticas
const axe = configureAxe({
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  rules: {
    // O jsdom não tem layout: não dá para medir contraste aqui
    'color-contrast': { enabled: false },
    // Regra "experimental" no axe-core que o jest-axe traz: ligada de propósito (nome acessível x texto visível, WCAG 2.5.3)
    'label-content-name-mismatch': { enabled: true },
  },
});

const iso = (minutesAgo) => new Date(Date.now() - minutesAgo * 60000).toISOString();

const detail = occurrence({
  id: 150,
  statusOccurrence: 'ATENDENDO',
  cancelRequestedAt: iso(1),
  description: 'Fogo no telhado com risco de propagação',
  informant: { id: 1, name: 'Maria Souza', phone: '66999112233', email: 'maria@exemplo.com', cpf: '***.456.789-**', address: 'Rua das Flores, 10' },
  responses: [
    {
      id: 5,
      attendant: { name: 'Henrique Duarte' },
      dateInit: iso(8),
      dateStartDisplacement: iso(7),
      dateArrivalOccurrence: null,
      arrivalHospital: null,
      dateReturn: null,
      vehicles: [{ id: 1, prefix: 'ABT-01', placa: 'ABC1D23', type: 'Auto Bomba' }],
      history: [
        { id: 1, type: 'INICIO', description: 'Despacho', date: iso(8) },
        { id: 2, type: 'SAIDA', description: 'Saída da viatura', date: iso(7) },
        { id: 3, type: 'OBSERVACAO', description: 'Vizinhos ajudando a evacuar', date: iso(5) },
      ],
    },
  ],
  times: { dispatchSeconds: 60, responseSeconds: null, totalSeconds: null },
});

const report = {
  truncated: false,
  summary: {
    total: 2,
    trotes: 0,
    avgDispatchSeconds: 90,
    avgResponseSeconds: 600,
    avgTotalSeconds: 3600,
    byType: [{ key: 'Incêndio', total: 2 }],
    byStatus: [{ key: 'Encerrada', total: 2 }],
  },
  items: [
    { id: 1, createdAt: iso(1000), natOco: 'Incêndio', address: 'Rua A, 1', statusLabel: 'Encerrada', isTrote: false, vehicles: ['ABT-01'], dispatchSeconds: 60, responseSeconds: 500, totalSeconds: 3000 },
    { id: 2, createdAt: iso(900), natOco: 'Incêndio', address: 'Rua B, 2', statusLabel: 'Encerrada', isTrote: false, vehicles: [], dispatchSeconds: null, responseSeconds: null, totalSeconds: null },
  ],
};

const common = {
  'GET /occurrences': listReply([occurrence(), occurrence({ id: 149, statusOccurrence: 'ATENDENDO', priority: 'MEDIA', createdAt: iso(25) })]),
  'GET /occurrences/150': reply(200, detail),
  'GET /vehicles': reply(200, { items: [vehicle(), vehicle({ id: 2, prefix: 'ASU-02', placa: 'QWE4R56', status: 'EM_ATENDIMENTO' })] }),
  'GET /admin/users': reply(200, { items: [internalUser()], total: 1 }),
  'GET /reports/occurrences': reply(200, report),
};

// O jsdom não implementa <canvas>, que o axe usa para distinguir texto de ícone-fonte (regra do nome acessível).
// Esta versão mínima responde que o texto é texto comum.
const getContext = HTMLCanvasElement.prototype.getContext;
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function canvasContext() {
    return {
      canvas: this,
      measureText: (text) => ({ width: 30 * String(text).length }),
      fillText: () => {},
      clearRect: () => {},
      getImageData: (x, y, width, height) => ({ data: new Uint8ClampedArray(4 * Math.max(1, Math.ceil(width) * Math.ceil(height))).fill(255) }),
    };
  };
});
afterAll(() => {
  HTMLCanvasElement.prototype.getContext = getContext;
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  mockApi(common);
});

afterEach(() => {
  resetScreen();
});

describe('acessibilidade (axe)', () => {
  it('controle: o axe acusa um botão cujo nome acessível não contém o texto visível (o defeito A-01)', async () => {
    const { render } = require('@testing-library/react');
    const { container } = render(<button type="button" aria-label="Aviso sonoro de nova ocorrência: ligado">Som ligado</button>);
    const results = await axe(container);
    expect(results.violations.map((v) => v.id)).toContain('label-content-name-mismatch');
  });

  it('Entrar', async () => {
    const { container } = go('/entrar');
    await screen.findByRole('heading', { name: 'Entrar' });
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Entrar com erros por campo', async () => {
    const user = userEvent.setup();
    const { container } = go('/entrar');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe o e-mail.')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Esqueci a senha (os dois passos)', async () => {
    const user = userEvent.setup();
    mockApi({ 'POST /forgot-password': reply(200, { message: 'Enviamos um código de 6 dígitos.' }) });
    const { container } = go('/esqueci-a-senha');
    await screen.findByRole('heading', { name: 'Recuperar senha' });
    expect(await axe(container)).toHaveNoViolations();

    await user.type(screen.getByLabelText(/E-mail/), 'h@cbm.mt.gov.br');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));
    await screen.findByLabelText(/Código de 6 dígitos/);
    await user.click(screen.getByRole('button', { name: 'Redefinir senha' }));
    expect(await screen.findByText(/código de 6 dígitos que chegou/)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Lista de ocorrências', async () => {
    startSession();
    const { container } = go('/ocorrencias');
    await screen.findByText('#148');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Lista de ocorrências com o menu em gaveta fechado (tela estreita)', async () => {
    startSession();
    mockNarrowScreen(true);
    const { container } = go('/ocorrencias');
    await screen.findByText('#148');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Detalhe da ocorrência', async () => {
    startSession();
    const { container } = go('/ocorrencias/150');
    await screen.findByRole('heading', { level: 1, name: /#150/ });
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Detalhe: janela de despacho aberta', async () => {
    const user = userEvent.setup();
    startSession();
    mockApi({ ...common, 'GET /occurrences/148': reply(200, occurrence()) });
    go('/ocorrencias/148');
    await user.click(await screen.findByRole('button', { name: 'Despachar viatura' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('checkbox', { name: /ABT-01/ });
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('Detalhe: janela de trote com contador', async () => {
    const user = userEvent.setup();
    startSession();
    mockApi({ ...common, 'GET /occurrences/148': reply(200, occurrence()) });
    go('/ocorrencias/148');
    await user.click(await screen.findByRole('button', { name: 'Trote' }));
    await screen.findByRole('dialog');
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('Nova ocorrência, vazia e com erros', async () => {
    const user = userEvent.setup();
    startSession();
    const { container } = go('/nova-ocorrencia');
    await screen.findByRole('heading', { level: 1, name: 'Nova ocorrência' });
    expect(await axe(container)).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: 'Registrar ocorrência' }));
    expect(await screen.findByText('Informe o nome de quem ligou.')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Usuários, com as janelas de novo usuário e de edição', async () => {
    const user = userEvent.setup();
    startSession('ADMIN');
    const { container } = go('/usuarios');
    await screen.findByText('Carlos Eduardo Lima');
    expect(await axe(container)).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: 'Novo usuário' }));
    await screen.findByRole('dialog', { name: /Novo usuário/ });
    await user.click(screen.getByRole('button', { name: 'Cadastrar' }));
    await screen.findByText('CPF inválido.');
    expect(await axe(document.body)).toHaveNoViolations();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    await user.click(screen.getByRole('button', { name: 'Editar Carlos Eduardo Lima' }));
    await screen.findByRole('dialog', { name: /Editar/ });
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('Viaturas, com a janela de edição', async () => {
    const user = userEvent.setup();
    startSession('ADMIN');
    const { container } = go('/viaturas');
    await screen.findAllByText('ABT-01');
    expect(await axe(container)).toHaveNoViolations();

    await user.click(screen.getAllByRole('button', { name: /^Editar viatura/ })[0]);
    await screen.findByRole('dialog');
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('Relatório, antes e depois de gerar', async () => {
    const user = userEvent.setup();
    startSession();
    const { container } = go('/relatorios');
    await screen.findByRole('heading', { level: 1, name: /Relatório/ });
    expect(await axe(container)).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: 'Gerar relatório' }));
    await screen.findByRole('link', { name: '#1' });
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Minha conta, com erros', async () => {
    const user = userEvent.setup();
    startSession();
    const { container } = go('/conta');
    await screen.findByRole('heading', { level: 1, name: 'Minha conta' });
    expect(await axe(container)).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: 'Trocar senha' }));
    await screen.findByText('Informe a senha atual.');
    await waitFor(() => expect(screen.getByLabelText(/Senha atual/)).toHaveFocus());
    expect(await axe(container)).toHaveNoViolations();
  });
});
