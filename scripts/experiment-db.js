// 只连接显式指定的隔离数据库，不读取项目 .env。
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('../server/node_modules/mysql2/promise');

async function main() {
  const database = process.env.DB_NAME;
  if (!['agriculture_experiment_56', 'agriculture_experiment_56_fresh'].includes(database) || process.env.DB_PORT !== '3307') {
    throw new Error('请设置隔离库 DB_NAME=agriculture_experiment_56 或 agriculture_experiment_56_fresh，DB_PORT=3307');
  }
  const connection = await mysql.createConnection({ host: '127.0.0.1', port: 3307,
    user: 'root', password: '', multipleStatements: true });
  try {
    const mode = process.argv[2];
    if (mode === 'init') {
      for (const file of ['schema.sql', 'seed.sql', 'linkage.sql']) {
        const sql = fs.readFileSync(path.resolve(__dirname, '../database', file), 'utf8')
          .replaceAll('agriculture_decision', database);
        await connection.query(sql);
        console.log('已执行 ' + file);
      }
    } else if (mode === 'migrate') {
      await connection.query('USE ' + database);
      const sql = fs.readFileSync(path.resolve(__dirname, '../database/migrate_midterm_schema.sql'), 'utf8');
      for (const statement of sql.replace(/^DELIMITER.*$/gm, '').split('//').map(s => s.trim()).filter(Boolean)) {
        if (statement !== ';') await connection.query(statement);
      }
      console.log('迁移成功');
    } else if (mode === 'inspect') {
      const [version] = await connection.query('SELECT VERSION() AS version');
      const [columns] = await connection.execute("SELECT COLUMN_NAME, COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='users'", [database]);
      console.log(JSON.stringify({ database, version, columns }, null, 2));
    } else throw new Error('用法：node scripts/experiment-db.js init|migrate|inspect');
  } finally { await connection.end(); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
