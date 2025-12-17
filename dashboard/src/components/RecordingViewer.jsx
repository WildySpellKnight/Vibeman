import React, { useState, useEffect, useRef } from 'react';
import './RecordingViewer.css';

function RecordingViewer({ sessionId, onClose }) {
  const [recordings, setRecordings] = useState([]);
  const [selectedRecording, setSelectedRecording] = useState(null);
  const [recordingData, setRecordingData] = useState(null);
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isVideoFormat, setIsVideoFormat] = useState(false);
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const playbackInterval = useRef(null);

  useEffect(() => {
    console.log('[RecordingViewer] Component mounted, session:', sessionId);
    loadRecordings();
  }, [sessionId]);

  useEffect(() => {
    console.log('[RecordingViewer] State update - isVideoFormat:', isVideoFormat, 'hasRecordingData:', !!recordingData, 'loading:', loading, 'hasSelection:', !!selectedRecording);
  }, [isVideoFormat, recordingData, loading, selectedRecording]);

  useEffect(() => {
    // Только для JSON формата (не для MP4)
    if (isPlaying && recordingData && !isVideoFormat && recordingData.frames) {
      playbackInterval.current = setInterval(() => {
        setCurrentFrameIndex((prev) => {
          if (prev >= recordingData.frames.length - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, 1000 / 15); // 15 кадров в секунду
    } else {
      if (playbackInterval.current) {
        clearInterval(playbackInterval.current);
      }
    }

    return () => {
      if (playbackInterval.current) {
        clearInterval(playbackInterval.current);
      }
    };
  }, [isPlaying, recordingData, isVideoFormat]);

  useEffect(() => {
    // Только для JSON формата (не для MP4)
    if (!isVideoFormat && recordingData && recordingData.frames && recordingData.frames[currentFrameIndex]) {
      displayFrame(recordingData.frames[currentFrameIndex]);
    }
  }, [currentFrameIndex, recordingData, isVideoFormat]);

  const loadRecordings = async () => {
    try {
      console.log('[RecordingViewer] Fetching recordings from:', `http://localhost:3001/api/recordings/${sessionId}`);
      const response = await fetch(`http://localhost:3001/api/recordings/${sessionId}`);
      if (!response.ok) {
        console.error('[RecordingViewer] API response not OK:', response.status, response.statusText);
        return;
      }
      const data = await response.json();
      console.log('[RecordingViewer] Received recordings:', data);
      console.log('[RecordingViewer] Number of recordings:', data.length);
      if (data.length > 0) {
        console.log('[RecordingViewer] First recording:', data[0]);
        console.log('[RecordingViewer] File path:', data[0].file_path);
      }
      setRecordings(data);
    } catch (error) {
      console.error('[RecordingViewer] Error loading recordings:', error);
    }
  };

  const loadRecordingFile = async (filePath) => {
    setLoading(true);
    console.log('[RecordingViewer] Loading recording file:', filePath);
    try {
      // Проверяем расширение файла
      const isMP4 = filePath.toLowerCase().endsWith('.mp4');
      console.log('[RecordingViewer] Is MP4 format:', isMP4);
      setIsVideoFormat(isMP4);
      
      if (isMP4) {
        // Для MP4 просто устанавливаем URL
        const videoUrl = `http://localhost:3001/api/recording-file?path=${encodeURIComponent(filePath)}`;
        console.log('[RecordingViewer] Setting video URL:', videoUrl);
        setRecordingData({ videoUrl });
      } else {
        // Для старых JSON файлов загружаем данные
        console.log('[RecordingViewer] Loading JSON recording data...');
        const response = await fetch(`http://localhost:3001/api/recording-file?path=${encodeURIComponent(filePath)}`);
        const data = await response.json();
        console.log('[RecordingViewer] Loaded JSON data, frames:', data.frames?.length);
        setRecordingData(data);
      }
      
      setCurrentFrameIndex(0);
      setIsPlaying(false);
    } catch (error) {
      console.error('[RecordingViewer] Error loading recording file:', error);
    } finally {
      setLoading(false);
    }
  };

  const displayFrame = (frame) => {
    const canvas = canvasRef.current;
    if (!canvas || !frame) return;

    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);
    };
    img.src = frame.data;
  };

  const handleRecordingSelect = (recording) => {
    setSelectedRecording(recording);
    loadRecordingFile(recording.file_path);
  };

  const handlePlay = () => {
    setIsPlaying(!isPlaying);
  };

  const handleRestart = () => {
    setCurrentFrameIndex(0);
    setIsPlaying(false);
  };

  const handleDownload = () => {
    if (!selectedRecording) return;
    
    const url = `http://localhost:3001/api/download-recording?path=${encodeURIComponent(selectedRecording.file_path)}`;
    const link = document.createElement('a');
    link.href = url;
    
    // Определяем расширение файла
    const ext = selectedRecording.file_path.toLowerCase().endsWith('.mp4') ? '.mp4' : '.json';
    link.download = `recording_${selectedRecording.id.substring(0, 8)}_${new Date(selectedRecording.started_at).toISOString().replace(/[:.]/g, '-')}${ext}`;
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatDuration = (startedAt, stoppedAt) => {
    const start = new Date(startedAt);
    const stop = new Date(stoppedAt);
    const durationSec = Math.floor((stop - start) / 1000);
    const minutes = Math.floor(durationSec / 60);
    const seconds = durationSec % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const formatDate = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleString('ru-RU');
  };

  return (
    <div className="recording-viewer">
      <div className="viewer-header">
        <h2>📹 Записи сессии</h2>
        <button className="btn-close" onClick={onClose}>✕ Закрыть</button>
      </div>

      <div className="recording-content">
        <div className="recordings-list">
          <h3>Доступные записи ({recordings.length})</h3>
          {recordings.length === 0 ? (
            <div className="no-recordings">
              <p>Нет записей для этой сессии</p>
            </div>
          ) : (
            <div className="recordings-items">
              {recordings.map((recording) => (
                <div
                  key={recording.id}
                  className={`recording-item ${selectedRecording?.id === recording.id ? 'selected' : ''}`}
                  onClick={() => handleRecordingSelect(recording)}
                >
                  <div className="recording-info">
                    <strong>{formatDate(recording.started_at)}</strong>
                    {recording.stopped_at && (
                      <>
                        <span className="recording-duration">
                          ⏱️ {formatDuration(recording.started_at, recording.stopped_at)}
                        </span>
                        <span className="recording-frames">
                          🎞️ {recording.frame_count} кадров
                        </span>
                      </>
                    )}
                    <small>ID: {recording.id.substring(0, 8)}...</small>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="recording-player">
          {loading && (
            <div className="loading-indicator">
              <div className="spinner"></div>
              <p>Загрузка записи...</p>
            </div>
          )}

          {!loading && !selectedRecording && (
            <div className="no-selection">
              <p>Выберите запись для просмотра</p>
            </div>
          )}

          {!loading && selectedRecording && recordingData && (
            <>
              {isVideoFormat ? (
                // MP4 видео плеер
                <div className="player-video">
                  <video 
                    ref={videoRef}
                    controls
                    width="100%"
                    src={recordingData.videoUrl}
                  >
                    Ваш браузер не поддерживает видео.
                  </video>
                  
                  <div className="player-controls">
                    <button className="btn btn-success" onClick={handleDownload}>
                      ⬇️ Скачать MP4
                    </button>
                    
                    <div className="recording-metadata">
                      <span>Начало: {formatDate(selectedRecording.started_at)}</span>
                      <span>Конец: {formatDate(selectedRecording.stopped_at)}</span>
                      <span>Кадров: {selectedRecording.frame_count}</span>
                    </div>
                  </div>
                </div>
              ) : (
                // Старый формат с canvas для JSON файлов
                <>
                  <div className="player-canvas">
                    <canvas ref={canvasRef} />
                  </div>

                  <div className="player-controls">
                    <button
                      className="btn btn-primary"
                      onClick={handlePlay}
                      disabled={currentFrameIndex >= recordingData.frames.length - 1}
                    >
                      {isPlaying ? '⏸️ Пауза' : '▶️ Воспроизвести'}
                    </button>

                    <button className="btn btn-secondary" onClick={handleRestart}>
                      ⏮️ Сначала
                    </button>

                    <button className="btn btn-success" onClick={handleDownload}>
                      ⬇️ Скачать
                    </button>

                    <div className="player-progress">
                      <input
                        type="range"
                        min="0"
                        max={recordingData.frames.length - 1}
                        value={currentFrameIndex}
                        onChange={(e) => {
                          setCurrentFrameIndex(parseInt(e.target.value));
                          setIsPlaying(false);
                        }}
                        className="progress-slider"
                      />
                      <span className="frame-counter">
                        Кадр {currentFrameIndex + 1} / {recordingData.frames.length}
                      </span>
                    </div>

                    <div className="recording-metadata">
                      <span>Начало: {formatDate(recordingData.startedAt)}</span>
                      <span>Конец: {formatDate(recordingData.stoppedAt)}</span>
                      <span>Аудитор: {recordingData.auditorId}</span>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default RecordingViewer;
