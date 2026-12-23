import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

const root = path.resolve(__dirname, 'demo');

/** Deja la demo en un único HTML que se puede compartir o abrir sin servidor. */
function singleFile(): Plugin {
  return {
    name: 'gelob-demo-single-file',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const html = bundle['index.html'];
      if (html?.type !== 'asset') return;
      let source = String(html.source);
      for (const [name, item] of Object.entries(bundle)) {
        if (item.type === 'chunk') {
          const code = item.code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
          source = source.replace(new RegExp(`<script[^>]*${path.basename(name)}[^>]*></script>`), '');
          source = source.replace('</body>', () => `<script type="module">${code}</script></body>`);
          delete bundle[name];
        } else if (name.endsWith('.css')) {
          source = source.replace(new RegExp(`<link[^>]*${path.basename(name)}[^>]*>`), () => `<style>${item.source}</style>`);
          delete bundle[name];
        }
      }
      html.source = source;
    },
  };
}

export default defineConfig({
  root,
  plugins: [react(), tailwindcss(), singleFile()],
  resolve: {
    alias: {
      'firebase/app': path.join(root, 'firebaseApp.ts'),
      'firebase/auth': path.join(root, 'firebaseAuth.ts'),
      'firebase/firestore': path.join(root, 'firebaseFirestore.ts'),
    },
  },
  build: { outDir: path.resolve(__dirname, 'dist-demo'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 4000 },
});
