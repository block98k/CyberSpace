// 本地记忆：每个用户/设备独立一缸，保存种子、参数和每条鱼的成长值
const STORAGE_KEY = 'cyber_tank_v1';

function load() {
  try {
    const data = wx.getStorageSync(STORAGE_KEY);
    return data && typeof data === 'object' ? data : null;
  } catch (e) {
    return null;
  }
}

function save(data) {
  try {
    wx.setStorageSync(STORAGE_KEY, data);
    return true;
  } catch (e) {
    return false;
  }
}

module.exports = { STORAGE_KEY, load, save };
