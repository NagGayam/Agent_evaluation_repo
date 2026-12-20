import json
from tempfile import TemporaryDirectory
from types import SimpleNamespace as Record
import unittest

from evaluations.local_results import save_results


class ReportTest(unittest.TestCase):
    def test_both_formats(self):
        for suite in ("ragas", "deepeval"):
            with self.subTest(suite=suite), TemporaryDirectory() as directory:
                sources = [Record(id=str(i), metadata={}, input="<script>₹</script>",
                                  expected_output={"reference": "answer"}) for i in range(3)]
                items = [
                    Record(item=source, trace_id="trace-id", output={"response": "answer"},
                           evaluations=[Record(name="quality", value=value, comment=None),
                                        Record(name="quality_status", value=status, comment=None)])
                    for source, value, status in zip(sources, [1, 0], ["PASS", "FAIL"])
                ]
                run = Record(run_name="sample", item_results=items, experiment_id="test",
                             experiment_url="https://example.org/run")
                options = dict(suite=suite, started_at="test", revision={}, thresholds={"quality": 0.8},
                               threshold_version="v1", dataset_name="test", output_dir=directory)
                path = save_results(run, sources, **options)
                report = json.loads(path.read_text(encoding="utf-8"))
                self.assertEqual(report["suite"], suite)
                self.assertEqual(report["summary"]["items"]["pass_rate"], 1 / 3)
                html = path.with_suffix(".html").read_text(encoding="utf-8")
                self.assertIn("33.3% passed", html)
                self.assertIn("1 passed · 1 failed · 1 errors", html)
                self.assertIn("&lt;script&gt;₹&lt;/script&gt;", html)
                self.assertIn("trace-id", html)
                self.assertIn("Metric result missing", html)
                with self.assertRaises(FileExistsError):
                    save_results(run, sources, **options)
