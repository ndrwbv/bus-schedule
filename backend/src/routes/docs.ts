import { Router, Request, Response, NextFunction } from 'express'
import swaggerUi from 'swagger-ui-express'

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'SeverBus API',
    version: '1.0.0',
    description: 'Бэкенд сайта severbus.ru — расписание маршрута 112С (Томск — Северный парк)',
  },
  servers: [{ url: '/api', description: 'Current server' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        description: 'Токен из ADMIN_TOKEN в .env. Генерация: `openssl rand -hex 32`',
      },
    },
    schemas: {
      ISchedule: {
        type: 'object',
        description: 'Расписание по направлениям, дням недели и остановкам',
        properties: {
          inSP: { $ref: '#/components/schemas/DirectionSchedule' },
          out:  { $ref: '#/components/schemas/DirectionSchedule' },
          inLB: { $ref: '#/components/schemas/DirectionSchedule' },
        },
        required: ['inSP', 'out', 'inLB'],
      },
      DirectionSchedule: {
        type: 'object',
        description: 'День недели (0=вс, 1=пн … 6=сб) → остановка → массив времён',
        additionalProperties: {
          type: 'object',
          additionalProperties: {
            type: 'array',
            items: { type: 'string', example: '8:15' },
          },
        },
      },
      ScheduleMeta: {
        type: 'object',
        properties: {
          updatedAt:   { type: 'string', format: 'date-time' },
          parseMethod: { type: 'string', example: 'deterministic' },
          fileHash:    { type: 'string', example: 'a1b2c3d4' },
        },
      },
      ChangelogEntry: {
        type: 'object',
        properties: {
          id:          { type: 'integer' },
          createdAt:   { type: 'string', format: 'date-time' },
          summary:     { type: 'string', example: 'изменено 3 рейса' },
          parseMethod: { type: 'string' },
          diff: {
            type: 'object',
            properties: {
              added:   { type: 'array', items: { $ref: '#/components/schemas/DiffEntry' } },
              removed: { type: 'array', items: { $ref: '#/components/schemas/DiffEntry' } },
              changed: { type: 'array', items: { $ref: '#/components/schemas/DiffEntryChanged' } },
            },
          },
        },
      },
      DiffEntry: {
        type: 'object',
        properties: {
          direction: { type: 'string', enum: ['inSP', 'out', 'inLB'] },
          day:       { type: 'string', example: '1' },
          stop:      { type: 'string', example: 'Интернационалистов' },
          times:     { type: 'array', items: { type: 'string' } },
        },
      },
      DiffEntryChanged: {
        type: 'object',
        properties: {
          direction: { type: 'string', enum: ['inSP', 'out', 'inLB'] },
          day:       { type: 'string', example: '1' },
          stop:      { type: 'string' },
          before:    { type: 'array', items: { type: 'string' } },
          after:     { type: 'array', items: { type: 'string' } },
        },
      },
      Error: {
        type: 'object',
        properties: {
          error:   { type: 'string' },
          message: { type: 'string' },
        },
      },
      FeatureFlags: {
        type: 'object',
        properties: {
          liveTracking: { type: 'boolean', default: true, description: 'Показывать live-позицию автобуса на карте' },
          scheduleNotice: { type: 'boolean', default: true, description: 'Показывать предупреждение активного расписания' },
          liveDirection: {
            type: 'boolean',
            default: false,
            description: 'Фоновое обновление кеша позиций автобусов',
          },
        },
      },
      BannerMessage: {
        type: 'object',
        properties: {
          id:         { type: 'integer', example: 1 },
          author_name: { type: 'string', example: 'Иван' },
          message:    { type: 'string', example: 'Спасибо за сервис!', description: 'Пустая строка для доната без комментария' },
          amount:     { type: 'integer', nullable: true, example: 500, description: 'Сумма доната в рублях' },
          is_approved: { type: 'boolean', example: true },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['System'],
        summary: 'Healthcheck',
        responses: {
          '200': {
            description: 'Сервер жив',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status:   { type: 'string', example: 'ok' },
                    uptime:   { type: 'integer', example: 3600 },
                    memoryMb: { type: 'integer', example: 128 },
                    db:       { type: 'string', example: 'ok' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/schedule': {
      get: {
        tags: ['Schedule'],
        summary: 'Получить активное расписание',
        description: 'Возвращает таблицы перевозчика в `schedule.circuits` и `schedule.previousCircuits`. Поддерживает условные запросы через `If-None-Match` с ETag из `meta.fileHash`.',
        parameters: [
          {
            in: 'header',
            name: 'If-None-Match',
            schema: { type: 'string' },
            description: 'ETag предыдущего ответа для получения 304',
          },
        ],
        responses: {
          '200': {
            description: 'Расписание с метаданными',
            headers: {
              ETag:          { schema: { type: 'string' } },
              'Cache-Control': { schema: { type: 'string' } },
            },
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    schedule: { $ref: '#/components/schemas/ISchedule' },
                    meta:     { $ref: '#/components/schemas/ScheduleMeta' },
                  },
                },
              },
            },
          },
          '304': { description: 'Расписание не изменилось (ETag совпал)' },
          '500': { description: 'Ошибка сервера', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/schedule/refresh': {
      post: {
        tags: ['Schedule'],
        summary: 'Запустить парсинг вручную',
        description: [
          'Запускает полный пайплайн: скрейпинг → скачивание → парсинг → валидация → сохранение.',
          '',
          '**Варианты вызова:**',
          '- Без body — скрейпит сайт перевозчика и скачивает последний файл',
          '- `{ "url": "..." }` — скачивает файл напрямую с Cloud Mail.ru (пропускает скрейпинг)',
          '- `{ "force": true }` — перепарсить даже если хеш файла не изменился',
          '- Multipart `file` — загрузить `.docx` напрямую (пропускает скачивание)',
        ].join('\n'),
        security: [{ bearerAuth: [] }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  url:   { type: 'string', example: 'https://cloud.mail.ru/public/XXXX/yyyy' },
                  force: { type: 'boolean', default: false },
                },
              },
            },
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: {
                  file:  { type: 'string', format: 'binary', description: '.docx файл с расписанием' },
                  force: { type: 'boolean', default: false, description: 'Пропустить проверку порога изменений' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Результат парсинга',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status:         { type: 'string', enum: ['updated', 'no_changes'] },
                    parseMethod:    { type: 'string' },
                    fileHash:       { type: 'string' },
                    stopsCount:     { type: 'integer' },
                    tripsCount:     { type: 'integer' },
                    changesSummary: { type: 'string' },
                    durationMs:     { type: 'integer' },
                    message:        { type: 'string', description: 'Только при status=no_changes' },
                  },
                },
              },
            },
          },
          '401': { description: 'Неверный токен', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '422': {
            description: 'Валидация не прошла',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    error:      { type: 'string' },
                    message:    { type: 'string' },
                    details:    { type: 'string' },
                    errorStage: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/schedule/refresh-json': {
      post: {
        tags: ['Schedule'],
        summary: 'Ручная загрузка расписания готовым JSON',
        description: [
          'Сохраняет переданный `ISchedule` напрямую, минуя скрейпинг и парсер.',
          'Используется, когда перевозчик публикует расписание в формате, который не парсится автоматически (например, картинками).',
          '',
          '**Поведение:**',
          '- Считает SHA-256 от канонического (с отсортированными ключами) JSON.',
          '- Если хеш совпал с активным расписанием и `force=false` — возвращает `no_changes`.',
          '- Прогоняет `validateSchedule` (формат, ascending, мин. 5 остановок, порог 50% изменений).',
          '- При успехе помечает старую запись `is_active=0`, вставляет новую с `parse_method="manual_json"`, пишет diff в `schedule_changelog`, шлёт алерт в Telegram.',
          '- `parse_method = "manual_json"` (отличается от `deterministic` у Word-парсера).',
          '',
          '**Когда нужен `force=true`:** новый формат от перевозчика обычно сильно отличается от прежнего (часть остановок ушла из публикации), и порог 50% валидации без force заблокирует обновление.',
        ].join('\n'),
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['schedule'],
                properties: {
                  schedule: { $ref: '#/components/schemas/ISchedule' },
                  force:    { type: 'boolean', default: false, description: 'Пропустить проверки хеша и порога изменений (валидация формата всё равно выполняется)' },
                  note:     { type: 'string', maxLength: 200, description: 'Короткий комментарий, попадёт в начало `changesSummary` и в Telegram-алерт', example: 'Ручное обновление 2026-05-25: перевозчик публикует картинками' },
                },
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Расписание обновлено либо актуально',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status:         { type: 'string', enum: ['updated', 'no_changes'] },
                    parseMethod:    { type: 'string', example: 'manual_json' },
                    fileHash:       { type: 'string' },
                    stopsCount:     { type: 'integer' },
                    tripsCount:     { type: 'integer' },
                    changesSummary: { type: 'string' },
                    durationMs:     { type: 'integer' },
                    message:        { type: 'string', description: 'Только при status=no_changes' },
                  },
                },
              },
            },
          },
          '400': { description: 'Тело запроса не содержит поля schedule', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '401': { description: 'Неверный токен', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '422': {
            description: 'Валидация не прошла (формат или превышен порог изменений)',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    error:   { type: 'string', example: 'validation_failed' },
                    message: { type: 'string' },
                    details: { type: 'string' },
                    hint:    { type: 'string', description: 'Подсказка, если порог изменений превышен — обычно «переотправь с force=true»' },
                  },
                },
              },
            },
          },
          '500': { description: 'Ошибка сервера', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/schedule/changelog': {
      get: {
        tags: ['Schedule'],
        summary: 'История изменений расписания',
        parameters: [
          { in: 'query', name: 'limit',  schema: { type: 'integer', default: 10, maximum: 50 } },
          { in: 'query', name: 'offset', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          '200': {
            description: 'Список изменений',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    items:  { type: 'array', items: { $ref: '#/components/schemas/ChangelogEntry' } },
                    total:  { type: 'integer' },
                    limit:  { type: 'integer' },
                    offset: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/live': {
      get: {
        tags: ['Live Tracking'],
        summary: 'Позиции автобусов в реальном времени',
        description: 'Проксирует позиции, направление и курс автобусов от перевозчика. Кеширует ответ на 9 секунд. По умолчанию отдаёт 112С. Возвращает 404, если флаг `liveTracking` выключен.',
        parameters: [{
          name: 'routes',
          in: 'query',
          schema: { type: 'string', enum: ['all'] },
          description: 'Автобусы 112С и 112Д',
        }],
        responses: {
          '200': {
            description: 'Позиции автобусов',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    buses: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          id: { type: 'string', example: '259' },
                          route: { type: 'string', example: '112С' },
                          lat: { type: 'number', example: 56.474916 },
                          lng: { type: 'number', example: 84.950243 },
                          description: { type: 'string', example: '112С (Томск - Северный парк)' },
                          direction: { type: 'string', nullable: true, enum: ['out', 'inLB', null] },
                          bearing: { type: 'number', nullable: true, example: 155 },
                        },
                      },
                    },
                    cachedAt: { type: 'integer', example: 1711800000000 },
                  },
                },
              },
            },
          },
          '404': { description: 'Feature disabled' },
          '503': { description: 'Данные временно недоступны' },
        },
      },
    },
    '/features': {
      get: {
        tags: ['System'],
        summary: 'Получить feature flags',
        responses: {
          '200': {
            description: 'Объект с флагами',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/FeatureFlags' },
              },
            },
          },
        },
      },
      put: {
        tags: ['System'],
        summary: 'Обновить feature flags',
        description: 'Принимает объект с флагами. Можно передать один или несколько. Возвращает полное состояние после обновления.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/FeatureFlags' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Полное состояние флагов после обновления',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/FeatureFlags' } } },
          },
          '400': { description: 'Неизвестный флаг или невалидное значение' },
          '401': { description: 'Неверный токен' },
        },
      },
    },
    '/banner-messages': {
      get: {
        tags: ['Banner Messages'],
        summary: 'Получить одобренные сообщения доноров',
        description: 'Публичный эндпоинт. Возвращает одобренные записи от новых к старым.',
        responses: {
          '200': {
            description: 'Список одобренных сообщений',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    messages: {
                      type: 'array',
                      items: { $ref: '#/components/schemas/BannerMessage' },
                    },
                  },
                },
              },
            },
          },
          '500': { description: 'Ошибка сервера', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
      post: {
        tags: ['Banner Messages'],
        summary: 'Добавить донат',
        description: 'Admin-only. Добавляет донат с комментарием или без него. По умолчанию `is_approved = true`.',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['author_name'],
                properties: {
                  author_name: { type: 'string', example: 'Иван' },
                  message:     { type: 'string', default: '', example: 'Спасибо за сервис!' },
                  amount:      { type: 'integer', example: 500, description: 'Сумма доната в рублях' },
                  is_approved: { type: 'boolean', default: true },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Сообщение создано',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/BannerMessage' },
              },
            },
          },
          '400': { description: 'Не указан author_name или message не является строкой' },
          '401': { description: 'Неверный токен' },
          '500': { description: 'Ошибка сервера' },
        },
      },
    },
    '/banner-messages/{id}': {
      delete: {
        tags: ['Banner Messages'],
        summary: 'Удалить сообщение донора',
        description: 'Admin-only. Удаляет сообщение по ID.',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'path', name: 'id', required: true, schema: { type: 'integer' }, description: 'ID сообщения' },
        ],
        responses: {
          '200': {
            description: 'Удалено',
            content: { 'application/json': { schema: { type: 'object', properties: { ok: { type: 'boolean' } } } } },
          },
          '401': { description: 'Неверный токен' },
          '404': { description: 'Сообщение не найдено' },
          '500': { description: 'Ошибка сервера' },
        },
      },
    },
  },
}

export const docsRouter = Router()

docsRouter.use('/docs', (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
}, swaggerUi.serve, swaggerUi.setup(spec, {
  customSiteTitle: 'SeverBus API Docs',
}))
