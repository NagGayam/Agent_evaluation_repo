const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

// Treat all model output and grading text as untrusted plain text.
const escape = value => String(value ?? '').replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const badge = status => `<b class="${status}">${status}</b>`;
// Promptfoo also puts assertion failure reasons in row.error.
const status = row => row.failureReason === 2 || row.response?.error ? 'Error' :
  row.success ? 'Pass' : 'Fail';

exports.afterAll = ({ results, evalId, suite }) => {
  const now = new Date().toISOString();
  const names = suite.defaultTest.assert.map(a => a.metric);
  const rows = [...results].sort((a, b) => a.testIdx - b.testIdx);
  const count = state => rows.filter(row => status(row) === state).length;
  const body = rows.map((row, index) => {
    const checks = row.gradingResult?.componentResults ?? [];
    const question = row.vars?.question ?? row.testCase?.vars?.question ?? row.prompt?.raw;
    const cells = names.map(name => {
      const check = checks.find(item => item.assertion?.metric === name);
      return `<td>${check ? badge(check.pass ? 'Pass' : 'Fail') : '—'}</td>`;
    });
    const reasons = checks.map(c => `<dt>${escape(c.assertion?.metric)} · ${escape(c.score)}</dt>
      <dd>${escape(c.reason)}</dd>`).join('');
    return `<tr><th scope="row">${index + 1}. ${escape(question)}</th>
      <td>${badge(status(row))}</td>${cells.join('')}</tr>
      <tr><td colspan="${names.length + 2}"><details><summary>Answer and grading reasons</summary>
      <pre>${escape(row.response?.output || row.error || row.gradingResult?.reason)}</pre>
      <dl>${reasons}</dl></details></td></tr>`;
  }).join('');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Financial agent · ${escape(evalId)}</title>
  <style>
  body{margin:4%;background:#f4f7fa;color:#18334a;font:16px/1.5 system-ui}
  h1{margin:0}header{color:#426077}main{overflow:auto;background:white;border-radius:12px}
  table{border-collapse:collapse;width:100%;font-size:14px}th,td{padding:12px;text-align:left}
  thead{background:#18334a;color:white}th[scope]{min-width:240px}
  td[colspan]{border-bottom:1px solid #ccd9e1;padding-top:0}
  b{padding:3px 8px;border-radius:6px}.Pass{background:#d4f5e8;color:#075c43}
  .Fail{background:#ffe2e1;color:#942221}.Error{background:#ffedc9;color:#864000}
  summary{cursor:pointer;color:#145c96}pre,dd{white-space:pre-wrap;overflow-wrap:anywhere;max-width:80vw;font:inherit}
  dt{font-weight:bold}dd{margin:0 0 10px}
  </style><header>Promptfoo · ${escape(evalId)} · ${now}</header>
  <h1>Financial MCP agent</h1>
  <p>Cases evaluated: ${rows.length} · ${count('Pass')} passed · ${count('Fail')} failed · ${count('Error')} errors</p>
  <main><table><thead><tr><th>Question</th><th>Overall</th>
  ${names.map(name => `<th>${escape(name)}</th>`).join('')}</tr></thead>
  <tbody>${body}</tbody></table></main><p>— No check recorded. Review trace availability before attributing failures to the agent.</p></html>`;
  const dir = path.resolve(__dirname, '../../results/promptfoo/functional');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `run-${now.replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}.html`);
  fs.writeFileSync(file, html, { flag: 'wx' });
  console.log('HTML report saved to', file);
};
