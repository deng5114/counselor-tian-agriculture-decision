const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

describe('核心接口：注册、鉴权、资料与地块', { concurrency: false }, () => {
  const app = require('../src/app');
  const { pool } = require('../src/db');
  const originalFetch = global.fetch;
  const originalExecute = pool.execute;
  let connection;
  let server;
  let api;
  let farmerId;
  let otherFarmerId;
  let adminId;
  let foreignPlotId;
  let plotId;
  let registeredUser;
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  function headersFor(userId, extra = {}) {
    return { 'x-demo-user-id': String(userId), ...extra };
  }

  async function call(path, { method = 'GET', body, headers = {} } = {}) {
    const response = await originalFetch(api + path, {
      method,
      headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: response.status, ...(await response.json()) };
  }

  before(async () => {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    pool.execute = connection.execute.bind(connection);

    const [farmer] = await connection.execute(
      'INSERT INTO users (openid, nickname, role, region) VALUES (?, ?, ?, ?)',
      [`core-farmer-${suffix}`, `核心农户-${suffix}`, 'farmer', '四川测试区']
    );
    farmerId = farmer.insertId;
    const [otherFarmer] = await connection.execute(
      'INSERT INTO users (openid, nickname, role, region) VALUES (?, ?, ?, ?)',
      [`core-other-${suffix}`, `其他农户-${suffix}`, 'farmer', '四川测试区']
    );
    otherFarmerId = otherFarmer.insertId;
    const [admin] = await connection.execute(
      'INSERT INTO users (openid, nickname, role, region) VALUES (?, ?, ?, ?)',
      [`core-admin-${suffix}`, `核心管理员-${suffix}`, 'admin', '四川测试区']
    );
    adminId = admin.insertId;
    const [foreignPlot] = await connection.execute(
      "INSERT INTO plots (user_id, name, area_mu, soil_type, region) VALUES (?, '他人地块', 3, '壤土', '四川测试区')",
      [otherFarmerId]
    );
    foreignPlotId = foreignPlot.insertId;

    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    api = `http://127.0.0.1:${server.address().port}/api`;
  });

  after(async () => {
    if (server) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    pool.execute = originalExecute;
    if (connection) {
      await connection.rollback();
      connection.release();
    }
    await pool.end();
  });

  test('01 健康检查返回运行状态', async () => {
    const result = await call('/health');
    assert.equal(result.status, 200);
    assert.equal(result.data.status, 'running');
  });

  test('02 私有健康检查拒绝未登录请求', async () => {
    const result = await call('/health/private');
    assert.equal(result.status, 401);
  });

  test('03 私有健康检查拒绝非法用户标识', async () => {
    const result = await call('/health/private', { headers: headersFor(0) });
    assert.equal(result.status, 401);
  });

  test('04 可获取完整角色选项', async () => {
    const result = await call('/auth/roles');
    assert.equal(result.status, 200);
    assert.ok(result.data.some((role) => role.value === 'farmer'));
    assert.ok(result.data.some((role) => role.value === 'admin'));
  });

  test('05 注册拒绝空昵称', async () => {
    const result = await call('/auth/register', { method: 'POST', body: { role: 'farmer', password: '123456' } });
    assert.equal(result.status, 400);
  });

  test('06 注册拒绝空角色', async () => {
    const result = await call('/auth/register', { method: 'POST', body: { nickname: '测试用户', password: '123456' } });
    assert.equal(result.status, 400);
  });

  test('07 注册拒绝过短密码', async () => {
    const result = await call('/auth/register', { method: 'POST', body: { nickname: '测试用户', role: 'farmer', password: '12345' } });
    assert.equal(result.status, 400);
  });

  test('08 注册成功仅返回演示用户标识', async () => {
    const result = await call('/auth/register', {
      method: 'POST',
      body: { nickname: `注册用户-${suffix}`, role: 'farmer', region: '四川测试区', password: '123456' }
    });
    assert.equal(result.status, 201);
    assert.deepEqual(result.data.demoHeaders, { 'x-demo-user-id': String(result.data.user.id) });
    registeredUser = result.data.user;
  });

  test('09 注册拒绝重复昵称', async () => {
    const result = await call('/auth/register', {
      method: 'POST',
      body: { nickname: registeredUser.nickname, role: 'farmer', password: '123456' }
    });
    assert.equal(result.status, 400);
  });

  test('10 登录要求昵称', async () => {
    const result = await call('/auth/login', { method: 'POST', body: { password: '123456' } });
    assert.equal(result.status, 400);
  });

  test('11 登录要求密码', async () => {
    const result = await call('/auth/login', { method: 'POST', body: { nickname: registeredUser.nickname } });
    assert.equal(result.status, 400);
  });

  test('12 登录不存在的账号返回 404', async () => {
    const result = await call('/auth/login', { method: 'POST', body: { nickname: `不存在-${suffix}`, password: '123456' } });
    assert.equal(result.status, 404);
  });

  test('13 登录拒绝错误密码', async () => {
    const result = await call('/auth/login', { method: 'POST', body: { nickname: registeredUser.nickname, password: 'wrong-password' } });
    assert.equal(result.status, 401);
  });

  test('14 登录成功返回用户资料和用户标识', async () => {
    const result = await call('/auth/login', { method: 'POST', body: { nickname: registeredUser.nickname, password: '123456' } });
    assert.equal(result.status, 200);
    assert.equal(result.data.user.id, registeredUser.id);
    assert.deepEqual(result.data.demoHeaders, { 'x-demo-user-id': String(registeredUser.id) });
  });

  test('15 已登录用户可读取个人资料', async () => {
    const result = await call('/profile', { headers: headersFor(farmerId) });
    assert.equal(result.status, 200);
    assert.equal(result.data.id, farmerId);
    assert.equal(result.data.role, 'farmer');
  });

  test('16 已登录用户可更新个人资料', async () => {
    const result = await call('/profile', {
      method: 'PUT',
      headers: headersFor(farmerId),
      body: { bio: '用于自动化测试的个人简介', contact: '13800000000', region: '四川成都市', homeLat: 30.67, homeLng: 104.06 }
    });
    assert.equal(result.status, 200);
    assert.equal(result.data.bio, '用于自动化测试的个人简介');
    assert.equal(result.data.region, '四川成都市');
  });

  test('17 农户可创建地块并自动匹配土壤', async () => {
    const result = await call('/plots', {
      method: 'POST',
      headers: headersFor(farmerId),
      body: { name: '核心测试地块', cropName: '番茄', areaMu: 5, region: '四川成都市', latitude: 30.67, longitude: 104.06 }
    });
    assert.equal(result.status, 201);
    assert.equal(result.data.soil_type, '壤土');
    assert.match(result.data.soil_source, /区域典型土壤/);
    plotId = result.data.id;
  });

  test('18 创建地块拒绝缺少必填字段', async () => {
    const result = await call('/plots', { method: 'POST', headers: headersFor(farmerId), body: { name: '缺面积', region: '四川' } });
    assert.equal(result.status, 400);
  });

  test('19 创建地块拒绝零面积', async () => {
    const result = await call('/plots', { method: 'POST', headers: headersFor(farmerId), body: { name: '零面积', areaMu: 0, region: '四川' } });
    assert.equal(result.status, 400);
  });

  test('20 地块列表只返回当前用户的数据', async () => {
    const result = await call('/plots', { headers: headersFor(farmerId) });
    assert.equal(result.status, 200);
    assert.ok(result.data.some((plot) => plot.id === plotId));
    assert.ok(!result.data.some((plot) => plot.id === foreignPlotId));
  });

  test('21 农户可读取自己的地块详情', async () => {
    const result = await call(`/plots/${plotId}`, { headers: headersFor(farmerId) });
    assert.equal(result.status, 200);
    assert.equal(result.data.id, plotId);
  });

  test('22 农户不能读取其他农户的地块详情', async () => {
    const result = await call(`/plots/${foreignPlotId}`, { headers: headersFor(farmerId) });
    assert.equal(result.status, 404);
  });

  test('23 管理员可读取其他农户地块且忽略伪造角色头', async () => {
    const result = await call(`/plots/${foreignPlotId}`, { headers: headersFor(adminId, { 'x-demo-role': 'farmer' }) });
    assert.equal(result.status, 200);
    assert.equal(result.data.id, foreignPlotId);
  });

  test('24 更新地块拒绝非正面积', async () => {
    const result = await call(`/plots/${plotId}`, { method: 'PUT', headers: headersFor(farmerId), body: { areaMu: -1 } });
    assert.equal(result.status, 400);
  });

  test('25 农户可更新自己的地块', async () => {
    const result = await call(`/plots/${plotId}`, {
      method: 'PUT',
      headers: headersFor(farmerId),
      body: { name: '更新后的测试地块', cropName: '玉米', areaMu: 6, soilType: '黑土', region: '黑龙江测试区', latitude: 45.75, longitude: 126.63 }
    });
    assert.equal(result.status, 200);
    assert.equal(result.data.name, '更新后的测试地块');
    assert.equal(Number(result.data.area_mu), 6);
    assert.equal(result.data.soil_type, '黑土');
  });

  test('26 保存位置拒绝非法坐标', async () => {
    const result = await call(`/plots/${plotId}/location`, {
      method: 'PUT', headers: headersFor(farmerId), body: { latitude: 91, longitude: 104.06 }
    });
    assert.equal(result.status, 400);
  });

  test('27 农户可保存自己的地块位置', async () => {
    const result = await call(`/plots/${plotId}/location`, {
      method: 'PUT', headers: headersFor(farmerId), body: { latitude: 45.8, longitude: 126.7 }
    });
    assert.equal(result.status, 200);
    assert.deepEqual(result.data, { latitude: 45.8, longitude: 126.7 });
  });

  test('28 不能为他人的地块创建种植记录', async () => {
    const result = await call('/plant-records', {
      method: 'POST', headers: headersFor(farmerId), body: { plotId: foreignPlotId, cropName: '番茄', budget: 100, plantingDate: '2026-10-01' }
    });
    assert.equal(result.status, 403);
  });

  test('29 创建种植记录拒绝非法字段', async () => {
    const result = await call('/plant-records', {
      method: 'POST', headers: headersFor(farmerId), body: { plotId, cropName: '', budget: -1, plantingDate: '2026-02-30' }
    });
    assert.equal(result.status, 400);
  });

  test('30 普通农户伪造农技角色仍不能查看待审核记录', async () => {
    const result = await call('/reviews/pending', { headers: headersFor(farmerId, { 'x-demo-role': 'agronomist' }) });
    assert.equal(result.status, 403);
  });
});
