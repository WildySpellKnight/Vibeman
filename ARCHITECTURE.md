# Архитектура системы

## Обзор

Vibeman Monitoring System состоит из трех основных компонентов:

```
┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐
│                 │         │                 │         │                 │
│     Agent       │◄───────►│     Server      │◄───────►│    Dashboard    │
│   (Python)      │  WS     │  (Node.js)      │  WS     │     (React)     │
│                 │         │                 │         │                 │
└─────────────────┘         └─────────────────┘         └─────────────────┘
      Client                     Backend                    Frontend
```

## Компоненты

### 1. Agent (Python Client)

**Назначение:** Устанавливается на клиентские машины для мониторинга и сбора данных.

**Технологии:**
- Python 3.8+
- python-socketio (WebSocket клиент)
- mss (захват экрана)
- Pillow (обработка изображений)
- pynput (мониторинг клавиатуры)
- psutil (мониторинг процессов)

**Функции:**
1. **Регистрация сессии**
   - Отправка информации о пользователе (username, hostname)
   - Определение привилегированных прав
   - Получение уникального session_id

2. **Сбор логов команд**
   - Мониторинг клавиатуры через pynput
   - Буферизация ввода до нажатия Enter
   - Отправка команд на сервер

3. **Захват экрана**
   - Захват primary monitor через mss
   - Ресайз до 1280x720
   - Конвертация в JPEG с качеством 70%
   - Кодирование в Base64
   - Отправка 2 кадра/сек

4. **Watchdog**
   - Мониторинг работоспособности процесса
   - Обнаружение попыток остановки
   - Отправка алертов на сервер

**Потоки выполнения:**
```
Main Thread
├── Keyboard Listener (daemon)
├── Watchdog Thread (daemon)
└── Screen Capture Thread (daemon, on-demand)
```

### 2. Server (Node.js Backend)

**Назначение:** Центральный сервер для обработки данных, хранения и коммуникации.

**Технологии:**
- Node.js + Express
- Socket.IO (WebSocket сервер)
- SQLite (better-sqlite3)
- Winston (логирование)

**Модули:**

#### 2.1. index.js (Main Server)
- HTTP сервер на Express
- WebSocket сервер на Socket.IO
- REST API endpoints
- Маршрутизация событий

#### 2.2. database.js
**Схема базы данных:**

```sql
sessions
├── session_id (PK)
├── username
├── hostname
├── is_privileged
├── status
├── connected_at
├── last_activity
└── alert_level

command_logs
├── id (PK)
├── session_id (FK)
├── command
├── timestamp
├── threat_level
└── threat_description

audit_logs
├── id (PK)
├── session_id (FK)
├── auditor_id
├── action
├── reason
├── details
└── timestamp

recordings
├── id (PK)
├── session_id (FK)
├── auditor_id
├── started_at
├── stopped_at
├── frame_count
└── file_path
```

#### 2.3. threatDetector.js
Анализирует команды по регулярным выражениям:

**Critical Patterns:**
- Уничтожение данных (`rm -rf /`, `format C:`)
- Удаление системных ключей реестра
- Принудительное выключение системы

**High Patterns:**
- Команды с sudo
- Создание/изменение пользователей
- Изменение реестра
- Выполнение PowerShell с повышенными правами

**Medium Patterns:**
- SSH/SCP соединения
- Netcat/Telnet
- Принудительное завершение процессов

**Sensitive Files:**
- `/etc/passwd`, `/etc/shadow`
- `SAM`, `SYSTEM`, `SECURITY`
- SSH ключи

#### 2.4. sessionManager.js
- Управление жизненным циклом сессий
- Создание/удаление сессий
- Отслеживание алертов
- Управление записями экрана

### 3. Dashboard (React Frontend)

**Назначение:** Web-интерфейс для аудиторов.

**Технологии:**
- React 18
- Vite (сборщик)
- Socket.IO Client
- React-Toastify (уведомления)

**Компоненты:**

#### 3.1. App.jsx
Главный компонент, управляет:
- WebSocket соединением
- Состоянием сессий
- Обработкой событий (threats, tampering)
- Уведомлениями

#### 3.2. SessionList.jsx
Отображает:
- Список активных сессий
- Подсветку по уровню угрозы (критичный, высокий, средний)
- Кнопки управления (просмотр, запись, завершение)
- Последние алерты по каждой сессии

#### 3.3. ScreenViewer.jsx
Функции:
- Отображение экрана пользователя на Canvas
- Обязательное подтверждение просмотра
- Отслеживание статистики (FPS, последнее обновление)

#### 3.4. LogViewer.jsx
Функции:
- Табличное отображение команд
- Фильтрация по уровню угрозы
- Цветовая кодировка (красный, оранжевый, желтый)

