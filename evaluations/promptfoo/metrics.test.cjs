const test = require('node:test');
const assert = require('node:assert/strict');
const { execution, sequence, rubric } = require('./metrics.cjs');

const calls = [{ id: 'a', name: 'get_exchange_rate' }, { id: 'b', name: 'convert_currency' }];
const results = calls.map(({ id, name }) => ({ tool_call_id: id, name, status: 'success' }));
const grade = (rows, errors = []) => execution('', {
  providerResponse: { metadata: { tool_calls: calls, tool_results: rows, tool_errors: errors } },
}).pass;

test('execution links results by ID and tool, independently of sequence', () => {
  assert.equal(grade([...results].reverse()), true);
  assert.equal(grade(results.slice(1)), false);
  assert.equal(grade([results[0], results[0]]), false);
  assert.equal(grade([results[0], { ...results[1], status: 'error' }]), false);
  assert.equal(grade([results[0], { ...results[1], name: 'other' }]), false);
  assert.equal(grade(results, ['error']), false);
  assert.equal(execution('', {}).pass, false);
});

test('sequence requires both calls in order', () => {
  assert.deepEqual(sequence('', { vars: { expected_sequence: 'get_exchange_rate, convert_currency' } }),
    { mode: 'exact', steps: calls.map(call => call.name) });
});

test('rubric includes live evidence without unrelated trace metadata', () => {
  const text = rubric('', {
    vars: { question: 'Rate?', answer_criteria: 'Report the rate' },
    providerResponse: { metadata: { trace_id: 'private-id', tool_results: [{ content: '83.21' }] } },
  });
  assert.match(text, /83\.21/);
  assert.doesNotMatch(text, /private-id/);
});
