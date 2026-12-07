const { request } = require('../../utils/request');

const tts = require('../../utils/tts');

const ROLE_CROPS = {
  fruit_grower: ['突尼斯软籽石榴', '沃柑', '晚熟芒果', '枇杷', '葡萄', '桃', '李', '苹果'],
  farmer:       ['番茄', '茄子', '黄瓜', '西瓜', '辣椒', '突尼斯软籽石榴'],
  forestry:     ['核桃', '青花椒'],
  tea_grower:   ['茶叶'],
  fish_farmer:  ['鲫鱼', '鲈鱼', '小龙虾', '虾', '蟹'],
  livestock:    ['肉牛', '肉羊', '黑猪', '山羊'],
  poultry:      ['蛋鸡', '麻鸭', '鹅'],
  other:        ['突尼斯软籽石榴', '番茄', '青花椒']
};
const LEVELS = ['初级', '中等', '熟练'];

Page({
  goBack() { wx.navigateBack({ delta: 1 }); },
  data: {
    plots: [],
    plotIndex: 0,
    plotId: '',
    cropName: '',
    levels: LEVELS,
    levelIndex: 1,
    experienceLevel: '中等',
    hotCrops: [],
    loading: false,
    result: null,
    plotTerm: '地块'
  },
  async onLoad() {
    const user = wx.getStorageSync('currentUser') || {};
    this.setData({ plotTerm: getApp().plotTerm(user.role) });
    const crops = ROLE_CROPS[user.role] || ROLE_CROPS.other;
    this.setData({ hotCrops: crops });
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
    if (!this.data.plotId) { wx.showToast({ title: '请先选择' + this.data.plotTerm, icon: 'none' }); return; }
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
  },
  speakEvaluation() {
    const result = this.data.result;
    if (!result) return;
    const dimensions = result.dimensions || {};
    const notes = result.notes || {};
    tts.speakParts([
      `${this.data.cropName || '新品种'}引种评估`,
      `${result.verdict || '评估完成'}${result.score !== null ? `，综合评分${result.score}分` : ''}`,
      `${result.plotName || this.data.plotTerm}，面积${result.areaMu}亩`,
      result.score !== null ? `气候适配${dimensions.climate}分，土壤适配${dimensions.soil}分，市场行情${dimensions.market}分，经验匹配${dimensions.experience}分，成本压力${dimensions.cost}分` : '',
      `种植面积建议：${result.areaAdvice || '暂无'}`,
      notes.climate,
      notes.soil,
      notes.market,
      notes.experience,
      notes.cost
    ]);
  },
  speakDiseasePlan() {
    const result = this.data.result;
    if (!result || !result.diseasePlan || !result.diseasePlan.length) return;
    tts.speakParts(['病虫害预防预案', ...result.diseasePlan]);
  },
  speakGraftAdvice() {
    const result = this.data.result;
    if (!result || !result.graftAdvice || !result.graftAdvice.length) return;
    const advice = result.graftAdvice.map(item =>
      `${item.rootstock}嫁接${item.scion}，${item.method}，成活率${item.survivalRate}，${item.advantages}`
    );
    tts.speakParts(['嫁接和改良建议', ...advice]);
  }
});
