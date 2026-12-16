#!/bin/sh
set -eu
umask 077

repository=https://github.com/sgoryanskya/urban-surfaces_site.git
build_ref=refs/heads/codex/production-build
origin=https://gorpokrytia.ru
state="$HOME/.gorpokrytia-deploy"
mode=${1:-}

fail() {
    printf '%s\n' "$1" >&2
    exit 1
}

case "$mode:$#" in
    prepare:1) ;;
    deploy:2)
        webroot=$2
        case "$webroot" in
            "$HOME/gorodskie-pokrytiya.ru/www"|"$HOME/gorpokrytia.ru/www") ;;
            *) fail 'Укажите каталог www сайта на этой площадке.' ;;
        esac
        [ -d "$webroot" ] && [ ! -L "$webroot" ] || fail 'Каталог сайта должен существовать.'
        ;;
    *) fail 'Использование: masterhost-pull.sh prepare или masterhost-pull.sh deploy /path/to/www' ;;
esac

mkdir -p "$state"
exec 9>"$state/lock"
flock -n 9 || exit 0

repo="$state/build.git"
if [ ! -d "$repo/objects" ]; then
    git init --bare --quiet "$repo"
fi
git -c pack.threads=1 --git-dir="$repo" fetch --quiet --no-tags --depth=1 "$repository" "$build_ref"
revision=$(git --git-dir="$repo" show FETCH_HEAD:release.txt)
case "$revision" in
    ''|*[!0-9a-f]*) fail 'Некорректный идентификатор исходников.' ;;
esac
[ "${#revision}" -eq 40 ] || fail 'Некорректный идентификатор исходников.'

if [ "$mode" = deploy ] && [ -f "$webroot/release.txt" ] && [ "$(cat "$webroot/release.txt")" = "$revision" ]; then
    exit 0
fi

work=$(mktemp -d "$state/incoming.XXXXXX")
candidate="$work/www"
probe=
backup=
cleanup() {
    status=$?
    if [ -n "$probe" ] && [ -f "$probe" ]; then unlink "$probe"; fi
    if [ "$status" -ne 0 ] && [ -n "$backup" ] && [ -d "$backup/www" ]; then
        if [ -d "$webroot" ]; then mv -T "$webroot" "$work/rejected"; fi
        mv -T "$backup/www" "$webroot"
        printf 'Предыдущая версия восстановлена.\n' >&2
    fi
    rm -rf -- "$work"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' HUP TERM

mkdir -m 0755 "$candidate"
git --git-dir="$repo" archive --format=tar -o "$work/build.tar" FETCH_HEAD
(umask 022 && tar -xf "$work/build.tar" -C "$candidate")
unlink "$work/build.tar"
[ -s "$candidate/index.html" ] && [ -s "$candidate/.htaccess" ] && [ -s "$candidate/sitemap-index.xml" ] || fail 'Публичная сборка неполная.'
[ -z "$(find "$candidate" -type l -print -quit)" ] || fail 'В сборке обнаружена символическая ссылка.'

if [ "$mode" = prepare ]; then
    trap - EXIT
    printf 'Релиз %s готов в %s\n' "$revision" "$candidate"
    exit 0
fi

[ "$(stat -c %d "$work")" = "$(stat -c %d "$webroot")" ] || fail 'Каталоги выпуска и сайта находятся на разных дисках.'

fetch() { curl -fsS --connect-timeout 5 --max-time 12 --retry 2 "$1"; }
probe=$(mktemp "$webroot/gp-deploy-check.XXXXXX.txt")
printf '%s\n' "$revision" > "$probe"
chmod 0644 "$probe"
[ "$(fetch "$origin/${probe##*/}")" = "$revision" ] || fail 'HTTPS-домен указывает на другой каталог или ещё не настроен.'
unlink "$probe"
probe=

if [ -d "$webroot/.well-known" ]; then cp -a "$webroot/.well-known" "$candidate/"; fi
backup=$(mktemp -d "$state/backup.XXXXXX")
mv -T "$webroot" "$backup/www"
mv -T "$candidate" "$webroot"
[ "$(fetch "$origin/release.txt?v=$revision")" = "$revision" ] || fail 'Домен не отдаёт новый релиз.'
homepage=$(fetch "$origin/?v=$revision")
case "$homepage" in
    *"<link rel=\"canonical\" href=\"$origin/\""*) ;;
    *) fail 'Главная страница не прошла проверку.' ;;
esac
printf '%s Опубликован %s. Резервная копия %s\n' "$(date -u +%FT%TZ)" "$revision" "$backup/www"
