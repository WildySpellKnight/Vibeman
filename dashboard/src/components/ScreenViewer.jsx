import React, { useEffect, useRef, useState } from 'react';
import './ScreenViewer.css';

function ScreenViewer({ socket, session, onClose, onConfirmView }) {
  const canvasRef = useRef(null);
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [frameCount, setFrameCount] = useState(0);
  const [lastUpdate, setLastUpdate] = useState(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');

    const handleFrame = (data) => {
      if (data.sessionId === session.sessionId) {
        const img = new Image();
        img.onload = () => {
          canvas.width = img.width;
          canvas.height = img.height;
          ctx.drawImage(img, 0, 0);
          setFrameCount(prev => prev + 1);
          setLastUpdate(new Date());
        };
        img.src = data.frame;
      }
    };

    socket.on('screen-frame', handleFrame);

    return () => {
      socket.off('screen-frame', handleFrame);
    };
  }, [socket, session.sessionId]);

  const handleConfirm = () => {
    onConfirmView(session.sessionId);
    setIsConfirmed(true);
  };

  return (
    <div className="screen-viewer">
      <div className="viewer-header">
        <div className="viewer-info">
          <h3>Экран: {session.username}@{session.hostname}</h3>
          <div className="viewer-stats">
            <span>Кадров: {frameCount}</span>
            {lastUpdate && (
              <span>Обновлено: {lastUpdate.toLocaleTimeString('ru-RU')}</span>
            )}
          </div>
        </div>
        <button className="btn-close" onClick={onClose}>✕ Закрыть</button>
      </div>

      {!isConfirmed && (
        <div className="confirmation-overlay">
          <div className="confirmation-box">
            <h2>⚠️ Подтверждение просмотра</h2>
            <p>
              Вы собираетесь просматривать экран пользователя<br/>
              <strong>{session.username}@{session.hostname}</strong>
            </p>
            <p>Это действие будет зафиксировано в журнале аудита.</p>
            <button className="btn btn-primary" onClick={handleConfirm}>
              ✓ Подтверждаю просмотр
            </button>
          </div>
        </div>
      )}

      <div className="canvas-container">
        <canvas ref={canvasRef} />
        {frameCount === 0 && (
          <div className="loading-indicator">
            <div className="spinner"></div>
            <p>Ожидание трансляции экрана...</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default ScreenViewer;
