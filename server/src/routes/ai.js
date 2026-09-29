const express = require('express');
const fs = require('fs');
const path = require('path');
const { requireLogin } = require('../middleware/auth');

const router = express.Router();

// 千帆 v2 API Key（从文件读，避免硬编码）
let QIANFAN_KEY = '';
try {
  QIANFAN_KEY = fs.readFileSync(path.join(__dirname, '../../.env.qianfan.key'), 'utf8').trim();
} catch (e) { /* 无key走本地兜底 */ }

const QIANFAN_MODEL = 'ernie-4.5-turbo-20260402';

// 本地兜底知识库（关键词匹配）
const LOCAL_KB = [
  { keys: ['番茄', '西红柿', '叶子黄'], reply: '番茄叶片发黄常见原因：\n1. 缺水：土壤干燥时傍晚浇水，一次浇透\n2. 缺氮：老叶均匀发黄，追施尿素5-8公斤/亩\n3. 根结线虫：挖根看是否有瘤，需轮作或用噻唑膦\n4. 晚疫病：有褐色病斑+霉层，喷代森锰锌或甲霜灵\n建议先控水通风，观察3天，若蔓延及时打药。' },
  { keys: ['干旱', '浇水', '缺水'], reply: '干旱应对：\n1. 早晨或傍晚浇水，避免正午\n2. 小水勤浇，不要大水漫灌\n3. 树盘覆盖稻草/秸秆保墒\n4. 连续干旱时优先保花果，疏掉部分幼果减少消耗' },
  { keys: ['高温', '热害', '晒伤'], reply: '高温热害应对：\n1. 大棚顶部加盖遮阳网（遮光率30-50%）\n2. 早晚各浇一次小水降温\n3. 叶面喷磷酸二氢钾增强抗逆性\n4. 避免中午农事操作，防止中暑和作物受伤\n5. 果树可喷清水降温' },
  { keys: ['病虫害', '虫', '病'], reply: '病虫害处理原则：\n1. 先识别：拍照对比常见病虫害图谱\n2. 预防为主：清除田间病残体，合理轮作\n3. 优先物理/生物防治：黄板诱杀、性诱剂\n4. 必要时低毒农药，注意安全间隔期\n5. 建议拍照存证，严重时咨询当地农技站' },
  { keys: ['施肥', '肥料', '追肥'], reply: '施肥建议：\n1. 基肥：秋季施腐熟有机肥2000-3000公斤/亩\n2. 追肥按作物需求：营养生长期偏氮，花果期增磷钾\n3. 少量多次，避免一次过量烧根\n4. 施肥后浇水，帮助吸收\n5. 长期单施化肥会板结土壤，配合有机肥' },
  { keys: ['低温', '霜冻', '冻'], reply: '霜冻应对：\n1. 提前关注预报，降温前浇水增加热容量\n2. 大棚夜间加盖草帘或保温被\n3. 果树可熏烟防霜（每亩3-4个烟堆）\n4. 幼苗可搭小拱棚+无纺布\n5. 霜冻后不要立即喷水升温，等气温缓慢回升再补水肥' },
  { keys: ['玉米'], reply: '玉米种植要点：\n1. 播期：春玉米地温稳定10℃以上播种\n2. 密度：每亩4000-4500株，肥地宜密瘦地宜稀\n3. 大喇叭口期重施穗肥（尿素15-20公斤/亩）\n4. 注意防治玉米螟和草地贪夜蛾\n5. 收获期：苞叶发黄、籽粒乳线消失时' },
  { keys: ['水稻'], reply: '水稻种植要点：\n1. 育秧：秧田播种量每亩20-30公斤\n2. 插秧密度：矮秆品种行距20cm，高秆23cm\n3. 浅水返青，分蘖末期晒田控苗\n4. 孕穗期保持水层，抽穗后干湿交替\n5. 注意稻飞虱、稻瘟病防治' },
  { keys: ['石榴'], reply: '会理石榴种植要点：\n1. 会理海拔1800m光照强昼夜温差大，全国最优区之一\n2. 主推突尼斯软籽石榴，9月中下旬成熟\n3. 株行距3×4米，亩栽55株；坡地沿等高线种植\n4. 秋施基肥（羊粪/有机肥2000kg/亩），花前花后追磷钾\n5. 重点防：春季倒春寒冻花、成熟期裂果、褐斑病、介壳虫' },
  { keys: ['石榴裂果', '裂果'], reply: '石榴裂果防治：\n1. 时期：9-10月成熟期，久旱遇大雨最易裂\n2. 原因：果皮老化后果肉吸水膨胀撑裂\n3. 措施：成熟前15天开始小水勤浇，避免大水漫灌；雨后及时排水；叶面喷0.3%氯化钙；成熟果分批采收\n4. 已裂果立即摘除，防止炭疽病蔓延' },
  { keys: ['石榴褐斑', '褐斑病', '石榴叶斑'], reply: '石榴褐斑病：\n1. 症状：叶片出现褐色圆形病斑，严重时落叶落果\n2. 发病条件：高温高湿（会理雨季6-9月）\n3. 防治：冬季清园剪病枝；发芽前喷3-5波美度石硫合剂；发病期喷戊唑醇或苯醚甲环唑，间隔10-15天连喷2次' },
  { keys: ['石榴介壳', '介壳虫', '桃蛀螟'], reply: '石榴介壳虫/桃蛀螟防治：\n1. 介壳虫：5月若虫孵化期喷噻嗪酮/毒死蜱，刮除老树皮\n2. 桃蛀螟：幼虫蛀果，花期起挂性诱剂，卵盛期喷氯虫苯甲酰胺\n3. 及时摘除虫果集中深埋\n4. 冬季树干涂白（生石灰+硫磺）' },
  { keys: ['会理', '本地'], reply: '会理农业情况：\n1. 主栽：突尼斯软籽石榴（国家地理标志）、烤烟、青花椒、冬马铃薯、苦荞\n2. 海拔1800m，年日照2400小时，昼夜温差10-15℃\n3. 主要风险：春季倒春寒冻石榴花、雨季山地冲刷、石榴成熟期裂果\n4. 石榴9-11月集中上市，软籽收购价8-15元/斤' },
  { keys: ['青花椒', '花椒'], reply: '会理青花椒要点：\n1. 九叶青品种，海拔1500-2200m山地适宜\n2. 栽后第3年投产，盛果期亩产干椒100-150kg\n3. 采后及时修剪，施月子肥\n4. 注意锈病和天牛' },
  { keys: ['烤烟', '烟草'], reply: '会理烤烟要点：\n1. 云烟87为主栽，烟草公司统一育苗、统一收购\n2. 亩植1100-1200株，移栽期4月下旬-5月上旬\n3. 地膜覆盖，揭膜培土\n4. 成熟采收后9月烘烤，注意烤房温湿度\n5. 严格按烟草公司合同种植，不要私卖' },
  { keys: ['行情', '价格', '卖'], reply: '关于行情：\n1. 会理石榴：9-11月软籽石榴地头收购价约8-15元/斤，青皮石榴4-7元/斤\n2. 烤烟由烟草公司按合同价收购，不自由上市\n3. 玉米/马铃薯参考凉山州本地批发市场\n4. 建议：石榴分期销售，冷库可错峰到春节卖高价' }
];

