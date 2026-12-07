const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
function makePage(response = {}) {
  let page, gps;
  const requests = [];
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/plot/index.js'), 'utf8'), {
    Page(value) { page = value; }, require: () => ({ request: async args => { requests.push(args); return response; } }),
    wx: { showToast() {}, getLocation(options) { gps = options; } }, console,
    setTimeout() {}
  });
  page.setData = update => Object.assign(page.data, update);
  return { page, requests, getGps: () => gps };
}
test('UI-01 注册位置为空时保留空坐标并提示补充', () => {
  const { page } = makePage(); page.useProfileLocation();
  assert.equal(page.data.latitude, null); assert.equal(page.data.longitude, null);
  assert.match(page.data.locTip, /未保存/);
});
test('UI-02 编辑无坐标地块不产生零坐标', async () => {
  const { page } = makePage({ id: 1, area_mu: 2, latitude: null, longitude: null });
  await page.loadForEdit(1); assert.equal(page.data.latitude, null); assert.equal(page.data.longitude, null);
});
test('UI-03 合法零坐标不应误判为缺失', () => {
  const { page } = makePage(); page.data.homeLat = 0; page.data.homeLng = 0; page.useProfileLocation();
  assert.equal(page.data.latitude, 0); assert.equal(page.data.longitude, 0);
});
test('UI-04 切换到缺失的注册位置应清除旧坐标', () => {
  const { page } = makePage(); page.data.latitude = 30; page.data.longitude = 120; page.useProfileLocation();
  assert.equal(page.data.latitude, null); assert.equal(page.data.longitude, null);
});
test('UI-05 GPS请求采用后端要求的WGS84坐标系', () => {
  const { page, getGps } = makePage(); page.useGps(); assert.equal(getGps().type, 'wgs84');
});
test('UI-06 非数值面积被前端拦截', async () => {
  const { page, requests } = makePage(); Object.assign(page.data, { name: '测试', region: '四川', areaMu: 'abc', latitude: 30, longitude: 120 });
  await page.submit(); assert.equal(requests.length, 0);
});
