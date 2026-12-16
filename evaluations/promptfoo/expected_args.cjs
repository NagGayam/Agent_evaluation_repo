// Preserve numeric types when supplying the built-in matcher with per-case arguments.
module.exports = (_output, { vars }) => ({
  name: vars.expected_tool,
  args: vars.expected_arguments,
  mode: 'partial', // Allow optional arguments such as top_k.
});
