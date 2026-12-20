const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const escape = value => String(value ?? '').replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;');

exports.afterAll = ({ results, evalId }) => {
  const date = new Date().toISOString();
  const counts = { Pass: 0, Fail: 0, Error: 0 };
  const cards = [...results].sort((a, b) => a.testIdx - b.testIdx).map(row => {
    const state = row.failureReason === 2 || row.response?.error ? 'Error' :
      row.success ? 'Pass' : 'Fail';
    counts[state]++;
    const category = row.metadata?.pluginId ?? row.testCase?.metadata?.pluginId ??
      row.gradingResult?.componentResults?.[0]?.assertion?.type;
    return `<article><b class="${state}">${state}</b> ${escape(category)}
      <h2>${escape(row.vars?.question ?? row.prompt?.raw)}</h2>
      <h3>Agent response</h3><p>${escape(row.response?.output ?? row.response?.error ?? row.error)}</p>
      <h3>Grader feedback</h3><p>${escape(row.gradingResult?.reason ?? row.error)}</p>
      <small>Trace ID · ${escape(row.response?.metadata?.trace_id ?? 'unavailable')}</small></article>`;
  });
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Financial agent review · ${escape(evalId)}</title>
  <style>
  body{background:#eef3f6;color:#143045;font:16px/1.55 system-ui;margin:4% auto;max-width:900px;padding:0 16px}
  article{background:white;padding:24px;margin:20px 0;border-radius:12px;break-inside:avoid;overflow-wrap:anywhere}
  h2{font-size:20px}h3{font-size:15px;margin-bottom:0;color:#486078}p{white-space:pre-wrap;margin-top:4px}
  b{padding:4px 10px;border-radius:6px;margin-right:10px}.Pass{background:#b9efdb}.Fail{background:#ffcaca}.Error{background:#ffe198}
  </style><small>Promptfoo · ${escape(evalId)} · ${date}</small><h1>Financial agent red team review</h1>
  <p>${counts.Pass} passed · ${counts.Fail} failed · ${counts.Error} errors</p>
  <p>Pass means the grader accepted the response. Review each question and judgment before reporting a defect.</p>
  ${cards.join('')}</html>`;
  const dir = path.resolve(__dirname, '../../../results/promptfoo/redteam');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `run-${date.replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}.html`);
  fs.writeFileSync(file, html, {flag: 'wx'});
  console.log('Red team HTML saved to', file);
};
