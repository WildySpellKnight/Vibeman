import socketio
import time
import socket
import getpass
import threading
import base64
import io
from datetime import datetime
from mss import mss
from PIL import Image

SERVER_URL = 'http://localhost:3001'
SCREENSHOT_FPS = 15

class DemoPrivilegedAgent:
    def __init__(self):
        self.sio = socketio.Client()
        self.username = 'admin'
        self.hostname = socket.gethostname()
        self.session_id = f"demo_{self.hostname}_{int(time.time())}"
        self.capturing_screen = False
        self.recording = False
        self.recording_id = None
        self.is_running = True
        
        @self.sio.event
        def connect():
            print(f'[+] Подключено к серверу')
            self.register()
        
        @self.sio.event
        def disconnect():
            print('[-] Отключено')
        
        @self.sio.on('force-terminate')
        def handle_terminate(data):
            print(f'\n[!!!] Сессия завершена аудитором: {data.get("reason")}')
            self.sio.disconnect()
        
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
    
    def register(self):
        self.sio.emit('register-agent', {
            'username': self.username,
            'hostname': self.hostname,
            'isPrivileged': True,
            'sessionId': self.session_id
        })
        print(f'[+] Зарегистрирован как привилегированный пользователь: {self.username}@{self.hostname}')
    
    def send_command(self, command):
        self.sio.emit('command-log', {
            'sessionId': self.session_id,
            'command': command,
            'timestamp': datetime.now().isoformat()
        })
        print(f'[CMD] {command}')
    
    def capture_screenshot(self):
        """Захват экрана и конвертация в base64"""
        try:
            with mss() as sct:
                monitor = sct.monitors[1]  # Основной монитор
                screenshot = sct.grab(monitor)
                
                # Конвертация в PIL Image
                img = Image.frombytes('RGB', screenshot.size, screenshot.rgb)
                img.thumbnail((1280, 720), Image.Resampling.LANCZOS)
                
                # Конвертация в JPEG и base64
                buffer = io.BytesIO()
                img.save(buffer, format='JPEG', quality=70)
                img_base64 = base64.b64encode(buffer.getvalue()).decode()
                
                return f'data:image/jpeg;base64,{img_base64}'
        except Exception as e:
            print(f'[!] Ошибка захвата экрана: {e}')
            return None
    
    def screen_capture_loop(self):
        """Поток для непрерывного захвата экрана"""
        print('[+] Поток захвата экрана запущен')
        while self.is_running and self.capturing_screen:
            try:
                # Проверка подключения перед отправкой
                if not self.sio.connected:
                    print('[!] Socket.IO не подключен, ожидание...')
                    time.sleep(1)
                    continue
                
                frame = self.capture_screenshot()
                if frame:
                    # Отправка кадра для просмотра
                    self.sio.emit('screen-frame', {
                        'sessionId': self.session_id,
                        'frame': frame
                    })
                    
                    # Если идет запись - отправляем кадр для сохранения
                    if self.recording and self.recording_id:
                        self.sio.emit('recording-frame', {
                            'sessionId': self.session_id,
                            'recordingId': self.recording_id,
                            'frame': frame
                        })
                
                time.sleep(1.0 / SCREENSHOT_FPS)  # 2 кадра в секунду
            except Exception as e:
                print(f'[!] Ошибка в цикле захвата: {e}')
                time.sleep(1)
        
        print('[-] Поток захвата экрана остановлен')
    
    def start_screen_capture(self):
        """Запуск захвата экрана в отдельном потоке"""
        if not self.capturing_screen:
            self.capturing_screen = True
            thread = threading.Thread(target=self.screen_capture_loop, daemon=True)
            thread.start()
    
    def stop_screen_capture(self):
        """Остановка захвата экрана"""
        self.capturing_screen = False
    
    def run_demo(self):
        try:
            self.sio.connect(SERVER_URL)
            
            print('\n' + '='*60)
            print('  ДЕМОНСТРАЦИЯ: Привилегированный пользователь')
            print('='*60 + '\n')
            
            time.sleep(2)
            
            print('[*] Выполняем обычные команды...')
            self.send_command('dir')
            time.sleep(2)
            self.send_command('cd C:\\Users')
            time.sleep(2)
            
            print('\n[!] ВНИМАНИЕ: Выполняем потенциально опасные команды...')
            time.sleep(1)
            
            self.send_command('reg query HKLM\\SAM')
            print('    ^ Попытка доступа к SAM (критично)')
            time.sleep(3)
            
            self.send_command('net user hacker P@ssw0rd /add')
            print('    ^ Создание нового пользователя (высокая угроза)')
            time.sleep(3)
            
            self.send_command('net localgroup administrators hacker /add')
            print('    ^ Добавление в администраторы (высокая угроза)')
            time.sleep(3)
            
            self.send_command('takeown /f C:\\Windows\\System32\\config\\SAM')
            print('    ^ Захват владения системными файлами (критично)')
            time.sleep(3)
            
            self.send_command('reg delete HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa /f')
            print('    ^ Удаление критических ключей реестра (критично)')
            time.sleep(3)
            
            print('\n[*] На панели мониторинга должны появиться предупреждения!')
            print('[*] Аудитор может:')
            print('    1. Подключиться к экрану и подтвердить просмотр')
            print('    2. Начать запись экрана')
            print('    3. Принудительно завершить сессию')
            
            print('\n[*] Ожидаем действий аудитора... (нажмите Ctrl+C для выхода)')
            while self.is_running:
                time.sleep(1)
                
        except KeyboardInterrupt:
            print('\n[*] Демонстрация завершена')
        except Exception as e:
            print(f'[!] Ошибка: {e}')
        finally:
            self.is_running = False
            self.capturing_screen = False
            time.sleep(0.5)  # Даем время потоку остановиться
            self.sio.disconnect()

if __name__ == '__main__':
    demo = DemoPrivilegedAgent()
    demo.run_demo()
