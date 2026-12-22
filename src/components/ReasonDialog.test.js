import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import ReasonDialog from './ReasonDialog';

function setup(props = {}) {
  const onSubmit = jest.fn(async () => {});
  const onClose = jest.fn();
  render(
    <ReasonDialog
      open
      title="Marcar como trote"
      label="Motivo"
      confirmLabel="Marcar como trote"
      maxLength={500}
      onClose={onClose}
      onSubmit={onSubmit}
      {...props}
    />,
  );
  const dialog = screen.getByRole('dialog', { name: 'Marcar como trote' });
  return { dialog, onSubmit, onClose, field: within(dialog).getByLabelText(/Motivo/), user: userEvent.setup() };
}

describe('ReasonDialog (motivos e descrições)', () => {
  it('trote e cancelamento: limite de 500 caracteres no campo e contador "x/500"', async () => {
    const { dialog, field, user } = setup({ maxLength: 500 });
    expect(field).toHaveAttribute('maxlength', '500');
    expect(within(dialog).getByText('0/500')).toBeInTheDocument();
    await user.type(field, 'Chamado falso');
    expect(within(dialog).getByText('13/500')).toBeInTheDocument();
  });

  it('encerrar e reabrir: limite de 2000 caracteres e contador "x/2000"', () => {
    const { dialog, field } = setup({ maxLength: 2000 });
    expect(field).toHaveAttribute('maxlength', '2000');
    expect(within(dialog).getByText('0/2000')).toBeInTheDocument();
  });

  it('o contador faz parte da descrição do campo (leitor de tela)', () => {
    const { dialog, field } = setup();
    const counter = within(dialog).getByText('0/500');
    expect(field.getAttribute('aria-describedby').split(' ')).toContain(counter.id);
  });

  it('abaixo do mínimo mostra "Descreva em pelo menos 3 caracteres." e não envia', async () => {
    const { dialog, field, onSubmit, user } = setup();
    await user.type(field, 'ab');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como trote' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Descreva em pelo menos 3 caracteres.');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('o mínimo vale por uso', async () => {
    const { dialog, field, onSubmit, user } = setup({ minLength: 5 });
    await user.type(field, 'abcd');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como trote' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Descreva em pelo menos 5 caracteres.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('texto só de espaços ou de caracteres invisíveis conta como vazio', async () => {
    const { dialog, field, onSubmit, user } = setup();
    await user.type(field, '   ​​​  ');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como trote' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Descreva em pelo menos 3 caracteres.');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('com texto suficiente envia o texto limpo', async () => {
    const { dialog, field, onSubmit, user } = setup();
    await user.type(field, '  Ligação falsa de um menino  ');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como trote' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('Ligação falsa de um menino'));
  });

  it('mostra no campo a mensagem do servidor quando o envio falha', async () => {
    const onSubmit = jest.fn(async () => {
      throw new Error('O motivo deve ter no máximo 500 caracteres.');
    });
    const { dialog, field, user } = setup({ onSubmit });
    await user.type(field, 'Motivo qualquer');
    await user.click(within(dialog).getByRole('button', { name: 'Marcar como trote' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('O motivo deve ter no máximo 500 caracteres.');
  });

  it('o foco começa no campo de texto', () => {
    const { field } = setup();
    expect(field).toHaveFocus();
  });
});
