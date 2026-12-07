const express = require('express');
const { pool } = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');
const { soilByRegion } = require('../services/soil');

const router = express.Router();
const { coordinates } = require('../services/weather');

function validatePlot({ name, region, areaMu, latitude, longitude }) {
  const validText = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 100;
  if (!validText(name) || !validText(region)) {
    throw Object.assign(new Error('地块名称和区域必须为1至100字的非空文本'), { statusCode: 400 });
  }
  const area = Number(areaMu);
  if (!['number', 'string'].includes(typeof areaMu) || String(areaMu).trim() === '' ||
      !Number.isFinite(area) || area < 0.01 || area > 99999999.99 ||
      Math.abs(area * 100 - Math.round(area * 100)) > 0.00001) {
    throw Object.assign(new Error('面积必须为0.01至99999999.99之间的数值，最多两位小数'), { statusCode: 400 });
  }
  return latitude == null && longitude == null ? { latitude: null, longitude: null } : coordinates(latitude, longitude);
}

function plotError(error, res, next) {
  if (error.statusCode === 400) return res.status(400).json({ code: 400, message: error.message, data: null });
  next(error);
}

router.delete('/:id', requireLogin, requireRole('farmer','fish_farmer','livestock','poultry','fruit_grower','forestry','tea_grower','other'), async (req, res, next) => {
  try {
    const [result] = await pool.execute('DELETE FROM plots WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!result.affectedRows) return res.status(404).json({ code: 404, message: '地块不存在或无权访问', data: null });
    res.json({ code: 0, message: '已删除', data: null });
  } catch (e) {
    if (e.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ code: 409, message: '地块已有种植记录，不能删除', data: null });
    next(e);
  }
});

router.put('/:id', requireLogin, requireRole('farmer','fish_farmer','livestock','poultry','fruit_grower','forestry','tea_grower','other'), async (req, res, next) => {
  try {
    const [owned] = await pool.execute('SELECT * FROM plots WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!owned.length) return res.status(404).json({ code: 404, message: '地块不存在或无权访问', data: null });
    const old = owned[0];
    const { name = old.name, cropName = old.crop_name, areaMu = old.area_mu, soilType, region = old.region, latitude = old.latitude, longitude = old.longitude } = req.body || {};
    const location = validatePlot({ name, region, areaMu, latitude, longitude });

    let finalSoil = soilType || old.soil_type;
    if (soilType === '') {
      const auto = soilByRegion(region);
      if (auto) finalSoil = auto.generic;
    }

    await pool.execute(
      `UPDATE plots SET name=?, crop_name=?, area_mu=?, soil_type=?, region=?, latitude=?, longitude=? WHERE id=? AND user_id=?`,
      [name.trim(), String(cropName).slice(0,50), Number(areaMu), finalSoil, region.trim(), location.latitude, location.longitude, req.params.id, req.user.id]
    );
    const [rows] = await pool.execute('SELECT * FROM plots WHERE id = ?', [req.params.id]);
    res.json({ code: 0, message: '地块已更新', data: rows[0] });
  } catch (error) { plotError(error, res, next); }
});

router.put('/:id/location', requireLogin, requireRole('farmer','fish_farmer','livestock','poultry','fruit_grower','forestry','tea_grower','other'), async (req, res, next) => {
  try {
    const location = coordinates(req.body?.latitude, req.body?.longitude);
    const [owned] = await pool.execute('SELECT id FROM plots WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!owned.length) return res.status(404).json({ code: 404, message: '地块不存在或无权访问', data: null });
    await pool.execute('UPDATE plots SET latitude = ?, longitude = ? WHERE id = ? AND user_id = ?', [location.latitude, location.longitude, req.params.id, req.user.id]);
    res.json({ code: 0, message: '地块位置已保存', data: location });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ code: error.statusCode, message: error.message, data: null });
    next(error);
  }
});

router.post('/', requireLogin, requireRole('farmer','fish_farmer','livestock','poultry','fruit_grower','forestry','tea_grower','other'), async (req, res, next) => {
  try {
    const { name, cropName = '', areaMu, soilType, region, latitude = null, longitude = null } = req.body || {};

    const location = validatePlot({ name, region, areaMu, latitude, longitude });

    // 土壤类型：用户没填就按省份自动查（中国土壤地理分布）
    let finalSoil = soilType;
    let soilSource = '用户填写';
    if (!finalSoil) {
      const auto = soilByRegion(region);
      if (auto) { finalSoil = auto.generic; soilSource = `区域典型土壤（${auto.type}）`; }
      else { finalSoil = '壤土'; soilSource = '默认壤土'; }
    }

    const [result] = await pool.execute(
      `INSERT INTO plots (user_id, name, crop_name, area_mu, soil_type, region, latitude, longitude)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, name.trim(), String(cropName).slice(0, 50), Number(areaMu), finalSoil, region.trim(), location.latitude, location.longitude]
    );

    const [rows] = await pool.execute('SELECT * FROM plots WHERE id = ?', [result.insertId]);
    res.status(201).json({ code: 0, message: '创建地块成功', data: { ...rows[0], soil_source: soilSource } });
  } catch (error) {
    plotError(error, res, next);
  }
});

router.get('/', requireLogin, requireRole('farmer','fish_farmer','livestock','poultry','fruit_grower','forestry','tea_grower','other'), async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT * FROM plots WHERE user_id = ? ORDER BY created_at DESC',
      [req.user.id]
    );
    res.json({ code: 0, message: 'ok', data: rows });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', requireLogin, async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT p.*, u.nickname AS owner_name
       FROM plots p JOIN users u ON u.id = p.user_id
       WHERE p.id = ? AND (p.user_id = ? OR ? IN ('agronomist', 'admin'))`,
      [req.params.id, req.user.id, req.user.role || '']
    );

    if (!rows.length) {
      return res.status(404).json({ code: 404, message: '地块不存在或无权访问', data: null });
    }
    res.json({ code: 0, message: 'ok', data: rows[0] });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
