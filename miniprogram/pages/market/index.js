const { request } = require('../../utils/request');
const { METRICS, numberText, presentRows, presentAnalysis } = require('../../utils/market');
const voice = require('../../utils/voice');
const tts = require('../../utils/tts');

const ROLE_MARKET = {
  farmer:      { defaultCrop: '玉米',   label: '作物', hot: ['玉米', '小麦', '水稻', '番茄', '蔬菜'] },
  fish_farmer:{ defaultCrop: '草鱼',   label: '水产品', hot: ['草鱼', '鲢鱼', '鲫鱼', '虾', '蟹'] },
  livestock:   { defaultCrop: '生猪',   label: '畜产品', hot: ['生猪', '肉牛', '肉羊', '山羊'] },
  poultry:     { defaultCrop: '肉鸡',   label: '家禽产品', hot: ['肉鸡', '蛋鸡', '鸭', '鹅'] },
  fruit_grower:{ defaultCrop: '石榴',   label: '果品', hot: ['石榴', '苹果', '柑橘', '葡萄', '枇杷'] },
  forestry:    { defaultCrop: '木材',   label: '林产品', hot: ['木材', '竹笋', '核桃', '花椒'] },
  tea_grower:  { defaultCrop: '茶叶',   label: '茶叶', hot: ['茶叶', '绿茶', '红茶', '乌龙茶'] },
  other:       { defaultCrop: '玉米',   label: '产品', hot: ['玉米', '生猪', '茶叶'] }
};

