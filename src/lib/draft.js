/** Rascunhos de formulário em `sessionStorage`: valem só na aba e somem ao fechá-la ou sair da conta. */
const PREFIX = 'app193.rascunho.';

export function loadDraft(name) {
  try {
    const raw = sessionStorage.getItem(`${PREFIX}${name}`);
    const value = raw ? JSON.parse(raw) : null;
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

export function saveDraft(name, value) {
  try {
    sessionStorage.setItem(`${PREFIX}${name}`, JSON.stringify(value));
  } catch {
    /* sem armazenamento: o rascunho só existe enquanto a tela está aberta */
  }
}

export function clearDraft(name) {
  try {
    sessionStorage.removeItem(`${PREFIX}${name}`);
  } catch {
    /* nada a limpar */
  }
}

/** Apaga todos os rascunhos (ao sair da conta, para não deixar dados de chamados em computador compartilhado). */
export function clearAllDrafts() {
  try {
    Object.keys(sessionStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => sessionStorage.removeItem(key));
  } catch {
    /* nada a limpar */
  }
}
