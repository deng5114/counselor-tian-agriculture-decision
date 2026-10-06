const { request } = require('../../utils/request');
const { getCachedLocation } = require('../../utils/location');

Page({
  data: {
    plots: [],
    user: {},
    avatarUrl: '',
    overview: null,
    alertSummary: '',
    plotTerm: '地块'
  },

  onShow() {
    const user = wx.getStorageSync('currentUser') || {};
    const app = getApp();
    this.setData({
      user,
      avatarUrl: user.avatar_url ? app.globalData.baseUrl + user.avatar_url : '',
      plotTerm: app.plotTerm(user.role)
    });
    this.loadPlots();
    this.loadOverview();
  },

  async loadPlots() {
    try {
      const plots = await request({ url: '/api/plots' });
      this.setData({ plots });
    } catch (error) {
      console.error(error);
    }
  },

  // 首页自动灾害预警
  async loadOverview() {
    const loc = getCachedLocation();
    try {
      const data = await request({
        url: '/api/disaster-alerts/overview',
        data: loc ? { lat: loc.latitude, lng: loc.longitude } : {}
      });
      this.setData({
        overview: data,
        alertSummary: this.buildSummary(data)
      });
    } catch (e) {
      // 静默失败，不阻塞首页
    }
  },

  buildSummary(data) {
    if (!data || !data.total) return '';
    if (data.summary === 'danger') return `⚠ 高危预警：${data.total} 项风险，请尽快查看`;
    return `⚠ 天气提示：${data.total} 项需要关注`;
  },

  goDetail(event) {
    const plotId = event.currentTarget.dataset.plotId;
    wx.navigateTo({ url: `/pages/disaster/index?plotId=${plotId}` });
  },
  goDisaster() {
    wx.navigateTo({ url: '/pages/disaster/index' });
  },

  addPlot() {
    wx.navigateTo({ url: '/pages/plot/index' });
  },
  goPlots() {
    wx.navigateTo({ url: '/pages/plots/index' });
  },
  editPlot(e) {
    wx.navigateTo({ url: '/pages/plot/index?id=' + e.currentTarget.dataset.id });
  },
  goProfile() {
    wx.navigateTo({ url: '/pages/profile/index' });
  },
  records() {
    wx.navigateTo({ url: '/pages/records/index' });
  },
  addRecord(event) {
    wx.navigateTo({ url: `/pages/record-edit/index?plotId=${event.currentTarget.dataset.id}` });
  },
  market() {
    wx.navigateTo({ url: '/pages/market/index' });
  },
  recommend(event) {
    wx.navigateTo({ url: `/pages/recommendation/index?plotId=${event.currentTarget.dataset.id}` });
  },
  disaster(event) {
    wx.navigateTo({ url: `/pages/disaster/index?plotId=${event.currentTarget.dataset.id}` });
  },
  goLinkage() {
    wx.navigateTo({ url: '/pages/linkage/index' });
  },
  goGrafting() {
    wx.navigateTo({ url: '/pages/grafting/index' });
  },
  goAI() {
    wx.navigateTo({ url: '/pages/ai/chat' });
  }
});
