const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { pool } = require('../src/db');
const app = require('../src/app');

describe('实验5和6 缺陷复现与回归', { concurrency: false }, () => {
  let server, base, farmer, other, reviewer, reviewer2;
  const users = [], plots = [], records = [];
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  async function addUser(role) {
    const [result] = await pool.execute('INSERT INTO users(openid,nickname,role,region) VALUES(?,?,?,?)',
      [`exp56-${suffix}-${users.length}`, '实验测试用户', role, '实验测试区']);
    users.push(result.insertId); return result.insertId;
  }
  async function addPlot(owner = farmer) {
    const [result] = await pool.execute("INSERT INTO plots(user_id,name,area_mu,soil_type,region) VALUES(?,'实验地块',2,'壤土','实验区')", [owner]);
    plots.push(result.insertId); return result.insertId;
  }
  async function addRecord(status = 'pending') {
    const plot = await addPlot();
    const [result] = await pool.execute("INSERT INTO plant_records(plot_id,user_id,crop_name,status) VALUES(?,?,'番茄',?)", [plot, farmer, status]);
    records.push(result.insertId); return result.insertId;
  }
  async function call(url, method = 'GET', body, user = farmer) {
    const response = await fetch(base + url, { method, headers: {
      'content-type': 'application/json', 'x-demo-user-id': String(user)
    }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, ...(await response.json()) };
  }
  before(async () => {
    farmer = await addUser('farmer'); other = await addUser('farmer');
    reviewer = await addUser('agronomist'); reviewer2 = await addUser('agronomist');
    server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}/api`;
  });
  after(async () => {
    if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    // 精确清理本测试创建的记录，不触及种子或用户数据。
    for (const id of records) {
      await pool.execute("DELETE FROM audit_records WHERE target_type='plant_record' AND target_id=?", [id]);
      await pool.execute("DELETE FROM operation_logs WHERE target_type='plant_record' AND target_id=?", [id]);
      await pool.execute('DELETE FROM plant_records WHERE id=?', [id]);
    }
    for (const id of users) {
      await pool.execute('DELETE FROM plots WHERE user_id=?', [id]);
      await pool.execute('DELETE FROM users WHERE id=?', [id]);
    }
    await pool.end();
  });
  test('EXP-01 初始化包含用户经纬度字段', async () => {
    const [rows] = await pool.execute("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'");
    const names = rows.map(row => row.COLUMN_NAME);
    assert.ok(names.includes('home_lat') && names.includes('home_lng'));
  });
  const valid = { name: '回归地块', region: '四川', areaMu: 2 };
  for (const [id, areaMu] of [['02', 'abc'], ['03', true], ['04', 100000000], ['05', 0.001]]) {
    test(`EXP-${id} 新增地块拒绝非法面积 ${JSON.stringify(areaMu)}`, async () => {
      assert.equal((await call('/plots', 'POST', { ...valid, areaMu })).status, 400);
    });
  }
  test('EXP-06 修改地块拒绝非数值面积且原数据不变', async () => {
    const id = await addPlot();
    assert.equal((await call(`/plots/${id}`, 'PUT', { areaMu: 'abc' })).status, 400);
    const [rows] = await pool.execute('SELECT area_mu FROM plots WHERE id=?', [id]);
    assert.equal(Number(rows[0].area_mu), 2);
  });
  test('EXP-07 新增地块拒绝空白名称', async () => {
    assert.equal((await call('/plots', 'POST', { ...valid, name: '   ' })).status, 400);
  });
  test('EXP-08 修改地块拒绝空白区域', async () => {
    assert.equal((await call(`/plots/${await addPlot()}`, 'PUT', { region: '  ' })).status, 400);
  });
  test('EXP-09 新增地块拒绝越界纬度', async () => {
    assert.equal((await call('/plots', 'POST', { ...valid, latitude: 91, longitude: 120 })).status, 400);
  });
  test('EXP-10 修改地块拒绝越界经度', async () => {
    assert.equal((await call(`/plots/${await addPlot()}`, 'PUT', { latitude: 30, longitude: 181 })).status, 400);
  });
  test('EXP-11 新增地块拒绝只提供一个坐标', async () => {
    assert.equal((await call('/plots', 'POST', { ...valid, latitude: 30 })).status, 400);
  });
  test('EXP-12 合法零坐标和面积下界可以保存', async () => {
    const result = await call('/plots', 'POST', { ...valid, areaMu: 0.01, latitude: 0, longitude: 0 });
    assert.equal(result.status, 201); assert.equal(Number(result.data.latitude), 0);
    assert.equal(Number(result.data.area_mu), 0.01);
  });
  test('EXP-13 不提供坐标可保存为空', async () => {
    const result = await call('/plots', 'POST', valid);
    assert.equal(result.status, 201); assert.equal(result.data.latitude, null); assert.equal(result.data.longitude, null);
  });
  test('EXP-14 删除不存在的地块返回404', async () => {
    assert.equal((await call('/plots/2147483647', 'DELETE')).status, 404);
  });
  test('EXP-15 删除他人地块返回404并保留数据', async () => {
    const id = await addPlot(other);
    assert.equal((await call(`/plots/${id}`, 'DELETE')).status, 404);
    const [rows] = await pool.execute('SELECT id FROM plots WHERE id=?', [id]); assert.equal(rows.length, 1);
  });
  test('EXP-16 删除已有种植记录的地块返回409', async () => {
    const id = await addRecord();
    const [rows] = await pool.execute('SELECT plot_id FROM plant_records WHERE id=?', [id]);
    assert.equal((await call(`/plots/${rows[0].plot_id}`, 'DELETE')).status, 409);
    const [remaining] = await pool.execute('SELECT id FROM plant_records WHERE id=?', [id]); assert.equal(remaining.length, 1);
  });
  test('EXP-17 删除自己的空地块成功且重复删除返回404', async () => {
    const id = await addPlot();
    assert.equal((await call(`/plots/${id}`, 'DELETE')).status, 200);
    assert.equal((await call(`/plots/${id}`, 'DELETE')).status, 404);
  });
  test('EXP-18 两名审核员同时审核仅一次成功且仅一条审计', async () => {
    const id = await addRecord();
    const original = pool.execute;
    let arrivals = 0, release;
    const gate = new Promise(resolve => { release = resolve; });
    // 将两个请求固定在状态读取之后，真实 MySQL 执行后续事务和行锁。
    pool.execute = async function(sql, params) {
      const result = await original.call(this, sql, params);
      if (sql.includes('SELECT id, user_id, status FROM plant_records') && Number(params[0]) === id) {
        if (++arrivals === 2) release();
        await gate;
      }
      return result;
    };
    let results;
    try {
      results = await Promise.all([
        call(`/reviews/${id}/approve`, 'POST', { comment: '通过' }, reviewer),
        call(`/reviews/${id}/reject`, 'POST', { comment: '驳回' }, reviewer2)
      ]);
    } finally { pool.execute = original; }
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    const [audits] = await pool.execute("SELECT result FROM audit_records WHERE target_type='plant_record' AND target_id=?", [id]);
    const [logs] = await pool.execute("SELECT id FROM operation_logs WHERE target_type='plant_record' AND target_id=?", [id]);
    const [current] = await pool.execute('SELECT status FROM plant_records WHERE id=?', [id]);
    assert.equal(audits.length, 1); assert.equal(logs.length, 1); assert.equal(audits[0].result, current[0].status);
  });
  test('EXP-19 审核拒绝501字意见且记录保持待审核', async () => {
    const id = await addRecord();
    assert.equal((await call(`/reviews/${id}/reject`, 'POST', { comment: '字'.repeat(501) }, reviewer)).status, 400);
    const [rows] = await pool.execute('SELECT status FROM plant_records WHERE id=?', [id]); assert.equal(rows[0].status, 'pending');
  });
  test('EXP-20 审核拒绝对象类型的意见', async () => {
    assert.equal((await call(`/reviews/${await addRecord()}/reject`, 'POST', { comment: { text: '错误对象' } }, reviewer)).status, 400);
  });
  test('EXP-21 500字审核意见可保存', async () => {
    assert.equal((await call(`/reviews/${await addRecord()}/reject`, 'POST', { comment: '字'.repeat(500) }, reviewer)).status, 200);
  });
  test('EXP-22 无意见驳回返回400', async () => {
    assert.equal((await call(`/reviews/${await addRecord()}/reject`, 'POST', {}, reviewer)).status, 400);
  });
  test('EXP-23 已审核记录不可重复审核', async () => {
    assert.equal((await call(`/reviews/${await addRecord('approved')}/approve`, 'POST', {}, reviewer)).status, 400);
  });
  test('EXP-24 审计写入故障使状态和审计一起回滚', async () => {
    const id = await addRecord(); const original = pool.getConnection;
    pool.getConnection = async function() {
      const connection = await original.call(this); const execute = connection.execute;
      connection.execute = function(sql, params) {
        if (sql.includes('INSERT INTO operation_logs')) throw new Error('实验故障注入');
        return execute.call(this, sql, params);
      };
      const release = connection.release;
      connection.release = function() { this.execute = execute; this.release = release; return release.call(this); };
      return connection;
    };
    try { assert.equal((await call(`/reviews/${id}/approve`, 'POST', {}, reviewer)).status, 500); }
    finally { pool.getConnection = original; }
    const [rows] = await pool.execute('SELECT status FROM plant_records WHERE id=?', [id]);
    const [audits] = await pool.execute("SELECT id FROM audit_records WHERE target_type='plant_record' AND target_id=?", [id]);
    assert.equal(rows[0].status, 'pending'); assert.equal(audits.length, 0);
  });
});
