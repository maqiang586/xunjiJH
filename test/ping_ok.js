// 三家 ping 成功的说法都认：华为/PC「Reply from x: bytes=」、H3C Comware「56 bytes from x: icmp_seq」、思科「!!!!! / Success rate is N percent」
// 主人 2026-12-24 定。失败（Request time out / ..... / Success rate is 0）不算。
module.exports = (lines) => {
  const t = (Array.isArray(lines) ? lines : [lines]).join('\n');
  return /Reply from \S+: ?bytes=|字节=|\d+ bytes from \S+: icmp_seq=|!!|Success rate is [1-9]/.test(t);
};
