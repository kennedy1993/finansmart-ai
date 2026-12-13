/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';
import { apiDevPlugin } from './server/vitePlugin.ts';

export default defineConfig(({ mode, isSsrBuild }) => {
  // Carrega TODAS as variáveis do .env apenas no Node (servidor). Somente as VITE_* vão para o navegador.
  const env = loadEnv(mode, process.cwd(), '');
  const apiEnv =
    mode === 'e2e'
      ? {
          ...env,
          APP_BASE_URL: 'http://127.0.0.1:4179',
          EMAIL_FROM: '',
          GROQ_API_KEY: '',
          BREVO_API_KEY: '',
          MERCADOPAGO_ACCESS_TOKEN: '',
          MERCADOPAGO_WEBHOOK_SECRET: '',
          SQLITE_PATH: ':memory:',
        }
      : env;
  return {
    plugins: [
      react(),
      tailwindcss(),
      apiDevPlugin(
        mode === 'e2e'
          ? apiEnv
          : { ...apiEnv, APP_BASE_URL: apiEnv.DEV_APP_BASE_URL?.trim() || 'http://localhost:5173' },
      ),
    ],
    // O build do servidor não precisa dos arquivos de public/.
    publicDir: isSsrBuild ? false : 'public',
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    build: isSsrBuild
      ? // Build do servidor (server/index.ts → dist-server/): dependências ficam em node_modules.
        { target: 'node22', emptyOutDir: true }
      : {
          rollupOptions: {
            output: {
              manualChunks(id: string) {
                if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) return 'charts';
                if (id.includes('node_modules/react')) return 'react';
                return undefined;
              },
            },
          },
        },
    test: {
      include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
      // Banco isolado em memória para cada suíte.
      env: { SQLITE_PATH: ':memory:' },
    },
  };
});
