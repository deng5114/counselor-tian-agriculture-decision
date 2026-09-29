const { pool } = require('../db');
const { getWeather, fault } = require('./weather');

// 判断是否会理/凉山山地地块
function isHuili(region) {
  return /会理|凉山|西昌|川/.test(String(region || ''));
}

function evaluate(weather, crop, region) {
  const alerts = [];
  const huiliMode = isHuili(region);
  const cropName = String(crop.name || '');
  const isPomegranate = /石榴/.test(cropName);
  const today = new Date();
  const month = today.getMonth() + 1;

  function add(day, type, level, title, trigger, impact, measures) {
    alerts.push({ id: `${day.date}-${type}`, date: day.date, type, level, title, trigger, impact, measures, source: 'Open-Meteo + 会理本地规则 v3' });
  }
  for (const day of weather.forecast) {
    if (day.rainfall >= 50) {
      const m = huiliMode
        ? '会理山地坡地多，注意排水沟、防山体滑坡；石榴成熟期大雨易裂果，及时采收成熟果。'
        : '检查排水沟、加固设施，关注当地气象预警';
      add(day, 'rainstorm', day.rainfall >= 80 ? 'high' : 'medium',
        huiliMode ? '山地暴雨/石榴裂果风险' : '强降雨风险',
        `当日预计降雨 ${day.rainfall} 毫米`,
        huiliMode ? '坡地可能积水冲刷；石榴成熟期遇大雨裂果率上升' : '可能出现积水和倒伏',
        m);
    }
    if (day.maxTemperature >= 35) add(day, 'heatwave', day.maxTemperature >= 38 ? 'high' : 'medium', '高温热害风险', `预计日最高 ${day.maxTemperature}℃`, '作物可能受热害、落花落果、日灼', '灌溉降温、遮阳网、避免正午农事作业');
    if (day.minTemperature <= 0) {
      add(day, 'frost', day.minTemperature <= -3 ? 'high' : 'medium', '霜冻风险提示', `预计日最低气温 ${day.minTemperature}℃`, `${cropName}可能受冻害`, '检查保温覆盖，石榴树冬季可树干涂白');
    } else if (crop.min_temperature != null && day.minTemperature < Number(crop.min_temperature)) {
      // 会理春季（3-4月）石榴花期遇低温 = 倒春寒
      const isSpringFlower = isPomegranate && month >= 3 && month <= 4 && day.minTemperature < 12;
      if (isSpringFlower) {
        add(day, 'spring-frost', 'high', '倒春寒冻伤石榴花',
          `花期最低 ${day.minTemperature}℃，低于石榴开花适宜温度`,
          '花朵和幼果冻黑脱落，当年减产',
          '提前熏烟、喷水防霜，花前喷防冻液；冻后及时剪残花、追肥');
      } else {
        add(day, 'cold', 'medium', '作物低温提醒',
          `预计最低 ${day.minTemperature}℃，低于作物生长下限 ${crop.min_temperature}℃`,
          '生长受抑',
          '关注夜间温度，必要时采取保温措施');
      }
    }
    // 会理石榴成熟期（9-10月）连续阴雨 = 裂果高发
    if (isPomegranate && month >= 9 && month <= 10 && day.rainfall >= 25) {
      add(day, 'crack-fruit', 'high', '石榴成熟期裂果风险',
        `成熟期遇大雨 ${day.rainfall} 毫米`,
        '久旱遇雨或连续降雨导致果皮开裂，病菌侵入腐烂',
        '成熟果及时采收；雨后排水；叶面补钙；避免大水漫灌');
    }
  }
  const todayW = weather.forecast[0];
  if (weather.dryDays >= 3 && todayW.maxTemperature >= 30 && todayW.precipitation < 10) add(todayW, 'drought', weather.dryDays >= 7 ? 'high' : 'medium', '少雨高温缺水风险', `截至昨日连续${weather.dryDaysCapped ? '至少' : ''}${weather.dryDays}天少雨，今日最高 ${todayW.maxTemperature}℃`, '可能缺水', '检查墒情，节水灌溉');
  return alerts;
}
async function getDisasterAlerts({ plotId, userId, cropName }) {
  const [plots] = await pool.execute('SELECT id, region, latitude, longitude FROM plots WHERE id = ? AND user_id = ?', [plotId, userId]);
  if (!plots.length) throw fault(404, '地块不存在或无权访问');
  const [crops] = await pool.execute('SELECT name, min_temperature FROM crops WHERE name = ? AND enabled = TRUE', [cropName]);
  if (!crops.length) throw fault(400, '请选择作物库中有效的作物');
  const plot = plots[0];
  const weather = await getWeather(plot.latitude, plot.longitude);
  const alerts = evaluate(weather, crops[0], plot.region);
  return { plotId: plot.id, region: plot.region, cropName, weather, alerts, status: alerts.length ? 'warning' : 'normal', ruleVersion: 'weather-v3-huili' };
}

// 首页自动预警：遍历用户所有地块，用地块坐标（或用户当前定位兜底）拉天气并跑规则
async function getOverviewAlerts({ userId, fallbackLat, fallbackLng }) {
  const [plots] = await pool.execute(
    'SELECT id, name, crop_name, region, latitude, longitude FROM plots WHERE user_id = ? ORDER BY created_at DESC',
    [userId]
  );
  const alerts = [];
  const skipped = [];

  // 并行处理每个地块，单个失败不影响整体
  const tasks = plots.map(async (plot) => {
    let lat = plot.latitude, lng = plot.longitude;
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
      if (Number.isFinite(Number(fallbackLat)) && Number.isFinite(Number(fallbackLng))) {
        lat = Number(fallbackLat); lng = Number(fallbackLng);
      } else {
        skipped.push(plot.name);
        return;
      }
    }

    let crop = { name: plot.crop_name || '该地块作物', min_temperature: null };
    if (plot.crop_name) {
      try {
        const [crops] = await pool.execute(
          'SELECT name, min_temperature FROM crops WHERE name = ? AND enabled = TRUE',
          [plot.crop_name]
        );
        if (crops.length) crop = crops[0];
      } catch (e) { /* 作物库查询失败不阻断 */ }
    }

    let weather;
    try {
      weather = await getWeather(lat, lng);
    } catch (e) {
      skipped.push(`${plot.name}(天气获取失败)`);
      return;
    }

    const plotAlerts = evaluate(weather, crop, plot.region);
    for (const a of plotAlerts) {
      alerts.push({ ...a, id: `p${plot.id}-${a.id}`, plotId: plot.id, plotName: plot.name, region: plot.region });
    }
  });

  await Promise.allSettled(tasks);

  // 按风险等级和日期排序
  const levelWeight = { high: 0, medium: 1, low: 2 };
  alerts.sort((a, b) => (levelWeight[a.level] - levelWeight[b.level]) || a.date.localeCompare(b.date));

  return {
    summary: alerts.length ? (alerts.some(a => a.level === 'high') ? 'danger' : 'warning') : 'normal',
    total: alerts.length,
    alerts: alerts.slice(0, 10),
    skipped
  };
}
module.exports = { getDisasterAlerts, getOverviewAlerts, evaluate };
