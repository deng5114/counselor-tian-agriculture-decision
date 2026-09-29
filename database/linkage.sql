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

-- 预置两条已审核的联动示例数据
INSERT INTO linkage_posts (user_id, category, title, content, contact, status, review_comment) VALUES
(2, 'irrigation', '鱼塘灌溉配套建议', '干旱时可利用附近鱼塘蓄水进行分时灌溉，建议每3-5天补水一次，每次浇灌2-3小时，避免正午高温时段浇水。', '张师傅 138xxxx1234', 'approved', '内容合理，已审核'),
(2, 'soil', '鸡粪还田改良土壤', '土壤板结、地力下降时，可将腐熟鸡粪以每亩500公斤均匀撒施后翻耕，配合绿肥种植效果更佳。注意必须充分腐熟，避免烧苗。', '李养殖户 139xxxx5678', 'approved', '符合种养结合原则，已审核');
