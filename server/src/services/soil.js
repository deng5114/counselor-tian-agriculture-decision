// 按省份返回典型土壤类型（中国土壤地理常识）
// 同时映射到作物库通用类别：壤土/沙壤土/砂壤土/黏土/黑土
const REGION_SOIL = {
  '福建': { type: '红壤', generic: '壤土' },
  '浙江': { type: '红壤', generic: '壤土' },
  '江西': { type: '红壤', generic: '壤土' },
  '湖南': { type: '红壤', generic: '壤土' },
  '广东': { type: '红壤', generic: '壤土' },
  '广西': { type: '红壤', generic: '壤土' },
  '海南': { type: '砖红壤', generic: '壤土' },
  '四川': { type: '紫色土', generic: '壤土' },
  '重庆': { type: '紫色土', generic: '壤土' },
  '云南': { type: '红壤', generic: '壤土' },
  '贵州': { type: '黄壤', generic: '壤土' },
  '江苏': { type: '水稻土', generic: '壤土' },
  '安徽': { type: '水稻土', generic: '壤土' },
  '湖北': { type: '水稻土', generic: '壤土' },
  '山东': { type: '棕壤', generic: '壤土' },
  '河南': { type: '潮土', generic: '壤土' },
  '河北': { type: '潮土', generic: '壤土' },
  '山西': { type: '褐土', generic: '壤土' },
  '陕西': { type: '黄绵土', generic: '砂壤土' },
  '甘肃': { type: '黄绵土', generic: '砂壤土' },
  '辽宁': { type: '棕壤', generic: '壤土' },
  '吉林': { type: '黑土', generic: '黑土' },
  '黑龙江': { type: '黑土', generic: '黑土' },
  '内蒙古': { type: '栗钙土', generic: '砂壤土' },
  '北京': { type: '褐土', generic: '壤土' },
  '天津': { type: '潮土', generic: '壤土' },
  '上海': { type: '水稻土', generic: '壤土' }
};

function soilByRegion(regionText) {
  if (!regionText) return null;
  // 会理/凉山山地以红壤为主，比四川盆地紫色土更适合石榴
  if (/会理|凉山|西昌|攀枝花/.test(regionText)) return { type: '山地红壤', generic: '红壤' };
  for (const [prov, info] of Object.entries(REGION_SOIL)) {
    if (regionText.includes(prov)) return info;
  }
  return null;
}

module.exports = { soilByRegion, REGION_SOIL };
