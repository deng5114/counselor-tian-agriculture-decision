USE agriculture_decision;

CREATE TABLE IF NOT EXISTS linkage_posts (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  category VARCHAR(50) NOT NULL DEFAULT 'cooperation' COMMENT 'irrigation=灌溉配套, soil=地力改良, coop=合作信息',
  title VARCHAR(100) NOT NULL,
  content VARCHAR(1000) NOT NULL,
  contact VARCHAR(255) NOT NULL DEFAULT '',
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  review_comment VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 预置两条已审核的联动示例数据；可重复执行而不重复插入。
INSERT INTO linkage_posts (user_id, category, title, content, contact, status, review_comment)
SELECT 2, 'irrigation', '鱼塘灌溉配套建议',
       '干旱时可利用附近鱼塘蓄水进行分时灌溉，建议每3-5天补水一次，每次浇灌2-3小时，避免正午高温时段浇水。',
       '张师傅 138xxxx1234', 'approved', '内容合理，已审核'
WHERE NOT EXISTS (
  SELECT 1 FROM linkage_posts WHERE category = 'irrigation' AND title = '鱼塘灌溉配套建议'
);

INSERT INTO linkage_posts (user_id, category, title, content, contact, status, review_comment)
SELECT 2, 'soil', '鸡粪还田改良土壤',
       '土壤板结、地力下降时，可将腐熟鸡粪以每亩500公斤均匀撒施后翻耕，配合绿肥种植效果更佳。注意必须充分腐熟，避免烧苗。',
       '李养殖户 139xxxx5678', 'approved', '符合种养结合原则，已审核'
WHERE NOT EXISTS (
  SELECT 1 FROM linkage_posts WHERE category = 'soil' AND title = '鸡粪还田改良土壤'
);

-- 种养结合智能匹配案例库。
CREATE TABLE IF NOT EXISTS linkage_cases (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL UNIQUE,
  category VARCHAR(50) NOT NULL,
  summary VARCHAR(500) NOT NULL,
  suitable_soil VARCHAR(255) NOT NULL,
  min_temp DECIMAL(5,2) NOT NULL,
  max_temp DECIMAL(5,2) NOT NULL,
  cost_per_mu DECIMAL(10,2) NOT NULL,
  experience_level VARCHAR(20) NOT NULL,
  min_area_mu DECIMAL(10,2) NOT NULL,
  market_risk VARCHAR(500) NOT NULL,
  success_factors VARCHAR(500) NOT NULL,
  example_region VARCHAR(255) NOT NULL,
  source VARCHAR(255) NOT NULL DEFAULT '课程参考资料整理',
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 六种课程演示模式。成本、温度和起步面积仅用于相对匹配，不作为生产投资依据。
INSERT INTO linkage_cases
  (name, category, summary, suitable_soil, min_temp, max_temp, cost_per_mu,
   experience_level, min_area_mu, market_risk, success_factors, example_region, source, enabled)
VALUES
  ('稻鱼共生', '粮渔结合',
   '在水稻田中配套鱼沟和鱼凼养鱼，利用鱼类活动减虫增肥，并获得稻谷与水产品双重收益。',
   '壤土,黏土,水稻土', 15, 35, 2600, '中等', 5,
   '水产品价格、极端降雨和稻田农药使用会影响收益。',
   '保持稳定水位，设置防逃设施，优先采用低毒生物防治并控制放养密度。',
   '湖北、湖南、江西等水稻产区', '课程参考数据，实施前需咨询当地农技和水产部门', TRUE),
  ('鱼菜共生', '设施渔菜',
   '将水产养殖循环水经过滤后供蔬菜吸收养分，再回流养殖池，适合设施化和节水场景。',
   '壤土,沙壤土,砂壤土', 18, 30, 8500, '熟练', 2,
   '设备、电力和水质管理要求高，停电或过滤故障可能造成集中损失。',
   '持续监测溶氧、酸碱度和氨氮，配置备用供氧并匹配鱼菜负载。',
   '广东、福建及城市近郊设施农业区', '课程参考数据，实施前需完成水质和设施评估', TRUE),
  ('林下养鸡', '林禽结合',
   '利用林下空间轮牧养鸡，鸡粪经规范处理后还林，减少杂草并增加禽产品收益。',
   '壤土,红壤,黑土', 10, 32, 1800, '中等', 10,
   '疫病、兽害和过度放养可能破坏植被并造成土壤养分富集。',
   '分区轮牧、控制密度、执行免疫消毒，并设置遮雨和防兽设施。',
   '福建、江西、浙江等林果产区', '课程参考数据，实施前需符合林地和动物防疫规定', TRUE),
  ('果园养禽', '果禽结合',
   '在果园内分区放养鸡鸭，利用禽类采食杂草和昆虫，粪肥腐熟后补充果园有机质。',
   '壤土,红壤,沙壤土', 12, 32, 2200, '中等', 5,
   '幼树啄伤、疫病和粪便集中会影响果园及禽群健康。',
   '保护幼树根颈，分区轮牧，控制单位面积禽数并做好粪污无害化。',
   '四川、福建、广西等果树产区', '课程参考数据，实施前需咨询果树和动物防疫人员', TRUE),
  ('猪沼果循环', '种养循环',
   '将养殖粪污经厌氧处理产生沼气，沼液沼渣经检测和配比后用于果园，实现能源与肥料循环。',
   '壤土,红壤,砂壤土', 10, 35, 12000, '熟练', 10,
   '前期投入、环保合规和沼液过量施用风险较高。',
   '按养殖规模设计处理设施，检测沼肥养分，建立消纳台账并严防渗漏。',
   '四川、广西等生猪与果业结合区域', '课程参考数据，项目建设需履行环保和安全要求', TRUE),
  ('桑基鱼塘', '桑渔循环',
   '塘泥培桑、桑叶养蚕、蚕沙经处理后肥塘，形成桑、蚕、鱼相互利用的循环模式。',
   '壤土,黏土,水稻土', 16, 32, 5000, '熟练', 8,
   '蚕桑和水产品市场波动、塘水管理及劳动力需求会影响经营。',
   '合理安排桑园与鱼塘比例，规范处理蚕沙，保持水质并分散产品销售风险。',
   '广东珠三角及江南水网地区', '课程参考数据，实施前需结合当地蚕桑和水产条件', TRUE)
ON DUPLICATE KEY UPDATE
  category = VALUES(category),
  summary = VALUES(summary),
  suitable_soil = VALUES(suitable_soil),
  min_temp = VALUES(min_temp),
  max_temp = VALUES(max_temp),
  cost_per_mu = VALUES(cost_per_mu),
  experience_level = VALUES(experience_level),
  min_area_mu = VALUES(min_area_mu),
  market_risk = VALUES(market_risk),
  success_factors = VALUES(success_factors),
  example_region = VALUES(example_region),
  source = VALUES(source),
  enabled = VALUES(enabled);
