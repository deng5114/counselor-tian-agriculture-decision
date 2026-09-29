const { pool } = require('../db');
const { getWeather } = require('./weather');

const EXPERIENCE_SCORE = {
  初级: 70,
  中等: 85,
  熟练: 100
};

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function soilScore(crop, soilType) {
  const soils = crop.suitable_soil.split(',').map((item) => item.trim());
  return soils.includes(soilType) ? 95 : 45;
}

function climateScore(crop, temperature, gdd10 = null) {
  if (temperature === null || temperature === undefined || temperature === '') {
    // 没有温度就用积温兜底
    if (gdd10 !== null && gdd10 !== undefined) return gddScore(crop, gdd10);
    return 60;
  }
  const value = Number(temperature);
  const min = Number(crop.min_temperature);
  const max = Number(crop.max_temperature);
  let score;
  if (value < min - 5 || value > max + 5) {
    score = 0;
  } else if (value < min || value > max) {
    const over = value < min ? (min - value) : (value - max);
    score = clamp(55 - over * 8);
  } else {
    const distance = Math.min(value - min, max - value);
    const range = Math.max((max - min) / 2, 1);
    score = clamp(70 + (distance / range) * 30);
  }
  // 积温修正：过去30天≥10℃活动积温是否匹配作物类型
  if (gdd10 !== null && gdd10 !== undefined) {
    score = Math.round(score * 0.6 + gddScore(crop, gdd10) * 0.4);
  }
  return clamp(score);
}

// 积温匹配：按作物最低生长温度判断它是喜温还是耐寒，再对比近30天积温
function gddScore(crop, gdd10) {
  const min = Number(crop.min_temperature);
  let target;
  if (min >= 15) target = [200, 500];      // 喜温作物（水稻/棉花/西瓜）需要足够积温
  else if (min >= 8) target = [100, 350];  // 中温作物（玉米/番茄）
  else target = [20, 200];                  // 耐寒作物（小麦/菠菜/油菜）
  const [lo, hi] = target;
  if (gdd10 < lo * 0.5) return 30;          // 积温严重不足
  if (gdd10 < lo) return 60;
  if (gdd10 <= hi) return 95;
  if (gdd10 <= hi * 1.3) return 75;
  return 40; // 积温过高（比如冬天种喜凉作物到了夏天）
}

function costScore(crop, budget, areaMu = 1) {
  if (budget === null || budget === undefined || budget === '') return 60;
  // 预估总成本 = 每亩每季成本 × 地块亩数
  const expectedCost = Number(crop.cost_per_mu || 1000) * Number(areaMu || 1);
  return clamp((Number(budget) / expectedCost) * 100);
}

function marketScore(rows) {
  if (rows.length < 2) return { score: 60, risk: '市场数据不足，建议结合当地行情进一步确认' };
  const prices = rows.map((row) => Number(row.average_price));
  const average = prices.reduce((sum, value) => sum + value, 0) / prices.length;
  const variation = average ? (Math.max(...prices) - Math.min(...prices)) / average : 1;
  if (variation > 0.5) return { score: 40, risk: '近年价格波动较大' };
  if (variation > 0.25) return { score: 65, risk: '近年价格存在一定波动' };
  return { score: 90, risk: null };
}

// 根据近3年市场数据估算收益：亩产(斤/亩) × 均价(元/斤) × 亩数
function estimateRevenue(rows, areaMu) {
  if (!rows || rows.length < 2) return null;
  // 每年亩产(吨/亩) = output_ton / planting_area_mu，换算成斤(×2000)
  const yieldsJinPerMu = rows.map(r => {
    const mu = Number(r.planting_area_mu);
    const tons = Number(r.output_ton);
    return mu > 0 ? (tons / mu) * 2000 : 0;
  }).filter(v => v > 0);
  if (!yieldsJinPerMu.length) return null;
  const avgYield = yieldsJinPerMu.reduce((a, b) => a + b, 0) / yieldsJinPerMu.length;
  const prices = rows.map(r => Number(r.average_price));
  const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length;
  const revenue = Math.round(avgYield * avgPrice * areaMu);
  return { avgYield: Math.round(avgYield), avgPrice, revenue };
}

function experienceScore(crop, experienceLevel) {
  const userScore = EXPERIENCE_SCORE[experienceLevel] || 60;
  if (!crop.experience_level || crop.experience_level === experienceLevel) return userScore;
  if (crop.experience_level === '初级' && userScore >= 70) return userScore;
  return clamp(userScore - 15);
}

