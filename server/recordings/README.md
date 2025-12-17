# Recordings Directory

Эта папка содержит записи экранов пользователей, созданные аудиторами через Dashboard.

## Формат файлов

Каждая запись сохраняется в формате JSON:
```
recording_<session_id>_<timestamp>.json
```

Например:
```
recording_demo_DESKTOP-ABC123_1700123456_1700123500.json
```

## Структура JSON файла

```json
{
  "sessionId": "demo_DESKTOP-ABC123_1700123456",
  "auditorId": "auditor_1700123456",
  "startedAt": "2025-11-16T12:00:00.000Z",
  "stoppedAt": "2025-11-16T12:05:00.000Z",
  "frameCount": 600,
  "frames": [
    {
      "timestamp": "2025-11-16T12:00:00.100Z",
      "data": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
    }
  ]
}
```

## Размер файлов

- Каждый кадр: ~50-100 KB (JPEG, качество 70%)
- Частота: 2 кадра/секунду
- 1 минута записи: ~6-12 MB
- 5 минут записи: ~30-60 MB

## Просмотр записей

Записи можно просматривать:
1. **Через API**: `GET /api/recordings/:sessionId`
2. **Вручную**: Открыть JSON файл и декодировать base64 изображения
3. **Скриптом**: Использовать Python/Node.js для конвертации в видео

## Пример извлечения кадров (Python)

```python
import json
import base64
from PIL import Image
import io

with open('recording_xxx.json', 'r') as f:
    recording = json.load(f)

for i, frame in enumerate(recording['frames']):
    # Удалить префикс "data:image/jpeg;base64,"
    img_data = frame['data'].split(',')[1]
    img_bytes = base64.b64decode(img_data)
    img = Image.open(io.BytesIO(img_bytes))
    img.save(f'frame_{i:04d}.jpg')
```

## Автоматическая очистка

Рекомендуется настроить автоматическую очистку старых записей для экономии места:

```bash
# Удалить записи старше 30 дней (Linux/Mac)
find ./recordings -name "*.json" -mtime +30 -delete

# Windows PowerShell
Get-ChildItem -Path ./recordings -Filter *.json | Where-Object {$_.LastWriteTime -lt (Get-Date).AddDays(-30)} | Remove-Item
```

## Безопасность

⚠️ **ВАЖНО**: Записи содержат конфиденциальную информацию!

- Ограничьте доступ к этой папке
- Используйте шифрование диска
- Регулярно удаляйте неиспользуемые записи
- Логируйте все обращения к записям

## Резервное копирование

Для production рекомендуется:
- Автоматическое копирование на S3/Azure Blob Storage
- Шифрование при хранении
- Версионирование файлов
- Аудит доступа
