const { request } = require('../../utils/request');
const tts = require('../../utils/tts');

Page({
  goBack() { wx.navigateBack({ delta: 1 }); },
  data: {
    plotId: '',
    temperature: '',
    budget: '1500',
    experienceLevel: '中等',
    weatherInfo: '',
    loadingWeather: false,
    results: [],
    plotTerm: '地块'
  },

  onLoad(options) {
    this.setData({ plotId: options.plotId || '' });
    const user = wx.getStorageSync('currentUser') || {};
    this.setData({ plotTerm: getApp().plotTerm(user.role) });
    this.fetchPlotWeather();
  },

  input(event) {
    this.setData({ [event.currentTarget.dataset.field]: event.detail.value });
  },

  async fetchPlotWeather() {
    if (!this.data.plotId) return;
    this.setData({ loadingWeather: true, weatherInfo: '按地块位置获取天气中…' });
    try {
      // 先拿地块坐标
      const plots = await request({ url: '/api/plots' });
      const plot = plots.find(p => String(p.id) === String(this.data.plotId));
      if (!plot) throw new Error('no plot');
      const w = await request({
        url: '/api/weather/current',
        data: { lat: plot.latitude, lng: plot.longitude }
      });
      this.setData({
        temperature: String(w.temperature),
        weatherInfo: `地块（${plot.region}）当前 ${w.temperature}℃，体感 ${w.feelsLike}℃，湿度 ${w.humidity}%`
      });
    } catch (e) {
      this.setData({ weatherInfo: '已按地块位置自动匹配气候（可手动改温度）' });
    } finally {
      this.setData({ loadingWeather: false });
    }
  },

  async submit() {
    try {
      const result = await request({
        url: '/api/recommendations',
        method: 'POST',
        data: {
          plotId: Number(this.data.plotId),
          temperature: Number(this.data.temperature),
          budget: Number(this.data.budget),
          experienceLevel: this.data.experienceLevel
        }
      });
      this.setData({ results: (result.top3 || []).map(item => ({ ...item, reasonText: item.reasons.join('；'), riskText: item.risks.join('；') })) });
    } catch (error) {
      console.error(error);
    }
  },

  speakResult(e) {
    const item = this.data.results[e.currentTarget.dataset.index];
    if (!item) return;
    let text = `推荐第${Number(e.currentTarget.dataset.index) + 1}名，${item.cropName}，综合评分${item.score}分。`;
    if (item.expectedProfit !== null) text += `预计一季净收益${item.expectedProfit}元。`;
    if (item.reasonText) text += `推荐理由：${item.reasonText}。`;
    if (item.riskText) text += `风险提示：${item.riskText}。`;
    tts.speak(text);
  }
});
