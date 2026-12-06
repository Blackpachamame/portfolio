// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  site: 'https://marcostravaglini-portfolio.vercel.app',
  integrations: [
    {
      name: 'portfolio-reveal-experiment',
      hooks: {
        'astro:config:setup': ({ command, injectRoute }) => {
          if (command === 'dev') {
            injectRoute({
              pattern: '/experimentos/revelado-perfil',
              entrypoint: './src/experiments/pictorial-reveal/Preview.astro',
            });
          }
        },
      },
    },
  ],
});
