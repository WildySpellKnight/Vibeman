const Database3 = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const logger = require('./utils/logger');

class Database {
  constructor() {
    const dbDir = path.join(__dirname, '../data');
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
    
    this.db = new Database3(path.join(dbDir, 'monitoring.db'));
    this.db.pragma('journal_mode = WAL');
  }
  
  initialize() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        session_id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        hostname TEXT NOT NULL,
        is_privileged INTEGER NOT NULL,
        status TEXT NOT NULL,
        connected_at TEXT NOT NULL,
        last_activity TEXT NOT NULL,
        alert_level TEXT DEFAULT 'none'
      );
      
      CREATE TABLE IF NOT EXISTS command_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        command TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        threat_level TEXT,
        threat_description TEXT,
        FOREIGN KEY (session_id) REFERENCES sessions(session_id)
      );
      
      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL,
        auditor_id TEXT,
        action TEXT NOT NULL,
        reason TEXT,
        details TEXT,
        timestamp TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES sessions(session_id)
      );
      
      CREATE TABLE IF NOT EXISTS recordings (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        auditor_id TEXT NOT NULL,
        started_at TEXT NOT NULL,
        stopped_at TEXT,
        frame_count INTEGER DEFAULT 0,
        file_path TEXT,
        FOREIGN KEY (session_id) REFERENCES sessions(session_id)
      );
      
      CREATE INDEX IF NOT EXISTS idx_command_logs_session ON command_logs(session_id);
      CREATE INDEX IF NOT EXISTS idx_command_logs_timestamp ON command_logs(timestamp);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_session ON audit_logs(session_id);
    `);
    
    logger.info('Database initialized');
  }
  
  createSession(session) {
    // Используем INSERT OR REPLACE для обновления существующей сессии
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO sessions (session_id, username, hostname, is_privileged, status, connected_at, last_activity)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      session.sessionId,
      session.username,
      session.hostname,
      session.isPrivileged ? 1 : 0,
      'active',
      session.connectedAt,
      session.lastActivity
    );
  }
  
  updateSessionActivity(sessionId) {
    const stmt = this.db.prepare('UPDATE sessions SET last_activity = ? WHERE session_id = ?');
    stmt.run(new Date().toISOString(), sessionId);
  }
  
  updateSessionAlertLevel(sessionId, alertLevel) {
    const stmt = this.db.prepare('UPDATE sessions SET alert_level = ? WHERE session_id = ?');
    stmt.run(alertLevel, sessionId);
  }
  
  terminateSession(sessionId) {
    const stmt = this.db.prepare('UPDATE sessions SET status = ? WHERE session_id = ?');
    stmt.run('terminated', sessionId);
  }
  
  removeSession(sessionId) {
    const stmt = this.db.prepare('DELETE FROM sessions WHERE session_id = ?');
    stmt.run(sessionId);
  }
  
  getAllSessions() {
    const stmt = this.db.prepare('SELECT * FROM sessions WHERE status = ?');
    return stmt.all('active');
  }
  
  addCommandLog(log) {
    const stmt = this.db.prepare(`
      INSERT INTO command_logs (session_id, command, timestamp, threat_level, threat_description)
      VALUES (?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      log.sessionId,
      log.command,
      log.timestamp,
      log.threatLevel,
      log.threatDescription
    );
    
    this.updateSessionActivity(log.sessionId);
  }
  
  getSessionLogs(sessionId) {
    const stmt = this.db.prepare('SELECT * FROM command_logs WHERE session_id = ? ORDER BY timestamp DESC');
    return stmt.all(sessionId);
  }
  
  addAuditLog(log) {
    const stmt = this.db.prepare(`
      INSERT INTO audit_logs (session_id, auditor_id, action, reason, details, timestamp)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      log.sessionId,
      log.auditorId || null,
      log.action,
      log.reason || null,
      log.details || null,
      log.timestamp || new Date().toISOString()
    );
  }
  
  createRecording(recording) {
    const stmt = this.db.prepare(`
      INSERT INTO recordings (id, session_id, auditor_id, started_at, file_path)
      VALUES (?, ?, ?, ?, ?)
    `);
    
    stmt.run(
      recording.id,
      recording.sessionId,
      recording.auditorId,
      recording.startedAt,
      recording.filePath
    );
  }
  
  updateRecording(recordingId, data) {
    const stmt = this.db.prepare(`
      UPDATE recordings 
      SET stopped_at = ?, frame_count = ?
      WHERE id = ?
    `);
    
    stmt.run(data.stoppedAt, data.frameCount, recordingId);
  }
  
  getRecordings(sessionId) {
    const stmt = this.db.prepare('SELECT * FROM recordings WHERE session_id = ? ORDER BY started_at DESC');
    return stmt.all(sessionId);
  }
  
  close() {
    this.db.close();
  }
}

module.exports = Database;
