#!/bin/sh
# Нейрон (OpenClaw) — быстрая установка
# curl -fsSL https://neiron.net/install.sh | sh

set -e

PANEL_URL="https://neiron.net/panel/"

echo ""
echo "  ╔══════════════════════════════════════╗"
echo "  ║     Нейрон — AI-ассистенты           ║"
echo "  ║     для бизнеса                      ║"
echo "  ╚══════════════════════════════════════╝"
echo ""

# Check if we can open a browser
open_browser() {
  URL="$1"
  if command -v xdg-open > /dev/null 2>&1; then
    xdg-open "$URL" 2>/dev/null &
  elif command -v open > /dev/null 2>&1; then
    open "$URL" 2>/dev/null &
  else
    return 1
  fi
  return 0
}

echo "  Панель управления Нейрон доступна по адресу:"
echo ""
echo "    $PANEL_URL"
echo ""

# Desktop app not yet available, open web panel
echo "  Десктопное приложение пока в разработке."
echo "  Открываем веб-панель в браузере..."
echo ""

if open_browser "$PANEL_URL"; then
  echo "  ✓ Панель открыта в браузере"
else
  echo "  Откройте ссылку вручную: $PANEL_URL"
fi

echo ""
echo "  Для работы вам понадобится API-ключ."
echo "  Создайте его в личном кабинете: https://neiron.net/dashboard"
echo ""
