const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config');
const authRoutes = require('./routes/auth');
const healthRoutes = require('./routes/health');
const plotRoutes = require('./routes/plots');
const recordRoutes = require('./routes/records');
const recommendationRoutes = require('./routes/recommendations');
const disasterRoutes = require('./routes/disasters');
const reviewRoutes = require('./routes/reviews');
const marketRoutes = require('./routes/market');
const statisticsRoutes = require('./routes/statistics');

const app = express();

app.use(cors());
app.use(express.json());
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

app.get('/', (req, res) => {
  res.json({ code: 0, message: '农业作物智能决策后端已启动', data: null });
});

app.use('/api/auth', authRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/crops', require('./routes/crops'));
app.use('/api/plots', plotRoutes);
app.use('/api/plant-records', recordRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/disaster-alerts', disasterRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/market-data', marketRoutes);
app.use('/api/statistics', statisticsRoutes);
app.use('/api/weather', require('./routes/weather'));
app.use('/api/recognition', require('./routes/recognition'));
app.use('/api/tts', require('./routes/tts'));
app.use('/api/profile', require('./routes/profile'));
app.use('/api/linkage', require('./routes/linkage'));
app.use('/api/linkage-cases', require('./routes/linkage-cases'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/grafting', require('./routes/grafting'));
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use((req, res) => {
  res.status(404).json({ code: 404, message: '接口不存在', data: null });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ code: 500, message: '服务器内部错误', data: null });
});

if (require.main === module) {
  app.listen(config.port, () => {
    console.log(`server running at http://localhost:${config.port}`);
  });
}

module.exports = app;
