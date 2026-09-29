const express = require('express');
const { pool } = require('../db');
const { requireLogin, requireRole } = require('../middleware/auth');

const router = express.Router();
const FARMER_ROLES = ['farmer', 'fish_farmer', 'livestock', 'poultry', 'fruit_grower', 'forestry', 'tea_grower', 'other'];

// GET /api/linkage-cases  —— 全部案例列表
router.get('/', requireLogin, async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM linkage_cases WHERE enabled=TRUE ORDER BY cost_per_mu');
    res.json({ code: 0, message: 'ok', data: rows });
  } catch (e) { next(e); }
});

// POST /api/linkage-cases/recommend
// body: { plotId?, soilType?, areaMu?, budget?, experienceLevel?, temperature? }
router.post('/recommend', requireLogin, requireRole(...FARMER_ROLES), async (req, res, next) => {
  try {
    const body = req.body || {};
    let soilType = body.soilType || '';
    let areaMu = Number(body.areaMu) || 0;
    let temperature = Number(body.temperature);

    // 有 plotId 就从地块读
    if (body.plotId) {
      const [plots] = await pool.execute(
        'SELECT name, soil_type, area_mu FROM plots WHERE id=? AND user_id=?',
        [body.plotId, req.user.id]
      );
      if (plots.length) {
        soilType = plots[0].soil_type || soilType;
        areaMu = Number(plots[0].area_mu) || areaMu;
      }
    }

    const budget = Number(body.budget) || 0;
    const expLevel = body.experienceLevel || '初级';

    const [cases] = await pool.execute('SELECT * FROM linkage_cases WHERE enabled=TRUE');

    const expOrder = { '初级': 1, '中等': 2, '熟练': 3 };

    const scored = cases.map(c => {
      const reasons = [];
      let score = 0;

      // 土壤 25 分
      const soils = (c.suitable_soil || '').split(',').map(s => s.trim());
      const soilOk = soils.includes(soilType);
      const soilScore = soilOk ? 100 : 50;
      reasons.push(soilOk ? `您的${soilType}适合该模式` : `该模式偏好${soils.join('/')}，您的${soilType}一般`);
      score += soilScore * 0.25;

      // 气候 25 分（基于当前温度）
      let climateScore = 60;
      if (Number.isFinite(temperature)) {
        if (temperature >= Number(c.min_temp) && temperature <= Number(c.max_temp)) {
          climateScore = 95;
          reasons.push(`当前${temperature}℃在该模式适宜温度(${c.min_temp}~${c.max_temp}℃)内`);
        } else {
          climateScore = 40;
          reasons.push(`当前${temperature}℃偏离适宜温度${c.min_temp}~${c.max_temp}℃`);
        }
      } else {
        reasons.push('未提供当前温度，气候按中性评分');
      }
      score += climateScore * 0.25;

      // 成本 20 分：预算/亩 vs 该模式每亩成本
      const totalCost = Number(c.cost_per_mu) * (areaMu || c.min_area_mu);
      let costScore = 50;
      if (budget > 0) {
        if (budget >= totalCost) { costScore = 95; reasons.push(`您的预算约覆盖${Math.round(areaMu || c.min_area_mu)}亩所需启动资金`); }
        else { costScore = 40; reasons.push(`该模式约需${totalCost}元，您当前预算${budget}元偏紧`); }
      } else {
        reasons.push(`该模式每亩启动成本约${c.cost_per_mu}元`);
      }
      score += costScore * 0.20;

      // 经验 15 分
      const userExp = expOrder[expLevel] || 1;
      const caseExp = expOrder[c.experience_level] || 1;
      let expScore;
      if (userExp >= caseExp) { expScore = 95; reasons.push(`您的${expLevel}经验满足该模式要求（${c.experience_level}）`); }
      else { expScore = 50; reasons.push(`该模式建议${c.experience_level}经验，您目前${expLevel}需学习`); }
      score += expScore * 0.15;

      // 面积 15 分
      let areaScore;
      if (areaMu >= Number(c.min_area_mu)) { areaScore = 90; reasons.push(`您${areaMu}亩达到起步规模${c.min_area_mu}亩`); }
      else { areaScore = 45; reasons.push(`建议至少${c.min_area_mu}亩才经济，您现${areaMu}亩`); }
      score += areaScore * 0.15;

      return {
        id: c.id,
        name: c.name,
        category: c.category,
        summary: c.summary,
        score: Math.round(score),
        reasons,
        costPerMu: Number(c.cost_per_mu),
        estimatedTotalCost: Math.round(totalCost),
        experienceLevel: c.experience_level,
        marketRisk: c.market_risk,
        successFactors: c.success_factors,
        exampleRegion: c.example_region
      };
    });

    scored.sort((a, b) => b.score - a.score);
    res.json({
      code: 0, message: 'ok',
      data: {
        top3: scored.slice(0, 3),
        all: scored
      }
    });
  } catch (e) { next(e); }
});

module.exports = router;
