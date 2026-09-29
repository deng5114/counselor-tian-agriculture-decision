const express = require('express');
const { requireLogin } = require('../middleware/auth');
const { searchLocations } = require('../services/weather');

const router = express.Router();

// GET /api/weather/geocode?name=四川凉山  —— 文字转经纬度
router.get('/geocode', requireLogin, async (req, res, next) => {
  try {
    const name = String(req.query.name || '').trim();
    if (!name) return res.status(400).json({ code: 400, message: '请输入地点名', data: null });

    // 本地已知地点表（Open-Meteo 未收录的小地名兜底）
    const LOCAL_PLACES = [
      { keywords: ['会理'], name: '会理市', country: '中国', admin1: '四川', admin2: '凉山', latitude: 26.65, longitude: 102.25, elevation: 1788 },
      { keywords: ['凉山'], name: '凉山彝族自治州', country: '中国', admin1: '四川', admin2: '凉山', latitude: 27.88, longitude: 102.27, elevation: 1500 },
      { keywords: ['西昌'], name: '西昌市', country: '中国', admin1: '四川', admin2: '凉山', latitude: 27.89, longitude: 102.27, elevation: 1590 },
      { keywords: ['攀枝花'], name: '攀枝花市', country: '中国', admin1: '四川', admin2: '攀枝花', latitude: 26.58, longitude: 101.72, elevation: 1190 },
      { keywords: ['成都'], name: '成都市', country: '中国', admin1: '四川', admin2: '成都', latitude: 30.57, longitude: 104.07, elevation: 500 },
      { keywords: ['福州'], name: '福州市', country: '中国', admin1: '福建', admin2: '福州', latitude: 26.08, longitude: 119.30, elevation: 14 }
    ];
    const hit = LOCAL_PLACES.find(p => p.keywords.some(k => name.includes(k)));
    if (hit) {
      return res.json({ code: 0, message: 'ok', data: [hit] });
    }

    const results = await searchLocations(name);
    res.json({ code: 0, message: 'ok', data: results });
  } catch (error) {
    next(error);
  }
});

// GET /api/weather/current?lat=..&lng=..  —— 返回当前温度/湿度/天气现象（Open-Meteo，免 Key）
router.get('/current', requireLogin, async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return res.status(400).json({ code: 400, message: '请提供有效经纬度', data: null });
    }
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude: lat,
      longitude: lng,
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code',
      timezone: 'Asia/Shanghai'
    }).toString();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return res.status(502).json({ code: 502, message: '天气服务暂不可用', data: null });
    const raw = await resp.json();
    const c = raw.current || {};
    res.json({
      code: 0,
      message: '当前天气获取成功',
      data: {
        temperature: Math.round(Number(c.temperature_2m) * 10) / 10,
        feelsLike: Math.round(Number(c.apparent_temperature) * 10) / 10,
        humidity: c.relative_humidity_2m,
        weatherCode: c.weather_code,
        time: c.time,
        source: 'Open-Meteo'
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
