"""Extract the existing website category artwork into Telegram photo cards."""
import json
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

root = Path(__file__).resolve().parents[1]
assets = root / 'public' / 'assets'
source = (root / 'public' / 'index.html').read_text(encoding='utf8')
products = source.split('const products=[', 1)[1].split('];', 1)[0]
out = assets / 'telegram-categories'
out.mkdir(exist_ok=True)
manifest = {}
for index, match in enumerate(re.finditer(r"\{name:'([^']*)'([^}]*)\}", products)):
    name, options = match.groups()
    if not name:
        continue
    custom = re.search(r"image:'([^']+)'", options)
    if custom:
        image = Image.open(assets / f'category-{custom[1]}.png').convert('RGB')
    else:
        image = Image.open(assets / f'catalog-cinematic-{index // 6 + 1}.png').convert('RGB')
        x, y = index % 2, (index % 6) // 2
        w, h = image.size
        image = image.crop((round(x*w/2), round(y*h/3), round((x+1)*w/2), round((y+1)*h/3)))
    image = ImageOps.fit(image, (960,400), centering=(0.7,0.5)).convert('RGBA')
    shade = Image.new('RGBA', image.size)
    draw = ImageDraw.Draw(shade)
    for x in range(960):
        draw.line((x,0,x,400), fill=(7,8,19,round(210*max(0,1-x/820))))
    image = Image.alpha_composite(image, shade)
    draw = ImageDraw.Draw(image)
    label = name.replace(' / ', '\n')
    font_size = 60
    while True:
        font = ImageFont.truetype(str(assets/'Manrope.ttf'), font_size)
        box = draw.multiline_textbbox((0,0),label,font=font,spacing=4)
        if box[2] <= 620 or font_size <= 34:
            break
        font_size -= 2
    small = ImageFont.truetype(str(assets/'Manrope.ttf'),20)
    draw.text((40,92),'MUPPLE / КАТАЛОГ',font=small,fill='#ffb2d8')
    draw.multiline_text((38,140),label,font=font,fill='white',spacing=4,stroke_width=1)
    draw.text((40,330),'Выбери товар кнопками ниже',font=small,fill='#f4d8e8')
    slug = re.sub(r'[^a-z0-9]+','-',name.lower()).strip('-')
    image.convert('RGB').save(out/f'{slug}.jpg',quality=90,optimize=True)
    manifest[name] = f'public/assets/telegram-categories/{slug}.jpg'
(root/'telegram-category-previews.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print(f'Built {len(manifest)} category previews from website assets')
