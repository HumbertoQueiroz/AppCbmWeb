/**
 * O jsdom não aplica o index.css, então os ajustes de responsividade e de texto longo ficam sem teste
 * de comportamento. Estes testes leem o CSS e garantem que as regras decididas na auditoria continuam
 * lá (a conferência visual é feita no navegador, em 320, 375, 768, 1024 e 1366 px e em paisagem).
 */
import fs from 'fs';
import path from 'path';

const css = fs.readFileSync(path.join(__dirname, 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Lê o CSS em regras { media, selectors, declarations }; blocos @keyframes são ignorados. */
function parse(text, media = '') {
  const rules = [];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open === -1) break;
    const prelude = text.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < text.length && depth > 0) {
      if (text[j] === '{') depth += 1;
      if (text[j] === '}') depth -= 1;
      j += 1;
    }
    const body = text.slice(open + 1, j - 1);
    if (prelude.startsWith('@media')) rules.push(...parse(body, prelude.replace('@media', '').trim()));
    else if (!prelude.startsWith('@')) {
      const declarations = {};
      body.split(';').forEach((part) => {
        const colon = part.indexOf(':');
        if (colon > -1) declarations[part.slice(0, colon).trim()] = part.slice(colon + 1).trim();
      });
      rules.push({ media, selectors: prelude.split(',').map((s) => s.replace(/\s+/g, ' ').trim()), declarations });
    }
    i = j;
  }
  return rules;
}

const rules = parse(css);

/** Declarações das regras cujo seletor é exatamente `selector`, no contexto `media` ('' = sem media query). */
function declarations(selector, media = '') {
  return rules
    .filter((r) => r.media === media && r.selectors.includes(selector))
    .reduce((all, r) => ({ ...all, ...r.declarations }), {});
}

describe('texto longo sem espaço quebra dentro do elemento', () => {
  it.each([
    '.table td',
    '.cell-main',
    '.cell-sub',
    '.alert .grow',
    '.timeline .t-desc',
    '.kv dd',
    '.modal-body',
    '.vehicle-option > span',
    '.toast span',
  ])('%s tem overflow-wrap: anywhere', (selector) => {
    expect(declarations(selector)['overflow-wrap']).toBe('anywhere');
  });

  it('o conteúdo de células e itens flexíveis pode encolher (min-width: 0)', () => {
    expect(declarations('.cell-sub')['min-width']).toBe('0');
    expect(declarations('.cell-main')['min-width']).toBe('0');
    expect(declarations('.timeline .t-desc')['min-width']).toBe('0');
    expect(declarations('.responsive-table td > *', '(max-width: 1200px)')['min-width']).toBe('0');
  });
});

describe('rolagem horizontal da página (R-01)', () => {
  it('o contêiner da tabela é posicionado, para conter o texto escondido do cabeçalho "Ações"', () => {
    expect(declarations('.table-wrap').position).toBe('relative');
    expect(declarations('.table-wrap')['overflow-x']).toBe('auto');
  });

  it('o texto só para leitor de tela fica preso à esquerda e nunca cria largura de página', () => {
    const srOnly = declarations('.sr-only');
    expect(srOnly.position).toMatch(/^absolute/);
    expect(srOnly.left).toBe('0');
    expect(srOnly.overflow).toBe('hidden');
  });
});

describe('tabelas viram cartões até 1200 px (R-02)', () => {
  it('entre 900 e 1200 px os cartões ficam em duas colunas; até 900 px, em uma', () => {
    expect(declarations('.responsive-table tbody', '(max-width: 1200px)').display).toBe('grid');
    expect(declarations('.responsive-table tbody', '(max-width: 1200px)')['grid-template-columns']).toContain('repeat(2');
    expect(declarations('.responsive-table tbody', '(max-width: 900px)')['grid-template-columns']).toBe('minmax(0, 1fr)');
  });

  it('o endereço aparece inteiro no cartão (sem o corte em duas linhas)', () => {
    expect(declarations('.clamp', '(max-width: 1200px)')['-webkit-line-clamp']).toBe('unset');
  });
});

describe('barras fixas (R-03)', () => {
  it('a barra superior e a de ações não são fixas por padrão', () => {
    expect(declarations('.topbar').position).toBe('static');
    expect(declarations('.action-bar').position).toBe('static');
  });

  it('só ficam fixas em tela larga e alta (nunca em celular ou paisagem)', () => {
    expect(declarations('.topbar', '(min-width: 901px) and (min-height: 500px)').position).toBe('sticky');
    expect(declarations('.action-bar', '(min-width: 901px) and (min-height: 800px)').position).toBe('sticky');
  });
});

describe('diálogos em paisagem (R-05)', () => {
  it('em tela baixa o cabeçalho e o rodapé ficam enxutos', () => {
    const media = '(max-height: 500px)';
    expect(declarations('.modal-head', media).padding).toBe('6px 14px');
    expect(declarations('.modal-foot', media).padding).toBe('6px 14px');
    expect(declarations('.modal-head .btn', media)['min-height']).toBe('40px');
    expect(declarations('.modal-foot .btn', media)['min-height']).toBe('40px');
    expect(declarations('.modal', media)['max-height']).toBeDefined();
  });

  it('o corpo do diálogo rola', () => {
    expect(declarations('.modal-body')['overflow-y']).toBe('auto');
  });
});

describe('alvos de toque (A-06 e R-04)', () => {
  it('caixas de seleção e links pequenos têm 24 px', () => {
    expect(declarations('.check input').width).toBe('24px');
    expect(declarations('.check input').height).toBe('24px');
    expect(declarations('.vehicle-option input').width).toBe('24px');
    expect(declarations('.hit')['min-height']).toBe('24px');
    expect(declarations('.hit')['min-width']).toBe('24px');
  });

  it('no celular e em telas de toque os botões pequenos, links de ação e caixas têm 44 px', () => {
    const media = '(max-width: 900px), (pointer: coarse)';
    expect(declarations('.btn-sm', media)['min-height']).toBe('44px');
    expect(declarations('.btn-link', media)['min-height']).toBe('44px');
    expect(declarations('.check', media)['min-height']).toBe('44px');
    expect(declarations('.hit', media)['min-height']).toBe('44px');
  });
});

describe('menu em gaveta (A-02)', () => {
  it('fechado fica invisível (fora do Tab) e visível ao abrir', () => {
    const media = '(max-width: 900px)';
    expect(declarations('.sidebar', media).visibility).toBe('hidden');
    expect(declarations('.sidebar.is-open', media).visibility).toBe('visible');
  });
});
