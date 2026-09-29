const { request } = require('../../utils/request');

const HOT_CROPS = ['突尼斯软籽石榴', '沃柑', '晚熟芒果', '青花椒', '烤烟', '冬马铃薯', '茭白', '枇杷'];
const LEVELS = ['初级', '中等', '熟练'];

Page({
  data: {
    plots: [],
    plotIndex: 0,
    plotId: '',
    cropName: '',
    levels: LEVELS,
    levelIndex: 1,
    experienceLevel: '中等',
    hotCrops: HOT_CROPS,
    loading: false,
    result: null
  },
  async onLoad() {
    try {
      const plots = await request({ url: '/api/plots' });
      if (plots.length) {
        this.setData({ plots, plotId: String(plots[0].id) });
      }
    } catch (e) { console.error(e); }
  },
  onPickPlot(e) {
    const idx = Number(e.detail.value);
    this.setData({ plotIndex: idx, plotId: String(this.data.plots[idx].id) });
  },
  onCrop(e) { this.setData({ cropName: e.detail.value }); },
  pickCrop(e) { this.setData({ cropName: e.currentTarget.dataset.c }); },
  onPickLevel(e) {
    const idx = Number(e.detail.value);
    this.setData({ levelIndex: idx, experienceLevel: LEVELS[idx] });
  },
  async evaluate() {
    if (!this.data.plotId) { wx.showToast({ title: '请先选择地块', icon: 'none' }); return; }
    const cropName = this.data.cropName.trim();
    if (!cropName) { wx.showToast({ title: '请填写想种的品种', icon: 'none' }); return; }
    this.setData({ loading: true });
    try {
      const data = await request({
        url: '/api/grafting/evaluate',
        method: 'POST',
        data: { plotId: Number(this.data.plotId), cropName, experienceLevel: this.data.experienceLevel }
      });
      this.setData({ result: data });
      wx.pageScrollTo({ scrollTop: 0, duration: 0 });
    } catch (e) {
      wx.showToast({ title: e.message || '评估失败', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  }
});
