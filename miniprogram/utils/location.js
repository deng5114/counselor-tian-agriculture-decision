// 定位与权限工具：登录后统一申请，获取经纬度并缓存
function ensureLocation() {
  return new Promise((resolve) => {
    wx.getLocation({
      type: 'gcj02',
      success(res) {
        const location = { latitude: res.latitude, longitude: res.longitude };
        wx.setStorageSync('userLocation', location);
        resolve({ ok: true, location });
      },
      fail() {
        resolve({ ok: false, location: null });
      }
    });
  });
}

// 登录后调用：依次申请定位、麦克风权限；定位成功则缓存经纬度
async function requestSmartPermissions() {
  const result = { location: null, record: false };

  // 1. 定位（微信会弹出授权框）
  try {
    const loc = await ensureLocation();
    if (loc.ok) result.location = loc.location;
  } catch (e) {}

  // 2. 麦克风权限（用于语音录入），静默申请，被拒也不阻断
  wx.authorize({
    scope: 'scope.record',
    success() { result.record = true; },
    fail() { result.record = false; }
  });

  return result;
}

function getCachedLocation() {
  return wx.getStorageSync('userLocation') || null;
}

module.exports = { requestSmartPermissions, ensureLocation, getCachedLocation };
