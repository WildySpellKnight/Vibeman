import React from 'react';
import './LogViewer.css';

function LogViewer({ logs }) {
  const getThreatClass = (level) => {
    switch (level) {
      case 'critical':
        return 'threat-critical';
      case 'high':
        return 'threat-high';
      case 'medium':
        return 'threat-medium';
      default:
        return 'threat-none';
    }
  };

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('ru-RU');
  };

  return (
    <div className="log-viewer">
      <div className="panel-header">
        <h2>Журнал команд</h2>
        <span className="log-count">{logs.length} записей</span>
      </div>

      <div className="logs-container">
        {logs.length === 0 ? (
          <div className="no-logs">
            <p>Журнал пуст</p>
            <small>Команды будут отображаться здесь в реальном времени</small>
          </div>
        ) : (
          <table className="logs-table">
            <thead>
              <tr>
                <th>Время</th>
                <th>Сессия</th>
                <th>Команда</th>
                <th>Угроза</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log, idx) => (
                <tr key={idx} className={getThreatClass(log.threatLevel)}>
                  <td className="log-time">{formatTime(log.timestamp)}</td>
                  <td className="log-session">{log.sessionId.substring(0, 8)}...</td>
                  <td className="log-command">
                    <code>{log.command}</code>
                  </td>
                  <td className="log-threat">
                    {log.threatLevel !== 'none' && (
                      <span className={`threat-badge ${getThreatClass(log.threatLevel)}`}>
                        {log.threatLevel}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default LogViewer;
