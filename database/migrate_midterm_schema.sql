-- 已有 agriculture_decision 数据库升级到中期版本所需字段。
-- 适用于 MySQL 5.7：重复执行安全，不会删除原有数据。

DELIMITER //

DROP PROCEDURE IF EXISTS migrate_midterm_schema //
CREATE PROCEDURE migrate_midterm_schema()
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'home_lat'
  ) THEN
    ALTER TABLE users ADD COLUMN home_lat DECIMAL(10,7) NULL AFTER region;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'home_lng'
  ) THEN
    ALTER TABLE users ADD COLUMN home_lng DECIMAL(10,7) NULL AFTER home_lat;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'password_hash'
  ) THEN
    ALTER TABLE users ADD COLUMN password_hash VARCHAR(255) NOT NULL DEFAULT '' AFTER nickname;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'avatar_url'
  ) THEN
    ALTER TABLE users ADD COLUMN avatar_url VARCHAR(255) NOT NULL DEFAULT '' AFTER region;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'background_url'
  ) THEN
    ALTER TABLE users ADD COLUMN background_url VARCHAR(255) NOT NULL DEFAULT '' AFTER avatar_url;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'bio'
  ) THEN
    ALTER TABLE users ADD COLUMN bio VARCHAR(1000) NOT NULL DEFAULT '' AFTER background_url;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'contact'
  ) THEN
    ALTER TABLE users ADD COLUMN contact VARCHAR(255) NOT NULL DEFAULT '' AFTER bio;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'plots' AND COLUMN_NAME = 'crop_name'
  ) THEN
    ALTER TABLE plots ADD COLUMN crop_name VARCHAR(50) NOT NULL DEFAULT '' AFTER name;
  END IF;

  -- 旧版本为 ENUM，无法保存后来新增的养殖、林业、茶叶等角色。
  ALTER TABLE users MODIFY COLUMN role VARCHAR(50) NOT NULL DEFAULT 'farmer';
END //

CALL migrate_midterm_schema() //
DROP PROCEDURE migrate_midterm_schema //

DELIMITER ;
