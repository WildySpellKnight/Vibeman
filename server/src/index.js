const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const path = require('path');
const logger = require('./utils/logger');
const Database = require('./database');
const ThreatDetector = require('./threatDetector');
const SessionManager = require('./sessionManager');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  maxHttpBufferSize: 1e8
});

const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, '../../dashboard/build')));

app.get('/', (req, res) => {
  res.json({ 
    status: 'ok', 
    message: 'Vibeman Monitoring System Backend',
    version: '1.0.0'
  });
});

const db = new Database();
const threatDetector = new ThreatDetector();
const sessionManager = new SessionManager(io, db);

app.get('/api/sessions', (req, res) => {
  try {
    const sessions = db.getAllSessions();
    res.json(sessions);
  } catch (error) {
    logger.error('Error fetching sessions:', error);
    res.status(500).json({ error: 'Failed to fetch sessions' });
  }
});

app.get('/api/sessions/:sessionId/logs', (req, res) => {
  try {
    const logs = db.getSessionLogs(req.params.sessionId);
    res.json(logs);
  } catch (error) {
    logger.error('Error fetching logs:', error);
    res.status(500).json({ error: 'Failed to fetch logs' });
  }
});

app.post('/api/sessions/:sessionId/terminate', (req, res) => {
  try {
    const { sessionId } = req.params;
    const { auditorId, reason } = req.body;
    
    sessionManager.terminateSession(sessionId, auditorId, reason);
    
    db.addAuditLog({
      sessionId,
      auditorId,
      action: 'terminate_session',
      reason
    });
    
    res.json({ success: true });
  } catch (error) {
    logger.error('Error terminating session:', error);
    res.status(500).json({ error: 'Failed to terminate session' });
  }
});

app.post('/api/sessions/:sessionId/confirm-view', (req, res) => {
  try {
    const { sessionId } = req.params;
    const { auditorId } = req.body;
    
    db.addAuditLog({
      sessionId,
      auditorId,
      action: 'confirm_screen_view',
      timestamp: new Date().toISOString()
    });
    
    res.json({ success: true });
  } catch (error) {
    logger.error('Error confirming view:', error);
    res.status(500).json({ error: 'Failed to confirm view' });
  }
});

app.get('/api/recordings/:sessionId', (req, res) => {
  try {
    const recordings = db.getRecordings(req.params.sessionId);
    console.log('[API] Fetching recordings for session:', req.params.sessionId);
    console.log('[API] Found recordings:', recordings.length);
    if (recordings.length > 0) {
      console.log('[API] First recording file_path:', recordings[0].file_path);
    }
    res.json(recordings);
  } catch (error) {
    logger.error('Error fetching recordings:', error);
    res.status(500).json({ error: 'Failed to fetch recordings' });
  }
});

app.get('/api/recording-file', (req, res) => {
  try {
    const { path: filePath } = req.query;
    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }
    
    const fs = require('fs');
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Recording file not found' });
    }
    
    // Проверяем расширение файла
    const ext = path.extname(filePath).toLowerCase();
    
    if (ext === '.mp4') {
      // Для MP4 файлов отправляем стрим
      const stat = fs.statSync(filePath);
      const fileSize = stat.size;
      const range = req.headers.range;
      
      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
        const chunksize = (end - start) + 1;
        const file = fs.createReadStream(filePath, { start, end });
        
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${fileSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunksize,
          'Content-Type': 'video/mp4',
        });
        
        file.pipe(res);
      } else {
        res.writeHead(200, {
          'Content-Length': fileSize,
          'Content-Type': 'video/mp4',
        });
        fs.createReadStream(filePath).pipe(res);
      }
    } else {
      // Для старых JSON файлов
      const data = fs.readFileSync(filePath, 'utf8');
      const recording = JSON.parse(data);
      res.json(recording);
    }
  } catch (error) {
    logger.error('Error fetching recording file:', error);
    res.status(500).json({ error: 'Failed to fetch recording file' });
  }
});

app.get('/api/download-recording', (req, res) => {
  try {
    const { path: filePath } = req.query;
    if (!filePath) {
      return res.status(400).json({ error: 'File path is required' });
    }
    
    const fs = require('fs');
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Recording file not found' });
    }
    
    const fileName = path.basename(filePath);
    const ext = path.extname(filePath).toLowerCase();
    
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    
    if (ext === '.mp4') {
      res.setHeader('Content-Type', 'video/mp4');
      fs.createReadStream(filePath).pipe(res);
    } else {
      // Для старых JSON файлов
      res.setHeader('Content-Type', 'application/json');
      const data = fs.readFileSync(filePath, 'utf8');
      res.send(data);
    }
  } catch (error) {
    logger.error('Error downloading recording file:', error);
    res.status(500).json({ error: 'Failed to download recording file' });
  }
});

