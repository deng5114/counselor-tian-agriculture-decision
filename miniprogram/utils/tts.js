// 语音播报工具：调用后端 TTS 接口，播放 mp3
let currentAudio = null;
const MAX_SPEECH_LENGTH = 200;

function stopPlay() {
  if (currentAudio) {
    try { currentAudio.stop(); } catch (_) {}
    currentAudio = null;
  }
}

// text: 要播报的文字；返回 playing 状态
async function speak(text) {
  if (!text || !String(text).trim()) {
    wx.showToast({ title: '暂无可播报内容', icon: 'none' });
    return false;
  }
  // 再次点击同一段则停止
  stopPlay();

  wx.showLoading({ title: '语音合成中…' });
  try {
    const { request } = require('./request');
    const data = await request({
      url: '/api/tts',
      method: 'POST',
      data: { text: String(text).slice(0, MAX_SPEECH_LENGTH) }
    });
    wx.hideLoading();
    if (!data || !data.audio) throw new Error('无音频数据');

    // base64 写入临时文件再播放
    const fs = wx.getFileSystemManager();
    const filePath = `${wx.env.USER_DATA_PATH}/tts_${Date.now()}.mp3`;
    fs.writeFileSync(filePath, data.audio, 'base64');

    const audio = wx.createInnerAudioContext();
    audio.src = filePath;
    currentAudio = audio;
    audio.onEnded(() => stopPlay());
    audio.onError(() => { stopPlay(); wx.showToast({ title: '播放失败', icon: 'none' }); });
    audio.play();
    return true;
  } catch (e) {
    wx.hideLoading();
    wx.showToast({ title: '语音播报不可用', icon: 'none' });
    return false;
  }
}

// 按完整语句拼接播报摘要，避免超过后端限制后在半句话中间截断。
function joinSpeechParts(parts, maxLength = MAX_SPEECH_LENGTH) {
  const limit = Math.max(1, Number(maxLength) || MAX_SPEECH_LENGTH);
  let output = '';
  for (const value of parts || []) {
    const part = String(value || '').trim();
    if (!part) continue;
    const normalized = /[。！？]$/.test(part) ? part : `${part}。`;
    if (!output && normalized.length > limit) return normalized.slice(0, limit);
    if ((output + normalized).length > limit) break;
    output += normalized;
  }
  return output;
}

function speakParts(parts) {
  return speak(joinSpeechParts(parts));
}

module.exports = { speak, speakParts, joinSpeechParts, stopPlay };
