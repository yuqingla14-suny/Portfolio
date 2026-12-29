#!/usr/bin/env python3
"""為首頁卡片（精選作品、專案作品）的封面圖產生縮圖，放在 images/thumbs/。

首頁格線只需要約 900px 寬的圖，原圖（最長 2000px）載入很慢。前台會自動改用縮圖，
找不到縮圖時退回原圖，所以沒跑這個腳本也不會壞，只是比較慢。

用法（在專案根目錄）：  python3 tools/make-thumbs.py
需要 Pillow：          pip3 install pillow
後台用 GitHub 模式上傳作品／專案圖片時，會自動一併上傳縮圖，不必再手動執行。
"""
import json, os, sys
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAX_EDGE = 900
QUALITY = 78

def thumb_name(src):
    return os.path.splitext(os.path.basename(src))[0] + '.webp'

def main():
    with open(os.path.join(ROOT, 'Backend/data/site-content.json'), encoding='utf-8') as f:
        data = json.load(f)
    sources = []
    for kind in ('gallery', 'projects'):
        for item in data.get(kind, []):
            images = item.get('images') or []
            if images:
                first = images[0]
                sources.append(first['image'] if isinstance(first, dict) else first)
    out_dir = os.path.join(ROOT, 'images', 'thumbs')
    os.makedirs(out_dir, exist_ok=True)
    seen = {}
    for src in sources:
        if src.startswith(('http:', 'https:', '/')):
            continue
        name = thumb_name(src)
        if name in seen and seen[name] != src:
            print(f'警告：{src} 與 {seen[name]} 的縮圖檔名重複，後者會被覆蓋', file=sys.stderr)
        seen[name] = src
        path = os.path.join(ROOT, src)
        target = os.path.join(out_dir, name)
        if not os.path.exists(path):
            print('找不到原圖：', src, file=sys.stderr); continue
        if os.path.exists(target) and os.path.getmtime(target) >= os.path.getmtime(path):
            continue
        with Image.open(path) as im:
            im = ImageOps.exif_transpose(im)
            if getattr(im, 'is_animated', False):
                continue  # GIF 動圖不做縮圖
            im.thumbnail((MAX_EDGE, MAX_EDGE), Image.LANCZOS)
            im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB').save(target, 'WEBP', quality=QUALITY, method=6)
        print(f'{src} → images/thumbs/{name}  {os.path.getsize(target)//1024} KB')

if __name__ == '__main__':
    main()
