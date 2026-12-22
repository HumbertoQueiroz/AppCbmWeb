import {
  DATE_PROBLEM,
  PLATE_PATTERN,
  PHONE_TOO_LONG,
  URGENCY_TEXT,
  cleanText,
  dayEndISO,
  dayProblem,
  dayStartISO,
  elapsedSince,
  formatCpf,
  formatDuration,
  isValidCpf,
  maskCpf,
  maskPhone,
  normalizePlate,
  parseCoordinate,
  parseDay,
  passwordProblem,
  placeText,
  readPhone,
} from './format';

describe('formatDuration', () => {
  it('escreve segundos, minutos e horas', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(45)).toBe('45 s');
    expect(formatDuration(725)).toBe('12 min 05 s');
    expect(formatDuration(3900)).toBe('1 h 05 min');
  });
});

describe('elapsedSince', () => {
  const now = new Date('2026-11-25T12:00:00Z').getTime();
  it('classifica a urgência pelo tempo de espera', () => {
    expect(elapsedSince('2026-11-25T11:57:00Z', now)).toMatchObject({ text: '3 min', level: 'ok' });
    expect(elapsedSince('2026-11-25T11:45:00Z', now)).toMatchObject({ text: '15 min', level: 'warn' });
    expect(elapsedSince('2026-11-25T11:30:00Z', now)).toMatchObject({ text: '30 min', level: 'danger' });
    expect(elapsedSince('2026-11-25T10:50:00Z', now).text).toBe('1 h 10 min');
    expect(elapsedSince('2026-11-25T11:59:40Z', now).text).toBe('menos de 1 min');
  });
});

describe('máscaras e validações', () => {
  it('aplica máscara de telefone e CPF', () => {
    expect(maskPhone('66999112233')).toBe('(66) 99911-2233');
    expect(maskPhone('6634112233')).toBe('(66) 3411-2233');
    expect(maskCpf('52998224725')).toBe('529.982.247-25');
    expect(formatCpf('***.982.247-**')).toBe('***.982.247-**');
  });

  it('valida CPF pelos dígitos verificadores', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('529.982.247-26')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
  });

  it('exige senha forte', () => {
    expect(passwordProblem('Senha@123')).toBeNull();
    expect(passwordProblem('senha@123')).toMatch(/maiúscula/);
    expect(passwordProblem('Senha123')).toMatch(/especial/);
    expect(passwordProblem('Se@1')).toMatch(/8 caracteres/);
  });
});

describe('placeText', () => {
  it('usa o endereço, depois as coordenadas', () => {
    expect(placeText({ address: 'Rua H2, 1577' })).toBe('Rua H2, 1577');
    expect(placeText({ address: '', geoLat: -15.5457, geoLong: -55.1689 })).toBe('Coordenadas -15.54570, -55.16890');
    expect(placeText({ address: '' })).toBe('—');
  });
});

describe('telefone colado ou digitado', () => {
  it('tira o +55 do país quando sobram 12 ou 13 dígitos', () => {
    expect(maskPhone('+55 66 99999-9999')).toBe('(66) 99999-9999');
    expect(maskPhone('5566999999999')).toBe('(66) 99999-9999');
    expect(maskPhone('+55 (66) 3411-2233')).toBe('(66) 3411-2233');
    expect(maskPhone('556634112233')).toBe('(66) 3411-2233');
  });

  it('tira os zeros de operadora no começo', () => {
    expect(maskPhone('0066999990001')).toBe('(66) 99999-0001');
    expect(maskPhone('0 66 99999-0001')).toBe('(66) 99999-0001');
    expect(maskPhone('066 3411-2233')).toBe('(66) 3411-2233');
  });

  it('não confunde o DDD 55 (Rio Grande do Sul) com o código do país', () => {
    expect(maskPhone('(55) 99999-9999')).toBe('(55) 99999-9999');
    expect(maskPhone('5534112233')).toBe('(55) 3411-2233');
  });

  it('colar com 12 a 13 dígitos que não é +55 é recusado em vez de cortado em silêncio', () => {
    expect(readPhone('66 9999-99999999999', '')).toEqual({ tooLong: true });
    expect(readPhone('669999999999', '')).toEqual({ tooLong: true });
    expect(PHONE_TOO_LONG).toMatch(/11 dígitos/);
  });

  it('colar com +55 vira o número certo', () => {
    expect(readPhone('+55 66 99999-9999', '')).toEqual({ value: '(66) 99999-9999' });
    expect(readPhone('0066999990001', '(6')).toEqual({ value: '(66) 99999-0001' });
  });

  it('digitar o 12º dígito é recusado, inclusive com DDD 55 (o 55 não é descartado ao digitar)', () => {
    expect(readPhone('(66) 99999-99991', '(66) 99999-9999')).toEqual({ tooLong: true });
    expect(readPhone('(55) 99999-99991', '(55) 99999-9999')).toEqual({ tooLong: true });
    expect(readPhone('(66) 99999-999', '(66) 99999-99')).toEqual({ value: '(66) 9999-9999' });
  });

  it('digitar devagar vai montando a máscara e ignora o zero inicial', () => {
    expect(readPhone('6', '')).toEqual({ value: '(6' });
    expect(readPhone('0', '')).toEqual({ value: '' });
    expect(readPhone('(66) 9', '(66)')).toEqual({ value: '(66) 9' });
  });
});

