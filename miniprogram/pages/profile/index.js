const { request, uploadFile } = require('../../utils/request');
const voice = require('../../utils/voice');

const ROLE_LABELS = {
  farmer: '种植农户',
  fish_farmer: '水产养殖户（渔户）',
  livestock: '畜牧养殖户',
  poultry: '家禽养殖户',
  fruit_grower: '果树种植户',
  forestry: '林业种植户',
  tea_grower: '茶叶种植户',
  agronomist: '农技人员',
  admin: '区域管理者'
};

Page({
  goBack() { wx.navigateBack({ delta: 1 }); },
  data: {
    user: {},
    roleLabel: '',
    avatarUrl: '',
    bgUrl: '',
    bio: '',
    contact: '',
    region: '',
    homeLat: null,
    homeLng: null,
    locTip: '',
    saving: false
  },

  onShow() {
    this.loadProfile();
  },

  base() {
    return getApp().globalData.baseUrl;
  },

  async loadProfile() {
    try {
      const profile = await request({ url: '/api/profile' });
      const app = getApp();
      this.setData({
        user: profile,
        roleLabel: ROLE_LABELS[profile.role] || profile.role,
        avatarUrl: profile.avatar_url ? app.globalData.baseUrl + profile.avatar_url : '',
        bgUrl: profile.background_url ? app.globalData.baseUrl + profile.background_url : '',
        bio: profile.bio || '',
        contact: profile.contact || '',
        region: profile.region || '',
        homeLat: profile.home_lat,
        homeLng: profile.home_lng,
        locTip: profile.home_lat ? '已定位：' + Number(profile.home_lat).toFixed(4) + ', ' + Number(profile.home_lng).toFixed(4) : ''
      });
    } catch (error) {
      console.error(error);
    }
  },

  onBio(event) {
    this.setData({ bio: event.detail.value });
  },
  onContact(event) {
    this.setData({ contact: event.detail.value });
  },
  voiceField(e) {
    const field = e.currentTarget.dataset.field;
    wx.showToast({ title: '开始说话…', icon: 'none' });
    voice.start();
    voice.stopAndRecognize().then(data => {
      const v = data.transcript || (data.fields && data.fields.cropName) || '';
      if (!v) { wx.showToast({ title: '没听清，请重试', icon: 'none' }); return; }
      this.setData({ [field]: v });
      wx.showToast({ title: '已填入', icon: 'success' });
    }).catch(() => wx.showToast({ title: '识别失败', icon: 'none' }));
  },
  onRegion(event) {
    this.setData({ region: event.detail.value });
  },
  // 根据填的区域文字反查坐标
  async geocodeRegion() {
    const name = (this.data.region || '').trim();
    if (!name) {
      wx.showToast({ title: '请先填写区域', icon: 'none' });
      return;
    }
    wx.showLoading({ title: '定位中…' });
    try {
      const results = await request({ url: '/api/weather/geocode?name=' + encodeURIComponent(name) });
      wx.hideLoading();
      if (!results || !results.length) {
        wx.showToast({ title: '没找到该地点，可手填经纬度', icon: 'none' });
        return;
      }
      const best = results[0];
      this.setData({
        homeLat: Number(best.latitude.toFixed(6)),
        homeLng: Number(best.longitude.toFixed(6)),
        locTip: '已定位到：' + best.label + '（' + best.latitude.toFixed(4) + ', ' + best.longitude.toFixed(4) + '）'
      });
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: '地理编码失败', icon: 'none' });
    }
  },
  locateMe() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.setData({
          homeLat: Number(res.latitude.toFixed(6)),
          homeLng: Number(res.longitude.toFixed(6)),
          locTip: '已定位：' + res.latitude.toFixed(4) + ', ' + res.longitude.toFixed(4)
        });
        wx.showToast({ title: '已更新位置', icon: 'success' });
      },
      fail: () => wx.showToast({ title: '定位失败', icon: 'none' })
    });
  },

  chooseImage() {
    return new Promise((resolve, reject) => {
      wx.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sizeType: ['compressed'],
        sourceType: ['album', 'camera'],
        success: (res) => resolve(res.tempFiles[0]),
        fail: reject
      });
    });
  },

  async changeAvatar() {
    try {
      const file = await this.chooseImage();
      wx.showLoading({ title: '上传头像中' });
      const result = await uploadFile({ url: '/api/profile/avatar', filePath: file.tempFilePath, name: 'file' });
      wx.hideLoading();
      const app = getApp();
      this.setData({ avatarUrl: app.globalData.baseUrl + result.url });
      this.updateStorage({ avatar_url: result.url });
      wx.showToast({ title: '头像已更新', icon: 'success' });
    } catch (error) {
      wx.hideLoading();
      if (error && error.errMsg && error.errMsg.includes('cancel')) return;
      console.error(error);
    }
  },

  async changeBackground() {
    try {
      const file = await this.chooseImage();
      wx.showLoading({ title: '上传背景中' });
      const result = await uploadFile({ url: '/api/profile/background', filePath: file.tempFilePath, name: 'file' });
      wx.hideLoading();
      const app = getApp();
      this.setData({ bgUrl: app.globalData.baseUrl + result.url });
      this.updateStorage({ background_url: result.url });
      wx.showToast({ title: '背景已更新', icon: 'success' });
    } catch (error) {
      wx.hideLoading();
      if (error && error.errMsg && error.errMsg.includes('cancel')) return;
      console.error(error);
    }
  },

  updateStorage(patch) {
    const app = getApp();
    const current = wx.getStorageSync('currentUser') || {};
    const merged = Object.assign({}, current, patch);
    wx.setStorageSync('currentUser', merged);
    app.globalData.currentUser = merged;
  },

  async save() {
    if (this.data.saving) return;
    this.setData({ saving: true });
    try {
      const profile = await request({
        url: '/api/profile',
        method: 'PUT',
        data: {
          bio: this.data.bio,
          contact: this.data.contact,
          region: this.data.region,
          homeLat: this.data.homeLat,
          homeLng: this.data.homeLng
        }
      });
      this.updateStorage({ bio: profile.bio, contact: profile.contact });
      this.setData({ user: profile });
      wx.showToast({ title: '资料已保存', icon: 'success' });
    } catch (error) {
      console.error(error);
    } finally {
      this.setData({ saving: false });
    }
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出当前账号吗？',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('currentUser');
          wx.removeStorageSync('token');
          wx.removeStorageSync('ai_history');
          wx.reLaunch({ url: '/pages/login/index' });
        }
      }
    });
  }
});
