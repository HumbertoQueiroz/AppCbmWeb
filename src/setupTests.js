import '@testing-library/jest-dom';
import { toHaveNoViolations } from 'jest-axe';

// expect(await axe(container)).toHaveNoViolations()
expect.extend(toHaveNoViolations);

// Formulários longos digitados com userEvent passam de 5 s quando a suíte roda em paralelo
jest.setTimeout(15000);
