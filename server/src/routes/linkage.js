const express = require('express');
const { pool } = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');

const router = express.Router();
const FARMER_ROLES = ['farmer', 'fish_farmer', 'livestock', 'poultry', 'fruit_grower', 'forestry', 'tea_grower', 'other'];

// 公开列表：只返回已审核通过的（所有登录用户可见）
router.get('/', requireLogin, async (req, res, next) => {
  try {
    const category = req.query.category || '';
    let sql = `SELECT id, category, title, content, contact, created_at FROM linkage_posts WHERE status='approved'`;
    const params = [];
    if (category) { sql += ` AND category=?`; params.push(category); }
    sql += ` ORDER BY created_at DESC`;
    const [rows] = await pool.execute(sql, params);
    res.json({ code: 0, message: 'ok', data: rows });
  } catch (e) { next(e); }
});

// 养殖户提交联动信息（提交后待审核）
router.post('/', requireLogin, requireRole(...FARMER_ROLES), async (req, res, next) => {
  try {
    const { category, title, content, contact } = req.body || {};
    if (!title || !content) return res.status(400).json({ code: 400, message: '标题和内容不能为空', data: null });
    await pool.execute(
      `INSERT INTO linkage_posts (user_id, category, title, content, contact) VALUES (?,?,?,?,?)`,
      [req.user.id, category || 'cooperation', String(title).slice(0,100), String(content).slice(0,1000), String(contact||'').slice(0,255)]
    );
    res.json({ code: 0, message: '提交成功，待农技审核后公开', data: null });
  } catch (e) { next(e); }
});

// 农技员看待审核列表
router.get('/pending', requireLogin, requireRole('agronomist', 'admin'), async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT l.*, u.nickname FROM linkage_posts l JOIN users u ON l.user_id=u.id WHERE l.status='pending' ORDER BY l.created_at DESC`
    );
    res.json({ code: 0, message: 'ok', data: rows });
  } catch (e) { next(e); }
});

// 农技员审核
router.post('/:id/review', requireLogin, requireRole('agronomist', 'admin'), async (req, res, next) => {
  try {
    const id = req.params.id;
    const { action, comment } = req.body || {};
    if (!['approve','reject'].includes(action)) return res.status(400).json({ code: 400, message: '操作不合法', data: null });
    if (action === 'reject' && !(comment || '').trim()) {
      return res.status(400).json({ code: 400, message: '驳回必须填写原因', data: null });
    }
    const status = action === 'approve' ? 'approved' : 'rejected';
    await pool.execute(`UPDATE linkage_posts SET status=?, review_comment=? WHERE id=?`, [status, comment || '', id]);
    res.json({ code: 0, message: action === 'approve' ? '已通过并公开' : '已驳回', data: null });
  } catch (e) { next(e); }
});

module.exports = router;
