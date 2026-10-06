const express = require('express');
const { requireLogin } = require('../middleware/auth');
const { pool } = require('../db');
const { getWeather } = require('../services/weather');

const router = express.Router();

// 真实嫁接方案库（来源：农业农村部技术指导意见、四川创新团队、西南大学柑桔所、会理石榴推广文献）
const GRAFT_PAIRS = [
  {
    id: 1, crop: '石榴', rootstock: '会理青皮软籽石榴（本地实生）', scion: '突尼斯软籽石榴',
    method: '春季枝接（插皮接/劈接），3月下旬-4月上旬', survivalRate: '90%以上',
    advantages: '亲和力高、抗根腐病、适应性强；第2年试花，第4年丰产；果大籽软味甜',
    notes: '会理2008年起用本地青皮软籽作砧木高接换种突尼斯软籽，是会理石榴产业升级的标准做法。接穗选1-2年生健壮枝条。',
    source: '会理县石榴推广文献、四川创新团队'
  },
  {
    id: 2, crop: '石榴', rootstock: '本地野生酸石榴', scion: '突尼斯软籽/青皮石榴',
    method: '秋季芽接（8月中-9月中）', survivalRate: '约92%',
    advantages: '耐旱耐瘠薄、山地适应性强、与软籽石榴亲和力好',
    notes: '适合坡地旱薄地，比栽培种砧木更抗逆。',
    source: '农业农村部《石榴产业高质量发展技术指导意见》'
  },
  {
    id: 3, crop: '柑橘', rootstock: '枳壳（枸橘）', scion: '沃柑/爱媛38/春见',
    method: '春季切接或秋季芽接', survivalRate: '95%',
    advantages: '矮化早结、果实甜度高、抗寒抗脚腐病；沃柑上表现早结丰产高糖',
    notes: '枳壳浅根怕旱怕盐碱，会理红壤微酸性适宜；川渝碱性土园需靠接香橙防缺铁黄化。',
    source: '西南大学柑桔研究所、邻水脐橙地方标准DB5116/T4'
  },
  {
    id: 4, crop: '柑橘', rootstock: '香橙', scion: '沃柑/不知火/春见',
    method: '靠接换砧（老果园）或定植时直接用香橙砧苗', survivalRate: '90%',
    advantages: '耐盐碱、不缺铁黄化、树势强、寿命长',
    notes: '川渝碱性土建议用香橙砧替代枳壳；老果园可在主干基部靠接2-3株香橙苗换砧。',
    source: '西南大学柑桔研究所易时来副研究员'
  },
  {
    id: 5, crop: '核桃', rootstock: '野核桃/铁核桃（本砧）', scion: '泡核桃/薄壳核桃',
    method: '春季枝接（清明前后）或夏季芽接', survivalRate: '80-85%',
    advantages: '亲和力强、根系深、耐山地瘠薄',
    notes: '会理山地核桃常用铁核桃本砧。接穗采后沙藏，树液流动期嫁接成活率最高。',
    source: '四川山地核桃栽培技术规范'
  },
  {
    id: 6, crop: '枇杷', rootstock: '枇杷本砧（实生）或石楠', scion: '大五星/白沙枇杷',
    method: '春季枝接（3-4月）', survivalRate: '85%',
    advantages: '本砧亲和力好；石楠砧更矮化、抗病',
    notes: '大五星枇杷是会理适宜品种，春节前后成熟。',
    source: '四川枇杷栽培技术'
  },
  {
    id: 7, crop: '晚熟芒果', rootstock: '土芒果/扁桃（本地实生）', scion: '吉禄/凯特/晚熟芒果',
    method: '芽接（5-9月雨季前）', survivalRate: '85-90%',
    advantages: '砧木耐会理干热河谷气候、根系深',
    notes: '云甸镇海拔1300-1600m适宜晚熟芒果。',
    source: '会理热作所芒果引种资料'
  },
  {
    id: 8, crop: '西瓜', rootstock: '葫芦（瓠瓜）砧木', scion: '麒麟瓜/8424',
    method: '插接或靠接（育苗期嫁接）', survivalRate: '95%',
    advantages: '抗西瓜枯萎病、连作不障碍、增产30%',
    notes: '会理冬季大棚西瓜常用葫芦砧。',
    source: '四川西瓜嫁接育苗技术规范'
  },
  {
    id: 9, crop: '辣椒', rootstock: '野生辣椒砧木（如威壮贝尔）', scion: '当地主栽尖椒/线椒',
    method: '靠接（育苗期）', survivalRate: '90%',
    advantages: '抗青枯病、线虫病，适合连作大棚',
    notes: '会理冬春大棚辣椒可参考。',
    source: '四川辣椒嫁接育苗技术'
  },
  {
    id: 10, crop: '葡萄', rootstock: 'SO4 / 贝达', scion: '巨峰/夏黑/阳光玫瑰',
    method: '春季绿枝嫁接或硬枝嫁接', survivalRate: '90%以上',
    advantages: 'SO4砧抗黑痘病、霜霉病，根系发达；贝达砧抗寒耐湿',
    notes: '四川地方标准《葡萄生产技术规程》DB51推荐夏黑、贝达等砧木嫁接苗；南方多雨地区宜SO4砧，重茬地块必须用SO4。',
    source: '四川地方标准DB51、农业科技报(西北农林科技大学专家)'
  },
  {
    id: 11, crop: '桃', rootstock: '毛桃（实生）', scion: '春蜜/晚湖景/本地黄桃',
    method: '春季切接（2-3月）或秋季芽接', survivalRate: '90%以上',
    advantages: '毛桃亲和力强、根系发达、耐旱耐瘠薄，南方桃区主用砧木',
    notes: '成都龙泉驿桃园近年推广抗性砧木（如GF677）解决碱性土壤黄化；普通园用毛桃砧即可，忌积水地。',
    source: '四川省农科院园艺所、川观新闻、北方园艺砧木评价'
  },
  {
    id: 12, crop: '李', rootstock: '毛桃 / 李本砧', scion: '脆红李/羌脆李',
    method: '春季枝接或高接换种', survivalRate: '85-90%',
    advantages: '毛桃砧亲和力强、成活率高、耐旱耐贫瘠，适合南方丘陵',
    notes: '茂县"羌红晚脆"以毛桃或李作砧木高接，第3年早结丰产；高接换种宜选健壮主干。',
    source: '茂县人民政府李子新品种鉴定、抖音农技示范'
  },
  {
    id: 13, crop: '番茄', rootstock: '托鲁巴姆 / 番茄砧木2号', scion: '当地主栽大果/粉果番茄',
    method: '育苗期靠接或劈接', survivalRate: '95%',
    advantages: '高抗青枯病、枯萎病、黄萎病、根结线虫，长江流域以南茄科必嫁',
    notes: '托鲁巴姆需比接穗早播25-30天；嫁接后番茄长势旺、产量高。',
    source: '华中农业大学园艺林学学院、科普中国'
  },
  {
    id: 14, crop: '茄子', rootstock: '托鲁巴姆 / 日本赤茄', scion: '春喜16/墨茄/竹丝茄',
    method: '育苗期劈接（砧木提前7-35天播种）', survivalRate: '90%',
    advantages: '托鲁巴姆抗4种土传病害（黄萎、枯萎、青枯、线虫）',
    notes: '日本赤茄高抗枯萎病、中抗黄萎病；会理冬春大棚茄子可参考。',
    source: '广西农业农村厅茄子嫁接技术、科普中国'
  },
  {
    id: 15, crop: '黄瓜', rootstock: '黑籽南瓜', scion: '津优系列/川绿11',
    method: '育苗期插接或靠接', survivalRate: '95%',
    advantages: '亲和力高、抗寒耐高温、根系旺，抗枯萎病解决连作',
    notes: '黑籽南瓜用隔年种子发芽率高；嫁接后黄瓜抗逆性明显增强。',
    source: '怒江州政府蔬菜嫁接技术、科普中国'
  },
  {
    id: 16, crop: '苹果', rootstock: '海棠（山定子）', scion: '红将军/富士优系',
    method: '春季枝接或夏季芽接', survivalRate: '85%',
    advantages: '海棠砧抗寒耐旱、根系发达，与苹果亲和力强',
    notes: '四川高山苹果区常用海棠作砧；矮化栽培可选用M9-T337中间砧。',
    source: '苹果嫁接砧木常识（海棠/山定子）'
  }
];

