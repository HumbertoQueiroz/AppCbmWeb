export const OCCURRENCE_TYPES = [
  'Incêndio',
  'Parada Respiratória',
  'Engasgamento',
  'Afogamento',
  'Atropelamento',
  'Acidente de Trânsito',
  'Outros',
];

export const VICTIM_CONDITIONS = [
  'Ilesa',
  'Ferida (Leve)',
  'Ferida (Moderada)',
  'Ferida (Grave)',
  'Fatal',
  'Desconhecido',
];

export const STATUS = {
  REGISTRADO: { label: 'Aguardando despacho', tone: 'danger' },
  ATENDENDO: { label: 'Em atendimento', tone: 'info' },
  FINALIZADO: { label: 'Encerrada', tone: 'neutral' },
  CANCELADA: { label: 'Cancelada', tone: 'warning' },
  DUPLICADA: { label: 'Duplicada', tone: 'warning' },
};

export const PRIORITY = {
  ALTA: { label: 'Prioridade alta', short: 'Alta' },
  MEDIA: { label: 'Prioridade média', short: 'Média' },
  BAIXA: { label: 'Prioridade baixa', short: 'Baixa' },
};

export const HISTORY_LABEL = {
  INICIO: 'Despacho',
  SAIDA: 'Saída da viatura',
  CHEGADA_LOCAL: 'Chegada ao local',
  HOSPITAL: 'Chegada ao hospital',
  RETORNO: 'Retorno ao quartel',
  COMUNICACAO: 'Comunicação',
  OBSERVACAO: 'Observação',
  LIGACAO: 'Ligação',
  FINALIZACAO: 'Encerramento',
  REABERTURA: 'Reabertura',
  CANCELAMENTO: 'Cancelamento',
};

export const MILESTONES = [
  { type: 'SAIDA', label: 'Registrar saída da viatura', field: 'dateStartDisplacement' },
  { type: 'CHEGADA_LOCAL', label: 'Registrar chegada ao local', field: 'dateArrivalOccurrence' },
  { type: 'HOSPITAL', label: 'Registrar chegada ao hospital', field: 'arrivalHospital', optional: true },
  { type: 'RETORNO', label: 'Registrar retorno ao quartel', field: 'dateReturn' },
];

export const ROLE_LABEL = { ADMIN: 'Administrador', ATENDENTE: 'Atendente', CIDADAO: 'Cidadão' };

export const VEHICLE_STATUS = {
  DISPONIVEL: { label: 'Disponível', tone: 'success' },
  EM_ATENDIMENTO: { label: 'Em atendimento', tone: 'info' },
  MANUTENCAO: { label: 'Em manutenção', tone: 'warning' },
  INATIVA: { label: 'Inativa', tone: 'neutral' },
};

const pad = (n) => String(n).padStart(2, '0');

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 725 → "12 min 05 s"; 3900 → "1 h 05 min"; null → "—" */
export function formatDuration(seconds) {
  if (seconds === null || seconds === undefined) return '—';
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total} s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes} min ${pad(total % 60)} s`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${pad(minutes % 60)} min`;
}

/** Tempo decorrido desde a abertura, com a faixa de urgência (verde, amarela, vermelha). */
export function elapsedSince(value, now = Date.now()) {
  const seconds = Math.max(0, Math.floor((now - new Date(value).getTime()) / 1000));
  const minutes = Math.floor(seconds / 60);
  let text;
  if (minutes < 1) text = 'menos de 1 min';
  else if (minutes < 60) text = `${minutes} min`;
  else text = `${Math.floor(minutes / 60)} h ${pad(minutes % 60)} min`;
  const level = minutes < 10 ? 'ok' : minutes < 20 ? 'warn' : 'danger';
  return { text, level, minutes };
}

export const onlyDigits = (value) => String(value || '').replace(/\D/g, '');

/** Remove caracteres de largura zero (comuns em texto colado de sites e mensageiros) e apara as pontas. */
export const cleanText = (value) => String(value ?? '').replace(/[​-‍⁠﻿]/g, '').trim();

/**
 * Dígitos do telefone: tira os zeros de operadora no começo e o "55" do país quando sobram
 * 12 ou 13 dígitos (+55 66 99999-9999 vira 66999999999).
 */
export function phoneDigits(value) {
  let digits = onlyDigits(value).replace(/^0+/, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) digits = digits.slice(2);
  return digits;
}