describe('texto invisível', () => {
  it('remove caracteres de largura zero e apara as pontas', () => {
    expect(cleanText('​​​')).toBe('');
    expect(cleanText('  Maria​ Souza  ')).toBe('Maria Souza');
    expect(cleanText(undefined)).toBe('');
  });
});

describe('placa', () => {
  it('vai para maiúsculas e sem hífen nem espaços', () => {
    expect(normalizePlate('abc-1d23')).toBe('ABC1D23');
    expect(normalizePlate(' abc 1234 ')).toBe('ABC1234');
  });

  it('aceita os padrões Mercosul e antigo e recusa o resto', () => {
    ['ABC1D23', 'ABC1234'].forEach((p) => expect(PLATE_PATTERN.test(p)).toBe(true));
    ['1234567', 'AAAAAAA', 'ABC1D2', 'ABC1D234', 'abc1d23', 'AB11D23'].forEach((p) => expect(PLATE_PATTERN.test(p)).toBe(false));
  });
});

describe('datas dos filtros', () => {
  it('aceita só dias reais entre 1900 e 2100', () => {
    expect(parseDay('2026-11-25')).toEqual(new Date(2026, 10, 25));
    expect(parseDay('2024-02-29')).not.toBeNull();
    ['2026-02-31', '2026-13-01', '20266-01-01', '275760-01-01', '1899-12-31', '2101-01-01', 'abc', ''].forEach((d) => {
      expect(parseDay(d)).toBeNull();
    });
  });

  it('campo vazio é válido; inválido devolve a mensagem', () => {
    expect(dayProblem('')).toBeNull();
    expect(dayProblem('2026-11-25')).toBeNull();
    expect(dayProblem('20266-01-01')).toBe(DATE_PROBLEM);
  });

  it('converte para ISO sem lançar erro com ano de 5 ou 6 dígitos', () => {
    expect(dayStartISO('20266-01-01')).toBeUndefined();
    expect(dayEndISO('275760-01-01')).toBeUndefined();
    expect(dayStartISO('')).toBeUndefined();
    expect(dayStartISO('2026-11-25')).toBe(new Date(2026, 10, 25, 0, 0, 0, 0).toISOString());
    expect(dayEndISO('2026-11-25')).toBe(new Date(2026, 10, 25, 23, 59, 59, 999).toISOString());
  });
});

describe('coordenadas', () => {
  it('aceita número com ponto ou vírgula e sinal de menos', () => {
    expect(parseCoordinate('-15.5457')).toBe(-15.5457);
    expect(parseCoordinate('-55,1689')).toBe(-55.1689);
    expect(parseCoordinate(' 10 ')).toBe(10);
    expect(parseCoordinate('−15,5')).toBe(-15.5); // sinal de menos tipográfico do teclado do celular
  });

  it('recusa notação científica, hexadecimal e lixo', () => {
    ['1e1', '0x10', '1,2,3', '--1', '+5', '', 'abc', '10.', '.5', 'Infinity'].forEach((v) => {
      expect(Number.isNaN(parseCoordinate(v))).toBe(true);
    });
  });
});

describe('urgência do tempo de espera', () => {
  it('tem texto para quem não vê a cor', () => {
    expect(URGENCY_TEXT).toEqual({ ok: '', warn: 'atenção', danger: 'urgente' });
  });
});

describe('senha', () => {
  it('limita a 72 caracteres', () => {
    expect(passwordProblem(`Aa1!${'x'.repeat(68)}`)).toBeNull();
    expect(passwordProblem(`Aa1!${'x'.repeat(69)}`)).toMatch(/no máximo 72/);
  });
});
