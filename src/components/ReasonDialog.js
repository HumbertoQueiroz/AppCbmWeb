import React, { useState } from 'react';
import { TextArea } from './fields';
import Modal from './Modal';
import { cleanText } from '../lib/format';

/**
 * Janela com um texto obrigatório (motivo ou descrição) e confirmação.
 * `maxLength` e `minLength` valem por uso: o limite da API é 500 para trote e cancelamento
 * e 2000 para encerrar e reabrir; as telas pedem no mínimo 3 caracteres.
 */
export default function ReasonDialog({
  open,
  title,
  label,
  confirmLabel,
  intro,
  danger,
  required = true,
  maxLength = 500,
  minLength = 3,
  onClose,
  onSubmit,
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setText('');
    setError('');
    onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    const value = cleanText(text);
    if ((required || value) && value.length < minLength) {
      setError(`Descreva em pelo menos ${minLength} caracteres.`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSubmit(value);
      setText('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={title}
      onClose={close}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={close}>Voltar</button>
          <button type="submit" form="reason-form" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy}>
            {busy ? 'Enviando…' : confirmLabel}
          </button>
        </>
      }
    >
      <form id="reason-form" onSubmit={submit} noValidate className="stack" style={{ gap: 12 }}>
        {intro ? <p>{intro}</p> : null}
        <TextArea
          label={label}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError('');
          }}
          error={error}
          required={required}
          maxLength={maxLength}
          counter
          data-autofocus
        />
      </form>
    </Modal>
  );
}
