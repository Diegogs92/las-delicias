import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    // El alias va como regex anclada a `@/` y no como el string `'@'`: Vite
    // matchea los alias string por prefijo, asi que `'@'` tambien reescribe
    // los paquetes scoped (`@vitest/expect` -> `<raiz>/vitest/expect`) y todo
    // el runner explota antes de correr un test.
    alias: [{ find: /^@\//, replacement: `${raiz}/` }],
  },
  test: {
    // Por ahora solo se testea logica pura (lib/). Cuando entren componentes
    // hay que sumar jsdom y @testing-library/react.
    environment: 'node',
    include: ['lib/**/*.test.ts'],
  },
});