// 会理本地病虫害预案（真实常见病虫害 + 防治）
const DISEASE_PLAN = {
  '石榴': ['褐斑病：叶面褐色圆斑，雨季高发，喷戊唑醇/苯醚甲环唑，间隔10-15天连喷2次', '炭疽病：果面黑褐色凹陷斑，及时清除病果，喷咪鲜胺', '干腐病：枝干流胶枯死，刮除病斑涂石硫合剂，冬剪清园', '介壳虫：5月若虫期喷噻嗪酮/毒死蜱，刮除老树皮', '桃蛀螟：幼虫蛀果，挂性诱剂+喷氯虫苯甲酰胺', '裂果：成熟期久旱遇雨，成熟前小水勤浇+叶面补钙+分批采收'],
  '柑橘': ['黄龙病：叶斑驳黄化，木虱传播，一旦确认整株挖除（检疫性病害）', '溃疡病：叶果疮痂状病斑，防木虱+喷波尔多液/氢氧化铜', '红蜘蛛：叶背红点+蛛网，喷阿维菌素/矿物油', '柑桔木虱：黄龙病传播媒介，全年重点防，嫩梢期喷吡虫啉'],
  '芒果': ['炭疽病：花穗/果实黑斑，花期雨多高发，喷苯醚甲环唑/咪鲜胺', '白粉病：嫩梢白粉，喷硫磺粉/三唑酮', '横线尾夜蛾：蛀梢，剪除被害梢+灯光诱杀', '果蝇：成熟期叮果，套袋+诱捕器'],
  '西瓜': ['枯萎病：连作高发，嫁接（葫芦砧）是根本办法', '炭疽病：叶蔓黑斑，喷代森锰锌', '蚜虫/蓟马：喷吡虫啉/噻虫嗪'],
  '辣椒': ['青枯病：萎蔫青枯，嫁接砧木+轮作', '疫病：茎基水浸状腐烂，喷烯酰吗啉/甲霜灵', '白粉虱：叶背群集，黄板+喷吡虫啉'],
  '枇杷': ['叶斑病：叶面褐色斑，雨季高发，喷代森锰锌', '木虱：新梢危害，喷吡虫啉'],
  '核桃': ['黑斑病：果实/叶黑斑，喷波尔多液/氢氧化铜', '举肢蛾：幼虫蛀果，6月喷高效氯氰菊酯'],
  '花椒': ['锈病：叶背锈粉，雨季高发，喷三唑酮', '天牛：蛀干，人工捕杀+树干涂白', '蚜虫：新梢群集，喷吡虫啉'],
  '玉米': ['玉米螟：心叶蛀食，大喇叭口期撒颗粒剂（辛硫磷/噻虫嗪）', '草地贪夜蛾：叶被吃光，喷甲维盐/氯虫苯甲酰胺'],
  '马铃薯': ['晚疫病：叶缘水浸斑，低温高湿高发，喷烯酰吗啉/代森锰锌', '早疫病：同心轮纹斑，喷苯醚甲环唑'],
  '水稻': ['稻瘟病：叶瘟穗瘟，喷三环唑/稻瘟灵', '稻飞虱：基部群集，喷吡蚜酮'],
  '茭白': ['茭白螟：蛀茎枯心，6-8月剪除枯鞘+喷杀虫单', '胡麻叶斑病：叶斑，喷苯醚甲环唑'],
  '烤烟': ['花叶病（病毒病）：防蚜虫传播，拔除病株', '黑胫病：茎基黑腐，苗床消毒+轮作'],
  '苦荞': ['轮纹病：叶斑，轮作+喷代森锰锌'],
  '冬马铃薯': ['晚疫病：叶缘水浸斑，低温高湿高发，喷烯酰吗啉/代森锰锌', '早疫病：同心轮纹斑，喷苯醚甲环唑'],
  '葡萄': ['霜霉病：叶背白霉，雨季高发，喷烯酰吗啉/波尔多液', '黑痘病：嫩梢果粒黑斑，喷苯醚甲环唑', '白腐病：果穗腐烂，喷福美双', '红蜘蛛：叶背为害，喷阿维菌素'],
  '桃': ['流胶病：枝干流胶，刮除涂石硫合剂', '褐腐病：果实褐腐，采前喷苯醚甲环唑', '桃蚜：新梢群集，喷吡虫啉', '食心虫：蛀果，挂性诱剂+喷氯虫苯甲酰胺'],
  '李': ['李红点病：叶面橙红斑点，喷代森锰锌', '食心虫：蛀果，喷氯虫苯甲酰胺', '蚜虫：喷吡虫啉'],
  '番茄': ['晚疫病：叶缘水浸斑，喷烯酰吗啉/代森锰锌', '青枯病：萎蔫青枯，靠嫁接+轮作', '灰霉病：花果腐烂，控湿+喷嘧霉胺'],
  '茄子': ['黄萎病：叶黄萎蔫，嫁接+轮作', '绵疫病：果实水腐，喷烯酰吗啉', '红蜘蛛：叶背为害，喷阿维菌素'],
  '黄瓜': ['霜霉病：叶背霉层，喷烯酰吗啉/代森锰锌', '白粉病：叶面白粉，喷三唑酮', '枯萎病：嫁接解决', '蚜虫/白粉虱：喷吡虫啉'],
  '苹果': ['腐烂病：枝干溃疡，刮除涂腐必清', '轮纹病：果面褐斑，喷苯醚甲环唑', '食心虫：蛀果，挂诱捕器+喷氯虫苯甲酰胺']
};

