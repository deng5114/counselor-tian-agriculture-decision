const DEFAULT_BASE_URL = 'http://127.0.0.1:3000';

function normalizeBaseUrl(value) {
  const url = String(value || '').trim().replace(/\/$/, '');
  return /^https?:\/\/[^\s]+$/i.test(url) ? url : '';
}

App({
  globalData: {
    baseUrl: DEFAULT_BASE_URL
  },
  // 真机调试时可在开发者工具控制台调用：
  // getApp().setApiBaseUrl('http://电脑局域网 IP:3000')
  setApiBaseUrl(baseUrl) {
    const normalized = normalizeBaseUrl(baseUrl);
    if (!normalized) {
      return false;
    }
    this.globalData.baseUrl = normalized;
    wx.setStorageSync('apiBaseUrl', normalized);
    return true;
  },
  // 根据用户角色返回"地块"的个性化称呼
  plotTerm(role) {
    const map = {
      farmer: '地块',
      fish_farmer: '鱼塘',
      livestock: '牧场',
      poultry: '禽舍',
      fruit_grower: '果园',
      forestry: '林地',
      tea_grower: '茶园',
      other: '场地'
    };
    return map[role] || '地块';
  },
  onLaunch() {
    const savedBaseUrl = normalizeBaseUrl(wx.getStorageSync('apiBaseUrl'));
    if (savedBaseUrl) {
      this.globalData.baseUrl = savedBaseUrl;
    }
    const headers = wx.getStorageSync('demoHeaders');
    if (headers) {
      this.globalData.demoHeaders = headers;
    }
  }
});
