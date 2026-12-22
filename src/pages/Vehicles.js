import React, { useState } from 'react';
import { VehicleStatusBadge } from '../components/badges';
import { SelectField, TextArea, TextField } from '../components/fields';
import { usePageTitle } from '../components/Layout';
import Modal from '../components/Modal';
import RefreshError from '../components/RefreshError';
import { ResponsiveTable, TBody, TD, TH, THead, TR } from '../components/table';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useFetch } from '../hooks/useFetch';
import { useFocusOnError } from '../hooks/useFocusOnError';
import { api } from '../lib/api';
import { fieldForError } from '../lib/formErrors';
import { PLATE_PATTERN, PLATE_PROBLEM, cleanText, normalizePlate } from '../lib/format';

const EMPTY = { placa: '', prefix: '', type: '', model: '', description: '', status: 'DISPONIVEL' };
const FIELDS = Object.keys(EMPTY);
const CODES = { PLACA_DUPLICADA: 'placa', PREFIXO_DUPLICADO: 'prefix' };
const TYPES = ['Auto Bomba Tanque', 'Auto Salvamento', 'Ambulância', 'Auto Pronto Socorro', 'Caminhão Pipa', 'Viatura de Comando'];
const OTHER = '__outro__';

function VehicleForm({ vehicle, onClose, onSaved }) {
  const toast = useToast();
  const editing = Boolean(vehicle);
  const [initial] = useState(() =>
    editing
      ? {
          placa: vehicle.placa,
          prefix: vehicle.prefix || '',
          type: vehicle.type,
          model: vehicle.model || '',
          description: vehicle.description || '',
          status: vehicle.status === 'MANUTENCAO' ? 'MANUTENCAO' : 'DISPONIVEL',
        }
      : EMPTY,
  );
  const [form, setForm] = useState(initial);
  // Tipo fora da lista: a opção "Outro" abre um campo para digitar
  const [otherType, setOtherType] = useState(Boolean(initial.type) && !TYPES.includes(initial.type));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [formRef, focusFirstError] = useFocusOnError();
  const busyVehicle = editing && vehicle.status === 'EM_ATENDIMENTO';
  const inactive = editing && vehicle.active === false;

  const set = (field, transform) => (event) => {
    const value = transform ? transform(event.target.value) : event.target.value;
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    const e = {};
    // A placa só é conferida quando é nova ou foi alterada: uma placa antiga fora do padrão não impede editar o resto
    if ((!editing || form.placa !== initial.placa) && !PLATE_PATTERN.test(form.placa)) e.placa = PLATE_PROBLEM;
    if (!cleanText(form.type)) e.type = 'Informe o tipo da viatura.';
    setErrors(e);
    if (Object.keys(e).length) {
      setFormError('');
      focusFirstError();
      return;
    }

    setBusy(true);
    setFormError('');
    try {
      const body = {
        prefix: cleanText(form.prefix) || (editing ? null : undefined),
        type: cleanText(form.type),
        model: cleanText(form.model),
        description: cleanText(form.description) || (editing ? null : undefined),
      };
      if (!editing || form.placa !== initial.placa) body.placa = form.placa;
      if (editing) {
        // A situação só vai quando foi alterada: viatura inativa ou em atendimento não aceita mudar por aqui
        if (!busyVehicle && !inactive && form.status !== initial.status) body.status = form.status;
        await api(`/vehicles/${vehicle.id}`, { method: 'PATCH', body });
        toast.success('Viatura atualizada.');
      } else {
        await api('/vehicles', { method: 'POST', body });
        toast.success('Viatura cadastrada.');
      }
      onSaved();
    } catch (err) {
      const field = fieldForError(err, FIELDS, { codes: CODES });
      if (field) {
        setErrors({ [field]: err.message });
        focusFirstError();
      } else {
        setFormError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={editing ? `Editar viatura ${vehicle.prefix || vehicle.placa}` : 'Nova viatura'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" form="vehicle-form" className="btn btn-primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
        </>
      }
    >
      <form id="vehicle-form" ref={formRef} onSubmit={submit} noValidate className="stack" style={{ gap: 12 }}>
        {formError ? <div className="alert alert-danger" role="alert">{formError}</div> : null}
        {busyVehicle ? <div className="alert alert-info">Viatura em atendimento: a situação só pode ser alterada depois do encerramento.</div> : null}
        <div className="form-grid">
          <TextField label="Placa" required autoCapitalize="characters" autoComplete="off" spellCheck={false} value={form.placa} onChange={set('placa', normalizePlate)} error={errors.placa} placeholder="ABC1D23" />
          <TextField label="Prefixo" value={form.prefix} onChange={set('prefix')} error={errors.prefix} maxLength={30} placeholder="ABT-01" hint="Identificação usada pela guarnição" />
          <SelectField
            label="Tipo"
            required
            value={otherType ? OTHER : form.type}
            onChange={(e) => {
              const value = e.target.value;
              setOtherType(value === OTHER);
              setForm((f) => ({ ...f, type: value === OTHER ? '' : value }));
              setErrors((er) => ({ ...er, type: undefined }));
            }}
            error={otherType ? undefined : errors.type}
          >
            <option value="">Selecione…</option>
            {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            <option value={OTHER}>Outro (digitar)</option>
          </SelectField>
          {otherType ? (
            <TextField label="Qual tipo?" required autoFocus value={form.type} onChange={set('type')} error={errors.type} maxLength={60} placeholder="Ex.: Auto Tanque Florestal" />
          ) : null}
          <TextField label="Modelo" value={form.model} onChange={set('model')} error={errors.model} maxLength={60} />
          {editing ? (
            <SelectField
              label="Situação"
              value={form.status}
              onChange={set('status')}
              disabled={busyVehicle || inactive}
              hint={inactive ? 'Viatura inativa: reative-a para alterar a situação.' : undefined}
            >
              <option value="DISPONIVEL">Disponível</option>
              <option value="MANUTENCAO">Em manutenção</option>
            </SelectField>
          ) : null}
          <TextArea className="span-all" label="Observações" value={form.description} onChange={set('description')} error={errors.description} maxLength={500} counter />
        </div>
      </form>
    </Modal>
  );
}

export default function Vehicles() {
  usePageTitle('Viaturas');
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState(undefined); // undefined = fechado, null = nova, objeto = edição
  const { data, error, loading, reload } = useFetch(
    (signal) => api('/vehicles', { query: { active: showInactive ? 'all' : 'true' }, signal }),
    [showInactive],
    { interval: 20000 },
  );

  const toggleActive = async (vehicle) => {
    try {
      await api(`/vehicles/${vehicle.id}`, { method: 'PATCH', body: { active: !vehicle.active } });
      toast.success(vehicle.active ? 'Viatura inativada.' : 'Viatura reativada.');
      reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const items = data ? data.items : [];

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1>Viaturas</h1>
          <p className="page-sub">Frota e situação atual. Atualiza sozinho a cada 20 segundos.</p>
        </div>
        {isAdmin ? <button type="button" className="btn btn-primary" onClick={() => setEditing(null)}>Nova viatura</button> : null}
      </div>

      <div className="card">
        <label className="check" style={{ marginBottom: 12 }}>
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          <span>Mostrar viaturas inativas</span>
        </label>

        {error && !data ? (
          <div className="alert alert-danger" role="alert">
            <span className="grow">{error.message}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>Tentar de novo</button>
          </div>
        ) : null}
        {error && data ? <RefreshError error={error} onRetry={reload} shown="a última lista carregada" /> : null}
        {loading && !data ? <div aria-busy="true" className="skeleton" style={{ height: 80 }}><span className="sr-only" role="status">Carregando viaturas…</span></div> : null}
        {data && items.length === 0 ? <div className="empty"><strong>Nenhuma viatura cadastrada</strong>{isAdmin ? 'Use "Nova viatura" para começar.' : 'Peça a um administrador para cadastrar a frota.'}</div> : null}

        {items.length > 0 ? (
          <ResponsiveTable caption="Frota de viaturas">
            <THead>
              <TR>
                <TH>Prefixo</TH>
                <TH>Placa</TH>
                <TH>Tipo</TH>
                <TH>Modelo</TH>
                <TH>Situação</TH>
                {isAdmin ? <TH hidden>Ações</TH> : null}
              </TR>
            </THead>
            <TBody>
              {items.map((v) => (
                <TR key={v.id}>
                  <TD label="Prefixo"><span className="cell-main">{v.prefix || '—'}</span></TD>
                  <TD label="Placa">{v.placa}</TD>
                  <TD label="Tipo">{v.type}</TD>
                  <TD label="Modelo">{v.model || '—'}</TD>
                  <TD label="Situação"><VehicleStatusBadge vehicle={v} /></TD>
                  {isAdmin ? (
                    <TD className="cell-actions">
                      <span className="row">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(v)} aria-label={`Editar viatura ${v.prefix || v.placa}`}>Editar</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggleActive(v)} aria-label={`${v.active ? 'Inativar' : 'Reativar'} viatura ${v.prefix || v.placa}`}>
                          {v.active ? 'Inativar' : 'Reativar'}
                        </button>
                      </span>
                    </TD>
                  ) : null}
                </TR>
              ))}
            </TBody>
          </ResponsiveTable>
        ) : null}
      </div>

      {editing !== undefined ? (
        <VehicleForm
          vehicle={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            reload();
          }}
        />
      ) : null}
    </>
  );
}
