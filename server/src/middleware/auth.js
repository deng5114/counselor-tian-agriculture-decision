const { pool } = require('../db');

async function requireLogin(req, res, next) {
  const userId = Number(req.header('x-demo-user-id'));

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(401).json({
      code: 401,
      message: '请先登录',
      data: null
    });
  }

  try {
    // 演示阶段仍用用户 ID 识别登录态，但权限角色必须以数据库记录为准，
    // 不能信任客户端可随意修改的 x-demo-role 请求头。
    const [users] = await pool.execute(
      'SELECT id, role FROM users WHERE id = ? LIMIT 1',
      [userId]
    );

    if (!users.length) {
      return res.status(401).json({
        code: 401,
        message: '登录状态无效，请重新登录',
        data: null
      });
    }

    req.user = { id: users[0].id, role: users[0].role };
    next();
  } catch (error) {
    next(error);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    const role = req.user && req.user.role;
    if (!role || !roles.includes(role)) {
      return res.status(403).json({
        code: 403,
        message: '当前角色无权执行此操作',
        data: null
      });
    }
    next();
  };
}

module.exports = { requireLogin, requireRole };
