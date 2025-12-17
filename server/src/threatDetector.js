class ThreatDetector {
  constructor() {
    this.criticalPatterns = [
      /rm\s+-rf\s+\/(?!home|tmp|var\/tmp)/i,
      /format\s+[a-z]:/i,
      /del\s+\/[fqs]\s+[a-z]:\\/i,
      /reg\s+delete\s+HKLM/i,
      /shutdown\s+\/[sr]/i,
      /net\s+user\s+.*\s+\/add/i,
      /net\s+localgroup\s+administrators\s+.*\s+\/add/i,
      /icacls.*\/grant/i,
      /takeown\s+\/f/i
    ];
    
    this.highPatterns = [
      /sudo\s+/i,
      /rm\s+-rf/i,
      /chmod\s+777/i,
      /passwd/i,
      /useradd/i,
      /usermod/i,
      /visudo/i,
      /iptables/i,
      /netsh\s+firewall/i,
      /reg\s+add/i,
      /reg\s+delete/i,
      /powershell.*-encodedcommand/i,
      /invoke-expression/i,
      /Start-Process.*-verb\s+runas/i,
      /net\s+user/i,
      /wmic\s+/i,
      /schtasks\s+\/create/i
    ];
    
    this.mediumPatterns = [
      /ssh\s+/i,
      /scp\s+/i,
      /curl.*\|.*sh/i,
      /wget.*\|.*sh/i,
      /nc\s+-l/i,
      /netcat/i,
      /telnet/i,
      /kill\s+-9/i,
      /taskkill\s+\/f/i,
      /services\.msc/i,
      /regedit/i,
      /msconfig/i
    ];
    
    this.sensitiveFiles = [
      /\/etc\/passwd/i,
      /\/etc\/shadow/i,
      /\/etc\/sudoers/i,
      /\.ssh\/authorized_keys/i,
      /\.ssh\/id_rsa/i,
      /SAM$/i,
      /SYSTEM$/i,
      /SECURITY$/i,
      /credentials/i,
      /password/i
    ];
  }
  
  analyzeCommand(command) {
    for (const pattern of this.criticalPatterns) {
      if (pattern.test(command)) {
        return {
          level: 'critical',
          description: 'Критическая команда: возможно уничтожение данных или компрометация системы',
          matched: pattern.toString()
        };
      }
    }
    
    for (const pattern of this.highPatterns) {
      if (pattern.test(command)) {
        return {
          level: 'high',
          description: 'Опасная команда: выполнение с повышенными привилегиями или изменение системы',
          matched: pattern.toString()
        };
      }
    }
    
    for (const pattern of this.sensitiveFiles) {
      if (pattern.test(command)) {
        return {
          level: 'high',
          description: 'Доступ к чувствительным файлам или учетным данным',
          matched: pattern.toString()
        };
      }
    }
    
    for (const pattern of this.mediumPatterns) {
      if (pattern.test(command)) {
        return {
          level: 'medium',
          description: 'Подозрительная команда: требует внимания',
          matched: pattern.toString()
        };
      }
    }
    
    return {
      level: 'none',
      description: 'Команда не представляет угрозы'
    };
  }
}

module.exports = ThreatDetector;
