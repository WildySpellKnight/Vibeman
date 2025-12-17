import socketio
import time
import socket
import random
from datetime import datetime

SERVER_URL = 'http://localhost:3001'

class AgentSimulator:
    def __init__(self, username, is_privileged=False):
        self.sio = socketio.Client()
        self.username = username
        self.hostname = socket.gethostname()
        self.is_privileged = is_privileged
        self.session_id = f"sim_{username}_{int(time.time())}"
        
        @self.sio.event
        def connect():
            print(f'[+] {self.username} подключен')
            self.register()
        
        @self.sio.event
        def disconnect():
            print(f'[-] {self.username} отключен')
        
        @self.sio.on('force-terminate')
        def handle_terminate(data):
            print(f'\n[!!!] {self.username} - Сессия завершена: {data.get("reason")}')
            self.sio.disconnect()
    
    def register(self):
        self.sio.emit('register-agent', {
            'username': self.username,
            'hostname': self.hostname,
            'isPrivileged': self.is_privileged,
            'sessionId': self.session_id
        })
    
    def send_command(self, command):
        self.sio.emit('command-log', {
            'sessionId': self.session_id,
            'command': command,
            'timestamp': datetime.now().isoformat()
        })
        print(f'[{self.username}] {command}')
    
    def run_normal_user_simulation(self):
        try:
            self.sio.connect(SERVER_URL)
            print(f'\n[*] Симуляция обычного пользователя: {self.username}')
            
            normal_commands = [
                'dir',
                'cd Documents',
                'type report.txt',
                'notepad document.docx',
                'echo "Working on project"',
                'cls',
                'ipconfig',
                'ping google.com',
                'nslookup microsoft.com'
            ]
            
            for cmd in normal_commands:
                self.send_command(cmd)
                time.sleep(random.uniform(2, 5))
            
            print(f'[*] {self.username} завершил работу')
            
        except KeyboardInterrupt:
            pass
        except Exception as e:
            print(f'[!] Ошибка: {e}')
        finally:
            self.sio.disconnect()
    
    def run_malicious_simulation(self):
        try:
            self.sio.connect(SERVER_URL)
            print(f'\n[*] Симуляция злоумышленника: {self.username}')
            
            time.sleep(3)
            print('[*] Начинаем обычную работу...')
            self.send_command('dir')
            time.sleep(2)
            self.send_command('cd C:\\Users')
            time.sleep(2)
            
            print('\n[!] Начинаем подозрительную активность...')
            time.sleep(1)
            
            malicious_commands = [
                'whoami /all',
                'net user',
                'net localgroup administrators',
                'reg query HKLM\\SAM',
                'net user backdoor P@ssw0rd /add',
                'net localgroup administrators backdoor /add',
                'reg add HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run /v Malware',
                'schtasks /create /tn "Backdoor" /tr "C:\\malware.exe"',
                'netsh firewall set opmode disable'
            ]
            
            for cmd in malicious_commands:
                self.send_command(cmd)
                time.sleep(random.uniform(3, 6))
            
            print(f'[*] {self.username} ожидает реакции аудитора...')
            while True:
                time.sleep(1)
                
        except KeyboardInterrupt:
            pass
        except Exception as e:
            print(f'[!] Ошибка: {e}')
        finally:
            self.sio.disconnect()

def main():
    print('='*60)
    print('  Vibeman Agent Simulator')
    print('='*60)
    print('\nВыберите сценарий:')
    print('1. Обычный пользователь')
    print('2. Злоумышленник (привилегированный)')
    print('3. Множественные сессии')
    
    choice = input('\nВаш выбор (1-3): ').strip()
    
    if choice == '1':
        agent = AgentSimulator('john_smith', is_privileged=False)
        agent.run_normal_user_simulation()
    
    elif choice == '2':
        agent = AgentSimulator('admin', is_privileged=True)
        agent.run_malicious_simulation()
    
    elif choice == '3':
        import threading
        
        def run_user(username, is_priv, malicious):
            agent = AgentSimulator(username, is_priv)
            if malicious:
                agent.run_malicious_simulation()
            else:
                agent.run_normal_user_simulation()
        
        threads = [
            threading.Thread(target=run_user, args=('user1', False, False)),
            threading.Thread(target=run_user, args=('user2', False, False)),
            threading.Thread(target=run_user, args=('admin', True, True)),
        ]
        
        for t in threads:
            t.start()
            time.sleep(2)
        
        for t in threads:
            t.join()
    
    else:
        print('Неверный выбор')

if __name__ == '__main__':
    main()
