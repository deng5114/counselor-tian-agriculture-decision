require('dotenv').config();
const { pool } = require('./src/db');
async function main() {
  const [rows] = await pool.execute('SELECT id, nickname, role FROM users');
  rows.forEach(r => console.log(r.id, r.nickname, '| role=[' + r.role + ']'));
  process.exit(0);
}
main().catch(e => { console.error(e); process.exit(1); });
