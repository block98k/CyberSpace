// 可复现随机数：同一 seed 产生同一序列，用于鱼缸初始化与运行时扰动
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 首次进入时给每个用户一个独立种子，之后持久化保存
function randomSeed() {
  return Math.floor(Math.random() * 900000000) + 100000000;
}

module.exports = { mulberry32, randomSeed };