Page({
  goBack() { wx.navigateBack({ delta: 1 }); },
  data: {
    cropName: '玉米',
    cropLabel: '作物',
    hotCrops: [],
    region: '四川凉山',
    startYear: '2022',
    endYear: '2024',
    rows: [],
    source: '',
    note: '',
    analysis: null,
    metric: 'price',
    chartTitle: '',
    chartUnit: '',
    loading: false,
    queried: false
  },
  input(event) {
    this.setData({ [event.currentTarget.dataset.field]: event.detail.value });
  },
  voiceField(e) {
    const field = e.currentTarget.dataset.field;
    wx.showToast({ title: '开始说话…', icon: 'none' });
    voice.start();
    voice.stopAndRecognize().then(data => {
      const v = data.transcript || (data.fields && data.fields.cropName) || '';
      if (!v) { wx.showToast({ title: '没听清', icon: 'none' }); return; }
      this.setData({ [field]: v });
      wx.showToast({ title: '已填入', icon: 'success' });
    }).catch(() => wx.showToast({ title: '识别失败', icon: 'none' }));
  },
  async onLoad() {
    const user = wx.getStorageSync('currentUser') || {};
    const cfg = ROLE_MARKET[user.role] || ROLE_MARKET.other;
    this.setData({
      cropName: cfg.defaultCrop,
      cropLabel: cfg.label,
      hotCrops: cfg.hot,
      chartTitle: METRICS.price.title,
      chartUnit: METRICS.price.unit
    });
    this.loadData();
  },
  pickCrop(e) {
    this.setData({ cropName: e.currentTarget.dataset.c });
  },
  async loadData() {
    const cropName = this.data.cropName.trim();
    const region = this.data.region.trim();
    const startYear = Number(this.data.startYear);
    const endYear = Number(this.data.endYear);
    if (!cropName || !region || !/^\d{4}$/.test(this.data.startYear) || !/^\d{4}$/.test(this.data.endYear) || startYear > endYear) {
      wx.showToast({ title: '请完整填写作物、区域和有效年份', icon: 'none' });
      return;
    }
    const query = `cropName=${encodeURIComponent(cropName)}&region=${encodeURIComponent(region)}&startYear=${startYear}&endYear=${endYear}`;
    this.setData({ loading: true, rows: [], analysis: null, source: '', note: '' });
    try {
      const result = await request({ url: `/api/market-data?${query}` });
      this.setData({
        rows: presentRows(result.rows),
        analysis: presentAnalysis(result.analysis),
        source: result.dataSource,
        note: result.statisticNote,
        queried: true,
        loading: false
      }, () => this.drawChart());
    } catch (error) {
      console.error(error);
      this.setData({ loading: false, queried: true });
    }
  },
  selectMetric(event) {
    const metric = event.currentTarget.dataset.metric;
    const config = METRICS[metric];
    if (!config || metric === this.data.metric) return;
    this.setData({ metric, chartTitle: config.title, chartUnit: config.unit }, () => this.drawChart());
  },
  speakAnalysis() {
    const analysis = this.data.analysis;
    if (!analysis) {
      wx.showToast({ title: '暂无可播报的行情分析', icon: 'none' });
      return;
    }
    tts.speakParts([
      `${this.data.region}${this.data.cropName}市场行情摘要，统计期间${analysis.period}`,
      `价格趋势${analysis.trendText}，首末年变化${analysis.overallChangeText}`,
      `年度均价${analysis.averageText}元每公斤`,
      `价格区间${analysis.rangeText}元每公斤`,
      `价格波动${analysis.volatilityText}`,
      `产量首末年变化${analysis.outputChangeText}`,
      `种植面积首末年变化${analysis.areaChangeText}`
    ]);
  },
  drawChart() {
    if (!this.data.rows.length) return;
    wx.nextTick(() => {
      wx.createSelectorQuery().in(this).select('#marketTrend').boundingClientRect((rect) => {
        if (!rect || !rect.width) return;
        const config = METRICS[this.data.metric];
        const points = this.data.rows.map((row) => ({ year: row.data_year, value: Number(row[config.field]) }));
        const context = wx.createCanvasContext('marketTrend', this);
        const width = rect.width;
        const height = rect.height;
        const padding = { left: 48, right: 16, top: 24, bottom: 38 };
        const chartWidth = width - padding.left - padding.right;
        const chartHeight = height - padding.top - padding.bottom;
        const values = points.map((point) => point.value);
        let minimum = Math.min(...values);
        let maximum = Math.max(...values);
        const span = maximum - minimum || Math.max(Math.abs(maximum) * 0.2, 1);
        minimum = Math.max(0, minimum - span * 0.15);
        maximum += span * 0.15;

        context.clearRect(0, 0, width, height);
        context.setFontSize(11);
        context.setTextAlign('right');
        context.setTextBaseline('middle');
        for (let index = 0; index <= 4; index += 1) {
          const y = padding.top + (chartHeight * index) / 4;
          const value = maximum - ((maximum - minimum) * index) / 4;
          context.setStrokeStyle('#e2e8f0');
          context.setLineWidth(1);
          context.beginPath();
          context.moveTo(padding.left, y);
          context.lineTo(width - padding.right, y);
          context.stroke();
          context.setFillStyle('#718096');
          context.fillText(numberText(value, 1), padding.left - 7, y);
        }

        const plotted = points.map((point, index) => ({
          ...point,
          x: points.length === 1 ? padding.left + chartWidth / 2 : padding.left + (chartWidth * index) / (points.length - 1),
          y: padding.top + ((maximum - point.value) / (maximum - minimum)) * chartHeight
        }));
        context.setStrokeStyle(config.color);
        context.setLineWidth(3);
        context.setLineJoin('round');
        context.beginPath();
        plotted.forEach((point, index) => {
          if (index === 0) context.moveTo(point.x, point.y);
          else context.lineTo(point.x, point.y);
        });
        context.stroke();

        const labelStep = Math.max(1, Math.ceil(points.length / 5));
        plotted.forEach((point, index) => {
          context.setFillStyle('#ffffff');
          context.setStrokeStyle(config.color);
          context.setLineWidth(2);
          context.beginPath();
          context.arc(point.x, point.y, 4, 0, Math.PI * 2);
          context.fill();
          context.stroke();
          if (points.length <= 6 || index === 0 || index === points.length - 1 || index % labelStep === 0) {
            context.setFillStyle('#4a5568');
            context.setTextAlign('center');
            context.setTextBaseline('top');
            context.fillText(String(point.year), point.x, height - padding.bottom + 12);
          }
        });
        context.draw();
      }).exec();
    });
  }
});