// 投产周期（年）：果树类多年生
const PAYBACK_YEARS = {
  '石榴': 3, '突尼斯软籽石榴': 3, '青皮石榴': 3, '柑橘': 3, '沃柑': 3, '晚熟芒果': 3, '芒果': 3,
  '枇杷': 3, '核桃': 5, '青花椒': 3, '花椒': 3, '葡萄': 3, '桃': 3, '李': 3, '苹果': 4
};

function clamp(v, lo = 0, hi = 100) { return Math.max(lo, Math.min(hi, Math.round(v))); }

// 市场行情分（波动小→分高）
function marketScore(rows) {
  if (!rows || rows.length < 2) return { score: 50, avgPrice: null, note: '本地行情数据不足，需结合收购渠道确认' };
  const prices = rows.map(r => Number(r.average_price)).filter(p => p > 0);
  if (prices.length < 2) return { score: 50, avgPrice: prices[0] || null, note: '本地行情数据不足' };
  const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
  const variation = (Math.max(...prices) - Math.min(...prices)) / avg;
  if (variation > 0.5) return { score: 40, avgPrice: avg, note: '近3年价格波动大，集中上市价格下跌风险高' };
  if (variation > 0.25) return { score: 65, avgPrice: avg, note: '近3年价格有一定波动' };
  return { score: 90, avgPrice: avg, note: '近3年价格稳定' };
}

