import React, { useId, useState } from 'react';
import { PASSWORD_MAX } from '../lib/format';

/** Regras da senha (as mesmas da API), conferidas sem os espaços das pontas. */
export const PASSWORD_RULES = [
  { key: 'tamanho', label: `De 8 a ${PASSWORD_MAX} caracteres`, test: (p) => p.length >= 8 && p.length <= PASSWORD_MAX },
  { key: 'maiuscula', label: 'Uma letra maiúscula', test: (p) => /[A-Z]/.test(p) },
  { key: 'minuscula', label: 'Uma letra minúscula', test: (p) => /[a-z]/.test(p) },
  { key: 'numero', label: 'Um número', test: (p) => /\d/.test(p) },
  { key: 'especial', label: 'Um caractere especial (ex.: @ # ! %)', test: (p) => /[^A-Za-z0-9]/.test(p) },
];

/** Lista das regras com a marca de cada uma: atendida (✓) ou pendente (○). O estado vai em texto, não só na cor. */
export function PasswordRules({ password, id }) {
  const value = (password || '').trim();
  return (
    <ul className="pw-rules" id={id} aria-label="Regras da senha">
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(value);
        return (
          <li key={rule.key} className={ok ? 'ok' : undefined}>
            <span className="pw-rule-icon" aria-hidden="true">{ok ? '✓' : '○'}</span>
            {rule.label}
            <span className="sr-only">{ok ? ' (atendida)' : ' (pendente)'}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Campo de senha com botão Mostrar/Ocultar próprio.
 * - `rules`: mostra a lista de regras, marcada enquanto a pessoa digita.
 * - `matchWith`: senha a comparar (campo de confirmação); mostra se as duas conferem.
 */
export function PasswordField({
  label,
  value,
  onChange,
  error,
  hint,
  required,
  rules = false,
  matchWith,
  autoComplete = 'new-password',
  maxLength,
  className,
  autoFocus,
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const rulesId = `${id}-rules`;
  const matchId = `${id}-match`;

  const typed = (value || '').trim();
  const showMatch = matchWith !== undefined && typed.length > 0;
  const matches = showMatch && typed === (matchWith || '').trim();
  const rulesOk = rules && PASSWORD_RULES.every((rule) => rule.test(typed));

  const described = [error ? errorId : null, hint && !error ? hintId : null, rules ? rulesId : null, showMatch ? matchId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`field ${className || ''}`}>
      <label htmlFor={id}>
        {label}
        {required ? <span className="req" aria-hidden="true"> *</span> : null}
      </label>
      <div className="pw-wrap">
        <input
          id={id}
          className="input"
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          maxLength={maxLength}
          required={required}
          autoFocus={autoFocus}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={described || undefined}
        />
        <button
          type="button"
          className="btn btn-secondary btn-sm pw-toggle"
          aria-pressed={visible}
          aria-controls={id}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
      <div className="field-extra">
      {hint && !error ? <span className="hint" id={hintId}>{hint}</span> : null}
      {rules ? <PasswordRules password={value} id={rulesId} /> : null}
      {rules && typed.length > 0 ? (
        <span className="sr-only" aria-live="polite">{rulesOk ? 'A senha atende a todas as regras.' : ''}</span>
      ) : null}
      {showMatch ? (
        <span className={`pw-match ${matches ? 'ok' : 'bad'}`} id={matchId} aria-live="polite">
          <span aria-hidden="true">{matches ? '✓ ' : '✗ '}</span>
          {matches ? 'As senhas conferem.' : 'As senhas ainda não são iguais.'}
        </span>
      ) : null}
      {error ? (
        <span className="error-text" id={errorId} role="alert">
          {error}
        </span>
      ) : null}
      </div>
    </div>
  );
}
