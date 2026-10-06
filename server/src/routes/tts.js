const express = require('express');
const { requireLogin } = require('../middleware/auth');
const { synthesizeSpeech, RecognitionError, isConfigured } = require('../services/recognition');

const router = express.Router();

// POST /api/tts  body: { text: "要播报的文字" }  → { audio: "base64 mp3" }
router.post('/', requireLogin, async (req, res, next) => {
  try {
    if (!isConfigured()) {
      return res.status(503).json({ code: 503, message: '语音服务未配置', data: null });
    }
    const text = String((req.body && req.body.text) || '').trim();
    if (!text) return res.status(400).json({ code: 400, message: '播报内容不能为空', data: null });
    const buffer = await synthesizeSpeech(text, { cuid: `wx-user-${req.user.id}` });
    res.json({
      code: 0,
      message: 'ok',
      data: { audio: buffer.toString('base64'), format: 'mp3' }
    });
  } catch (error) {
    if (error instanceof RecognitionError) {
      return res.status(error.status).json({ code: error.status, message: error.message, data: null });
    }
    next(error);
  }
});

module.exports = router;
