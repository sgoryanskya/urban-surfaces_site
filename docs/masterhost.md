# Публикация на Мастерхосте

Публичный сайт собирается для `https://gorpokrytia.ru/`. На V2-Start Apache отдаёт HTML, изображения и стили. Заявки и микроадминка используют отдельное развёртывание с Node.js 24. [Развёртывание на VPS](deploy.md)

## Обновление сайта

Изменения сохраняются в ветку `codex/astro-release`. GitHub Actions проверяет типы, пересобирает все страницы Astro и публикует готовые файлы в `codex/production-build`. Мастерхост каждые две минуты проверяет эту ветку и при новой сборке заменяет каталог сайта целиком. Действующая версия видна по SHA исходников в `/release.txt`. [Сборки GitHub Actions](https://github.com/sgoryanskya/urban-surfaces_site/actions/workflows/production.yml)

Перед заменой скрипт подтверждает, что HTTPS-домен обслуживает выбранный каталог `www`. Он сохраняет прежний каталог вне веб-корня, проверяет SHA и canonical по HTTPS после публикации и восстанавливает предыдущую версию при ошибке. Резервные копии и журнал находятся в `~/.gorpokrytia-deploy/`.

## Первое включение

В кабинете Мастерхоста привяжите `gorpokrytia.ru` к площадке и включите HTTPS для него. Если оба домена используют один каталог сайта, `.htaccess` переводит прежние адреса на канонические URL `gorpokrytia.ru`. Старые пути перенаправляются по реестру адресов Astro. [Синонимы на Мастерхосте](https://masterhost.ru/support/faq/common/test-synonym/)

Разместите `deploy/masterhost-pull.sh` в `~/.gorpokrytia-deploy/pull.sh` с правами `0700`. Первый запуск команды `prepare` проверяет получение и распаковку сборки. После привязки домена и выпуска сертификата запустите `deploy` с фактическим каталогом `www`.

```sh
"$HOME/.gorpokrytia-deploy/pull.sh" prepare
"$HOME/.gorpokrytia-deploy/pull.sh" deploy "$HOME/gorodskie-pokrytiya.ru/www"
```

После успешной проверки добавьте команду `deploy` в cron. Сохраните записи, которые уже есть в расписании.

```cron
*/2 * * * * "$HOME/.gorpokrytia-deploy/pull.sh" deploy "$HOME/gorodskie-pokrytiya.ru/www" >> "$HOME/.gorpokrytia-deploy/deploy.log" 2>&1
```

Для ручного отката остановите задачу cron и перенесите нужную копию из `backup.*/www` на место каталога сайта. Исправление в исходной ветке запустит следующую сборку.
