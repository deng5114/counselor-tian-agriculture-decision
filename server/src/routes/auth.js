const express = require('express');
const { pool } = require('../db');
const { hashPassword, verifyPassword } = require('../password');

const router = express.Router();

// 预置身份（下拉框可搜索选择）
const predefinedRoles = [
  { value: 'farmer', label: '种植农户' },
  { value: 'fish_farmer', label: '水产养殖户（渔户）' },
  { value: 'livestock', label: '畜牧养殖户' },
  { value: 'poultry', label: '家禽养殖户' },
  { value: 'fruit_grower', label: '果树种植户' },
  { value: 'forestry', label: '林业种植户' },
  { value: 'tea_grower', label: '茶叶种植户' },
  { value: 'agronomist', label: '农技人员' },
  { value: 'admin', label: '区域管理者' }
];

// 注册：nickname + role(身份) + region + password，写入 users 表并返回演示鉴权头
router.post('/register', async (req, res, next) => {
  try {
    const { nickname = '', role = '', region = '', password = '', homeLat = null, homeLng = null } = req.body || {};

    const name = String(nickname).trim();
    const roleValue = String(role).trim();
    const regionValue = String(region).trim() || '示范区';
    const pwd = String(password);

    if (!name) {
      return res.status(400).json({ code: 400, message: '请填写昵称/姓名', data: null });
    }
    if (!roleValue) {
      return res.status(400).json({ code: 400, message: '请选择身份', data: null });
    }
    if (roleValue.length > 50) {
      return res.status(400).json({ code: 400, message: '身份名称过长', data: null });
    }
    if (pwd.length < 6) {
      return res.status(400).json({ code: 400, message: '密码长度至少 6 位', data: null });
    }

    // 昵称重复检测
    const [exists] = await pool.execute('SELECT id FROM users WHERE nickname = ? LIMIT 1', [name]);
    if (exists.length) {
      return res.status(400).json({ code: 400, message: '该昵称已被注册，请更换或直接登录', data: null });
    }

    const openid = 'wx-reg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    const passwordHash = hashPassword(pwd);
    const [result] = await pool.execute(
      'INSERT INTO users (openid, nickname, password_hash, role, region, home_lat, home_lng) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [openid, name, passwordHash, roleValue, regionValue, homeLat, homeLng]
    );

    const user = { id: result.insertId, nickname: name, role: roleValue, region: regionValue, homeLat, homeLng };
    return res.status(201).json({
      code: 0,
      message: '注册成功',
      data: {
        user,
        demoHeaders: { 'x-demo-user-id': String(user.id), 'x-demo-role': roleValue }
      }
    });
  } catch (error) {
    next(error);
  }
});

// 登录：根据昵称匹配账号，校验密码
router.post('/login', async (req, res, next) => {
  try {
    const { nickname = '', password = '' } = req.body || {};
    const name = String(nickname).trim();
    const pwd = String(password);

    if (!name) {
      return res.status(400).json({ code: 400, message: '请填写昵称/姓名', data: null });
    }
    if (!pwd) {
      return res.status(400).json({ code: 400, message: '请填写密码', data: null });
    }

    const [rows] = await pool.execute(
      'SELECT * FROM users WHERE nickname = ? ORDER BY id DESC LIMIT 1',
      [name]
    );

    if (!rows.length) {
      return res.status(404).json({ code: 404, message: '账号不存在，请先注册', data: null });
    }

    const u = rows[0];
    if (!verifyPassword(pwd, u.password_hash)) {
      return res.status(401).json({ code: 401, message: '密码错误', data: null });
    }

    const user = { id: u.id, nickname: u.nickname, role: u.role, region: u.region, homeLat: u.home_lat, homeLng: u.home_lng };
    return res.json({
      code: 0,
      message: 'ok',
      data: {
        user,
        demoHeaders: { 'x-demo-user-id': String(user.id), 'x-demo-role': user.role }
      }
    });
  } catch (error) {
    next(error);
  }
});

// 提供给前端渲染的可选身份列表
router.get('/roles', (req, res) => {
  res.json({ code: 0, message: 'ok', data: predefinedRoles });
});

module.exports = router;
