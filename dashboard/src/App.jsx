import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import SessionList from './components/SessionList';
import ScreenViewer from './components/ScreenViewer';
import LogViewer from './components/LogViewer';
import RecordingViewer from './components/RecordingViewer';
import './App.css';

const socket = io('http://localhost:3001', {
  transports: ['websocket', 'polling']
});

function App() {
  const [sessions, setSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [viewingScreen, setViewingScreen] = useState(false);
  const [viewingRecordings, setViewingRecordings] = useState(false);
  const [recordingSessionId, setRecordingSessionId] = useState(null);
  const [logs, setLogs] = useState([]);
  const [auditorId] = useState(`auditor_${Date.now()}`);
  const [activeRecordings, setActiveRecordings] = useState({});

  useEffect(() => {
    socket.emit('register-dashboard');

    socket.on('sessions-list', (data) => {
      setSessions(data);
    });

    socket.on('session-update', (data) => {
      setSessions(data);
    });

    socket.on('threat-detected', (data) => {
      toast.error(
        `⚠️ Угроза обнаружена!\nСессия: ${data.sessionId}\nКоманда: ${data.command}`,
        {
          position: 'top-right',
          autoClose: false,
          hideProgressBar: false,
          closeOnClick: false,
          pauseOnHover: true,
          draggable: false
        }
      );

      const audio = new Audio('/alert.mp3');
      audio.play().catch(() => {});

      setSessions(prevSessions => 
        prevSessions.map(s => 
          s.sessionId === data.sessionId 
            ? { ...s, alertLevel: data.threat.level }
            : s
        )
      );
    });

    socket.on('new-log', (data) => {
      setLogs(prevLogs => [data, ...prevLogs].slice(0, 100));
    });

    socket.on('tamper-alert', (data) => {
      toast.error(
        `🚨 ПОПЫТКА ОТКЛЮЧЕНИЯ АГЕНТА!\nСессия: ${data.sessionId}\nДействие: ${data.action}`,
        {
          position: 'top-center',
          autoClose: false,
          hideProgressBar: false,
          closeOnClick: false,
          pauseOnHover: true,
          draggable: false,
          className: 'tamper-alert'
        }
      );
    });

    return () => {
      socket.off('sessions-list');
      socket.off('session-update');
      socket.off('threat-detected');
      socket.off('new-log');
      socket.off('tamper-alert');
    };
  }, []);

  const handleViewScreen = (session) => {
    setSelectedSession(session);
    setViewingScreen(true);
    socket.emit('start-screen-view', { sessionId: session.sessionId, auditorId });
  };

  const handleCloseScreen = () => {
    if (selectedSession) {
      socket.emit('stop-screen-view', { sessionId: selectedSession.sessionId });
    }
    setViewingScreen(false);
    setSelectedSession(null);
  };

  const handleConfirmView = async (sessionId) => {
    try {
      await fetch(`http://localhost:3001/api/sessions/${sessionId}/confirm-view`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auditorId })
      });
      toast.success('Просмотр подтвержден', { autoClose: 2000 });
    } catch (error) {
      toast.error('Ошибка подтверждения просмотра');
    }
  };

  const handleTerminateSession = async (sessionId) => {
    if (window.confirm('Вы уверены, что хотите принудительно завершить эту сессию?')) {
      const reason = prompt('Укажите причину завершения сессии:');
      if (reason) {
        try {
          await fetch(`http://localhost:3001/api/sessions/${sessionId}/terminate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ auditorId, reason })
          });
          toast.success('Сессия завершена', { autoClose: 2000 });
        } catch (error) {
          toast.error('Ошибка завершения сессии');
        }
      }
    }
  };

  const handleStartRecording = (sessionId) => {
    socket.emit('start-recording', { sessionId, auditorId });
  };

  const handleStopRecording = (sessionId, recordingId) => {
    socket.emit('stop-recording', { sessionId, recordingId });
  };

  const handleViewRecordings = (sessionId) => {
    setRecordingSessionId(sessionId);
    setViewingRecordings(true);
  };

  const handleCloseRecordings = () => {
    setViewingRecordings(false);
    setRecordingSessionId(null);
  };

  useEffect(() => {
    socket.on('recording-started', (data) => {
      const { recordingId, sessionId } = data;
      setActiveRecordings(prev => ({
        ...prev,
        [sessionId]: recordingId
      }));
      toast.success(`Запись начата для сессии ${sessionId.substring(0, 12)}...`, { autoClose: 2000 });
    });

    socket.on('recording-stopped', (data) => {
      const { recordingId } = data;
      setActiveRecordings(prev => {
        const newRecordings = { ...prev };
        Object.keys(newRecordings).forEach(key => {
          if (newRecordings[key] === recordingId) {
            delete newRecordings[key];
          }
        });
        return newRecordings;
      });
      toast.info('Запись остановлена', { autoClose: 2000 });
    });

    return () => {
      socket.off('recording-started');
      socket.off('recording-stopped');
    };
  }, []);

  return (
    <div className="App">
      <header className="header">
        <h1>🔒 Vibeman Monitoring System</h1>
        <div className="header-info">
          <span>Аудитор: {auditorId}</span>
          <span className="status-indicator">● Online</span>
        </div>
      </header>

      <div className="main-container">
        <div className="left-panel">
          <SessionList
            sessions={sessions}
            onViewScreen={handleViewScreen}
            onTerminateSession={handleTerminateSession}
            onStartRecording={handleStartRecording}
            onStopRecording={handleStopRecording}
            onViewRecordings={handleViewRecordings}
            activeRecordings={activeRecordings}
          />
        </div>

        <div className="right-panel">
          {viewingScreen && selectedSession ? (
            <ScreenViewer
              socket={socket}
              session={selectedSession}
              onClose={handleCloseScreen}
              onConfirmView={handleConfirmView}
            />
          ) : (
            <div className="placeholder">
              <h2>Выберите сессию для просмотра</h2>
              <p>Нажмите "Просмотр экрана" на любой активной сессии</p>
            </div>
          )}

          <LogViewer logs={logs} />
        </div>
      </div>

      {viewingRecordings && recordingSessionId && (
        <RecordingViewer
          sessionId={recordingSessionId}
          onClose={handleCloseRecordings}
        />
      )}

      <ToastContainer
        position="top-right"
        newestOnTop
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
      />
    </div>
  );
}

export default App;
