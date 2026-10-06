const express = require('express');
const { requireLogin, requireRole } = require('../middleware/auth');
const { getDisasterAlerts, getOverviewAlerts } = require('../services/disaster');
const router = express.Router();

// 首页自动预警：拉当前用户所有地块，无需手选
router.get('/overview', requireLogin, requireRole('farmer','fish_farmer','livestock','poultry','fruit_grower','forestry','tea_grower','other'), async (req, res, next) => {
  try {
    const data = await getOverviewAlerts({
      userId: req.user.id,
      fallbackLat: req.query.lat,
      fallbackLng: req.query.lng
    });
    res.json({ code: 0, message: 'ok', data });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ code: error.statusCode, message: error.message, data: null });
    next(error);
  }
});
router.get('/locations', requireLogin, requireRole('farmer','fish_farmer','livestock','poultry','fruit_grower','forestry','tea_grower','other'), async (req, res, next) => {
  try {
    const data = await require('../services/weather').searchLocations(req.query.name);
    res.json({ code: 0, message: data.length ? '请选择匹配地点' : '未找到地点，可尝试拼音或填写经纬度', data });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ code: error.statusCode, message: error.message, data: null });
    next(error);
  }
});
router.get('/', requireLogin, requireRole('farmer','fish_farmer','livestock','poultry','fruit_grower','forestry','tea_grower','other'), async (req, res, next) => {
  try {
    const { plotId, cropName } = req.query;
    if (typeof plotId !== 'string' || !/^\d+$/.test(plotId) || !Number.isSafeInteger(Number(plotId)) || Number(plotId) < 1 || typeof cropName !== 'string' || !cropName.trim() || cropName.length > 50) return res.status(400).json({ code: 400, message: '请提供有效地块和作物', data: null });
    const data = await getDisasterAlerts({ plotId: Number(plotId), userId: req.user.id, cropName: cropName.trim() });
    res.json({ code: 0, message: '天气查询完成', data });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ code: error.statusCode, message: error.message, data: null });
    next(error);
  }
});
module.exports = router;
