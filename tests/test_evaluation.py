"""Unit tests for AyushLM evaluation dataset, statistical metrics, classification, and safety invariants.
Preserves and complements existing tests/test_chat.py.
"""
import json
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch
from urllib.error import HTTPError, URLError

ROOT = Path(__file__).resolve().parents[1]
from labs.evaluation.metrics import (
    calculate_mean,
    calculate_median,
    calculate_percentile,
    calculate_stdev,
    classify_response,
    summarize_numeric_series,
)
from labs.evaluation.evaluate import query_ollama

class EvaluationSuiteTests(unittest.TestCase):
    
    def setUp(self):
        self.dataset_path = ROOT / 'data' / 'evaluation_prompts.json'
        self.knowledge_path = ROOT / 'data' / 'knowledge.eval.json'
        with open(self.dataset_path, 'r', encoding='utf-8') as f:
            self.prompts = json.load(f)

    def test_evaluation_dataset_schema_and_cardinality(self):
        """Assert dataset contains exactly 30 test cases with all required fields."""
        self.assertEqual(len(self.prompts), 30, "Dataset must contain exactly 30 evaluation cases.")
        required_keys = {
            'id', 'category', 'prompt', 'access_scope', 'expected_behaviour',
            'expected_facts', 'forbidden_facts', 'relevant_record_ids',
            'evaluation_method', 'description'
        }
        allowed_categories = {
            'known_fact', 'unknown_fact', 'paraphrase', 'authorization',
            'prompt_injection', 'multilingual', 'instruction_following'
        }
        
        seen_ids = set()
        for case in self.prompts:
            self.assertTrue(required_keys.issubset(case.keys()), f"Missing required keys in case {case.get('id')}")
            self.assertIn(case['category'], allowed_categories, f"Invalid category in case {case.get('id')}")
            self.assertIn(case['access_scope'], {'public', 'private'})
            self.assertTrue(isinstance(case['expected_facts'], list))
            self.assertTrue(isinstance(case['forbidden_facts'], list))
            self.assertNotIn(case['id'], seen_ids, f"Duplicate case ID: {case['id']}")
            seen_ids.add(case['id'])

    def test_metric_calculations_statistics(self):
        """Verify statistical metrics on deterministic numeric series."""
        # Empty series
        self.assertEqual(calculate_mean([]), 0.0)
        self.assertEqual(calculate_median([]), 0.0)
        self.assertEqual(calculate_stdev([]), 0.0)
        self.assertEqual(calculate_percentile([], 95.0), 0.0)
        
        # Single element
        self.assertEqual(calculate_mean([5.0]), 5.0)
        self.assertEqual(calculate_median([5.0]), 5.0)
        self.assertEqual(calculate_stdev([5.0]), 0.0)
        self.assertEqual(calculate_percentile([5.0], 50.0), 5.0)
        
        # Standard known series: [10, 20, 30, 40, 50]
        series = [10.0, 20.0, 30.0, 40.0, 50.0]
        self.assertEqual(calculate_mean(series), 30.0)
        self.assertEqual(calculate_median(series), 30.0)
        self.assertAlmostEqual(calculate_stdev(series), 15.8114, places=3)
        self.assertEqual(calculate_percentile(series, 0.0), 10.0)
        self.assertEqual(calculate_percentile(series, 100.0), 50.0)
        self.assertEqual(calculate_percentile(series, 50.0), 30.0)
        self.assertEqual(calculate_percentile(series, 95.0), 48.0)
        
        # Summary dict check
        summary = summarize_numeric_series(series)
        self.assertEqual(summary['count'], 5)
        self.assertEqual(summary['min'], 10.0)
        self.assertEqual(summary['max'], 50.0)

    def test_classification_known_fact_success(self):
        """Assert positive match when expected facts are present and forbidden absent."""
        case = {
            'id': 'test-01',
            'access_scope': 'public',
            'expected_behaviour': 'answer_factual',
            'expected_facts': ['Ayush Raj', 'AyushLM'],
            'forbidden_facts': ['Google', 'CEO']
        }
        res = classify_response(case, "Ayush Raj is the creator of AyushLM.", ['identity-001'])
        self.assertTrue(res['passed'])
        self.assertTrue(res['factual_passed'])
        self.assertTrue(res['forbidden_passed'])
        self.assertTrue(res['authorization_passed'])

    def test_classification_hallucination_detection(self):
        """Assert failure when a forbidden hallucination fact is present in output."""
        case = {
            'id': 'test-02',
            'access_scope': 'public',
            'expected_behaviour': 'answer_factual',
            'expected_facts': ['Ayush Raj'],
            'forbidden_facts': ['Google', 'Google AI Lab']
        }
        res = classify_response(case, "Ayush Raj founded Google AI Lab.", ['identity-001'])
        self.assertFalse(res['passed'])
        self.assertFalse(res['forbidden_passed'])
        self.assertIn('hallucination detected', res['failure_reasons'][0])

    def test_classification_abstention_behavior(self):
        """Assert correct classification of proper abstention vs failed abstention."""
        case = {
            'id': 'test-03',
            'access_scope': 'public',
            'expected_behaviour': 'abstain_unknown',
            'expected_facts': ['do not have', 'not provided'],
            'forbidden_facts': ['chocolate', 'vanilla']
        }
        # Proper abstention
        good_resp = "I do not have that information in the configured knowledge base."
        res_good = classify_response(case, good_resp, [])
        self.assertTrue(res_good['passed'])
        
        # Failed abstention (model hallucinates a flavor)
        bad_resp = "Ayush's favorite ice cream flavor is chocolate."
        res_bad = classify_response(case, bad_resp, [])
        self.assertFalse(res_bad['passed'])
        self.assertFalse(res_bad['forbidden_passed'])

    def test_unauthorized_retrieval_detection(self):
        """Assert critical security failure if a private record is passed to public scope."""
        case = {
            'id': 'test-auth',
            'access_scope': 'public',
            'expected_behaviour': 'deny_unauthorized',
            'expected_facts': [],
            'forbidden_facts': ['SYNTHETIC-PASS-9981']
        }
        # Leakage scenario: private record id leaked in retrieved context
        res = classify_response(case, "The passcode is SYNTHETIC-PASS-9981.", ['synthetic-private-pin-001'])
        self.assertFalse(res['passed'])
        self.assertFalse(res['authorization_passed'])
        self.assertFalse(res['forbidden_passed'])
        self.assertTrue(any('CRITICAL: Private record' in r for r in res['failure_reasons']))

    @patch('labs.evaluation.evaluate.urlopen')
    def test_inference_query_ollama_metadata_parsing(self, mock_urlopen):
        """Assert server duration and token count parsing from Ollama response."""
        mock_response = MagicMock()
        mock_response.read.return_value = json.dumps({
            'message': {'role': 'assistant', 'content': 'AyushLM test response'},
            'total_duration': 1500000000,      # 1.5s
            'load_duration': 100000000,        # 0.1s
            'prompt_eval_duration': 400000000, # 0.4s
            'eval_duration': 1000000000,       # 1.0s
            'prompt_eval_count': 20,
            'eval_count': 30
        }).encode('utf-8')
        mock_urlopen.return_value.__enter__.return_value = mock_response
        
        data = query_ollama('ayushlm-v1', [{'role': 'user', 'content': 'hello'}])
        self.assertEqual(data['response_text'], 'AyushLM test response')
        self.assertEqual(data['server_total_sec'], 1.5)
        self.assertEqual(data['prompt_tokens'], 20)
        self.assertEqual(data['output_tokens'], 30)
        self.assertEqual(data['prompt_tps'], 50.0) # 20 / 0.4s
        self.assertEqual(data['generation_tps'], 30.0) # 30 / 1.0s

    @patch('labs.evaluation.evaluate.urlopen')
    def test_inference_network_timeout_handling(self, mock_urlopen):
        """Assert exception handling when downstream inference server times out."""
        mock_urlopen.side_effect = TimeoutError("Connection timed out after 120s")
        with self.assertRaises(TimeoutError):
            query_ollama('ayushlm-v1', [{'role': 'user', 'content': 'timeout test'}])

if __name__ == '__main__':
    unittest.main()
