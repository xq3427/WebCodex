#!/usr/bin/env python3
"""Publish a signed WebCodex preview inside its dedicated XJB directory."""
import argparse
import base64
import datetime
import fcntl
import hashlib
import json
import os
import re
import shutil
import tempfile
from pathlib import Path
from cryptography.hazmat.primitives import serialization

ROOT = Path('/var/www/html/zhichi-updates/webcodex')
KEY = Path.home() / '.ssh/webcodex-update-signing-ed25519'
PUBLIC = 'AAAAC3NzaC1lZDI1NTE5AAAAIJJKYBThDQFl4tzecE1mrQPk6IzOzkANOF9PAoyq7Qfy'
VERSION = re.compile(r'(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*)?')


def require(value, message):
    if not value:
        raise ValueError(message)


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def version_key(value):
    core, _, label = value.partition('-')
    return tuple(map(int, core.split('.'))) + (not bool(label), tuple((0, int(p)) if p.isdecimal() else (1, p) for p in label.split('.')))


def publish(args):
    require(VERSION.fullmatch(args.version), 'Invalid version')
    require(args.sequence > 0, 'Sequence must be positive')
    require(KEY.is_file() and not KEY.is_symlink(), 'Signing key must be an ordinary file')
    signer = serialization.load_ssh_private_key(KEY.read_bytes(), password=None)
    encoded = signer.public_key().public_bytes(serialization.Encoding.OpenSSH, serialization.PublicFormat.OpenSSH).decode().split()[1]
    require(encoded == PUBLIC, 'Signing key differs from the application public key')
    source = Path(args.source).resolve(strict=True)
    require(source.is_dir() and not source.is_symlink(), 'Source must be a release directory')
    names = [('installer_zip', f'WebCodex-{args.version}-setup.zip'),
             ('installer_exe', f'WebCodex-{args.version}-setup.exe'),
             ('tray_exe', f'WebCodex-{args.version}-tray.exe')]
    checks = {}
    for row in (source / 'SHA256SUMS').read_text().splitlines():
        match = re.fullmatch(r'([a-f0-9]{64})  ([A-Za-z0-9_.-]+)', row)
        require(match and match[2] not in checks, 'Invalid release checksums')
        checks[match[2]] = match[1]
    assets = []
    for role, name in names:
        file = source / name
        require(file.is_file() and not file.is_symlink() and file.stat().st_nlink == 1, 'Unsafe release input')
        require(0 < file.stat().st_size <= 268435456 and checks.get(name) == digest(file), 'Release checksum mismatch')
        assets.append(dict(role=role, name=name, path=f'releases/{args.version}/{name}', size_bytes=file.stat().st_size, sha256=checks[name]))
    ROOT.mkdir(mode=0o755, parents=True, exist_ok=True)
    require(not ROOT.is_symlink(), 'Publication root cannot be linked')
    cache = Path.home() / '.cache/webcodex-updates'
    cache.mkdir(mode=0o700, parents=True, exist_ok=True)
    with (cache / 'publish.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        feed = ROOT / 'preview.json'
        if feed.exists():
            old = json.loads(feed.read_bytes())
            raw = base64.b64decode(old['payload'], validate=True)
            signer.public_key().verify(base64.b64decode(old['signature'], validate=True), raw)
            prior = json.loads(raw)
            if prior['version'] == args.version and prior['sequence'] == args.sequence:
                require(prior['assets'] == assets, 'Published version differs')
                require(all(digest(ROOT / asset['path']) == asset['sha256'] for asset in assets), 'Published files differ')
                print(json.dumps(dict(ok=True, version=args.version, sequence=args.sequence, existing=True)))
                return
            require(args.sequence > prior['sequence'] and version_key(args.version) > version_key(prior['version']), 'Version and sequence must increase')
        release = dict(schema_version=1, product='webcodex', channel='preview', publisher='WebCodex', version=args.version,
                       sequence=args.sequence, published_at=datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00', 'Z'), assets=assets)
        raw = json.dumps(release, separators=(',', ':'), ensure_ascii=False).encode()
        envelope = json.dumps(dict(payload=base64.b64encode(raw).decode(), signature=base64.b64encode(signer.sign(raw)).decode()), separators=(',', ':')).encode() + b'\n'
        releases = ROOT / 'releases'
        releases.mkdir(mode=0o755, exist_ok=True)
        target = releases / args.version
        require(not target.exists(), 'Version directory already exists')
        with tempfile.TemporaryDirectory(prefix='.publish-', dir=ROOT) as temp:
            staging = Path(temp) / 'files'
            staging.mkdir(mode=0o755)
            for asset in assets:
                destination = staging / asset['name']
                shutil.copyfile(source / asset['name'], destination)
                require(digest(destination) == asset['sha256'], 'Staged file checksum mismatch')
                destination.chmod(0o644)
            shutil.copyfile(source / 'SHA256SUMS', staging / 'SHA256SUMS')
            (staging / 'SHA256SUMS').chmod(0o644)
            (staging / 'preview.json').write_bytes(envelope)
            (staging / 'preview.json').chmod(0o644)
            staging.rename(target)
            pointer = Path(temp) / 'preview.json'
            pointer.write_bytes(envelope)
            pointer.chmod(0o644)
            os.replace(pointer, feed)
        print(json.dumps(dict(ok=True, version=args.version, sequence=args.sequence, assets=len(assets), feed_sha256=digest(feed))))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('version')
    parser.add_argument('sequence', type=int)
    os.umask(0o022)
    publish(parser.parse_args())
