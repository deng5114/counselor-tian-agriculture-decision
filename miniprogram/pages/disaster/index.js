const { request } = require('../../utils/request');
const tts = require('../../utils/tts');
Page({
  data: {
    plots: [],
    plotIndex: 0,
    plotId: '',
    cropName: '',
    latitude: '',
    longitude: '',
    busy: false,
    error: '',
    weather: null,
    alerts: [],
    status: '',
    fetchedText: '',
    plotTerm: '地块'
  },
  goBack() { wx.navigateBack({ delta: 1 }); },
  onLoad(options) {
    this.pendingPlotId = options.plotId || '';
    const user = wx.getStorageSync('currentUser') || {};
    this.setData({ plotTerm: getApp().plotTerm(user.role) });
    this.loadPlots();
  },
  async loadPlots() {
    this.setData({ busy: true, error: '' });
    try {
      const plots = await request({ url: '/api/plots' });
      if (!plots.length) {
        this.setData({ error: '请先在"' + this.data.plotTerm + '"页新增一个' + this.data.plotTerm });
        return;
      }
      let idx = 0;
      if (this.pendingPlotId) {
        const found = plots.findIndex(p => String(p.id) === String(this.pendingPlotId));
        if (found >= 0) idx = found;
      }
      this.setData({ plots, plotIndex: idx });
      await this.autoQuery(plots[idx]);
    } catch (e) {
      this.setData({ error: this.data.plotTerm + '加载失败' });
    } finally { this.setData({ busy: false }); }
  },
  async onPickPlot(e) {
    const idx = Number(e.detail.value);
    this.setData({ plotIndex: idx });
    await this.autoQuery(this.data.plots[idx]);
  },
  async autoQuery(plot) {
    this.setData({ busy: true, weather: null, alerts: [], error: '' });
    try {
      const result = await request({
        url: `/api/disaster-alerts?plotId=${plot.id}&cropName=${encodeURIComponent(plot.crop_name || '')}`
      });
      const fetchedText = new Date(Date.parse(result.weather.fetchedAt) + 8 * 3600000).toISOString().replace('T', ' ').slice(0, 19);
      const dayNames = ['今天', '明天', '后天', '大后天'];
      const today = new Date(); today.setHours(0,0,0,0);
      const alerts = result.alerts.map(a => {
        const d = new Date(a.date + 'T00:00:00');
        const diff = Math.round((d - today) / 86400000);
        return { ...a, dayLabel: dayNames[diff] || a.date, levelText: a.level === 'high' ? '高' : '中' };
      });
      this.setData({
        plotId: plot.id,
        cropName: plot.crop_name || '',
        latitude: String(plot.latitude),
        longitude: String(plot.longitude),
        weather: result.weather,
        fetchedText,
        alerts,
        status: result.status
      });
    } catch (e) {
      this.setData({ error: e.message || '天气查询失败' });
    } finally { this.setData({ busy: false }); }
  },
  speakAlert(e) {
    const item = this.data.alerts[e.currentTarget.dataset.index];
    if (!item) return;
    let text = `${item.date}，${item.title}，风险等级${item.levelText}。`;
    if (item.trigger) text += `触发原因：${item.trigger}。`;
    if (item.impact) text += `可能影响：${item.impact}。`;
    if (item.measures) text += `处理措施：${item.measures}。`;
    tts.speak(text);
  }
});
