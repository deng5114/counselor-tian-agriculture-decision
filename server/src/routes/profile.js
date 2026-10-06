const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { pool } = require('../db');
const { requireLogin } = require('../middleware/auth');

const router = express.Router();

const AVATAR_DIR = path.join(__dirname, '../../uploads/avatars');
const BACKGROUND_DIR = path.join(__dirname, '../../uploads/backgrounds');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function makeUploader(dir, maxMB) {
  ensureDir(dir);
  const storage = multer.diskStorage({
    destination: dir,
    filename: (req, file, cb) => {
      let ext = (path.extname(file.originalname) || '.png').toLowerCase();
      if (!['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext)) ext = '.png';
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
    }
  });
  return multer({ storage, limits: { files: 1, fileSize: maxMB * 1024 * 1024 } }).single('file');
}

function saveFile(uploader, column, subdir, maxMB, req, res, next) {
  uploader(req, res, async (error) => {
    if (error) {
      const message = error.code === 'LIMIT_FILE_SIZE' ? `图片不能超过 ${maxMB}MB` : '文件上传失败';
      return res.status(400).json({ code: 400, message, data: null });
    }
    if (!req.file) return res.status(400).json({ code: 400, message: '请选择图片', data: null });
    const url = `/uploads/${subdir}/${req.file.filename}`;
    try {
      await pool.execute(`UPDATE users SET ${column} = ? WHERE id = ?`, [url, req.user.id]);
      return res.json({ code: 0, message: 'ok', data: { url } });
    } catch (e) {
      return next(e);
    }
  });
}

// 获取当前用户资料
router.get('/', requireLogin, async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, nickname, role, region, home_lat, home_lng, avatar_url, background_url, bio, contact FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!rows.length) return res.status(404).json({ code: 404, message: '用户不存在', data: null });
    res.json({ code: 0, message: 'ok', data: rows[0] });
  } catch (error) {
    next(error);
  }
});

// 更新简介 / 联系方式 / 所在区域
router.put('/', requireLogin, async (req, res, next) => {
  try {
    const { bio = '', contact = '', region = null, homeLat = null, homeLng = null } = req.body || {};
    await pool.execute(
      'UPDATE users SET bio = ?, contact = ?, region = COALESCE(?, region), home_lat = COALESCE(?, home_lat), home_lng = COALESCE(?, home_lng) WHERE id = ?',
      [String(bio).slice(0, 1000), String(contact).slice(0, 255),
       region ? String(region).slice(0, 100) : null,
       homeLat, homeLng, req.user.id]
    );
    const [rows] = await pool.execute(
      'SELECT id, nickname, role, region, home_lat, home_lng, avatar_url, background_url, bio, contact FROM users WHERE id = ?',
      [req.user.id]
    );
    res.json({ code: 0, message: '保存成功', data: rows[0] });
  } catch (error) {
    next(error);
  }
});

// 上传头像
router.post('/avatar', requireLogin, (req, res, next) => {
  saveFile(makeUploader(AVATAR_DIR, 4), 'avatar_url', 'avatars', 4, req, res, next);
});

// 上传背景图
router.post('/background', requireLogin, (req, res, next) => {
  saveFile(makeUploader(BACKGROUND_DIR, 4), 'background_url', 'backgrounds', 4, req, res, next);
});

module.exports = router;
