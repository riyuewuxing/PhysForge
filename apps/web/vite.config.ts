import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, transformWithEsbuild, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const MIME_MAP: Record<string, string> = {
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.json': 'application/json; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

function copyDirRecursive(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const normalizedBasePath = (() => {
  const raw = process.env.VITE_BASE_PATH?.trim() || '/';
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
})();

/**
 * 将 @excalidraw/excalidraw 本地字体与语言包映射至 ${base}excalidraw-assets/，彻底消除运行时外网 CDN 请求
 */
function excalidrawOfflineAssetsPlugin(): Plugin {
  const excalidrawProdDir = path.resolve(
    __dirname,
    'node_modules/@excalidraw/excalidraw/dist/prod'
  );
  const distAssetsDir = path.resolve(__dirname, 'dist/excalidraw-assets');
  const baseAssetPrefix = `${normalizedBasePath}excalidraw-assets/`;

  const serveMiddleware = (
    req: { url?: string },
    res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b?: Buffer) => void },
    next: () => void
  ) => {
    const rawUrl = req.url?.split('?')[0];
    if (
      !rawUrl ||
      (!rawUrl.startsWith(baseAssetPrefix) && !rawUrl.startsWith('/excalidraw-assets/'))
    ) {
      next();
      return;
    }
    const rel = rawUrl.startsWith(baseAssetPrefix)
      ? rawUrl.slice(baseAssetPrefix.length)
      : rawUrl.slice('/excalidraw-assets/'.length);
    const candidate = path.resolve(excalidrawProdDir, rel);
    if (!candidate.startsWith(excalidrawProdDir) || !fs.existsSync(candidate)) {
      next();
      return;
    }
    const stat = fs.statSync(candidate);
    if (!stat.isFile()) {
      next();
      return;
    }
    const ext = path.extname(candidate).toLowerCase();
    res.setHeader('Content-Type', MIME_MAP[ext] ?? 'application/octet-stream');
    res.end(fs.readFileSync(candidate));
  };

  return {
    name: 'physforge-excalidraw-offline-assets',
    configureServer(server) {
      server.middlewares.use(serveMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveMiddleware);
    },
    closeBundle() {
      copyDirRecursive(path.join(excalidrawProdDir, 'fonts'), path.join(distAssetsDir, 'fonts'));
      copyDirRecursive(
        path.join(excalidrawProdDir, 'locales'),
        path.join(distAssetsDir, 'locales')
      );
    }
  };
}

/** Produce a self-contained offline tool using the exact same crypto module as the app. */
function aiVaultOfflineToolPlugin(): Plugin {
  return {
    name: 'physforge-ai-vault-offline-tool',
    async generateBundle() {
      const root = path.resolve(__dirname, 'src/security');
      const sourcePath = path.join(root, 'aiVault.ts');
      const core = await transformWithEsbuild(fs.readFileSync(sourcePath, 'utf8'), sourcePath, {
        loader: 'ts', format: 'esm', target: 'es2022'
      });
      const script = core.code + '\n' + fs.readFileSync(path.join(root, 'aiVaultTool.js'), 'utf8');
      if (/<\/script/i.test(script)) throw new Error('Unsafe offline script delimiter');
      const hash = createHash('sha256').update(script).digest('base64');
      const template = fs.readFileSync(path.join(root, 'aiVaultTool.html'), 'utf8');
      this.emitFile({ type: 'asset', fileName: 'ai-vault.html',
        source: template.replace('__SCRIPT_HASH__', hash).replace('__SCRIPT__', () => script) });
    }
  };
}

/**
 * Temporary, version-bound SDK compatibility patch. See upstream #12679/#12684.
 * Change only App's lifecycle registration; the helper's returned remover
 * continues to close over the same event name and handler. Never monkey-patch
 * browser event APIs or relax Permissions-Policy in the running application.
 * Remove after adopting an upstream stable release with this fix.
 */
