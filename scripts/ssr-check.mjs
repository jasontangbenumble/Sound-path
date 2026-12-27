// SSR 冒烟测试：真实渲染指定模块，捕获运行时错误
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { createElement as h } from 'react';

const target = process.argv[2] || 'Membership';

const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

try {
  const mod = await vite.ssrLoadModule(`/src/modules/${target}.jsx`);
  const Comp = mod.default;
  // 需要 AppProvider 包裹（useApp 依赖 context）
  const appMod = await vite.ssrLoadModule('/src/store/AppContext.jsx');
  const AppProvider = appMod.AppProvider;

  const html = renderToString(h(AppProvider, null, h(Comp)));
  console.log(`✅ ${target} 渲染成功，输出 ${html.length} 字符`);
  // 校验关键内容
  const checks = ['会员', '开发者工具', '解锁 Plus'];
  for (const c of checks) {
    console.log(`   ${html.includes(c) ? '✓' : '✗'} 包含「${c}」`);
  }
} catch (e) {
  console.error(`❌ ${target} 渲染崩溃:`);
  console.error(e?.stack || e);
  process.exitCode = 1;
} finally {
  await vite.close();
}
