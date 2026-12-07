const { request } = require('../../utils/request');
const tts = require('../../utils/tts');

Page({
  goBack() { wx.navigateBack({ delta: 1 }); },
  data: {
    plots: [],
    plotIndex: 0,
    budget: '5000',
    experienceLevel: '初级',
    experiences: ['初级', '中等', '熟练'],
    temperature: '',
    recs: [],
    all: [],
    loading: true,
    plotTerm: '地块'
  },

  async onLoad() {
    const user = wx.getStorageSync('currentUser') || {};
    this.setData({ plotTerm: getApp().plotTerm(user.role) });
    try {
      const plots = await request({ url: '/api/plots' });
      this.setData({ plots: plots || [] });
    } catch (e) {}
    await this.recommend();
  },

  choosePlot(e) {
    this.setData({ plotIndex: Number(e.detail.value) });
    this.recommend();
  },
  chooseExp(e) {
    this.setData({ experienceLevel: this.data.experiences[Number(e.detail.value)] });
    this.recommend();
  },
  inputBudget(e) {
    this.setData({ budget: e.detail.value });
  },
  inputTemp(e) {
    this.setData({ temperature: e.detail.value });
  },

  async recommend() {
    this.setData({ loading: true });
    const plot = this.data.plots[this.data.plotIndex];
    try {
      const data = await request({
        url: '/api/linkage-cases/recommend',
        method: 'POST',
        data: {
          plotId: plot ? plot.id : undefined,
          soilType: plot ? plot.soil_type : undefined,
          areaMu: plot ? Number(plot.area_mu) : undefined,
          budget: Number(this.data.budget) || 0,
          experienceLevel: this.data.experienceLevel,
          temperature: Number(this.data.temperature) || undefined
        }
      });
      this.setData({ recs: data.top3 || [], all: data.all || [], loading: false });
    } catch (e) {
      // 降级：至少列出全部
      try {
        const all = await request({ url: '/api/linkage-cases' });
        this.setData({ all: all || [], recs: [], loading: false });
      } catch (e2) { this.setData({ loading: false }); }
    }
  },

  speak(e) {
    const idx = e.currentTarget.dataset.index;
    const item = (this.data.recs[idx]) || this.data.all.find(a => a.id === e.currentTarget.dataset.id);
    if (!item) return;
    tts.speakParts([
      `推荐方案${item.name}，综合评分${item.score || '暂无'}分`,
      item.summary,
      `每亩成本${item.costPerMu}元，预计总成本${item.estimatedTotalCost}元，适合${item.experienceLevel}经验`,
      item.reasons && item.reasons.length ? `推荐理由：${item.reasons.join('；')}` : '',
      item.successFactors ? `成功关键：${item.successFactors}` : '',
      item.exampleRegion ? `参考地区：${item.exampleRegion}` : ''
    ]);
  }
});
