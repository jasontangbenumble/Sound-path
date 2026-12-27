// SSR 冒烟测试：渲染整个 App（含顶部导航）
import { createServer } from 'vite';
import { renderToString } from 'react-dom/server';
import { createElement as h } from 'react';

const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

try {
  const appMod = await vite.ssrLoadModule('/src/App.jsx');
  const html = renderToString(h(appMod.default));
  console.log(`App 渲染成功，输出 ${html.length} 字符`);
  console.log(`topnav: ${html.includes('topnav') ? 'OK' : 'MISS'}`);
  console.log(`nav-item: ${html.includes('nav-item') ? 'OK' : 'MISS'}`);
  console.log(`brand: ${html.includes('brand') ? 'OK' : 'MISS'}`);
  console.log(`声途: ${html.includes('声途') ? 'OK' : 'MISS'}`);
} catch (e) {
  console.error('崩溃:', e?.stack || e);
  process.exitCode = 1;
} finally {
  await vite.close();
}
