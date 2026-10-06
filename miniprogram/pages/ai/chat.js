const { request, uploadFile } = require('../../utils/request');
const voice = require('../../utils/voice');
const tts = require('../../utils/tts');

Page({
  goBack() { wx.navigateBack({ delta: 1 }); },
  data: {
    messages: [],
    input: '',
    thinking: false,
    scrollTo: '',
    recording: false
  },

  onLoad() {
    // 读取历史记录
    const saved = wx.getStorageSync('ai_history') || [];
    const messages = saved.length ? saved : [
      { role: 'ai', text: '你好！我是田参谋 🌾 可以问我种植、病虫害、施肥、天气问题，点🎤说话、点📷拍叶子/果子识别。' }
    ];
    this.setData({ messages });
  },

  onInput(e) { this.setData({ input: e.detail.value }); },

  saveHistory(messages) {
    wx.setStorageSync('ai_history', messages.slice(-30));
  },

  async send(e) {
    let text = typeof e === 'string' ? e : this.data.input;
    text = (text || '').trim();
    if (!text || this.data.thinking) return;
    const history = this.data.messages.slice(-10);
    const messages = this.data.messages.concat([{ role: 'user', text }]);
    this.setData({ messages, input: '', thinking: true, scrollTo: 'msg-' + (messages.length - 1) });
    this.saveHistory(messages);
    try {
      const res = await request({ url: '/api/ai/chat', method: 'POST', data: { message: text, history } });
      const reply = res.reply || '抱歉，请换个问法';
      const replies = this.data.messages.concat([{ role: 'ai', text: reply }]);
      this.setData({ messages: replies, thinking: false, scrollTo: 'msg-' + (replies.length - 1) });
      this.saveHistory(replies);
      // 自动语音播报
      tts.speak(reply);
    } catch (e) {
      const replies = this.data.messages.concat([{ role: 'ai', text: '抱歉，我暂时回答不了，请稍后再试' }]);
      this.setData({ messages: replies, thinking: false });
      this.saveHistory(replies);
    }
  },

  // 语音录入
  startVoice() {
    voice.start();
    this.setData({ recording: true });
    wx.showToast({ title: '正在录音…说完松手', icon: 'none' });
  },
  async stopVoice() {
    if (!this.data.recording) return;
    this.setData({ recording: false });
    try {
      const res = await voice.stopAndRecognize();
      if (res && res.text) {
        this.send(res.text);
      }
    } catch (e) {
      wx.showToast({ title: '识别失败，请重试', icon: 'none' });
    }
  },

  // 拍照识别
  async takePhoto() {
    try {
      const choose = await wx.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['camera', 'album'] });
      const tempFile = choose.tempFiles[0].tempFilePath;
      wx.showLoading({ title: '识别中…' });
      const res = await uploadFile({ url: '/api/recognition/plant', filePath: tempFile, formData: {} });
      wx.hideLoading();
      const name = res.name || (res.results && res.results[0] && res.results[0].name) || '这株植物';
      this.send(`我拍了一张植物照片，识别结果是：${name}。这是什么作物？怎么种？有什么要注意的病虫害？`);
    } catch (e) {
      wx.hideLoading();
      wx.showToast({ title: '识别失败', icon: 'none' });
    }
  },

  // 重新播报某条AI回复
  speakAgain(e) {
    const idx = e.currentTarget.dataset.index;
    const msg = this.data.messages[idx];
    if (msg && msg.role === 'ai') tts.speak(msg.text);
  },

  clearChat() {
    wx.showModal({
      title: '清空对话',
      content: '确定清空所有聊天记录吗？',
      success: (res) => {
        if (!res.confirm) return;
        wx.removeStorageSync('ai_history');
        this.setData({ messages: [{ role: 'ai', text: '已清空。有什么可以帮你的？🌾' }] });
      }
    });
  }
});
