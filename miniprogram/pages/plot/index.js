const { request, uploadFile } = require('../../utils/request');

function validLocation(latitude, longitude) {
  const valid = (value, limit) => ['number', 'string'].includes(typeof value) &&
    String(value).trim() !== '' && Number.isFinite(Number(value)) && Math.abs(Number(value)) <= limit;
  return valid(latitude, 90) && valid(longitude, 180);
}

Page({
  goBack() { wx.navigateBack({ delta: 1 }); },
  data: {
    editId: null,
    name: '',
    cropName: '',
    areaMu: '',
    soilType: '',
    region: '',
    latitude: null,
    longitude: null,
    locTip: '',
    recording: false,
    locMode: 'profile',
    homeRegion: '',
    homeLat: null,
    homeLng: null,
    customAddress: '',
    addressResult: '',
    plotTerm: '地块'
  },

  onLoad(options) {
    const user = wx.getStorageSync('currentUser') || {};
    const term = getApp().plotTerm(user.role);
    this.setData({ plotTerm: term });
    wx.setNavigationBarTitle({ title: (options.id ? '编辑' : '新增') + term });
    this.recorderManager = wx.getRecorderManager();
    this.recorderManager.onStop(async (res) => {
      if (!res.tempFilePath) return;
      wx.showLoading({ title: '识别中…' });
      try {
        const data = await uploadFile({
          url: '/api/recognition/voice', filePath: res.tempFilePath,
          formData: { format: 'm4a' }
        });
        wx.hideLoading();
        const patch = {};
        if (data.fields) {
          if (data.fields.cropName) patch.cropName = data.fields.cropName;
          if (data.fields.areaMu) patch.areaMu = String(data.fields.areaMu);
        }
        this.setData(patch);
        wx.showModal({ title: '语音识别结果', content: data.transcript || '已识别', showCancel: false });
      } catch (e) {
        wx.hideLoading();
        wx.showModal({ title: '语音识别失败', content: (e && e.message) || '请重试', showCancel: false });
      }
    });

    if (options.id) {
      this.loadForEdit(options.id);
    } else {
      this.loadProfile();
    }
  },

  async loadForEdit(id) {
    try {
      const p = await request({ url: '/api/plots/' + id });
      const hasLocation = validLocation(p.latitude, p.longitude);
      this.setData({
        editId: Number(id),
        name: p.name,
        cropName: p.crop_name || '',
        areaMu: String(p.area_mu),
        soilType: p.soil_type || '',
        region: p.region || '',
        latitude: hasLocation ? Number(p.latitude) : null,
        longitude: hasLocation ? Number(p.longitude) : null,
        locMode: 'custom',
        locTip: hasLocation ? '当前位置：' + Number(p.latitude).toFixed(4) + ', ' + Number(p.longitude).toFixed(4) : '尚未保存位置，请选择位置'
      });
    } catch (e) {
      wx.showToast({ title: this.data.plotTerm + '加载失败', icon: 'none' });
    }
  },

  async loadProfile() {
    try {
      const p = await request({ url: '/api/profile' });
      this.setData({
        homeRegion: p.region || '',
        homeLat: p.home_lat,
        homeLng: p.home_lng,
        region: p.region || ''
      });
      this.useProfileLocation();
    } catch (e) { console.error(e); }
  },

  input(e) { this.setData({ [e.currentTarget.dataset.field]: e.detail.value }); },

  switchLocMode(e) {
    const mode = e.currentTarget.dataset.mode;
    this.setData({ locMode: mode });
    if (mode === 'profile') this.useProfileLocation();
    else if (mode === 'gps') this.useGps();
  },

  useProfileLocation() {
    const { homeLat, homeLng, homeRegion } = this.data;
    if (validLocation(homeLat, homeLng)) {
      this.setData({
        latitude: Number(homeLat), longitude: Number(homeLng),
        region: homeRegion,
        locTip: '使用注册位置：' + homeRegion + '（' + Number(homeLat).toFixed(4) + ', ' + Number(homeLng).toFixed(4) + '）'
      });
    } else {
      this.setData({ latitude: null, longitude: null, locTip: '注册时未保存位置，请选择其他方式' });
    }
  },

  useGps() {
    wx.getLocation({
      type: 'wgs84',
      success: (res) => {
        this.setData({
          latitude: Number(res.latitude.toFixed(6)),
          longitude: Number(res.longitude.toFixed(6)),
          locTip: 'GPS位置：' + res.latitude.toFixed(4) + ', ' + res.longitude.toFixed(4)
        });
      },
      fail: () => wx.showToast({ title: 'GPS定位失败', icon: 'none' })
    });
  },

  async geocodeAddress() {
    const addr = (this.data.customAddress || '').trim();
    if (!addr) { wx.showToast({ title: '请输入地址', icon: 'none' }); return; }
    wx.showLoading({ title: '解析地址中…' });
    try {
      const results = await request({ url: '/api/weather/geocode?name=' + encodeURIComponent(addr) });
      wx.hideLoading();
      if (!results || !results.length) {
        this.setData({ addressResult: '未找到该地址' }); return;
      }
      const best = results[0];
      this.setData({
        latitude: Number(best.latitude.toFixed(6)),
        longitude: Number(best.longitude.toFixed(6)),
        region: addr,
        addressResult: '已定位：' + best.label
      });
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: '地址解析失败', icon: 'none' });
    }
  },

  startRecord() {
    this.recorderManager.start({ duration: 10000, format: 'm4a', sampleRate: 16000, numberOfChannels: 1 });
    this.setData({ recording: true });
  },
  stopRecord() {
    if (!this.recorderManager) return;
    this.setData({ recording: false });
    this.recorderManager.stop();
  },

  takePhoto() {
    wx.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['camera'],
      success: (res) => this.recognizeImage(res),
      fail: () => wx.showToast({ title: '无法打开摄像头', icon: 'none' }) });
  },
  chooseAlbum() {
    wx.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['album'],
      success: (res) => this.recognizeImage(res),
      fail: () => wx.showToast({ title: '无法打开相册', icon: 'none' }) });
  },
  async recognizeImage(res) {
    wx.showLoading({ title: '识别中…' });
    try {
      const data = await uploadFile({ url: '/api/recognition/image', filePath: res.tempFiles[0].tempFilePath });
      wx.hideLoading();
      if (data.fields && data.fields.cropName) this.setData({ cropName: data.fields.cropName });
      wx.showModal({ title: '识别结果', content: data.description || '已识别', showCancel: false });
    } catch (e) {
      wx.hideLoading();
      wx.showModal({ title: '识别失败', content: (e && e.message) || '请重试', showCancel: false });
    }
  },

  async submit() {
    const { editId, name, cropName, areaMu, soilType, region, latitude, longitude } = this.data;
    const area = Number(areaMu);
    if (!name || !name.trim() || !areaMu || !Number.isFinite(area) || area < 0.01 || area > 99999999.99 ||
        Math.abs(area * 100 - Math.round(area * 100)) > 0.00001) {
      wx.showToast({ title: '请填写' + this.data.plotTerm + '名称和有效面积', icon: 'none' }); return;
    }
    if (!validLocation(latitude, longitude)) {
      wx.showToast({ title: '请选择' + this.data.plotTerm + '位置', icon: 'none' }); return;
    }
    try {
      if (editId) {
        await request({
          url: '/api/plots/' + editId, method: 'PUT',
          data: { name, cropName: (cropName || '').trim(), areaMu: Number(areaMu),
                  soilType, region, latitude, longitude }
        });
        wx.showToast({ title: '已保存修改' });
      } else {
        await request({
          url: '/api/plots', method: 'POST',
          data: { name, cropName: (cropName || '').trim(), areaMu: Number(areaMu),
                  soilType: soilType || undefined, region, latitude, longitude }
        });
        wx.showToast({ title: '保存成功' });
      }
      setTimeout(() => wx.navigateBack(), 800);
    } catch (e) { console.error(e); }
  }
});
