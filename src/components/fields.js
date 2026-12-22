import React, { useId } from 'react';

/** Rótulo fixo + controle + dica + mensagem de erro, ligados por id (leitor de tela). */
function Field({ error, hint, counter, children, className }) {
  return (
    <div className={`field ${className || ''}`}>
      {children.label}
      {children.control}
      {/* Dica, erro e contador numa faixa só: nos formulários em grade, os campos vizinhos ficam alinhados com ou sem dica */}
      {hint || error || counter ? (
        <div className="field-extra">
          {hint && !error ? <span className="hint" id={children.hintId}>{hint}</span> : null}
          {error ? (
            <span className="error-text" id={children.errorId} role="alert">
              {error}
            </span>
          ) : null}
          {counter ? <span className="counter" id={children.counterId}>{counter}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

function useFieldIds() {
  const id = useId();
  return { id, hintId: `${id}-hint`, errorId: `${id}-error`, counterId: `${id}-counter` };
}

function describedBy({ hintId, errorId, counterId }, hint, error, counter) {
  const ids = [];
  if (error) ids.push(errorId);
  else if (hint) ids.push(hintId);
  if (counter) ids.push(counterId);
  return ids.length ? ids.join(' ') : undefined;
}

/**
 * Campo de formulário com rótulo, dica, erro e, opcionalmente, contador de caracteres.
 * - `counter`: mostra "12/500" (usa `maxLength` e o tamanho de `value`).
 * - `as`: 'select' ou 'textarea'; o padrão é <input>.
 */
export function TextField({ label, error, hint, required, className, as, children, counter, ...props }) {
  const ids = useFieldIds();
  const counterText =
    counter && props.maxLength != null && typeof props.value === 'string' ? `${props.value.length}/${props.maxLength}` : null;
  const labelNode = (
    <label htmlFor={ids.id}>
      {label}
      {required ? <span className="req" aria-hidden="true"> *</span> : null}
    </label>
  );
  const common = {
    id: ids.id,
    className: 'input',
    required,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': describedBy(ids, hint, error, counterText),
    ...props,
  };
  const control = as === 'select' ? (
    <select {...common}>{children}</select>
  ) : as === 'textarea' ? (
    <textarea {...common} />
  ) : (
    <input {...common} />
  );
  return (
    <Field error={error} hint={hint} counter={counterText} className={className}>
      {{ label: labelNode, control, hintId: ids.hintId, errorId: ids.errorId, counterId: ids.counterId }}
    </Field>
  );
}

export function SelectField(props) {
  return <TextField as="select" {...props} />;
}

export function TextArea(props) {
  return <TextField as="textarea" {...props} />;
}

export function Check({ label, className, ...props }) {
  return (
    <label className={`check ${className || ''}`}>
      <input type="checkbox" {...props} />
      <span>{label}</span>
    </label>
  );
}

/**
 * Botões numa grade de campos (barra de filtros): ficam na linha dos campos, não na dos rótulos.
 * `label` é opcional; sem ele, a faixa do rótulo fica vazia (e escondida do leitor de tela).
 */
export function FieldActions({ label, children, className, ...props }) {
  return (
    <div className={`field field-actions ${className || ''}`} {...props}>
      <span className="field-label" aria-hidden={label ? undefined : 'true'}>{label || '\u00a0'}</span>
      <div className="row">{children}</div>
    </div>
  );
}
