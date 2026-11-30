# Развёртывание «Городских покрытий»

Релиз рассчитан на Linux с systemd, Nginx и Node.js 24 LTS версии 24.18.0 или новее в ветке 24. Подойдёт, например, VPS с Debian 12 или Ubuntu 24.04 и официальным Node.js в `/usr/local/bin`. На проверенном виртуальном хостинге Masterhost V2-Start установлены Node.js 14.18.1 и glibc 2.24. Для официальной сборки Node.js 24 на Linux x64 нужна glibc 2.28 или новее. [Требования Node.js](https://github.com/nodejs/node/blob/v24.18.0/BUILDING.md)

## Сборка и перенос

В каталоге исходников выполните `npm ci` и `npm run release`. Для первой сборки приём заявок выключен. После согласованного включения используйте `LEADS_ENABLED=1 npm run release` и укажите то же значение в серверных настройках. Публичные метатеги подтверждения Яндекса и Google при необходимости задаются через `YANDEX_VERIFICATION` и `GOOGLE_SITE_VERIFICATION` при сборке.

Из `output/releases/` перенесите на VPS архив `.tar.gz` и его `.sha256`. Архив содержит `dist/client/`, `dist/server/`, файлы для установки зависимостей, задачи SQLite и SMTP, конфигурации и инструкции. `release.json` фиксирует версию сборщика и значение `LEADS_ENABLED`.

В каталоге с загруженными файлами укажите имя архива из релиза и выполните команды. При повторном выпуске используйте новый каталог версии.

```sh
archive=gorodskie-pokrytiya-YYYY-MM-DDTHH-MM-SS-MMMZ.tar.gz
release="/srv/gorodskie-pokrytiya/releases/${archive%.tar.gz}"
sha256sum -c "$archive.sha256" &&
  stage=$(mktemp -d) &&
  tar -xzf "$archive" -C "$stage" &&
  (cd "$stage" && npm ci --omit=dev) &&
  sudo install -d -m 0755 /srv/gorodskie-pokrytiya/releases &&
  sudo chown -R root:root "$stage" &&
  sudo chmod 0755 "$stage" &&
  sudo test ! -e "$release" &&
  sudo mv -T "$stage" "$release"
```

## Первоначальная настройка VPS

Создайте системного пользователя `gp-site` с одноимённой группой. Установите файл настроек один раз и заполняйте его на сервере. Значения с пробелами или `#` заключайте в кавычки по синтаксису Node.js `--env-file`.

```sh
sudo useradd --system --user-group --home-dir /var/lib/gorodskie-pokrytiya --shell /usr/sbin/nologin gp-site
sudo install -d -m 0750 -g gp-site /etc/gorodskie-pokrytiya
sudo test -f /etc/gorodskie-pokrytiya/env ||
  sudo install -m 0640 -g gp-site "$release/.env.example" /etc/gorodskie-pokrytiya/env
sudoedit /etc/gorodskie-pokrytiya/env
```

| Настройки | Значение |
| --- | --- |
| `ADMIN_USER`, `ADMIN_PASSWORD` | Отдельные учётные данные для команды |
| `LEADS_ENABLED` | Значение из `release.json` |
| `LEAD_CONSENT_VERSION` | Версия согласия, действующая на момент включения формы |
| `LEADS_DB_PATH` | `/var/lib/gorodskie-pokrytiya/leads.sqlite` |
| `INDEXNOW_STATE_DIR` | `/var/lib/gorodskie-pokrytiya/indexnow` |
| `LEADS_BACKUP_DIR` | Каталог на отдельном хранилище с доступом на запись для `gp-site` |
| `SMTP_*` | SMTP-сервер и адреса отправителя и получателя. Когда SMTP ещё не настроен, заявки остаются в SQLite |

systemd создаёт рабочий каталог данных при запуске. При переносе существующих заявок восстановите согласованную копию SQLite в `LEADS_DB_PATH` до запуска первой версии. Владелец файла базы должен быть `gp-site`, а права доступа — `0600`.

Подготовьте сертификат `gorodskie-pokrytiya.ru` и цепочку в путях `ssl_certificate` и `ssl_certificate_key` из `deploy/nginx-site.conf`. Сертификат можно выпустить с проверкой DNS до переключения домена. Для продления через HTTP конфигурация обслуживает `/.well-known/acme-challenge/` из `/var/www/acme`. Убедитесь, что действующий vhost того же домена снят с конфигурации этого Nginx к моменту подключения нового.

```sh
sudo install -d -m 0755 /etc/nginx/snippets /var/www/acme
sudo install -m 0644 "$release/deploy/nginx-seo.conf" /etc/nginx/snippets/gorodskie-pokrytiya-seo.conf
sudo install -m 0644 "$release/deploy/nginx-site.conf" /etc/nginx/conf.d/gorodskie-pokrytiya.conf
sudo install -m 0644 "$release/deploy/gorodskie-pokrytiya.service" /etc/systemd/system/gorodskie-pokrytiya.service
sudo systemctl daemon-reload
```

## Запуск и переключение домена

На первом запуске и при каждом обновлении переключите символьную ссылку. Сохраните путь предыдущего релиза из `readlink /srv/gorodskie-pokrytiya/current` для отката. При обновлении конфигураций сначала обновите установленные файлы и проверьте `nginx -t`.

```sh
sudo nginx -t &&
  sudo ln -sfn "$release" /srv/gorodskie-pokrytiya/current.next &&
  sudo mv -Tf /srv/gorodskie-pokrytiya/current.next /srv/gorodskie-pokrytiya/current &&
  sudo systemctl enable gorodskie-pokrytiya &&
  sudo systemctl restart gorodskie-pokrytiya &&
  sudo systemctl reload nginx
```

До изменения DNS укажите адрес VPS через `curl --resolve gorodskie-pokrytiya.ru:443:IP_СЕРВЕРА` и проверьте главную, `robots.txt`, `sitemap-index.xml`, старый `/feedback.html` с перенаправлением и 404 для неизвестного URL. Проверьте также вход и выход из `/admin/login/`. При `LEADS_ENABLED=0` отправка формы возвращает HTTP 503. Для выпуска с включёнными заявками используйте тестовую заявку, проверьте её появление в микроадминке и доставку на настроенный адрес.

После проверки включите расписание задач. Для подтверждения резервного копирования выполните `backup.ts` с тем же файлом настроек и откройте копию в отдельном тестовом экземпляре приложения.

```sh
sudo -u gp-site /usr/local/bin/node --env-file=/etc/gorodskie-pokrytiya/env "$release/src/tasks/backup.ts"
sudo install -m 0644 "$release/deploy/gorodskie-pokrytiya.cron" /etc/cron.d/gorodskie-pokrytiya
```

Переключите веб-записи DNS на проверенный VPS и повторите проверки на публичном домене. Проверьте публичный файл ключа IndexNow и отправьте список изменившихся URL. Для первой миграции со старого сайта используйте `--first-release`. В дальнейших выпусках снимок берётся из `INDEXNOW_STATE_DIR`.

```sh
cd /srv/gorodskie-pokrytiya/current
sudo -u gp-site /usr/local/bin/node --env-file=/etc/gorodskie-pokrytiya/env scripts/indexnow.mjs --publish --first-release
```

После публикации в кабинетах Яндекса и Google укажите `https://gorodskie-pokrytiya.ru/sitemap-index.xml`. При ошибке выпуска верните ссылку `current` на предыдущий каталог и перезапустите службу. При первом переносе восстановление прежней веб-записи DNS возвращает посетителей на старый хостинг. Данные заявок остаются в `/var/lib/gorodskie-pokrytiya/`.
