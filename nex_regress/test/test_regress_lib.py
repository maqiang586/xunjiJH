"""队列第 4 批 验收：回归脚本的解析 / 判定 / 比对 / 报告逻辑（python unittest，不跑套件，秒级）。
用法：python3 nex_regress/test/test_regress_lib.py；退出码 0 = 全过。每项标 [正常] / [边界] / [异常]。"""
import os, sys, json, unittest
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import regress_lib as L

GAP = '华为 共 314 支持 314 部分 0\n思科 共 263 支持 262 部分 0 不支持 1 视图进不去 0\n合计 743 支持 742 部分 0\n'
EXT = '...\n{"华为":{"支持":123},"H3C":{"支持":81,"支持（需先配前置）":3},"思科":{"支持":174,"支持（需先配前置）":1}}\n'
DIAG = '第一批 107/107；第二批 79/79；第七批 62/62；合计 520/520，失败 0；浏览器冒烟 通过\n'
DINT = '{\n "实验": 32,\n "排错与真ping一致": "84/84",\n "未解释差异": 0\n}\n诊断集成：通过\n'

class T(unittest.TestCase):
    # ---------- 正常 ----------
    def test_n1_gap(self): self.assertEqual(L.parse_metric('gap_table', GAP), (742, 743))
    def test_n2_ext(self): self.assertEqual(L.parse_metric('cmd_ext', EXT), (382, 382))
    def test_n3_diag(self): self.assertEqual(L.parse_metric('nex_diag', DIAG), (520, 520))
    def test_n4_dint(self): self.assertEqual(L.parse_metric('diag_int', DINT), (84, 84))
    def test_n5_generic(self):
        self.assertEqual(L.parse_metric('r1_l2', 'R1 二层真机对齐：14/14\n'), (14, 14))
        self.assertEqual(L.parse_metric('run', '往返一致 33/33，差异 0\n'), (33, 33))
        self.assertEqual(L.parse_metric('scenes', '场景 10/10\n'), (10, 10))
    def test_n6_headline_pass(self):
        res = {s: {'ran': True, 'exit': 0, 'metric': m} for s, m in [('gap_table', (742, 743)), ('cmd_ext', (382, 382)), ('run', (33, 33)), ('scenes', (10, 10)), ('nex_diag', (520, 520)), ('diag_int', (84, 84))]}
        h = L.judge_headline(res); self.assertEqual([x['status'] for x in h], ['PASS'] * 6); self.assertEqual([x['target'] for x in h], ['742/743', '382/382', '33/33', '10/10', '520/520', '84/84'])
    def test_n7_compare_same_after_norm(self):
        a = 'A queued: 11 %Dec 25 2026 07:11:04 H3C OSPF\nid":"d-1abc" ok\n'; b = 'A queued: 11 %Dec 25 2026 09:45:59 H3C OSPF\nid":"d-9zzz" ok\n'
        self.assertTrue(L.compare(a, b)['same'])
    def test_n8_report_md(self):
        rep = {'root': '/r', 'commit': '80b80c7', 'base': '80b80c7', 'git_diff': '', 'started': 'x', 'seconds': 1, 'verdict': 'PASS', 'notes': ['n'],
               'headline': L.judge_headline({}), 'suites': [{'name': 'r1_l2', 'exit': 0, 'expect': 0, 'status': '通过', 'metric': '14/14', 'seconds': 1.0, 'vs_base': True}]}
        md = L.render_md(rep); self.assertIn('| r1_l2 | 0（0） | 通过 | 14/14 |', md); self.assertIn('空（已跟踪文件无改动）', md)
    # ---------- 边界 ----------
    def test_b1_headline_fail(self):
        h = L.judge_headline({'gap_table': {'ran': True, 'metric': (741, 743)}}); self.assertEqual(h[0]['status'], 'FAIL'); self.assertEqual(h[0]['actual'], '741/743')
    def test_b2_headline_na(self):
        h = L.judge_headline({}); self.assertTrue(all(x['status'] == 'N/A' and x['actual'] == '未运行' for x in h))
    def test_b3_ratio_skips_dates_paths(self):
        self.assertEqual(L.last_ratio('2026/12/25 跑完 7/8 后，见 /tmp/a/b/1/2'), (7, 8))
    def test_b4_ext_counts_prereq_as_supported(self):
        self.assertEqual(L.parse_metric('cmd_ext', '{"华为":{"支持":1,"部分":2}}'), (1, 3))
    def test_b5_compare_diff_reported(self):
        c = L.compare('a\nb\n', 'a\nc\n'); self.assertFalse(c['same']); self.assertIn('-b', c['diff']); self.assertIn('+c', c['diff'])
    def test_b6_norm_root_path(self):
        self.assertTrue(L.compare('at (/x/repo/test/rt_diff.js:3:24)', 'at (/y/other/test/rt_diff.js:3:24)')['same'])
    def test_b7_suites_cover_all(self):
        names = [s[0] for s in L.SUITES]
        for n in ['cmd_gap', 'gap_table', 'cmd_ext', 'nex_diag', 'diag_int', 'nex_cli', 'r8_selfcheck', 'e2e_topo_mod', 'zone_persist']: self.assertIn(n, names)
        self.assertLess(names.index('cmd_gap'), names.index('gap_table'))
        self.assertEqual(dict((s[0], s[4]) for s in L.SUITES)['rt_cisco'], 1)
    def test_b8_known_flaky(self):
        t = '[正常] 撤销 ✔\n[边界] 新建 / 切换拓扑后历史从头开始，不会撤销到别的拓扑 ✘ \n撤销重做框选验收：28/29\n'
        self.assertTrue(L.only_known_flaky('e2e_hist', t))
        self.assertFalse(L.only_known_flaky('e2e_hist', t + '[正常] 框选 Delete ✘\n'))
        self.assertFalse(L.only_known_flaky('e2e_web', t))
    def test_b9_compare_ignores_blank_lines(self): self.assertTrue(L.compare('a\nexit=0', 'a\n\nexit=0\n')['same'])
    # ---------- 异常 ----------
    def test_a1_unparseable(self):
        for s in ['gap_table', 'cmd_ext', 'nex_diag', 'diag_int', 'r1_l2']: self.assertIsNone(L.parse_metric(s, 'Traceback: boom'))
    def test_a2_bad_json(self): self.assertIsNone(L.parse_metric('cmd_ext', '{"华为":{"支持":12'))
    def test_a3_none_text(self): self.assertIsNone(L.parse_metric('r1_l2', None)); self.assertEqual(L.fmt(None), '—')
    def test_a4_ran_without_metric(self):
        h = L.judge_headline({'nex_diag': {'ran': True, 'metric': None}}); self.assertEqual([x for x in h if x['suite'] == 'nex_diag'][0]['status'], 'FAIL')

if __name__ == '__main__':
    r = unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(T))
    n = r.testsRun; f = len(r.failures) + len(r.errors)
    cats = {'正常': 0, '边界': 0, '异常': 0}
    for name in [t for t in dir(T) if t.startswith('test_')]: cats[{'n': '正常', 'b': '边界', 'a': '异常'}[name[5]]] += 1
    print('分类：' + '，'.join('%s %d' % kv for kv in cats.items()))
    print('第 4 批 回归脚本逻辑验收：%d/%d，失败 %d' % (n - f, n, f)); sys.exit(0 if f == 0 else 1)
