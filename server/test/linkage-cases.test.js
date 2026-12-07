const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');

test('HTTP 与数据库：种养结合案例可读取并返回前三项推荐', async () => {
  const app = require('../src/app');
  const { pool } = require('../src/db');
  let server;
  try {
    const [users] = await pool.execute(
      "SELECT id FROM users WHERE role = 'farmer' ORDER BY id LIMIT 1"
    );
    assert.ok(users.length, '测试数据库需要至少一个 farmer 用户');

    const [schema] = await pool.execute(
      `SELECT COUNT(*) AS count
         FROM information_schema.tables
        WHERE table_schema = DATABASE() AND table_name = 'linkage_cases'`
    );
    assert.equal(Number(schema[0].count), 1);

    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}/api/linkage-cases`;
    const headers = {
      'content-type': 'application/json',
      'x-demo-user-id': String(users[0].id)
    };

    const listResponse = await fetch(base, { headers });
    const listBody = await listResponse.json();
    assert.equal(listResponse.status, 200);
    assert.ok(listBody.data.length >= 6);
    assert.ok(listBody.data.some((item) => item.name === '稻鱼共生'));

    const recommendResponse = await fetch(`${base}/recommend`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        soilType: '壤土',
        areaMu: 10,
        budget: 30000,
        experienceLevel: '中等',
        temperature: 25
      })
    });
    const recommendBody = await recommendResponse.json();
    assert.equal(recommendResponse.status, 200);
    assert.equal(recommendBody.data.top3.length, 3);
    assert.ok(recommendBody.data.all.length >= 6);
    assert.ok(recommendBody.data.top3.every((item) => Number.isFinite(item.score)));
  } finally {
    if (server) {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    await pool.end();
  }
});
