const { request } = require('../../utils/request');

Page({
  goBack() { wx.navigateBack({ delta: 1 }); },
  data: {
    plots: [],
    filteredPlots: [],
    keyword: '',
    menuPlot: null,
    plotTerm: '地块'
  },
  onShow() {
    const user = wx.getStorageSync('currentUser') || {};
    const term = getApp().plotTerm(user.role);
    this.setData({ plotTerm: term });
    wx.setNavigationBarTitle({ title: '我的' + term });
    this.load();
  },
  async load() {
    try {
      const plots = await request({ url: '/api/plots' });
      this.setData({ plots });
      this.filter();
    } catch (e) { console.error(e); }
  },
  onSearch(e) {
    this.setData({ keyword: e.detail.value });
    this.filter();
  },
  filter() {
    const kw = (this.data.keyword || '').trim();
    const list = kw ? this.data.plots.filter(p =>
      (p.name || '').includes(kw) ||
      (p.crop_name || '').includes(kw) ||
      (p.region || '').includes(kw)
    ) : this.data.plots;
    this.setData({ filteredPlots: list });
  },
  openPlot(e) {
    const plot = this.data.plots.find(p => String(p.id) === String(e.currentTarget.dataset.id));
    this.setData({ menuPlot: plot });
  },
  closeMenu() { this.setData({ menuPlot: null }); },
  menuAction(e) {
    const { id, act } = e.currentTarget.dataset;
    this.setData({ menuPlot: null });
    if (act === 'edit') wx.navigateTo({ url: '/pages/plot/index?id=' + id });
    else if (act === 'recommend') wx.navigateTo({ url: '/pages/recommendation/index?plotId=' + id });
    else if (act === 'disaster') wx.navigateTo({ url: '/pages/disaster/index?plotId=' + id });
    else if (act === 'record') wx.navigateTo({ url: '/pages/record-edit/index?plotId=' + id });
  },
  addPlot() {
    wx.navigateTo({ url: '/pages/plot/index' });
  },
  deletePlot(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除' + this.data.plotTerm,
      content: '确定删除这块地吗？',
      confirmColor: '#c53030',
      success: async (res) => {
        if (!res.confirm) return;
        try {
          await request({ url: '/api/plots/' + id, method: 'DELETE' });
          wx.showToast({ title: '已删除', icon: 'success' });
          this.load();
        } catch (e) {
          wx.showToast({ title: '删除失败', icon: 'none' });
        }
      }
    });
  }
});