// GET /api/grafting —— 嫁接方案列表（按作物筛选）
router.get('/', requireLogin, (req, res) => {
  const crop = String(req.query.crop || '').trim();
  let list = GRAFT_PAIRS;
  if (crop) list = list.filter(p => p.crop.includes(crop) || p.scion.includes(crop));
  res.json({ code: 0, message: 'ok', data: list });
});

// POST /api/grafting/evaluate —— 新品种引种评估（针对用户+地块差异化）
router.post('/evaluate', requireLogin, async (req, res, next) => {
  try {
    const plotId = Number(req.body.plotId);
    const cropName = String(req.body.cropName || '').trim();
    const experienceLevel = String(req.body.experienceLevel || '中等');
    if (!plotId || !cropName) return res.status(400).json({ code: 400, message: '请选择地块并填写作物', data: null });

    const [plots] = await pool.execute(
      'SELECT id, name, soil_type, region, area_mu, latitude, longitude, crop_name FROM plots WHERE id = ? AND user_id = ?',
      [plotId, req.user.id]
    );
    if (!plots.length) return res.status(404).json({ code: 404, message: '地块不存在', data: null });
    const plot = plots[0];

    const [crops] = await pool.execute("SELECT * FROM crops WHERE name = ? AND enabled = TRUE", [cropName]);
    let crop = null;
    let known = false;
    if (crops.length) { crop = crops[0]; known = true; }

    // 地块气候（Open-Meteo 实时 + 30天积温）
    let temp = null, gdd10 = null, elevation = null;
    if (Number.isFinite(Number(plot.latitude)) && Number.isFinite(Number(plot.longitude))) {
      try {
        const w = await getWeather(plot.latitude, plot.longitude);
        temp = w.forecast && w.forecast[0] ? w.forecast[0].maxTemperature : null;
        gdd10 = w.gdd10; elevation = w.elevation;
      } catch (e) { /* 天气失败不影响评估 */ }
    }

    // 市场行情：优先会理/凉山/四川
    let marketRows = [];
    try {
      [marketRows] = await pool.execute(
        `SELECT data_year, average_price, output_ton, planting_area_mu FROM market_data
         WHERE crop_name = ? AND (region LIKE '%会理%' OR region LIKE '%凉山%' OR province = '四川')
         ORDER BY data_year DESC LIMIT 5`,
        [cropName]
      );
    } catch (e) { /* 行情表可能无此作物 */ }
    const market = marketScore(marketRows);

    // ===== 评分维度 =====
    let climateScore = 60, soilScore = 60, expScore = 60, costScore = 60;
    let climateNote = '地块坐标天气获取失败，按当地气候常识评估';
    let soilNote = '未知土壤';
    let expNote = '';
    let costNote = '';
    let areaAdvice = '';
    let verdict = '', verdictLevel = 'warn';
    const areaMu = Number(plot.area_mu) || 1;

    if (known) {
      // 土壤
      const soils = String(crop.suitable_soil || '').split(',').map(s => s.trim());
      const soilOk = soils.some(s => String(plot.soil_type || '').includes(s) || s.includes(String(plot.soil_type || '')));
      soilScore = soilOk ? 95 : 45;
      soilNote = soilOk ? `地块土壤（${plot.soil_type}）适配${cropName}` : `地块土壤（${plot.soil_type}）与${cropName}适宜土壤（${crop.suitable_soil}）不完全匹配`;
      // 气候（温度）
      if (temp !== null) {
        const min = Number(crop.min_temperature), max = Number(crop.max_temperature);
        if (temp < min - 5 || temp > max + 5) {
          climateScore = 20;
          climateNote = `当前最高 ${temp}℃，超出${cropName}适宜范围（${min}~${max}℃）较多`;
        } else if (temp < min || temp > max) {
          climateScore = 55;
          climateNote = `当前最高 ${temp}℃，略超出适宜范围（${min}~${max}℃），需注意极端天气`;
        } else {
          climateScore = 85;
          climateNote = `当前最高 ${temp}℃，在${cropName}适宜范围（${min}~${max}℃）内`;
        }
        if (gdd10 !== null) climateNote += `；近30天≥10℃积温约${gdd10}℃·日`;
        if (elevation !== null) climateNote += `；地块海拔约${Math.round(elevation)}米`;
      }
      // 经验
      const needExp = String(crop.experience_level || '初级');
      const expRank = { '初级': 1, '中等': 2, '熟练': 3 };
      const userRank = expRank[experienceLevel] || 2, needRank = expRank[needExp] || 1;
      if (userRank >= needRank) { expScore = 90; expNote = `您的种植经验（${experienceLevel}）满足${cropName}要求（${needExp}）`; }
      else if (userRank + 1 === needRank) { expScore = 60; expNote = `${cropName}要求${needExp}经验，您当前${experienceLevel}，建议边学边种、控制面积`; }
      else { expScore = 30; expNote = `${cropName}需要${needExp}经验，您当前${experienceLevel}，风险较高，强烈建议先试种或暂缓`; }
      // 成本
      const costPerMu = Number(crop.cost_per_mu || 1000);
      costScore = clamp(100 - costPerMu / 80);
      const payback = PAYBACK_YEARS[cropName];
      costNote = `${cropName}每亩每季成本约${costPerMu}元，${areaMu}亩约${Math.round(costPerMu * areaMu)}元`;
      if (payback) costNote += `；属多年生果树，约${payback}年进入丰产期，前期只投入无收入`;
      else costNote += '；当年种植当年可收';

      // 综合
      const score = clamp(
        0.30 * climateScore + 0.25 * soilScore + 0.20 * market.score + 0.15 * expScore + 0.10 * costScore
      );
      // 面积建议（差异化：按经验）
      let suggest;
      if (experienceLevel === '熟练') {
        suggest = Math.min(areaMu, Math.max(3, Math.round(areaMu * 0.8)));
        areaAdvice = `您经验熟练：建议本季种植${suggest}亩（地块的80%），若为果树请分2-3年分批改种，避免一次性资金压力`;
      } else if (experienceLevel === '中等') {
        suggest = Math.min(areaMu, Math.max(2, Math.round(areaMu * 0.5)));
        areaAdvice = `您经验中等：建议首期种植${suggest}亩（约地块一半）试种，成功后再扩种，切勿一步到位`;
      } else {
        suggest = Math.min(5, areaMu);
        areaAdvice = `您经验初级：强烈建议先试种${suggest}亩以内（最多5亩），1-2季验证可行后再扩大，不要盲目几十亩投入`;
      }
      if (payback && experienceLevel !== '熟练') {
        areaAdvice += `；该品种${payback}年后才见收益，新手建议进一步压缩面积`;
      }
      // 结论
      if (score >= 80) { verdict = '适宜种植，可放心安排'; verdictLevel = 'good'; }
      else if (score >= 65) { verdict = '基本适宜，建议按提示控制面积试种'; verdictLevel = 'good'; }
      else if (score >= 50) { verdict = '谨慎评估，先小面积试种，密切关注风险'; verdictLevel = 'warn'; }
      else { verdict = '不建议改种，风险较高，请结合当地农技站意见'; verdictLevel = 'bad'; }

      res.json({
        code: 0, message: 'ok', data: {
          cropName, known, plotName: plot.name, plotRegion: plot.region, areaMu,
          score, verdict, verdictLevel,
          dimensions: {
            climate: climateScore, soil: soilScore, market: market.score, experience: expScore, cost: costScore
          },
          notes: { climate: climateNote, soil: soilNote, market: market.note, experience: expNote, cost: costNote },
          areaAdvice,
          market: { avgPrice: market.avgPrice, rows: marketRows.length },
          costPerMu: crop.cost_per_mu,
          paybackYears: PAYBACK_YEARS[cropName] || null,
          diseasePlan: DISEASE_PLAN[cropName] || (DISEASE_PLAN[Object.keys(DISEASE_PLAN).find(k => cropName.includes(k))] || []),
          graftAdvice: GRAFT_PAIRS.filter(p => cropName.includes(p.crop) || p.scion.includes(cropName) || p.crop.includes(cropName)),
          temperature: temp, gdd10, elevation
        }
      });
    } else {
      // 自定义作物：给通用建议
      res.json({
        code: 0, message: 'ok', data: {
          cropName, known: false, plotName: plot.name, plotRegion: plot.region, areaMu,
          score: null, verdict: '自定义品种：系统无该品种参数库', verdictLevel: 'warn',
          notes: {
            climate: '未收录该品种的适宜温度，请结合当地气候判断',
            soil: `地块土壤：${plot.soil_type || '未知'}`,
            market: '未收录该品种本地行情，建议先确认收购渠道',
            experience: `您当前经验：${experienceLevel}，新品种务必小面积试种`,
            cost: '成本需按实际种苗、农资估算'
          },
          areaAdvice: `建议首期试种不超过${Math.min(3, areaMu)}亩，验证成活与销路后再扩种`,
          market: { avgPrice: null, rows: 0 },
          diseasePlan: [],
          graftAdvice: [],
          temperature: temp, gdd10, elevation
        }
      });
    }
  } catch (e) { next(e); }
});

module.exports = router;
