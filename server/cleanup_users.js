require('dotenv').config();
const { pool } = require('./src/db');
async function main() {
  // 先看看哪些是垃圾账号
  const [bad] = await pool.execute("SELECT id, nickname, role FROM users WHERE nickname LIKE '%?%' OR nickname = '' OR role NOT IN ('farmer','fish_farmer','livestock','poultry','fruit_grower','forestry','tea_grower','agronomist','admin','other')");
  console.log('将清理以下账号:');
  bad.forEach(r => console.log(' -', r.id, r.nickname, '[' + r.role + ']'));

  for (const u of bad) {
    // 先删关联数据
    await pool.execute('DELETE FROM linkage_posts WHERE user_id=?', [u.id]);
    await pool.execute('DELETE FROM plant_records WHERE user_id=?', [u.id]);
    await pool.execute('DELETE FROM plots WHERE user_id=?', [u.id]);
    await pool.execute('DELETE FROM users WHERE id=?', [u.id]);
    console.log('已删除用户', u.id);
  }

  const [all] = await pool.execute('SELECT id, nickname, role FROM users ORDER BY id');
  console.log('\n剩余账号:');
  all.forEach(r => console.log(' -', r.id, r.nickname, '[' + r.role + ']'));
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
