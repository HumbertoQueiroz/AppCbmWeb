import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Leva o foco ao primeiro campo inválido de um formulário depois de um envio com erro.
 * Uso: `const [formRef, focusFirstError] = useFocusOnError();` coloque `ref={formRef}` no
 * <form> e chame `focusFirstError()` junto com o `setErrors(...)`: o foco só é movido depois
 * que a tela marca os campos com aria-invalid.
 */
export function useFocusOnError() {
  const ref = useRef(null);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    if (request === 0 || !ref.current) return;
    const target = ref.current.querySelector('[aria-invalid="true"]');
    if (target && typeof target.focus === 'function') target.focus();
  }, [request]);

  const focusFirstError = useCallback(() => setRequest((n) => n + 1), []);
  return [ref, focusFirstError];
}
