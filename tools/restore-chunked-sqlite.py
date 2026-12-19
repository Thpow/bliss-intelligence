#!/usr/bin/env python3
"""Verify/reconstruct chunked SQLite evidence inside a scratch extraction."""
import hashlib
import json
import lzma
from pathlib import Path
import sys


def sha256(path):
    digest = hashlib.sha256()
    with open(path, 'rb') as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b''):
            digest.update(chunk)
    return digest.hexdigest()


def restore(snapshot_dir, extract_dir):
    snapshot_dir = Path(snapshot_dir)
    extract_dir = Path(extract_dir)
    manifests = sorted(snapshot_dir.glob('chain-sqlite-chunks-*.json'))
    if not manifests:
        return {'restored': False, 'skipped': 'chunked sqlite manifest absent; legacy archive format'}
    manifest_path = manifests[-1]
    manifest = json.loads(manifest_path.read_text())
    if manifest.get('format') != 'wwv-sqlite-chunked-backup/v0':
        raise RuntimeError('unsupported chunked sqlite backup format')
    chunk_dir = snapshot_dir
    target = extract_dir / 'runtime' / 'trading-desk' / 'intelligence' / 'chain-timeseries.sqlite3'
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(target.name + '.reconstructing')
    expected_offset = 0
    written = 0
    with open(tmp, 'wb') as out:
        for row in sorted(manifest.get('chunks') or [], key=lambda item: item.get('index', -1)):
            raw_hash = row.get('sha256') or ''
            expected_name = 'chain-sqlite-chunk-' + raw_hash + '.xz'
            if not raw_hash or len(raw_hash) != 64 or row.get('file') != expected_name:
                raise RuntimeError('chunk manifest contains invalid content-addressed file reference')
            if int(row.get('offset', -1)) != expected_offset:
                raise RuntimeError('chunk manifest offsets are not contiguous')
            compressed_path = chunk_dir / expected_name
            if not compressed_path.exists():
                raise RuntimeError('missing sqlite backup chunk ' + expected_name)
            try:
                raw = lzma.decompress(compressed_path.read_bytes())
            except Exception as exc:
                raise RuntimeError('cannot decompress sqlite backup chunk ' + expected_name + ': ' + type(exc).__name__)
            if hashlib.sha256(raw).hexdigest() != raw_hash:
                raise RuntimeError('raw hash mismatch for sqlite backup chunk ' + expected_name)
            if len(raw) != int(row.get('rawBytes', -1)):
                raise RuntimeError('raw length mismatch for sqlite backup chunk ' + expected_name)
            out.write(raw)
            expected_offset += len(raw)
            written += len(raw)
    if written != int(manifest.get('bytes', -1)):
        raise RuntimeError('reconstructed sqlite byte count mismatch')
    if sha256(tmp) != manifest.get('sha256'):
        tmp.unlink(missing_ok=True)
        raise RuntimeError('reconstructed sqlite whole-file hash mismatch')
    tmp.replace(target)
    return {
        'restored': True,
        'manifest': manifest_path.name,
        'bytes': written,
        'chunkCount': len(manifest.get('chunks') or []),
        'uniqueChunkCount': manifest.get('uniqueChunkCount'),
        'sha256': manifest.get('sha256'),
    }


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('usage: restore-chunked-sqlite.py <snapshot-dir> <extract-dir>')
    print(json.dumps(restore(sys.argv[1], sys.argv[2]), sort_keys=True))
