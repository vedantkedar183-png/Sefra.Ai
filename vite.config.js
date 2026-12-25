import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const SAVED_META = path.join(PUBLIC_DIR, 'saved-portrait.json');

function savePortraitPlugin() {
  return {
    name: 'dreamscape-save-portrait',
    configureServer(server) {
      server.middlewares.use('/api/portrait', (req, res, next) => {
        if (req.method === 'GET') {
          res.setHeader('Content-Type', 'application/json');
          if (fs.existsSync(SAVED_META)) {
            res.end(fs.readFileSync(SAVED_META, 'utf-8'));
          } else {
            res.end(JSON.stringify({ exists: false }));
          }
          return;
        }

        if (req.method === 'POST') {
          const chunks = [];
          req.on('data', (chunk) => chunks.push(chunk));
          req.on('end', () => {
            try {
              const payload = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
              const { dataUrl, fileName } = payload || {};
              if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
                res.statusCode = 400;
                res.end(JSON.stringify({ ok: false, error: 'Invalid image data URL.' }));
                return;
              }

              const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
              if (!match) {
                res.statusCode = 400;
                res.end(JSON.stringify({ ok: false, error: 'Unsupported image format.' }));
                return;
              }

              fs.mkdirSync(PUBLIC_DIR, { recursive: true });
              const rawExt = match[1].toLowerCase();
              const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
              const outName = `saved-portrait.${ext}`;
              const outPath = path.join(PUBLIC_DIR, outName);

              // Remove any older saved-portrait.* with a different extension
              for (const oldExt of ['png', 'jpg', 'webp']) {
                const oldFile = path.join(PUBLIC_DIR, `saved-portrait.${oldExt}`);
                if (oldFile !== outPath && fs.existsSync(oldFile)) {
                  fs.unlinkSync(oldFile);
                }
              }

              fs.writeFileSync(outPath, Buffer.from(match[2], 'base64'));
              const meta = {
                exists: true,
                url: `/${outName}`,
                fileName: fileName || outName,
                savedAt: new Date().toISOString(),
              };
              fs.writeFileSync(SAVED_META, JSON.stringify(meta, null, 2), 'utf-8');

              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true, ...meta }));
            } catch (err) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: false, error: String(err.message || err) }));
            }
          });
          return;
        }

        if (req.method === 'DELETE') {
          try {
            for (const ext of ['png', 'jpg', 'webp']) {
              const f = path.join(PUBLIC_DIR, `saved-portrait.${ext}`);
              if (fs.existsSync(f)) fs.unlinkSync(f);
            }
            if (fs.existsSync(SAVED_META)) fs.unlinkSync(SAVED_META);
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true }));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: String(err.message || err) }));
          }
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), savePortraitPlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    open: false,
  },
});
