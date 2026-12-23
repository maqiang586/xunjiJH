"""由 cmd_gap.json 生成 缺口表.csv（只列不是「支持」的命令）和汇总"""
import json, csv, collections
d = json.load(open('cmd_gap.json', encoding='utf8'))
why = {'nat (inside,outside) dynamic interface': '写法本身在 ASA 全局模式不成立（真机同样报错）：这条只能在 object network 里敲；全局写法用 nat (inside,outside) source dynamic any interface（已支持）'}
with open('缺口表.csv', 'w', encoding='utf-8-sig', newline='') as f:
    w = csv.writer(f); w.writerow(['厂商', '设备', '视图', '命令', '状态', '原因/说明', '前置'])
    for x in d:
        if x['状态'] != '支持':
            w.writerow([x['厂商'], x['设备'], x['视图'], x['命令'], x['状态'], why.get(x['命令'], x['说明'] or (('需先有相应配置（真机同样提示）：' + x['回显']) if '前置' in x['状态'] else x['回显'])), x['前置']])
c = collections.Counter((x['厂商'], x['状态']) for x in d)
tot = collections.Counter(x['厂商'] for x in d)
for v in ['华为', 'H3C', '思科']:
    ok = c[(v, '支持')] + c[(v, '支持（需先配前置）')]
    print(v, '共', tot[v], '支持', ok, '部分', c[(v, '部分')], '不支持', c[(v, '不支持')], '视图进不去', c[(v, '视图进不去')])
print('合计', len(d), '支持', sum(1 for x in d if x['状态'].startswith('支持')), '部分', sum(1 for x in d if x['状态'] == '部分'))
