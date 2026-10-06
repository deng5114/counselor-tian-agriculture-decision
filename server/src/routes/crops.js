const express = require('express');
const { pool } = require('../db');

const router = express.Router();

// 获取启用的作物列表（供新增地块/下拉选择）
router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, name, suitable_soil, cost_level, experience_level FROM crops WHERE enabled = TRUE ORDER BY id ASC'
    );
    res.json({ code: 0, message: 'ok', data: rows });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
