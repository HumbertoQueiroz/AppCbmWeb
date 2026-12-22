import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PriorityBadge, StatusBadge } from '../components/badges';
import { SelectField, TextField } from '../components/fields';
import { usePageTitle } from '../components/Layout';
import RefreshError from '../components/RefreshError';
import { ResponsiveTable, TBody, TD, TH, THead, TR } from '../components/table';
import { useFetch } from '../hooks/useFetch';
import { api } from '../lib/api';
import {
  OCCURRENCE_TYPES,
  URGENCY_TEXT,
  dayEndISO,
  dayProblem,
  dayStartISO,
  elapsedSince,
  formatDateTime,
  formatPhone,
  placeText,
} from '../lib/format';

const STATUS_OPTIONS = [
  ['open', 'Abertas'],
  ['REGISTRADO', 'Aguardando despacho'],
  ['ATENDENDO', 'Em atendimento'],
  ['FINALIZADO', 'Encerradas'],
  ['CANCELADA', 'Canceladas'],
  ['DUPLICADA', 'Duplicadas'],
  ['all', 'Todas'],
];

const PAGE_SIZE = 25;
const SEARCH_MAX = 100;

export default function OccurrenceList() {
  usePageTitle('Ocorrências');
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || 'open';
  const type = params.get('type') || '';
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const q = params.get('q') || '';
  const page = Math.max(1, Math.floor(Number(params.get('page'))) || 1);

  const [search, setSearch] = useState(q);
  const [now, setNow] = useState(Date.now());
  const [newIds, setNewIds] = useState([]);
  const seen = useRef(null);
  const searchRef = useRef(null);

  // Data com ano de 5 ou 6 dígitos (o campo aceita) ou impossível: erro no campo, sem consultar a API
  const fromProblem = dayProblem(from);
  const toProblem = dayProblem(to);
  const datesOk = !fromProblem && !toProblem;
  const hasFilters = status !== 'open' || Boolean(type || from || to || q);

  const update = useCallback(
    (changes) => {
      const next = new URLSearchParams(params);
      Object.entries({ page: '1', ...changes }).forEach(([key, value]) => {
        if (value) next.set(key, value);
        else next.delete(key);
      });
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  const clearFilters = () => {
    setSearch('');
    setParams(new URLSearchParams(), { replace: true });
    if (searchRef.current) searchRef.current.focus(); // o botão some: o foco não pode se perder
  };

  // Busca com atraso para não consultar a cada tecla
  useEffect(() => {
    if (search === q) return undefined;
    const timer = setTimeout(() => update({ q: search }), 400);
    return () => clearTimeout(timer);
  }, [search, q, update]);

  // Atalho "/" leva o foco à busca
  useEffect(() => {
    const onKey = (event) => {
      const tag = (event.target.tagName || '').toLowerCase();
      if (event.key === '/' && !['input', 'select', 'textarea'].includes(tag)) {
        event.preventDefault();
        if (searchRef.current) searchRef.current.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Atualiza os tempos decorridos sem nova consulta
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const key = [status, type, from, to, q, page].join('|');
  useEffect(() => {
    seen.current = null;
    setNewIds([]);
  }, [key]);

  const onData = useCallback((data) => {
    const ids = data.items.map((item) => item.id);
    if (seen.current) {
      const fresh = data.items.filter((i) => !seen.current.has(i.id) && i.statusOccurrence === 'REGISTRADO').map((i) => i.id);
      if (fresh.length) setNewIds((current) => [...new Set([...current, ...fresh])]);
    }
    seen.current = new Set(ids);
  }, []);

  const { data, error, loading, reload, updatedAt, stale } = useFetch(
    (signal) =>
      api('/occurrences', {
        query: { status, type, q: q.trim(), from: dayStartISO(from), to: dayEndISO(to), page, pageSize: PAGE_SIZE },
        signal,
      }),
    [key],
    { interval: 20000, onData, enabled: datesOk },
  );

  const onTableKeyDown = (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const links = [...event.currentTarget.querySelectorAll('a[data-row-link]')];
    const index = links.indexOf(document.activeElement);
    if (index === -1) return;
    event.preventDefault();
    const next = links[index + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next) next.focus();
  };

  // Erro de uma nova consulta não pode vir junto da lista da consulta anterior (resultado de outra busca)
  const failed = datesOk && error && (!data || stale);
  const shown = datesOk && data && !failed ? data : null;
  const items = shown ? shown.items : [];
  const totalPages = shown ? Math.max(1, Math.ceil(shown.total / PAGE_SIZE)) : 1;
  const counts = data ? data.counts : null;
  const countsText = counts
    ? `${counts.open} em aberto · ${counts.registrado} aguardando despacho · ${counts.atendendo} em atendimento`
    : 'Carregando…';

  return (
    <>
      <div className="page-head">
        <div className="grow">
          <h1>Ocorrências</h1>
          <p className="page-sub">
            {/* Só as contagens são anunciadas; o horário da atualização mudaria a cada 20 s e seria lido sem parar */}
            <span role="status" aria-live="polite">{countsText}</span>
            {updatedAt
              ? ` · atualizado às ${updatedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
              : ''}
          </p>
        </div>
        <Link className="btn btn-primary" to="/nova-ocorrencia">Nova ocorrência</Link>
      </div>

      <form className="card filters" role="search" aria-label="Filtrar ocorrências" onSubmit={(e) => e.preventDefault()} style={{ marginBottom: 16 }}>
        <SelectField label="Situação" value={status} onChange={(e) => update({ status: e.target.value === 'open' ? '' : e.target.value })}>
          {STATUS_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        <SelectField label="Tipo" value={type} onChange={(e) => update({ type: e.target.value })}>
          <option value="">Todos os tipos</option>
          {OCCURRENCE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </SelectField>
        <TextField label="De" type="date" value={from} max={to && !toProblem ? to : undefined} onChange={(e) => update({ from: e.target.value })} error={fromProblem} />
        <TextField label="Até" type="date" value={to} min={from && !fromProblem ? from : undefined} onChange={(e) => update({ to: e.target.value })} error={toProblem} />
        <div className="field" style={{ gridColumn: 'span 2' }}>
          <label htmlFor="busca">Buscar</label>
          <input
            id="busca"
            ref={searchRef}
            className="input"
            type="search"
            placeholder="Número, rua, bairro, nome ou descrição  (atalho: /)"
            value={search}
            maxLength={SEARCH_MAX}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {hasFilters ? (
          <div className="field filters-clear">
            <button type="button" className="btn btn-secondary" onClick={clearFilters}>Limpar filtros</button>
          </div>
        ) : null}
      </form>

      {!datesOk ? (
        <div className="alert alert-warning" role="status" style={{ marginBottom: 12 }}>
          <span className="grow">Corrija as datas do filtro para ver as ocorrências.</span>
        </div>
      ) : null}
      {failed ? (
        <div className="alert alert-danger" role="alert">
          <span className="grow">{error.message}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>Tentar de novo</button>
        </div>
      ) : null}
      {datesOk && error && !failed ? <RefreshError error={error} onRetry={reload} shown="a última lista carregada" /> : null}

      <div className="card">
        {datesOk && loading && !data ? (
          <div aria-busy="true" className="stack" style={{ gap: 12 }}>
            <span className="sr-only" role="status">Carregando ocorrências…</span>
            {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 32 }} aria-hidden="true" />)}
          </div>
        ) : null}

        {shown && items.length === 0 ? (
          <div className="empty">
            <strong>{hasFilters ? 'Nenhuma ocorrência encontrada' : 'Nenhuma ocorrência aberta'}</strong>
            {hasFilters
              ? 'Ajuste os filtros para ampliar a busca.'
              : 'Quando um cidadão acionar o aplicativo, ela aparece aqui sozinha.'}
          </div>
        ) : null}

        {items.length > 0 ? (
          <ResponsiveTable caption="Lista de ocorrências, da mais urgente para a menos urgente" wrapProps={{ onKeyDown: onTableKeyDown }}>
            <THead>
              <TR>
                <TH>Nº</TH>
                <TH>Aberta há</TH>
                <TH>Tipo</TH>
                <TH>Local</TH>
                <TH>Vítimas</TH>
                <TH>Solicitante</TH>
                <TH>Situação</TH>
                <TH>Viaturas</TH>
                <TH hidden>Ações</TH>
              </TR>
            </THead>
            <TBody>
              {items.map((o) => {
                const open = o.statusOccurrence === 'REGISTRADO' || o.statusOccurrence === 'ATENDENDO';
                const wait = elapsedSince(o.createdAt, now);
                const vehicles = o.responses ? o.responses.flatMap((r) => r.vehicles.map((v) => v.prefix || v.placa)) : [];
                const place = placeText(o);
                return (
                  <TR key={o.id} className={`prio-${open && !o.isTrote ? o.priority : 'BAIXA'} ${newIds.includes(o.id) ? 'is-new' : ''}`}>
                    <TD label="Nº">
                      <div>
                        <span className="cell-main">#{o.id}</span>
                        <div><PriorityBadge priority={open ? o.priority : null} /></div>
                      </div>
                    </TD>
                    <TD label="Aberta há">
                      {open ? (
                        <div>
                          <span className={`elapsed-${wait.level}`}>{wait.text}</span>
                          {URGENCY_TEXT[wait.level] ? <span className="sr-only"> ({URGENCY_TEXT[wait.level]})</span> : null}
                          <div className="cell-sub">{formatDateTime(o.createdAt)}</div>
                        </div>
                      ) : <span className="cell-sub">{formatDateTime(o.createdAt)}</span>}
                    </TD>
                    <TD label="Tipo"><span className="cell-main">{o.natOco}</span></TD>
                    <TD label="Local"><span className="clamp" title={place}>{place}</span></TD>
                    <TD label="Vítimas">
                      {o.hasVictim ? (
                        <div>
                          <strong>{o.victimsQuantity}</strong>
                          <div className="cell-sub">{o.conditionVictim}</div>
                        </div>
                      ) : 'Não'}
                    </TD>
                    <TD label="Solicitante">
                      <div>
                        <span className="cell-main">{o.informant.name}</span>
                        <div className="cell-sub">{formatPhone(o.informant.phone)}</div>
                      </div>
                    </TD>
                    <TD label="Situação">
                      <div>
                        <StatusBadge status={o.statusOccurrence} />
                        {o.isTrote ? <div><span className="badge badge-warning">Trote</span></div> : null}
                        {o.cancelRequestedAt && open ? <div><span className="badge badge-warning">Pediu cancelamento</span></div> : null}
                        {o.possibleDuplicateOfId && o.statusOccurrence === 'REGISTRADO' ? <div><span className="badge badge-warning">Possível duplicada</span></div> : null}
                      </div>
                    </TD>
                    <TD label="Viaturas">{vehicles.length ? vehicles.join(', ') : '—'}</TD>
                    <TD className="cell-actions">
                      <Link
                        className="btn btn-primary btn-sm"
                        to={`/ocorrencias/${o.id}`}
                        data-row-link
                        aria-label={`Abrir ocorrência ${o.id}, ${o.natOco}`}
                      >
                        Abrir
                      </Link>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </ResponsiveTable>
        ) : null}

        {shown && shown.total > PAGE_SIZE ? (
          <nav className="pager" aria-label="Paginação">
            <span>{shown.total} ocorrências · página {page} de {totalPages}</span>
            <span className="row">
              <button type="button" className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Anterior</button>
              <button type="button" className="btn btn-secondary btn-sm" disabled={page >= totalPages} onClick={() => update({ page: String(page + 1) })}>Próxima</button>
            </span>
          </nav>
        ) : null}
      </div>
    </>
  );
}