async function recommend({ plotId, userId, temperature = null, budget = null, experienceLevel = null }) {
  const [plots] = await pool.execute(
    'SELECT id, soil_type, region, area_mu, latitude, longitude FROM plots WHERE id = ? AND user_id = ?',
    [plotId, userId]
  );
  if (!plots.length) {
    const error = new Error('地块不存在或无权访问');
    error.statusCode = 404;
    throw error;
  }

  const plot = plots[0];

  // 如果前端没传温度，用地块经纬度自动拉当地实时气温和30天积温
  let weatherTemp = null;
  let elevation = null;
  let gdd10 = null;
  if ((temperature === null || temperature === undefined || temperature === '')
      && Number.isFinite(Number(plot.latitude)) && Number.isFinite(Number(plot.longitude))) {
    try {
      const w = await getWeather(plot.latitude, plot.longitude);
      weatherTemp = w.forecast && w.forecast[0] ? w.forecast[0].maxTemperature : null;
      elevation = w.elevation;
      gdd10 = w.gdd10;
    } catch (e) { /* 天气拉取失败就用默认分 */ }
  }
  const effectiveTemp = temperature !== null && temperature !== undefined && temperature !== '' ? Number(temperature) : weatherTemp;
  const [crops] = await pool.execute('SELECT * FROM crops WHERE enabled = TRUE');
  const results = [];

  for (const crop of crops) {
    const soil = soilScore(crop, plot.soil_type);
    const climate = climateScore(crop, effectiveTemp, gdd10);
    if (soil < 50 || climate === 0) continue;

    // 市场数据：优先匹配地块所在省份，找不到回退全国
    const plotRegion = String(plot.region || '');
    let matchedProvince = null;
    for (const prov of ['四川', '福建', '广西']) {
      if (plotRegion.includes(prov)) { matchedProvince = prov; break; }
    }
    let marketRows;
    if (matchedProvince) {
      [marketRows] = await pool.execute(
        `SELECT data_year, average_price, output_ton, planting_area_mu FROM market_data
         WHERE crop_name = ? AND province = ?
         ORDER BY data_year DESC LIMIT 5`,
        [crop.name, matchedProvince]
      );
    }
    if (!marketRows || !marketRows.length) {
      [marketRows] = await pool.execute(
        `SELECT data_year, average_price, output_ton, planting_area_mu FROM market_data
         WHERE crop_name = ? AND province = '全国'
         ORDER BY data_year DESC LIMIT 5`,
        [crop.name]
      );
    }
    const market = marketScore(marketRows);
    const experience = experienceScore(crop, experienceLevel);
    const areaMu = Number(plot.area_mu) || 1;
    const expectedCost = Math.round(Number(crop.cost_per_mu || 1000) * areaMu);
    const cost = costScore(crop, budget, areaMu);
    const revenue = estimateRevenue(marketRows, areaMu);
    const expectedProfit = revenue ? revenue.revenue - expectedCost : null;
    const score = clamp(
      0.30 * soil +
      0.25 * climate +
      0.20 * market.score +
      0.15 * experience +
      0.10 * cost
    );
    const risks = [];
    if (market.risk) risks.push(market.risk);
    if (cost < 60) risks.push(`预计需 ${expectedCost} 元，可能超过当前预算`);
    if (experience < 70) risks.push('该作物对种植经验要求较高');

    const reasonLines = [
      `土壤适配度 ${soil} 分`,
      `气候适配度 ${climate} 分${elevation != null ? `（海拔约 ${Math.round(elevation)} 米）` : ''}${gdd10 != null ? `，近30天≥10℃积温约 ${gdd10}℃·日` : ''}`,
      `市场稳定度 ${market.score} 分`,
      `本块地（${areaMu} 亩）预估一季成本约 ${expectedCost} 元`
    ];
    if (revenue) {
      reasonLines.push(`按近3年行情预估一季收入约 ${revenue.revenue} 元，净收益约 ${expectedProfit} 元`);
    }

    results.push({
      cropName: crop.name,
      score,
      dimensions: { soil, climate, market: market.score, experience, cost },
      expectedCost,
      expectedRevenue: revenue ? revenue.revenue : null,
      expectedProfit,
      avgYield: revenue ? revenue.avgYield : null,
      avgPrice: revenue ? revenue.avgPrice : null,
      areaMu,
      reasons: reasonLines,
      risks
    });
  }

  return results.sort((a, b) => b.score - a.score).slice(0, 3);
}

module.exports = { recommend };