function localAnswer(q) {
  for (const item of LOCAL_KB) {
    if (item.keys.some(k => q.includes(k))) return item.reply;
  }
  return '这个问题我目前知识有限。建议：\n1. 描述具体症状（什么作物、哪个部位、什么变化）我可以再判断\n2. 常见农事操作可参考当地农技站指导\n3. 紧急情况（大面积病虫害、药害）请立即联系农技员';
}

router.post('/chat', requireLogin, async (req, res) => {
  const message = String((req.body && req.body.message) || '').trim();
  const history = Array.isArray(req.body.history) ? req.body.history.slice(-10) : [];
  if (!message) return res.status(400).json({ code: 400, message: '请输入问题', data: null });

  if (!QIANFAN_KEY) {
    return res.json({ code: 0, message: 'ok', data: { reply: localAnswer(message), source: 'local' } });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const msgs = [{ role: 'system', content: '你是"田参谋"，面向四川凉山会理农户的农技助手。用简洁口语回答，200字以内，结合会理本地情况（石榴、烤烟、青花椒、晚熟芒果、茭白）。' }];
    for (const h of history) {
      if (h && h.text) msgs.push({ role: h.role === 'ai' ? 'assistant' : 'user', content: h.text });
    }
    msgs.push({ role: 'user', content: message });
    const r = await fetch('https://qianfan.baidubce.com/v2/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${QIANFAN_KEY}`
      },
      body: JSON.stringify({ model: QIANFAN_MODEL, messages: msgs }),
      signal: controller.signal
    });
    clearTimeout(timer);
    const data = await r.json();
    const reply = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (reply) {
      return res.json({ code: 0, message: 'ok', data: { reply, source: 'ernie' } });
    }
    res.json({ code: 0, message: 'ok', data: { reply: localAnswer(message), source: 'local' } });
  } catch (e) {
    res.json({ code: 0, message: 'ok', data: { reply: localAnswer(message), source: 'local' } });
  }
});

module.exports = router;
