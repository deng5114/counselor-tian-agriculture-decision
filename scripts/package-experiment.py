"""将已跟踪项目与本轮新增材料打包，避免包含配置密钥或运行时数据。"""
from pathlib import Path
import subprocess
import zipfile
import hashlib
import json

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '实验5-6_缺陷跟踪与修复'
tracked = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode('utf-8').split('\0')
paths = {ROOT / name for name in tracked if name}
paths.update((ROOT / 'scripts').glob('*.py'))
paths.update((ROOT / 'scripts').glob('*.js'))
paths.update((ROOT / 'scripts').glob('*.ps1'))
paths.update((ROOT / 'server/test').glob('experiment*.test.js'))
paths.update(OUT.glob('*.md'))
paths.update(OUT.glob('*.json'))
paths.update((OUT / '证据').glob('*'))

def safe(path):
    relative = path.relative_to(ROOT)
    if any(part in {'.git', '.codex-tools', 'node_modules', 'uploads'} for part in relative.parts):
        return False
    if path.name.startswith('.env') and path.name != '.env.example':
        return False
    return 'private.config' not in path.name and path.is_file()

source = OUT / '项目源码_修复后.zip'
with zipfile.ZipFile(source, 'w', zipfile.ZIP_DEFLATED) as archive:
    for path in sorted(paths):
        if safe(path): archive.write(path, path.relative_to(ROOT).as_posix())

for archive_path in [OUT / '项目初稿_修复前.zip', source]:
    with zipfile.ZipFile(archive_path) as archive:
        assert archive.testzip() is None
        names = archive.namelist()
        for required in ['miniprogram/app.js', 'server/src/app.js', 'server/package.json', 'database/schema.sql', 'README.md']:
            assert required in names, required
        assert not any('/node_modules/' in n or n.endswith('/.env') or '/.codex-tools/' in n for n in names)
        if archive_path == source:
            assert 'server/test/experiment-defects.test.js' in names
            assert 'home_lat' in archive.read('database/schema.sql').decode('utf-8-sig')

manifest = []
for path in sorted(OUT.rglob('*')):
    if path.is_file() and path.name not in {'提交材料.zip', '文件清单与SHA256.json', '14_交付核验.txt'}:
        manifest.append({'path': path.relative_to(OUT).as_posix(), 'bytes': path.stat().st_size,
          'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})
(OUT / '文件清单与SHA256.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
with zipfile.ZipFile(OUT / '提交材料.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
    for path in sorted(OUT.rglob('*')):
        if path.is_file() and path.name != '提交材料.zip':
            archive.write(path, path.relative_to(OUT).as_posix())
with zipfile.ZipFile(OUT / '提交材料.zip') as archive:
    assert archive.testzip() is None
print(json.dumps({'source_files': len(paths), 'deliverables': len(manifest),
 'submission_zip_bytes': (OUT / '提交材料.zip').stat().st_size}, ensure_ascii=False))