function excalidrawPagehidePlugin(): Plugin {
  const root=fs.realpathSync(path.resolve(__dirname,'node_modules/@excalidraw/excalidraw'));
  const version=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;
  if(version!=='0.18.1')throw new Error('Review Excalidraw pagehide patch for SDK '+version);
  const target=/(?:[$\w]+\.UNLOAD|["']unload["'])(?:\s*\/\*[^*]*\*\/)?(?=\s*,\s*this\.onUnload\b)/g;
  const files=new Map<string,string>();
  function scan(dir:string):void{
    if(!fs.existsSync(dir))return;
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
      const file=path.join(dir,entry.name);
      if(entry.isDirectory())scan(file);
      else if(entry.isFile()&&/\.(?:m?js)$/.test(entry.name)){
        const code=fs.readFileSync(file,'utf8'),matches=[...code.matchAll(target)];
        if(matches.length){
          if(matches.length!==1)throw new Error('Ambiguous Excalidraw lifecycle site: '+file);
          files.set(fs.realpathSync(file),matches[0]![0]);
        }
      }
    }
  }
  for(const variant of ['prod','dev']){
    const before=files.size;
    scan(path.join(root,'dist',variant));
    if(variant==='prod'&&files.size-before!==1)throw new Error('Expected exactly one published SDK lifecycle site in dist/prod, found '+(files.size-before));
    if(variant==='dev'&&fs.existsSync(path.join(root,'dist',variant))&&files.size-before!==1)throw new Error('Expected exactly one SDK lifecycle site in dist/dev, found '+(files.size-before));
  }
  const seen=new Set<string>();
  const identify=(id:string)=>{
    const filename=id.split('?')[0]!;
    if(!filename.replace(/\\/g,'/').includes('/@excalidraw/excalidraw/')||!fs.existsSync(filename))return undefined;
    const real=fs.realpathSync(filename);
    return files.has(real)?real:undefined;
  };
  function patch(code:string,file:string):string{
    const hits=[...code.matchAll(target)];
    if(hits.length!==1||hits[0]![0]!==files.get(file))throw new Error('Excalidraw lifecycle source changed: '+file);
    seen.add(file);
    console.info('[physforge] Excalidraw 0.18.1 pagehide patch: '+path.relative(root,file));
    return code.replace(target,'"pagehide"');
  }
  return {
    name:'physforge-excalidraw-pagehide',
    enforce:'pre',
    // Vite dev dependency optimization otherwise bypasses ordinary transforms.
    config(){
      return {optimizeDeps:{esbuildOptions:{plugins:[{
        name:'physforge-excalidraw-pagehide',
        setup(build){
          build.onLoad({filter:/\.(?:m?js)$/},args=>{
            const file=identify(args.path);
            if(!file)return undefined;
            return {contents:patch(fs.readFileSync(file,'utf8'),file),loader:'js',resolveDir:path.dirname(file)};
          });
        }
      }]}}};
    },
    transform(code,id){
      const file=identify(id);
      if(!file)return null;
      return {code:patch(code,file),map:null};
    },
    buildEnd(error){
      if(!error&&!seen.size&&this.meta.watchMode===false) this.error('Excalidraw pagehide patch did not reach the bundle');
    }
  };
}

export default defineConfig({
  define: { __PHYSFORGE_E02_OWNER_VIEWPORT__: 'true' },
  base: normalizedBasePath,
  plugins: [
    react(),
    tailwindcss(),
    excalidrawPagehidePlugin(),
    excalidrawOfflineAssetsPlugin(),
    aiVaultOfflineToolPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'PhysForge 高中物理可视化教学工作台',
        short_name: 'PhysForge',
        description: '离线优先、高数值精度高中物理仿真与白板批注平台',
        theme_color: '#0b1628',
        background_color: '#0b1628',
        display: 'standalone',
        start_url: normalizedBasePath,
        scope: normalizedBasePath,
        icons: [
          {
            src: './icon.svg',
            sizes: 'any',
            type: 'image/svg+xml'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,svg,png,json}'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024
      }
    })
  ],
  worker: {
    format: 'es'
  },
  server: {
    port: 5173
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/katex/') || id.includes('\\node_modules\\katex\\')) {
            return 'vendor-katex';
          }
          return undefined;
        }
      }
    }
  }
});
