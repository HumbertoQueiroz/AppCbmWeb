/* Os papéis abaixo parecem redundantes, mas não são: no modo cartão o CSS usa display:block e o
   navegador deixa de tratar o elemento como parte de uma tabela. */
/* eslint-disable jsx-a11y/no-redundant-roles */
import React from 'react';

/**
 * Tabela que vira lista de cartões em telas estreitas. No modo cartão o CSS usa
 * `display: block`, que faz o navegador perder o papel de tabela para o leitor de tela:
 * por isso os papéis (table, rowgroup, row, columnheader, cell) são declarados aqui.
 * `wrapProps` vai para o contêiner de rolagem (ex.: onKeyDown).
 */
export function ResponsiveTable({ caption, children, wrapProps }) {
  return (
    <div className="table-wrap" {...wrapProps}>
      <table className="table responsive-table" role="table">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

export const THead = ({ children }) => <thead role="rowgroup">{children}</thead>;
export const TBody = ({ children }) => <tbody role="rowgroup">{children}</tbody>;
export const TR = ({ children, ...props }) => <tr role="row" {...props}>{children}</tr>;

/** Cabeçalho de coluna; `hidden` esconde o texto visualmente (coluna de ações). */
export const TH = ({ children, hidden }) => (
  <th scope="col" role="columnheader">{hidden ? <span className="sr-only">{children}</span> : children}</th>
);

/** Célula; `label` vira o rótulo da coluna no modo cartão (data-label). */
export const TD = ({ label, children, ...props }) => (
  <td role="cell" data-label={label} {...props}>{children}</td>
);
