#!/usr/bin/env python3
"""Pack a built game folder for the launcher and add it to manifest.json.

  python launcher/make_release.py --version 1.0.0 --from E:/Claude/experimental-desktop/win-unpacked ^
         --entrypoint Experimental.exe --title "First release" --note "Something new" --note "Something else"

Writes launcher/files/<version>/ and updates launcher/manifest.json. The zip is cut into 20 MB parts because
Cloudflare Pages refuses files over 25 MB; the launcher joins them again. With --url the zip is written whole to
--out instead, and the manifest points at that address (GitHub Releases, R2 or any https host).
Running it again for the same version replaces that entry.
"""
import argparse, datetime, hashlib, json, os, re, shutil, sys, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
PART = 20 * 1024 * 1024


def key(v):
    return [int(n) for n in re.findall(r'\d+', v)]


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--version', required=True)
    a.add_argument('--from', dest='src', required=True, help='folder with the built game')
    a.add_argument('--entrypoint', required=True, help='the .exe to start, relative to that folder')
    a.add_argument('--title', default='')
    a.add_argument('--note', action='append', default=[], help='one line of patch notes; repeat for more')
    a.add_argument('--url', help='address of the whole zip, if it is not hosted with the site')
    a.add_argument('--out', default='.', help='with --url: where to write the zip')
    a.add_argument('--not-latest', action='store_true', help="list it, but don't offer it as an update")
    o = a.parse_args()

    if not re.fullmatch(r'\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?', o.version):
        sys.exit('The version must look like 1.2.3')
    entry = o.entrypoint.replace('\\', '/')
    if not os.path.isfile(os.path.join(o.src, entry)):
        sys.exit('%s is not in %s' % (entry, o.src))
    if o.url and not o.url.startswith('https://'):
        sys.exit('--url must start with https://')

    name = 'experimental-%s.zip' % o.version
    folder = os.path.abspath(o.out) if o.url else os.path.join(HERE, 'files', o.version)
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, name)
    count = 0
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for base, dirs, files in os.walk(o.src):
            dirs.sort()
            for f in sorted(files):
                full = os.path.join(base, f)
                z.write(full, os.path.relpath(full, o.src).replace('\\', '/'))
                count += 1
    size, sha = os.path.getsize(path), hashlib.sha256()
    if o.url:
        with open(path, 'rb') as f:
            for b in iter(lambda: f.read(1 << 20), b''):
                sha.update(b)
        urls = [o.url]
    else:
        for old in os.listdir(folder):
            if re.fullmatch(re.escape(name) + r'\.\d{3}', old):
                os.remove(os.path.join(folder, old))
        urls, n = [], 0
        with open(path, 'rb') as f:
            for b in iter(lambda: f.read(PART), b''):
                n += 1
                sha.update(b)
                with open('%s.%03d' % (path, n), 'wb') as p:
                    p.write(b)
                urls.append('files/%s/%s.%03d' % (o.version, name, n))
        os.remove(path)

    mpath = os.path.join(HERE, 'manifest.json')
    try:
        with open(mpath, encoding='utf8') as f:
            m = json.load(f)
    except FileNotFoundError:
        m = {'schema': 1, 'latest_version': o.version, 'versions': []}
    was = next((v for v in m['versions'] if v['version'] == o.version), {})
    m['versions'] = [v for v in m['versions'] if v['version'] != o.version]
    m['versions'].append({
        'version': o.version,
        'title': o.title or was.get('title', ''),
        'date': was.get('date') or datetime.date.today().isoformat(),
        'entrypoint': entry,
        'urls': urls,
        'size': size,
        'sha256': sha.hexdigest(),
        'notes': o.note or was.get('notes', []),
    })
    m['versions'].sort(key=lambda v: key(v['version']), reverse=True)
    if not o.not_latest:
        m['latest_version'] = o.version
    tmp = mpath + '.tmp'
    with open(tmp, 'w', encoding='utf8', newline='\n') as f:
        json.dump(m, f, indent=2, ensure_ascii=False)
        f.write('\n')
    os.replace(tmp, mpath)
    print('%s: %d files, %.1f MB, %d part(s)\nsha256 %s\nlatest_version is %s' % (o.version, count, size / 1048576, len(urls), sha.hexdigest(), m['latest_version']))


if __name__ == '__main__':
    main()
