import json
import os
import runpy
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.stock = self.root / 'stock.json'
        self.stock.write_text(json.dumps({'snapshotHash': 'first', 'items': {'101': {'stock': 1}}}))
        self.ledger = self.root / 'geeknook-stock-ledger.json'

    def php(self, code, arg=''):
        env = dict(os.environ, GEEKNOOK_PRIVATE_LOG_DIR=str(self.root), GEEKNOOK_STOCK_FILE=str(self.stock))
        return subprocess.check_output(['php', '-r', 'require "api/stock-lib.php"; ' + code, arg],
                                       env=env, text=True)

    def test_last_unit_and_duplicate(self):
        def commit(number):
            return json.loads(self.php('echo json_encode(gn_stock_transaction("commit", '
                                       '["order_number"=>$argv[1],"items"=>[["code"=>"101"]]]));', number))
        with ThreadPoolExecutor(6) as pool:
            results = list(pool.map(commit, map(str, range(6))))
        self.assertCountEqual([row['httpCode'] for row in results], [200] + [409]*5)
        number, = json.loads(self.ledger.read_text())['committedOrders']
        self.assertTrue(commit(number)['body']['alreadyCommitted'])
        self.assertEqual(json.loads(self.ledger.read_text())['deductions'], {'101': 1})

    def test_receipt_polling_is_read_only(self):
        def poll(number):
            return json.loads(self.php('echo json_encode(gn_stock_transaction("commit", '
                                       '["orderNumber"=>$argv[1]]));', number))

        self.assertEqual(poll('GN-AUDIT01'), {'httpCode': 409, 'body': {'ok': False, 'pending': True}})
        self.assertFalse(self.ledger.exists())
        self.php('gn_stock_transaction("commit", ["order_number"=>"GN-AUDIT01","items"=>[["code"=>"101"]]]);')
        before = self.ledger.read_bytes()
        self.assertEqual(poll('GN-AUDIT01'), {'httpCode': 200, 'body': {'ok': True, 'alreadyCommitted': True}})
        self.assertEqual(poll('GN-AUDIT02')['httpCode'], 409)
        self.assertEqual(self.ledger.read_bytes(), before)

    def test_broken_inventory_is_not_reset(self):
        invalid = json.dumps({'snapshotHash': 'first', 'deductions': {'101': -1},
                              'committedOrders': [], 'movements': []})
        for data in ['', '{', invalid, '{"snapshotHash":"old","deductions":[],"committedOrders":[],"movements":[]}']:
            self.ledger.write_text(data)
            self.assertEqual(self.php('try {gn_get_live_stock();} catch (RuntimeException $e) {echo "closed";}'), 'closed')
            self.assertEqual(self.ledger.read_text(), data)
        self.stock.unlink()
        self.assertEqual(self.php('try {gn_stock_baseline();} catch (RuntimeException $e) {echo "closed";}'), 'closed')

    def test_parallel_rate_limit(self):
        with ThreadPoolExecutor(10) as pool:
            results = list(pool.map(lambda _: self.php('gn_require_rate_limit($argv[1]);echo "pass";',
                                                       str(self.root / 'limit')), range(10)))
        self.assertEqual(results.count('pass'), 5)
        self.assertTrue(all(json.loads(r)['success'] is False for r in results if r != 'pass'))

    def test_archive_manifest(self):
        names = set(runpy.run_path('scripts/build-archive.py')['manifest']())
        self.assertTrue({'index.html', 'lab.html', 'journal.html', 'js/modern-app.min.js',
                         'docs/GeekNook_B2B_Presentation.pdf', 'tilda-bundle/tilda-loader.html'} <= names)
        self.assertFalse(any(n.startswith(('js/src/', 'data/', 'docs/internal/', 'tests/', '.git/'))
                             or 'config.php' in n or n.endswith(('.log', '.env', '.xlsx')) for n in names))

    def test_import_recovery(self):
        main = runpy.run_path('scripts/import-stock.py')['main']
        catalog = self.root / 'js/products-data.js'
        catalog.parent.mkdir()
        original = 'part: "101"\n// BEGIN STOCK IMPORT\n// END STOCK IMPORT'
        catalog.write_text(original)
        source = self.root / 'items.csv'
        source.write_text('Code,Description,РРЦ,Free Stock\n101,Sample,123,97\n')
        marker = self.root / 'data/.pending-import.json'

        def interrupted(*args):
            args[-1]()
            raise TimeoutError()

        with patch.dict(main.__globals__, __file__=str(self.root / 'scripts/import-stock.py'),
                        push_to_worker=interrupted), patch.dict(os.environ, STOCK_ADMIN_KEY='test'), \
                patch.object(sys, 'argv', ['import', str(source), '--push-worker', 'http://localhost']):
            with self.assertRaises(TimeoutError):
                main()
            self.assertEqual(catalog.read_text(), original)
            private, public = map(Path, json.loads(marker.read_text())['staged'])
            self.assertEqual(json.loads(private.read_text())['items']['101']['stock'], 97)
            self.assertIn('"stock": 6', public.read_text())
            with self.assertRaisesRegex(SystemExit, 'pending-import'):
                main()

    def test_local_import_publishes_only_capped_stock(self):
        main = runpy.run_path('scripts/import-stock.py')['main']
        catalog = self.root / 'js/products-data.js'
        catalog.parent.mkdir()
        catalog.write_text('part: "101"\n// BEGIN STOCK IMPORT\n// END STOCK IMPORT')
        source = self.root / 'items.csv'
        source.write_text('Code,Description,РРЦ,Free Stock\n101,Sample,123,97\n')
        with patch.dict(main.__globals__, __file__=str(self.root / 'scripts/import-stock.py')), \
                patch.object(sys, 'argv', ['import', str(source)]):
            main()
        private = json.loads((self.root / 'data/stock.json').read_text())
        public = catalog.read_text()
        self.assertEqual(private['items']['101']['stock'], 97)
        self.assertIn(private['snapshotHash'], public)
        self.assertIn('"stock": 6', public)
        self.assertNotIn('initialStock', public)
        self.assertFalse((self.root / 'data/.pending-import.json').exists())
        self.assertFalse(list(self.root.rglob('.gn-import-*')))
