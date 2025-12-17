import socketio
import os
import sys
import time
import socket
import getpass
import platform
import threading
import base64
import io
import psutil
from datetime import datetime
from mss import mss
from PIL import Image
from pynput import keyboard

SERVER_URL = 'http://localhost:3001'
SCREENSHOT_FPS = 15

class MonitoringAgent:
    def __init__(self):
        self.sio = socketio.Client(reconnection=True, reconnection_attempts=0, reconnection_delay=5)
        self.username = getpass.getuser()
        self.hostname = socket.gethostname()
        self.is_privileged = self.check_privileges()
        self.session_id = f"{self.hostname}_{self.username}_{int(time.time())}"
        
        self.capturing_screen = False
        self.recording = False
        self.recording_id = None
        self.command_buffer = []
        self.is_running = True
        self.watchdog_active = True
        
        self.setup_handlers()
        
    def check_privileges(self):
        try:
            if platform.system() == 'Windows':
                import ctypes
                return ctypes.windll.shell32.IsUserAnAdmin() != 0
            else:
                return os.geteuid() == 0
        except:
            return False
    
    def setup_handlers(self):
        @self.sio.event
        def connect():
            print(f'[+] Подключено к серверу: {SERVER_URL}')
            self.register_agent()
        
        @self.sio.event
        def disconnect():
            print('[-] Отключено от сервера')
        
        @self.sio.event
        def connect_error(data):
            print(f'[!] Ошибка подключения: {data}')
        
        @self.sio.on('start-screen-capture')
        def handle_start_capture():
            print('[+] Запуск захвата экрана')
            self.start_screen_capture()
        
        @self.sio.on('stop-screen-capture')
        def handle_stop_capture():
            print('[-] Остановка захвата экрана')
            self.stop_screen_capture()
        
        @self.sio.on('start-recording')
        def handle_start_recording(data):
            self.recording = True
            self.recording_id = data.get('recordingId')
            print(f'[●] Запись начата: {self.recording_id}')
        
        @self.sio.on('stop-recording')
        def handle_stop_recording(data):
            self.recording = False
            self.recording_id = None
            print('[○] Запись остановлена')
        
        @self.sio.on('force-terminate')
        def handle_force_terminate(data):
            reason = data.get('reason', 'Не указана')
            print(f'\n[!!!] ПРИНУДИТЕЛЬНОЕ ЗАВЕРШЕНИЕ СЕССИИ')
            print(f'[!!!] Причина: {reason}')
            print(f'[!!!] Аудитор: {data.get("auditorId")}')
            self.shutdown()
    
    def register_agent(self):
        self.sio.emit('register-agent', {
            'username': self.username,
            'hostname': self.hostname,
            'isPrivileged': self.is_privileged,
            'sessionId': self.session_id,
            'platform': platform.system(),
            'timestamp': datetime.now().isoformat()
        })
        print(f'[+] Агент зарегистрирован: {self.username}@{self.hostname}')
        if self.is_privileged:
            print('[!] ВНИМАНИЕ: Сессия с привилегированными правами!')
    
    def log_command(self, command):
        timestamp = datetime.now().isoformat()
        self.sio.emit('command-log', {
            'sessionId': self.session_id,
            'command': command,
            'timestamp': timestamp
        })
        print(f'[LOG] {timestamp} - {command}')
    
    def start_keyboard_monitoring(self):
        def on_press(key):
            try:
                if hasattr(key, 'char') and key.char:
                    self.command_buffer.append(key.char)
                elif key == keyboard.Key.enter:
                    command = ''.join(self.command_buffer).strip()
                    if command:
                        self.log_command(command)
                    self.command_buffer = []
                elif key == keyboard.Key.space:
                    self.command_buffer.append(' ')
                elif key == keyboard.Key.backspace:
                    if self.command_buffer:
                        self.command_buffer.pop()
            except:
                pass
        
        listener = keyboard.Listener(on_press=on_press)
        listener.start()
        print('[+] Мониторинг клавиатуры запущен')
    
    def capture_screenshot(self):
        try:
            with mss() as sct:
                monitor = sct.monitors[1]
                screenshot = sct.grab(monitor)
                
                img = Image.frombytes('RGB', screenshot.size, screenshot.rgb)
                img.thumbnail((1280, 720), Image.Resampling.LANCZOS)
                
                buffer = io.BytesIO()
                img.save(buffer, format='JPEG', quality=70)
                img_base64 = base64.b64encode(buffer.getvalue()).decode()
                
                return f'data:image/jpeg;base64,{img_base64}'
        except Exception as e:
            print(f'[!] Ошибка захвата экрана: {e}')
            return None
    
    def screen_capture_loop(self):
        print('[+] Поток захвата экрана запущен')
        while self.is_running and self.capturing_screen:
            try:
                frame = self.capture_screenshot()
                if frame:
                    self.sio.emit('screen-frame', {
                        'sessionId': self.session_id,
                        'frame': frame
                    })
                    
                    if self.recording and self.recording_id:
                        self.sio.emit('recording-frame', {
                            'sessionId': self.session_id,
                            'recordingId': self.recording_id,
                            'frame': frame
                        })
                
                time.sleep(1.0 / SCREENSHOT_FPS)
            except Exception as e:
                print(f'[!] Ошибка в цикле захвата: {e}')
                time.sleep(1)
        
        print('[-] Поток захвата экрана остановлен')
    
    def start_screen_capture(self):
        if not self.capturing_screen:
            self.capturing_screen = True
            thread = threading.Thread(target=self.screen_capture_loop, daemon=True)
            thread.start()
    
    def stop_screen_capture(self):
        self.capturing_screen = False
    
    def watchdog_loop(self):
        print('[+] Watchdog запущен')
        process = psutil.Process(os.getpid())
        
        while self.is_running and self.watchdog_active:
            try:
                if not process.is_running():
                    self.alert_tamper('Процесс агента был остановлен')
                    break
                
                time.sleep(5)
            except Exception as e:
                self.alert_tamper(f'Обнаружена попытка вмешательства: {e}')
                break
    
    def alert_tamper(self, action):
        print(f'\n[!!!] ОБНАРУЖЕНА ПОПЫТКА ВМЕШАТЕЛЬСТВА: {action}')
        try:
            self.sio.emit('agent-tamper-alert', {
                'sessionId': self.session_id,
                'action': action,
                'timestamp': datetime.now().isoformat()
            })
        except:
            pass
    
    def start_watchdog(self):
        thread = threading.Thread(target=self.watchdog_loop, daemon=True)
        thread.start()
    
    def connect(self):
        try:
            print(f'[*] Подключение к {SERVER_URL}...')
            self.sio.connect(SERVER_URL, wait_timeout=10)
            return True
        except Exception as e:
            print(f'[!] Не удалось подключиться: {e}')
            return False
    
    def run(self):
        if not self.connect():
            return
        
        self.start_keyboard_monitoring()
        self.start_watchdog()
        
        print('[+] Агент запущен и работает')
        print('[*] Нажмите Ctrl+C для выхода (будет зафиксировано)')
        
        try:
            while self.is_running:
                time.sleep(1)
        except KeyboardInterrupt:
            print('\n[!] Получен сигнал остановки')
            self.alert_tamper('Пользователь попытался остановить агент (Ctrl+C)')
            self.shutdown()
    
    def shutdown(self):
        print('\n[*] Завершение работы агента...')
        self.is_running = False
        self.watchdog_active = False
        self.capturing_screen = False
        
        try:
            self.sio.disconnect()
        except:
            pass
        
        print('[*] Агент остановлен')
        sys.exit(0)

if __name__ == '__main__':
    print('=' * 60)
    print('     Vibeman Monitoring Agent v1.0')
    print('=' * 60)
    
    agent = MonitoringAgent()
    agent.run()