export function maskPhone(value) {
  const d = phoneDigits(value).slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export const PHONE_TOO_LONG = 'O telefone deve ter no máximo 11 dígitos (DDD + número).';

/**
 * Lê o que foi digitado ou colado no campo de telefone. Devolve o valor mascarado ou
 * `tooLong: true` quando passa de 11 dígitos: o campo mantém o valor anterior e mostra o
 * aviso, em vez de cortar o número em silêncio. Ao digitar (mudança de até 1 dígito) o "55"
 * não é tratado como código do país, porque existe DDD 55.
 */
export function readPhone(raw, previous = '') {
  const typed = Math.abs(onlyDigits(raw).length - onlyDigits(previous).length) <= 1;
  const digits = typed ? onlyDigits(raw).replace(/^0+/, '') : phoneDigits(raw);
  if (digits.length > 11) return { tooLong: true };
  return { value: maskPhone(digits) };
}

export function formatPhone(value) {
  return value ? maskPhone(value) : '—';
}

/**
 * Coordenada enquanto se digita: só números, um sinal de menos no começo e um separador decimal (ponto ou vírgula).
 * Letras e outros símbolos são descartados (ex.: "-15,5a4" vira "-15,54").
 */
export function sanitizeCoordinate(value) {
  const raw = String(value || '');
  let negative = false;
  let seenSeparator = false;
  let out = '';
  for (const ch of raw) {
    // O sinal só vale antes do primeiro número
    if (ch === '-' && out.length === 0) negative = true;
    else if (/\d/.test(ch)) out += ch;
    else if ((ch === '.' || ch === ',') && !seenSeparator && out.length > 0) {
      out += ch;
      seenSeparator = true;
    }
  }
  return (negative ? '-' : '') + out;
}

export function maskCpf(value) {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** CPF completo vira "123.456.789-09"; o mascarado da API ("***.456.789-**") passa como veio. */
export function formatCpf(value) {
  if (!value) return '—';
  return onlyDigits(value).length === 11 ? maskCpf(value) : value;
}

export function maskCep(value) {
  const d = onlyDigits(value).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

export function isValidCpf(value) {
  const digits = onlyDigits(value);
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  const check = (length) => {
    let sum = 0;
    for (let i = 0; i < length; i += 1) sum += Number(digits[i]) * (length + 1 - i);
    const result = (sum * 10) % 11;
    return result === 10 ? 0 : result;
  };
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10]);
}

export const PASSWORD_MAX = 72;
/** Limite do campo: acima de 72 o usuário recebe o aviso em vez de ter a senha cortada em silêncio. */
export const PASSWORD_INPUT_MAX = 100;
export const PASSWORD_HINT = 'De 8 a 72 caracteres, com maiúscula, minúscula, número e caractere especial.';

/** Mensagem de problema da senha (já sem espaços nas pontas: a API também os remove) ou null. */
export function passwordProblem(password) {
  if (password.length < 8) return 'A senha deve ter no mínimo 8 caracteres.';
  if (password.length > PASSWORD_MAX) return `A senha deve ter no máximo ${PASSWORD_MAX} caracteres.`;
  if (!/[A-Z]/.test(password)) return 'A senha deve ter uma letra maiúscula.';
  if (!/[a-z]/.test(password)) return 'A senha deve ter uma letra minúscula.';
  if (!/\d/.test(password)) return 'A senha deve ter um número.';
  if (!/[^A-Za-z0-9]/.test(password)) return 'A senha deve ter um caractere especial.';
  return null;
}

/** Endereço em texto; sem ele, mostra as coordenadas (ocorrência só com GPS). */
export const placeText = (o) => {
  if (o.address) return o.address;
  if (o.geoLat != null && o.geoLong != null) return `Coordenadas ${Number(o.geoLat).toFixed(5)}, ${Number(o.geoLong).toFixed(5)}`;
  return '—';
};

export const mapsUrl = (o) => {
  if (o.geoLat != null && o.geoLong != null) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${o.geoLat},${o.geoLong}`)}`;
  }
  return o.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.address)}` : null;
};

/** Início de hoje menos N dias, no formato AAAA-MM-DD (campos de data). */
export function isoDay(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2100;
export const DATE_PROBLEM = `Data inválida. Use uma data entre ${MIN_YEAR} e ${MAX_YEAR}.`;

/**
 * "AAAA-MM-DD" vira a data local (meia-noite); null se não for um dia real ou se o ano
 * estiver fora de 1900–2100. O campo de data aceita anos de 5 e 6 dígitos, que quebram
 * `toISOString` e a API.
 */
export function parseDay(value) {
  const match = /^(\d{4,6})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date;
}

/** Mensagem de erro para o campo de data (vazio é válido), ou null. */
export const dayProblem = (value) => (value && !parseDay(value) ? DATE_PROBLEM : null);

/** Início do dia (hora local) em ISO para a API; undefined se vazio ou inválido. */
export function dayStartISO(value) {
  const date = parseDay(value);
  return date ? date.toISOString() : undefined;
}

/** Fim do dia (hora local) em ISO para a API; undefined se vazio ou inválido. */
export function dayEndISO(value) {
  const date = parseDay(value);
  if (!date) return undefined;
  date.setHours(23, 59, 59, 999);
  return date.toISOString();
}

/** Latitude ou longitude digitada: só "-15.5" ou "-15,5" (sem 1e1, 0x10 ou espaços); NaN se inválida. */
export function parseCoordinate(text) {
  const value = String(text ?? '').trim().replace(/[−‒-―]/g, '-');
  if (!/^-?\d+([.,]\d+)?$/.test(value)) return NaN;
  return Number(value.replace(',', '.'));
}

export const PLATE_PATTERN = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;
export const PLATE_PROBLEM = 'Placa inválida (ex.: ABC1D23).';

/** Placa em maiúsculas e sem hífen nem espaços, já no campo. */
export const normalizePlate = (value) => String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);

/** Texto escondido (leitor de tela) que acompanha a cor do tempo de espera. */
export const URGENCY_TEXT = { ok: '', warn: 'atenção', danger: 'urgente' };
