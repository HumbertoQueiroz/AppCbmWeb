import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { SelectField, TextField } from '../components/fields';
import { usePageTitle } from '../components/Layout';
import RefreshError from '../components/RefreshError';
import { ResponsiveTable, TBody, TD, TH, THead, TR } from '../components/table';
import { useFetch } from '../hooks/useFetch';
import { api } from '../lib/api';
import { dayEndISO, dayProblem, dayStartISO, formatDateTime, isoDay } from '../lib/format';

const PAGE_SIZE = 50;

const FIELD_LABEL = { senha: 'senha', userName: 'nome', phone: 'telefone', position: 'cargo', matricula: 'matrícula', role: 'perfil', active: 'ativação' };

/** Detalhes da auditoria em texto curto: motivo, viaturas, campos alterados, filtros do relatório. */
export function describeDetails(details) {
  if (!details || typeof details !== 'object') return '';
  const parts = [];
  if (details.reason) parts.push(`Motivo: ${details.reason}`);
  if (Array.isArray(details.vehicleIds)) parts.push(`Viaturas: ${details.vehicleIds.map((id) => `#${id}`).join(', ')}`);
  if (details.type) parts.push(`Marco: ${details.type}`);
  if (details.ofId) parts.push(`Duplicada de #${details.ofId}`);
  if (typeof details.value === 'boolean') parts.push(details.value ? 'Marcou' : 'Desmarcou');
  if (Array.isArray(details.fields)) parts.push(`Campos: ${details.fields.map((f) => FIELD_LABEL[f] || f).join(', ')}`);
  if (details.filters) {
    const f = details.filters;
    parts.push(`Filtros: ${f.from || 'início'} a ${f.to || 'hoje'}${f.type ? `, ${f.type}` : ''}${f.status ? `, ${f.status}` : ''}`);
  }
  if (details.includePersonal) parts.push('com nome do solicitante');
  if (details.callersAnonymized !== undefined) parts.push(`${details.callersAnonymized} chamado(s) anonimizado(s)`);
  return parts.join(' · ');
}

function entityLink(item) {
  if (!item.entityId) return item.entity || '—';
  if (item.entity === 'Ocorrência') return <Link className="hit" to={`/ocorrencias/${item.entityId}`}>Ocorrência #{item.entityId}</Link>;
  return `${item.entity} #${item.entityId}`;
}

export default function Audit() {
  usePageTitle('Auditoria');
  const [filters, setFilters] = useState({ from: isoDay(-7), to: isoDay(0), action: '', actor: '', entityId: '' });
  const [page, setPage] = useState(1);
  const invalid = dayProblem(filters.from) || dayProblem(filters.to);

  const { data, error, loading, reload, stale } = useFetch(
    (signal) =>
      api('/admin/audit', {
        query: {
          from: dayStartISO(filters.from),
          to: dayEndISO(filters.to),
          action: filters.action,
          actor: filters.actor.trim(),
          entityId: /^\d{1,9}$/.test(filters.entityId) ? filters.entityId : undefined,
          page,
          pageSize: PAGE_SIZE,
        },
        signal,
      }),
    [filters, page],
    { enabled: !invalid },
  );

  const set = (field) => (event) => {
    setFilters((f) => ({ ...f, [field]: event.target.value }));
    setPage(1);
  };

  const d = data && !stale ? data : null;
  const pages = d ? Math.max(1, Math.ceil(d.total / PAGE_SIZE)) : 1;

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1>Auditoria</h1>
          <p className="page-sub">
            Quem entrou no painel, viu dados pessoais, despachou, encerrou, exportou ou alterou cadastros (LGPD, art. 37).
            Os registros não podem ser alterados nem apagados pelo painel.
          </p>
        </div>
      </div>

      <form className="card filters no-print" onSubmit={(e) => e.preventDefault()} noValidate style={{ marginBottom: 16 }}>
        <TextField label="De" type="date" value={filters.from} onChange={set('from')} error={dayProblem(filters.from)} />
        <TextField label="Até" type="date" value={filters.to} onChange={set('to')} error={dayProblem(filters.to)} />
        <SelectField label="Ação" value={filters.action} onChange={set('action')}>
          <option value="">Todas</option>
          {(d ? d.actions : []).map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
        </SelectField>
        <TextField label="Pessoa ou e-mail" value={filters.actor} maxLength={100} onChange={set('actor')} />
        <TextField label="Nº do registro" inputMode="numeric" value={filters.entityId} maxLength={9} onChange={(e) => { setFilters((f) => ({ ...f, entityId: e.target.value.replace(/\D/g, '') })); setPage(1); }} hint="Ex.: número da ocorrência" />
      </form>

      {error ? <RefreshError error={error} onRetry={reload} /> : null}
      {loading && !d ? <div className="card empty" role="status">Carregando…</div> : null}

      {d ? (
        <div className="card">
          <p className="cell-sub" role="status">{d.total === 0 ? 'Nenhum registro no filtro.' : `${d.total} registro${d.total === 1 ? '' : 's'}.`}</p>
          {d.total > 0 ? (
            <ResponsiveTable caption="Registros de auditoria">
              <THead>
                <TR><TH>Quando</TH><TH>Quem</TH><TH>Ação</TH><TH>Registro</TH><TH>Detalhes</TH><TH>IP</TH></TR>
              </THead>
              <TBody>
                {d.items.map((item) => (
                  <TR key={item.id}>
                    <TD label="Quando">{formatDateTime(item.createdAt)}</TD>
                    <TD label="Quem">{item.actorName || item.subject || 'Sistema'}</TD>
                    <TD label="Ação">{item.actionLabel}</TD>
                    <TD label="Registro">{entityLink(item)}</TD>
                    <TD label="Detalhes"><span className="audit-details">{describeDetails(item.details) || '—'}</span></TD>
                    <TD label="IP">{item.ip || '—'}</TD>
                  </TR>
                ))}
              </TBody>
            </ResponsiveTable>
          ) : null}
          {pages > 1 ? (
            <nav className="row" aria-label="Páginas" style={{ marginTop: 12 }}>
              <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>Anterior</button>
              <span>Página {page} de {pages}</span>
              <button type="button" className="btn btn-secondary btn-sm" disabled={page >= pages} onClick={() => setPage((n) => n + 1)}>Próxima</button>
            </nav>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
