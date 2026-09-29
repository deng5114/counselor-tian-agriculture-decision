const { uploadFile } = require('./request');

let recorder = null;

// 开始录音
function start() {
  if (!recorder) recorder = wx.getRecorderManager();
  recorder.start({ duration: 10000, format: 'm4a', sampleRate: 16000, numberOfChannels: 1 });
  return recorder;
}

// 停止录音并识别，返回 { transcript, fields }
function stopAndRecognize() {
  return new Promise((resolve, reject) => {
    if (!recorder) return reject(new Error('未初始化录音'));
    recorder.onStop(async (res) => {
      if (!res.tempFilePath) return reject(new Error('未录到音频'));
      try {
        const data = await uploadFile({
          url: '/api/recognition/voice',
          filePath: res.tempFilePath,
          formData: { format: 'm4a' }
        });
        resolve(data);
      } catch (e) { reject(e); }
    });
    recorder.stop();
  });
}

module.exports = { start, stopAndRecognize };