io.on('connection', (socket) => {
  logger.info(`Client connected: ${socket.id}`);
  
  socket.on('register-agent', (data) => {
    try {
      const { username, hostname, isPrivileged, sessionId } = data;
      
      const session = sessionManager.createSession({
        sessionId: sessionId || socket.id,
        username,
        hostname,
        isPrivileged,
        agentSocketId: socket.id
      });
      
      socket.sessionId = session.sessionId;
      socket.join(`agent-${session.sessionId}`);
      
      io.emit('session-update', sessionManager.getAllSessions());
      logger.info(`Agent registered: ${username}@${hostname} [${session.sessionId}]`);
    } catch (error) {
      logger.error(`Error registering agent: ${error.message}`, error);
      socket.emit('registration-error', { error: error.message });
    }
  });
  
  socket.on('register-dashboard', () => {
    socket.join('dashboards');
    socket.emit('sessions-list', sessionManager.getAllSessions());
    logger.info(`Dashboard connected: ${socket.id}`);
  });
  
  socket.on('command-log', (data) => {
    const { sessionId, command, timestamp } = data;
    
    const threat = threatDetector.analyzeCommand(command);
    
    const logEntry = {
      sessionId,
      command,
      timestamp: timestamp || new Date().toISOString(),
      threatLevel: threat.level,
      threatDescription: threat.description
    };
    
    db.addCommandLog(logEntry);
    
    if (threat.level === 'high' || threat.level === 'critical') {
      sessionManager.markSessionAsAlert(sessionId, threat);
      
      io.to('dashboards').emit('threat-detected', {
        sessionId,
        command,
        threat,
        timestamp: logEntry.timestamp
      });
      
      logger.warn(`Threat detected in session ${sessionId}: ${command}`);
    }
    
    io.to('dashboards').emit('new-log', logEntry);
  });
  
  socket.on('screen-frame', (data) => {
    const { sessionId, frame } = data;
    io.to(`viewer-${sessionId}`).emit('screen-frame', { sessionId, frame });
  });
  
  socket.on('start-screen-view', (data) => {
    const { sessionId, auditorId } = data;
    socket.join(`viewer-${sessionId}`);
    
    io.to(`agent-${sessionId}`).emit('start-screen-capture');
    
    logger.info(`Auditor ${auditorId} started viewing session ${sessionId}`);
  });
  
  socket.on('stop-screen-view', (data) => {
    const { sessionId } = data;
    socket.leave(`viewer-${sessionId}`);
    
    const viewerCount = io.sockets.adapter.rooms.get(`viewer-${sessionId}`)?.size || 0;
    if (viewerCount === 0) {
      io.to(`agent-${sessionId}`).emit('stop-screen-capture');
    }
  });
  
  socket.on('start-recording', (data) => {
    const { sessionId, auditorId } = data;
    
    const recordingId = sessionManager.startRecording(sessionId, auditorId);
    
    // Отправляем всем подключенным Dashboard
    io.to('dashboards').emit('recording-started', { recordingId, sessionId });
    // Отправляем агенту команду начать запись
    io.to(`agent-${sessionId}`).emit('start-recording', { recordingId });
    
    logger.info(`Recording started for session ${sessionId} by ${auditorId}, recording ID: ${recordingId}`);
  });
  
  socket.on('stop-recording', (data) => {
    const { sessionId, recordingId } = data;
    
    sessionManager.stopRecording(sessionId, recordingId);
    
    // Отправляем агенту команду остановить запись
    io.to(`agent-${sessionId}`).emit('stop-recording', { recordingId });
    // Отправляем всем Dashboard о завершении
    io.to('dashboards').emit('recording-stopped', { recordingId, sessionId });
    
    logger.info(`Recording stopped for session ${sessionId}, recording ID: ${recordingId}`);
  });
  
  socket.on('recording-frame', (data) => {
    const { sessionId, recordingId, frame } = data;
    sessionManager.saveRecordingFrame(recordingId, frame);
  });
  
  socket.on('agent-tamper-alert', (data) => {
    const { sessionId, action } = data;
    
    io.to('dashboards').emit('tamper-alert', {
      sessionId,
      action,
      timestamp: new Date().toISOString()
    });
    
    db.addAuditLog({
      sessionId,
      action: 'tamper_attempt',
      details: action,
      timestamp: new Date().toISOString()
    });
    
    logger.error(`Tamper attempt detected in session ${sessionId}: ${action}`);
  });
  
  socket.on('disconnect', () => {
    try {
      if (socket.sessionId) {
        sessionManager.removeSession(socket.sessionId);
        io.emit('session-update', sessionManager.getAllSessions());
        logger.info(`Agent disconnected: ${socket.sessionId}`);
      }
      logger.info(`Client disconnected: ${socket.id}`);
    } catch (error) {
      logger.error(`Error handling disconnect: ${error.message}`);
    }
  });
});

db.initialize();

server.listen(PORT, () => {
  logger.info(`Server running on port ${PORT}`);
  console.log(`🚀 Vibeman Monitoring System running on http://localhost:${PORT}`);
});
