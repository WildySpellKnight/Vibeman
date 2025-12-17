import React from 'react';
import './SessionList.css';

function SessionList({ sessions, onViewScreen, onTerminateSession, onStartRecording, onStopRecording, onViewRecordings, activeRecordings }) {
  const getAlertClass = (alertLevel) => {
    switch (alertLevel) {
      case 'critical':
        return 'alert-critical';
      case 'high':
        return 'alert-high';
      case 'medium':
        return 'alert-medium';
      default:
        return '';
    }
  };

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('ru-RU');
  };

  return (
    <div className="session-list">
      <div className="panel-header">
        <h2>Активные сессии ({sessions.length})</h2>
      </div>
      
      <div className="sessions-container">
        {sessions.length === 0 ? (
          <div className="no-sessions">
            <p>Нет активных сессий</p>
            <small>Сессии появятся здесь после подключения агентов</small>
          </div>
        ) : (
          sessions.map((session) => (
            <div 
              key={session.sessionId} 
              className={`session-card ${getAlertClass(session.alertLevel)}`}
            >
              <div className="session-header">
                <div className="session-info">
                  <h3>
                    {session.username}@{session.hostname}
                    {session.isPrivileged && <span className="badge-privileged">ADMIN</span>}
                  </h3>
                  <span className="session-time">
                    Подключен: {formatTime(session.connectedAt)}
                  </span>
                </div>
                
                {session.alertLevel !== 'none' && (
                  <div className={`alert-badge ${getAlertClass(session.alertLevel)}`}>
                    ⚠️ {session.alertLevel.toUpperCase()}
                  </div>
                )}
              </div>

              <div className="session-details">
                <div className="detail-row">
                  <span className="label">ID сессии:</span>
                  <span className="value">{session.sessionId.substring(0, 12)}...</span>
                </div>
                <div className="detail-row">
                  <span className="label">Последняя активность:</span>
                  <span className="value">{formatTime(session.lastActivity)}</span>
                </div>
                <div className="detail-row">
                  <span className="label">Статус:</span>
                  <span className="status-badge">{session.status}</span>
                </div>
              </div>

              <div className="session-actions">
                <button
                  className="btn btn-primary"
                  onClick={() => onViewScreen(session)}
                  title="Просмотр экрана в реальном времени"
                >
                  👁️ Просмотр
                </button>
                
                {activeRecordings[session.sessionId] ? (
                  <button
                    className="btn btn-warning"
                    onClick={() => onStopRecording(session.sessionId, activeRecordings[session.sessionId])}
                    title="Остановить запись экрана"
                  >
                    ⏹️ Стоп запись
                  </button>
                ) : (
                  <button
                    className="btn btn-success"
                    onClick={() => onStartRecording(session.sessionId)}
                    title="Начать запись экрана"
                  >
                    🔴 Запись
                  </button>
                )}
                
                <button
                  className="btn btn-info"
                  onClick={() => onViewRecordings(session.sessionId)}
                  title="Просмотр сохраненных записей"
                >
                  📹 Записи
                </button>
                
                <button
                  className="btn btn-danger"
                  onClick={() => onTerminateSession(session.sessionId)}
                  title="Принудительно завершить сессию"
                >
                  ⛔ Завершить
                </button>
              </div>

              {session.alerts && session.alerts.length > 0 && (
                <div className="alerts-summary">
                  <strong>Последние угрозы:</strong>
                  <ul>
                    {session.alerts.slice(-3).map((alert, idx) => (
                      <li key={idx}>
                        <span className="alert-time">{formatTime(alert.timestamp)}</span>
                        {alert.threat.description}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export default SessionList;
