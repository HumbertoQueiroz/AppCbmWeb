/**
 * Descobre em qual campo da tela mostrar um erro da API: o `field` que a API informa (se
 * existir na tela) ou o campo ligado ao `code` (ex.: SENHA_FRACA, CPF_DUPLICADO). Devolve
 * null quando não há campo na tela; aí a mensagem vai para o alerta do formulário.
 *
 * - `fields`: nomes dos campos da tela (ex.: Object.keys(EMPTY)).
 * - `aliases`: nome do campo na API -> nome na tela, quando diferem (newPassword -> password).
 * - `codes`: código do erro -> campo da tela.
 */
export function fieldForError(error, fields, { aliases = {}, codes = {} } = {}) {
  if (error && error.field) {
    const name = aliases[error.field] || error.field;
    if (fields.includes(name)) return name;
  }
  if (error && error.code && codes[error.code] && fields.includes(codes[error.code])) return codes[error.code];
  return null;
}
