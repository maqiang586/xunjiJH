/* 测试共用：装入 xunjiJH 命令库快照（repo_lib/，来自 a1a1ac3，仅测试用）+ 本包模块 */
require('./repo_lib/cmdlib.js'); require('./repo_lib/cmdlib_vrp.js'); require('./repo_lib/cmdlib_cisco.js');
const ER = require('../cli/errors.js'); require('../cli/cmdlib_h3c.js');
const C = require('../cli/complete.js'); const A = require('../cli/adapter_xunji.js');
module.exports = { ER, C, A, H: { vendor: 'huawei', view: 'user-view' }, HS: { vendor: 'huawei', view: 'system-view' }, HI: { vendor: 'huawei', view: 'interface-view' },
  X: { vendor: 'h3c', view: 'user-view' }, XS: { vendor: 'h3c', view: 'system-view' }, XI: { vendor: 'h3c', view: 'interface-view' },
  K: { vendor: 'cisco', view: 'priv' }, KC: { vendor: 'cisco', view: 'config' }, KI: { vendor: 'cisco', view: 'if' }, KU: { vendor: 'cisco', view: 'user' } };
