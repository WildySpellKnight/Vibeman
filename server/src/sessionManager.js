const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegStatic = require('ffmpeg-static');

ffmpeg.setFfmpegPath(ffmpegStatic);

class SessionManager {
  constructor(io, db) {
    this.io = io;
    this.db = db;
    this.sessions = new Map();
    this.recordings = new Map();
    
    const recordingsDir = path.join(__dirname, '../recordings');
    if (!fs.existsSync(recordingsDir)) {
      fs.mkdirSync(recordingsDir, { recursive: true });
    }
    this.recordingsDir = recordingsDir;
  }
  
  createSession(data) {
    const timestamp = new Date().toISOString();
    
    // Проверяем, существует ли уже сессия с таким ID
    const existingSession = this.sessions.get(data.sessionId);
    if (existingSession) {
      // Обновляем существующую сессию
      existingSession.agentSocketId = data.agentSocketId;
      existingSession.lastActivity = timestamp;
      existingSession.status = 'active';
      console.log(`[SessionManager] Reconnected existing session: ${data.sessionId}`);
      
      try {
        this.db.createSession(existingSession);
      } catch (error) {
        console.error('[SessionManager] Error updating session in DB:', error);
      }
      
      return existingSession;
    }
    
    // Создаем новую сессию
    const session = {
      sessionId: data.sessionId,
      username: data.username,
      hostname: data.hostname,
      isPrivileged: data.isPrivileged,
      agentSocketId: data.agentSocketId,
      connectedAt: timestamp,
      lastActivity: timestamp,
      status: 'active',
      alertLevel: 'none',
      alerts: []
    };
    
    this.sessions.set(session.sessionId, session);
    
    try {
      this.db.createSession(session);
    } catch (error) {
      console.error('[SessionManager] Error creating session in DB:', error);
      // Продолжаем работу даже если не удалось записать в БД
    }
    
    console.log(`[SessionManager] Created new session: ${data.sessionId}`);
    return session;
  }
  
  removeSession(sessionId) {
    try {
      if (this.sessions.has(sessionId)) {
        this.sessions.delete(sessionId);
        this.db.removeSession(sessionId);
      }
    } catch (error) {
      console.error(`Error removing session ${sessionId}:`, error);
    }
  }
  
  getAllSessions() {
    return Array.from(this.sessions.values());
  }
  
  getSession(sessionId) {
    return this.sessions.get(sessionId);
  }
  
  markSessionAsAlert(sessionId, threat) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.alertLevel = threat.level;
      session.alerts.push({
        threat,
        timestamp: new Date().toISOString()
      });
      
      this.db.updateSessionAlertLevel(sessionId, threat.level);
      this.io.emit('session-update', this.getAllSessions());
    }
  }
  
  terminateSession(sessionId, auditorId, reason) {
    const session = this.sessions.get(sessionId);
    if (session) {
      this.io.to(`agent-${sessionId}`).emit('force-terminate', {
        reason,
        auditorId,
        timestamp: new Date().toISOString()
      });
      
      this.db.terminateSession(sessionId);
      session.status = 'terminated';
      
      setTimeout(() => {
        this.removeSession(sessionId);
        this.io.emit('session-update', this.getAllSessions());
      }, 1000);
    }
  }
  
  startRecording(sessionId, auditorId) {
    const recordingId = uuidv4();
    const timestamp = Date.now();
    const framesDir = path.join(this.recordingsDir, `frames_${recordingId}`);
    const videoFileName = `recording_${sessionId}_${timestamp}.mp4`;
    const videoFilePath = path.join(this.recordingsDir, videoFileName);
    
    // Создаем папку для кадров
    if (!fs.existsSync(framesDir)) {
      fs.mkdirSync(framesDir, { recursive: true });
    }
    
    const recording = {
      id: recordingId,
      sessionId,
      auditorId,
      startedAt: new Date().toISOString(),
      filePath: videoFilePath,
      framesDir,
      frameCount: 0
    };
    
    this.recordings.set(recordingId, recording);
    this.db.createRecording(recording);
    
    return recordingId;
  }
  
  stopRecording(sessionId, recordingId) {
    const recording = this.recordings.get(recordingId);
    if (recording) {
      recording.stoppedAt = new Date().toISOString();
      
      // Конвертируем кадры в MP4
      this.convertFramesToVideo(recording)
        .then(() => {
          console.log(`[SessionManager] Video created successfully: ${recording.filePath}`);
          
          // Удаляем временную папку с кадрами
          if (fs.existsSync(recording.framesDir)) {
            fs.rmSync(recording.framesDir, { recursive: true, force: true });
          }
        })
        .catch((error) => {
          console.error(`[SessionManager] Error creating video: ${error.message}`);
        });
      
      this.db.updateRecording(recordingId, {
        stoppedAt: recording.stoppedAt,
        frameCount: recording.frameCount
      });
      
      this.recordings.delete(recordingId);
    }
  }
  
  convertFramesToVideo(recording) {
    return new Promise((resolve, reject) => {
      const framePattern = path.join(recording.framesDir, 'frame_%04d.jpg');
      
      ffmpeg()
        .input(framePattern)
        .inputFPS(15)
        .videoCodec('libx264')
        .outputOptions([
          '-pix_fmt yuv420p',
          '-preset fast',
          '-crf 23'
        ])
        .output(recording.filePath)
        .on('end', () => {
          console.log('[FFmpeg] Video conversion completed');
          resolve();
        })
        .on('error', (err) => {
          console.error('[FFmpeg] Error during conversion:', err.message);
          reject(err);
        })
        .run();
    });
  }
  
  saveRecordingFrame(recordingId, frame) {
    const recording = this.recordings.get(recordingId);
    if (recording) {
      // Сохраняем кадр как JPEG файл
      const frameNumber = String(recording.frameCount + 1).padStart(4, '0');
      const framePath = path.join(recording.framesDir, `frame_${frameNumber}.jpg`);
      
      // Извлекаем base64 данные из data URI
      const base64Data = frame.replace(/^data:image\/jpeg;base64,/, '');
      const buffer = Buffer.from(base64Data, 'base64');
      
      fs.writeFileSync(framePath, buffer);
      recording.frameCount++;
    }
  }
}

module.exports = SessionManager;
