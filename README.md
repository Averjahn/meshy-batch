# Meshy Batch — массовая генерация картинок

Генерация изображений через [Meshy AI](https://www.meshy.ai/) Text-to-Image API батчами по 5 задач.

## Настройка

1. Скопировать ключ в `.env`:
   ```bash
   cp .env.example .env
   # Вписать MESHY_API_KEY в .env
   ```

2. Запуск:
   ```bash
   npm run generate
   ```

Картинки сохраняются в `output/` с именами из `id` в конфиге.

## Конфиг `src/config.json`

- **batchSize** — сколько задач создавать и ждать за один проход (по умолчанию 5).
- **aiModel** — `nano-banana` или `nano-banana-pro`.
- **aspectRatio** — `1:1`, `16:9`, `3:4` и т.д.
- **outputDir** — папка для сохранения (по умолчанию `output`).
- **prompts** — массив `{ "id": "slug", "prompt": "описание..." }`.

Можно добавить свои элементы в `prompts`; скрипт обработает их батчами по `batchSize`.

## Опционально: Claude AI для промптов

Если нужно генерировать или улучшать промпты через Claude (Anthropic):

1. Зарегистрироваться на [console.anthropic.com](https://console.anthropic.com), получить API key.
2. В `.env` добавить: `ANTHROPIC_API_KEY=sk-ant-...`
3. Можно сделать отдельный скрипт (например `src/prompts-with-claude.mjs`), который перед генерацией вызывает Claude API с запросом вида «сгенерируй 5 коротких промптов для картинок на тему X» и подставляет результат в конфиг или передаёт в `generate.mjs`.

Без этого шага скрипт работает только с промптами из `config.json`.
