# Публикация на Мастерхосте

С 17 декабря 2026 года публикация на обоих доменах приостановлена. Площадка отвечает `404` с заголовком `X-Robots-Tag: noindex`. Задание cron отключено. Копия сайта и прежнее расписание хранятся в `~/.gorpokrytia-deploy/suspended.*/`. Для просмотра используйте [тестовую версию на GitHub Pages](https://sgoryanskya.github.io/urban-surfaces_site/test/).

Чтобы возобновить публикацию, верните сохранённый каталог `www` на место заглушки. Затем проверьте сайт по HTTPS, запустите выкладку и восстановите задание cron по инструкции ниже.

Публичный сайт собирается для `https://gorpokrytia.ru/`. На V2-Start Apache отдаёт HTML, изображения и стили. Для приёма заявок и микроадминки требуется отдельное развёртывание с Node.js 24. [Развёртывание на VPS](deploy.md)

## Обновление сайта после возобновления публикации

Изменения сохраняются в ветку `codex/astro-release`. GitHub Actions проверяет типы, пересобирает все страницы Astro и публикует готовые файлы в `codex/production-build`. Мастерхост раз в час проверяет эту ветку и при новой сборке заменяет каталог сайта целиком. Действующая версия видна по SHA исходников в `/release.txt`. [Сборки GitHub Actions](https://github.com/sgoryanskya/urban-surfaces_site/actions/workflows/production.yml)

Для срочной выкладки дождитесь успешной сборки в GitHub и запустите команду через настроенное SSH-подключение `gp-masterhost`.

```sh
ssh gp-masterhost '"$HOME/.gorpokrytia-deploy/pull.sh" deploy "$HOME/gorodskie-pokrytiya.ru/www"'
```

Перед заменой скрипт подтверждает, что HTTPS-домен обслуживает выбранный каталог `www`. Он сохраняет прежний каталог вне веб-корня, проверяет SHA и canonical по HTTPS после публикации и восстанавливает предыдущую версию при ошибке. Резервные копии и журнал находятся в `~/.gorpokrytia-deploy/`.

## Первое включение

В кабинете Мастерхоста привяжите `gorpokrytia.ru` к площадке и включите HTTPS для него. Если оба домена используют один каталог сайта, `.htaccess` переводит прежние адреса на канонические URL `gorpokrytia.ru`. Старые пути перенаправляются по реестру адресов Astro. [Синонимы на Мастерхосте](https://masterhost.ru/support/faq/common/test-synonym/)

Для `gorpokrytia.ru` в DNS добавлены A-записи с IPv4-адресами из раздела «IP-адреса виртуальной площадки». После изменения адресов площадки сверьте эти записи с кабинетом Мастерхоста. [Редактор DNS Мастерхоста](https://masterhost.ru/support/doc/dns-editor/)

Сертификат SNI для общего каталога должен покрывать `gorpokrytia.ru`, `gorodskie-pokrytiya.ru` и `*.gorodskie-pokrytiya.ru`. Для перевыпуска подтвердите эти имена через DNS и загрузите полную цепочку сертификата и ключ в разделе «Поддержка SSL» сайта в кабинете. Срок действия сертификата проверяется по обоим адресам после установки. [Установка сертификата на Мастерхосте](https://masterhost.ru/support/faq/ssl/install/)

Разместите `deploy/masterhost-pull.sh` в `~/.gorpokrytia-deploy/pull.sh` с правами `0700`. Первый запуск команды `prepare` проверяет получение и распаковку сборки. После привязки домена и выпуска сертификата запустите `deploy` с фактическим каталогом `www`.

```sh
"$HOME/.gorpokrytia-deploy/pull.sh" prepare
"$HOME/.gorpokrytia-deploy/pull.sh" deploy "$HOME/gorodskie-pokrytiya.ru/www"
```

После успешной проверки добавьте команду `deploy` в cron и сохраните записи, которые уже есть в расписании. На этой площадке выкладка запускается на 12-й минуте каждого часа. [Ограничения виртуального хостинга](https://masterhost.ru/support/faq/become/select-howto/)

```cron
12 * * * * "$HOME/.gorpokrytia-deploy/pull.sh" deploy "$HOME/gorodskie-pokrytiya.ru/www" >> "$HOME/.gorpokrytia-deploy/deploy.log" 2>&1
```

Для ручного отката остановите задачу cron и перенесите нужную копию из `backup.*/www` на место каталога сайта. Исправление в исходной ветке запустит следующую сборку.