## Потоки данных

### 1. Регистрация агента
```
Agent                 Server                Dashboard
  │                     │                      │
  ├─register-agent─────►│                      │
  │                     ├──create session      │
  │                     ├──save to DB          │
  │                     ├─session-update──────►│
  │                     │                      │
```

### 2. Логирование команды
```
Agent                 Server                Dashboard
  │                     │                      │
  ├─command-log────────►│                      │
  │                     ├──analyze threat      │
  │                     ├──save to DB          │
  │                     ├─new-log─────────────►│
  │                     │                      │
  │  (if threat)        ├─threat-detected─────►│
  │                     │                      ├──show alert
  │                     │                      │
```

### 3. Просмотр экрана
```
Dashboard             Server                Agent
  │                     │                      │
  ├─start-screen-view──►│                      │
  │                     ├─start-screen-capture►│
  │                     │                      ├──capture loop
  │                     │                      │
  │                     │◄──screen-frame───────┤
  │◄──screen-frame──────┤                      │
  │                     │                      │
```

### 4. Завершение сессии
```
Dashboard             Server                Agent
  │                     │                      │
  ├─terminate──────────►│                      │
  │                     ├──save audit log      │
  │                     ├─force-terminate─────►│
  │                     │                      ├──shutdown
  │                     ├──delete session      │
  │◄──session-update────┤                      │
  │                     │                      │
```

## Безопасность

### Защита агента
1. **Watchdog процесс**
   - Проверка каждые 5 секунд
   - Обнаружение остановки процесса
   - Отправка алерта при вмешательстве

2. **Обработка Ctrl+C**
   - Перехват SIGINT
   - Отправка tamper alert
   - Уведомление аудитора

### Защита данных
1. **База данных**
   - SQLite с WAL режимом
   - Индексы для быстрого поиска
   - Все действия логируются

2. **Аудит**
   - Каждое действие аудитора фиксируется
   - Обязательное подтверждение просмотра
   - Причина при завершении сессии

## Масштабируемость

### Текущие ограничения
- Один сервер
- SQLite база данных
- WebSocket соединения

### Для production
1. **Балансировка нагрузки**
   - Nginx reverse proxy
   - Sticky sessions для WebSocket
   - Horizontal scaling серверов

2. **База данных**
   - Миграция на PostgreSQL/MySQL
   - Репликация
   - Шардинг по session_id

3. **Хранилище**
   - S3 для записей экрана
   - CDN для статики dashboard
   - Redis для кэширования

4. **Мониторинг**
   - Prometheus метрики
   - Grafana дашборды
   - ELK стек для логов

## Развертывание

### Development
```
localhost:3001 - Backend
localhost:3000 - Dashboard
```

### Production (рекомендуется)
```
┌────────────────────────┐
│      Nginx Proxy       │
│   (SSL termination)    │
└───────────┬────────────┘
            │
    ┌───────┴────────┐
    │                │
┌───▼───┐      ┌────▼────┐
│Server1│      │ Server2 │
│ :3001 │      │  :3002  │
└───┬───┘      └────┬────┘
    │               │
    └───────┬───────┘
            │
    ┌───────▼────────┐
    │   PostgreSQL   │
    │   + Redis      │
    └────────────────┘
```

## Производительность

### Agent
- CPU: ~1-2% (idle), ~5-10% (screen capture)
- RAM: ~50-100 MB
- Network: ~500 KB/s (screen streaming at 2 FPS)

### Server
- CPU: ~2-5% на 10 активных сессий
- RAM: ~100-200 MB базово + ~10 MB на сессию
- Disk: ~1 MB/час логов на пользователя

### Dashboard
- Загрузка: ~2 MB (JS + CSS)
- WebSocket трафик: минимальный при отсутствии просмотра экрана
- RAM браузера: ~100-150 MB

## Тестирование

### Unit тесты
```bash
# Server
cd server && npm test

# Agent
cd agent && python -m pytest
```

### Интеграционные тесты
```bash
# Запуск симулятора
cd agent && python agent_simulator.py
```

### Нагрузочное тестирование
```bash
# 100 одновременных агентов
cd agent && python load_test.py --agents 100
```

## Мониторинг

### Метрики
- Количество активных сессий
- Количество алертов в минуту
- Задержка WebSocket
- Размер базы данных
- CPU/RAM использование

### Логи
- Winston на сервере
- stdout на агенте
- Browser console на dashboard

### Алерты
- Критические команды → немедленно
- Попытка отключения → немедленно
- Потеря связи с агентом → через 30 сек
- Высокая нагрузка → через 5 мин
