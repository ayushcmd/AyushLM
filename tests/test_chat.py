import unittest
from unittest.mock import patch, MagicMock
import json
from labs.chat import ROOT, load_knowledge, retrieve, ask

class LabTests(unittest.TestCase):
    def setUp(self):
        self.records=load_knowledge(ROOT/'data/knowledge.example.json')
    def test_public_no_private(self):
        self.assertEqual(retrieve(self.records,'wake routine','public'),[])
    def test_private_scope(self):
        self.assertEqual(retrieve(self.records,'wake routine','private')[0]['id'],'routine-template')
    def test_project(self):
        self.assertEqual(retrieve(self.records,'what projects?', 'public')[0]['id'],'project-001')
    def test_identity(self):
        self.assertEqual(retrieve(self.records,'Who is Ayush Raj?')[0]['id'],'identity-001')
    @patch('labs.chat.urlopen')
    def test_no_match_skips_model(self, mock):
        self.assertIn('do not have',ask('unknown',[])['answer']); mock.assert_not_called()
    @patch('labs.chat.urlopen')
    def test_payload(self,mock):
        response=MagicMock(); response.read.return_value=json.dumps({'message':{'content':'A sample answer'},'eval_count':4}).encode()
        mock.return_value.__enter__.return_value=response
        out=ask('projects',retrieve(self.records,'projects'))
        payload=json.loads(mock.call_args.args[0].data)
        self.assertFalse(payload['think']); self.assertFalse(payload['stream'])
        self.assertNotIn('routine-template',str(payload)); self.assertEqual(out['source_ids'],['project-001'])
    def test_invalid_scope(self):
        with self.assertRaises(ValueError): retrieve(self.records,'projects','admin')

if __name__=='__main__': unittest.main()
