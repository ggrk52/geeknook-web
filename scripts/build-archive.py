#!/usr/bin/env python3
"""
GeekNook - Cross-Platform Desktop Archive Generator
Automatically packs clean production website files into geeknook-website.zip on Desktop.
Supports macOS, Linux, and Windows (including OneDrive Desktop).
"""

import os
import argparse
import subprocess
import tempfile
import zipfile
import platform
from pathlib import Path

def find_desktop():
    home = Path.home()
    candidates = []

    # Windows checks
    if platform.system() == "Windows":
        userprofile = os.environ.get("USERPROFILE")
        if userprofile:
            candidates.append(Path(userprofile) / "OneDrive" / "Desktop")
            candidates.append(Path(userprofile) / "Desktop")
    
    # macOS & Linux / Unix checks
    candidates.append(home / "Desktop")
    candidates.append(home / "OneDrive" / "Desktop")

    for path in candidates:
        if path.exists() and path.is_dir():
            return path
            
    # Fallback to home directory
    return home

ROOT = Path(__file__).resolve().parents[1]
PAGES = {
    'docs/GeekNook_B2B_Presentation.pdf', '404.html', 'index.html', 'b2b.html', 'b2b-presentation.html', 'legal.html',
    'lab.html', 'stock.html', 'journal.html', 'podstavki-pod-monitor.html',
    'kovriki-dlya-stola.html', 'kabel-menedzhment.html', 'favicon.ico',
    'robots.txt', 'sitemap.xml', 'yandex_72c8b34ebfb18c1b.html', '.htaccess', 'LICENSE'
}
HANDLERS = {'api/' + name + '.php' for name in
            ('b2b-lead', 'quick-buy', 'stock', 'stock-lib', 'cdek-calc')}
ASSETS = {'css': {'.css'}, 'js': {'.js', '.json'}, 'images': {'.webp', '.png', '.jpg',
          '.jpeg', '.svg', '.webm', '.avif', '.gif', '.mp4'}, 'journal': {'.html'}}


def manifest():
    tracked = set(subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode().split('\0'))
    files = PAGES | HANDLERS
    if files - tracked:
        raise RuntimeError(f'Missing release files: {files - tracked}')
    for filename in tracked:
        path = Path(filename)
        if not path.parts or filename.startswith('js/src/'):
            continue
        if path.suffix.lower() in ASSETS.get(path.parts[0], ()) or (
                filename.startswith('tilda-bundle/') and filename.endswith('-loader.html')):
            files.add(filename)
    for name in sorted(files):
        path = ROOT / name
        if not path.is_file() or path.resolve() != path:
            raise RuntimeError(f'Invalid release path: {name}')
        yield name


def make_archive(output):
    files = list(manifest())
    with tempfile.NamedTemporaryFile(dir=output.parent, delete=False) as tmp:
        staged = Path(tmp.name)
    try:
        with zipfile.ZipFile(staged, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
            for name in files:
                archive.write(ROOT / name, name)
        with zipfile.ZipFile(staged) as archive:
            if archive.testzip() or set(archive.namelist()) != set(files):
                raise RuntimeError('Archive verification failed')
        staged.replace(output)
    finally:
        staged.unlink(missing_ok=True)
    print(f'Packed {len(files)} files into {output}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path)
    target = parser.parse_args().output
    if target and target.suffix != '.zip':
        parser.error('Output must be a ZIP file')
    try:
        make_archive(target or find_desktop() / 'geeknook-website.zip')
    except PermissionError:
        if target:
            raise
        make_archive(ROOT / 'geeknook-website.zip')
