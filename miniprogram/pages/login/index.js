const { request } = require('../../utils/request');
const { requestSmartPermissions } = require('../../utils/location');
const REGION_DATA = require('./region-data');

const ALL_ROLES = [
  { value: 'farmer', label: '种植农户' },
  { value: 'fish_farmer', label: '水产养殖户（渔户）' },
  { value: 'livestock', label: '畜牧养殖户' },
  { value: 'poultry', label: '家禽养殖户' },
  { value: 'fruit_grower', label: '果树种植户' },
  { value: 'forestry', label: '林业种植户' },
  { value: 'tea_grower', label: '茶叶种植户' },
  { value: 'agronomist', label: '农技人员' },
  { value: 'admin', label: '区域管理者' },
  { value: 'other', label: '其他（自定义身份）' }
];

Page({
  data: {
    mode: 'register',
    nickname: '',
    role: '',
    roleLabel: '',
    customRole: '',
    password: '',
    confirmPassword: '',

    // 身份下拉
    roleDropdownOpen: false,
    roleKeyword: '',
    filteredRoles: ALL_ROLES,
    allRoles: ALL_ROLES,

    // 区域下拉（省 + 市）——默认四川凉山（会理所在地）
    province: '四川省',
    city: '凉山彝族自治州',
    provinceDropdownOpen: false,
    cityDropdownOpen: false,
    provinceKeyword: '',
    cityKeyword: '',
    filteredProvinces: REGION_DATA.map(r => r.province),
    filteredCities: (REGION_DATA.find(r => r.province === '四川省') || { cities: [] }).cities,
    allProvinces: REGION_DATA.map(r => r.province),
    allCities: (REGION_DATA.find(r => r.province === '四川省') || { cities: [] }).cities,

    // 位置
    homeLat: null,
    homeLng: null,
    locTip: ''
  },

  switchMode(event) {
    this.setData({ mode: event.currentTarget.dataset.mode, roleDropdownOpen: false, provinceDropdownOpen: false, cityDropdownOpen: false });
  },

  noop() {},

  onNickname(event) {
    this.setData({ nickname: event.detail.value });
  },
  onPassword(event) {
    this.setData({ password: event.detail.value });
  },
  onConfirmPassword(event) {
    this.setData({ confirmPassword: event.detail.value });
  },
  onCustomRole(event) {
    this.setData({ customRole: event.detail.value });
  },

  // ===== 身份下拉 =====
  openRoleDropdown() {
    this.setData({ roleDropdownOpen: true, roleKeyword: '', filteredRoles: this.data.allRoles });
  },
  closeRoleDropdown() {
    this.setData({ roleDropdownOpen: false });
  },
  onRoleKeyword(event) {
    const keyword = event.detail.value.trim();
    this.setData({ filteredRoles: keyword ? this.data.allRoles.filter(r => r.label.indexOf(keyword) !== -1) : this.data.allRoles });
  },
  selectRole(event) {
    const value = event.currentTarget.dataset.value;
    const item = this.data.allRoles.find(r => r.value === value);
    this.setData({ role: value, roleLabel: item ? item.label : '', roleDropdownOpen: false });
  },

  // ===== 省份下拉 =====
  openProvinceDropdown() {
    this.setData({ provinceDropdownOpen: true, provinceKeyword: '', filteredProvinces: this.data.allProvinces });
  },
  closeProvinceDropdown() {
    this.setData({ provinceDropdownOpen: false });
  },
  onProvinceKeyword(event) {
    const keyword = event.detail.value.trim();
    this.setData({ filteredProvinces: keyword ? this.data.allProvinces.filter(p => p.indexOf(keyword) !== -1) : this.data.allProvinces });
  },
  selectProvince(event) {
    const province = event.currentTarget.dataset.value;
    const cities = REGION_DATA.find(r => r.province === province) || { cities: [] };
    this.setData({
      province,
      city: '',
      filteredCities: cities.cities,
      allCities: cities.cities,
      provinceDropdownOpen: false
    });
  },

  // ===== 城市下拉 =====
  openCityDropdown() {
    if (!this.data.province) {
      wx.showToast({ title: '请先选择省份', icon: 'none' });
      return;
    }
    this.setData({ cityDropdownOpen: true, cityKeyword: '', filteredCities: this.data.allCities });
  },
  closeCityDropdown() {
    this.setData({ cityDropdownOpen: false });
  },
  onCityKeyword(event) {
    const keyword = event.detail.value.trim();
    this.setData({ filteredCities: keyword ? this.data.allCities.filter(c => c.indexOf(keyword) !== -1) : this.data.allCities });
  },
  selectCity(event) {
    const city = event.currentTarget.dataset.value;
    this.setData({ city, cityDropdownOpen: false });
  },

  // ===== 获取实时定位（注册时可选） =====
  locateMe() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.setData({
          homeLat: Number(res.latitude.toFixed(6)),
          homeLng: Number(res.longitude.toFixed(6)),
          locTip: '已定位：' + res.latitude.toFixed(4) + ', ' + res.longitude.toFixed(4)
        });
        wx.showToast({ title: '已获取当前位置', icon: 'success' });
      },
      fail: () => wx.showToast({ title: '定位失败，可手动注册后在主页修改', icon: 'none' })
    });
  },

  submit() {
    const nickname = this.data.nickname.trim();
    const password = this.data.password;
    const mode = this.data.mode;

    if (!nickname) {
      wx.showToast({ title: '请填写昵称/姓名', icon: 'none' });
      return;
    }
    if (!password) {
      wx.showToast({ title: '请填写密码', icon: 'none' });
      return;
    }

    if (mode === 'register') {
      const role = this.data.role === 'other' ? this.data.customRole.trim() : this.data.role;
      const region = this.data.province + (this.data.city ? ' ' + this.data.city : '');

      if (!role) {
        wx.showToast({ title: '请选择或填写身份', icon: 'none' });
        return;
      }
      if (password.length < 6) {
        wx.showToast({ title: '密码长度至少 6 位', icon: 'none' });
        return;
      }
      if (password !== this.data.confirmPassword) {
        wx.showToast({ title: '两次输入的密码不一致', icon: 'none' });
        return;
      }
      if (!this.data.province) {
        wx.showToast({ title: '请选择所在省份', icon: 'none' });
        return;
      }
      this.register(nickname, role, region, password, this.data.homeLat, this.data.homeLng);
    } else {
      this.login(nickname, password);
    }
  },

  async register(nickname, role, region, password, homeLat, homeLng) {
    try {
      const result = await request({
        url: '/api/auth/register',
        method: 'POST',
        data: { nickname, role, region, password, homeLat, homeLng }
      });
      this.enter(result);
    } catch (error) {
      console.error(error);
    }
  },

  async login(nickname, password) {
    try {
      const result = await request({
        url: '/api/auth/login',
        method: 'POST',
        data: { nickname, password }
      });
      this.enter(result);
    } catch (error) {
      console.error(error);
    }
  },

  enter(result) {
    const app = getApp();
    app.globalData.demoHeaders = result.demoHeaders;
    wx.setStorageSync('demoHeaders', result.demoHeaders);
    wx.setStorageSync('currentUser', result.user);
    const role = result.user.role;
    const target = role === 'agronomist'
      ? '/pages/review/index'
      : role === 'admin'
        ? '/pages/admin/index'
        : '/pages/farmer/index';
    // 登录成功后申请定位/麦克风权限，后台静默获取位置
    requestSmartPermissions().then((perm) => {
      if (perm.location) {
        wx.showToast({ title: '已获取当前位置', icon: 'success' });
      }
    });
    wx.redirectTo({ url: target });
  }
});
