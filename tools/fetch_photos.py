#!/usr/bin/env python3
"""Download the real photos used by the Explore pages and write their credits.

Each photo is the main picture of a Wikipedia article ('wiki:Article'), or a named Wikimedia
Commons file ('File:Name.jpg'). Only freely licensed files are kept (public domain, CC0, CC BY,
CC BY-SA). Each is made smaller and saved as WebP in sd/www/data/photos/, and its author, licence
and source go into sd/licenses/PHOTO_CREDITS.md.

Needs Pillow.  python3 tools/fetch_photos.py [--force] [name ...]
Photos already downloaded are kept unless --force (or named on the command line).
"""
import argparse, io, json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'sd', 'www', 'data', 'photos')
META = os.path.join(ROOT, 'tools', 'photo_credits.json')
CREDITS = os.path.join(ROOT, 'sd', 'licenses', 'PHOTO_CREDITS.md')
UA = {'User-Agent': 'kinderweb-photo-fetcher/1.0 (offline kids project)'}
MAX_W, MAX_H, QUALITY = 720, 540, 70
FREE = re.compile(r'^(public domain|pd|cc0|cc by(-sa)? [0-9.]+( [a-z]+)?|cc by(-sa)?)', re.I)

# name -> source. Names are used by tools/build_museums.py and sd/www/deepdive.html.
PHOTOS = {
    # Deep Dive
    'dd-clownfish': 'wiki:Amphiprioninae', 'dd-sea-turtle': 'wiki:Green sea turtle', 'dd-dolphin': 'wiki:Common bottlenose dolphin',
    'dd-great-white': 'wiki:Great white shark', 'dd-octopus': 'wiki:Common octopus', 'dd-coral-reef': 'wiki:Coral reef',
    'dd-swordfish': 'wiki:Swordfish', 'dd-squid': 'wiki:Firefly squid', 'dd-jellyfish': 'wiki:Jellyfish', 'dd-sperm-whale': 'wiki:Sperm whale',
    'dd-anglerfish': 'wiki:Melanocetus johnsonii', 'dd-glowing-shrimp': 'wiki:Oplophoridae', 'dd-gulper-eel': 'wiki:Pelican eel',
    'dd-spider-crab': 'wiki:Japanese spider crab', 'dd-dumbo-octopus': 'wiki:Grimpoteuthis', 'dd-snailfish': 'wiki:Snailfish',
    'dd-amphipods': 'wiki:Amphipoda',
    # Art Museum: a mosaic close enough to see its pieces
    'art-mosaic': 'File:Roman - Floor Mosaic with Partridge - Walters 4318.jpg',
    # Inventors' Workshop
    'inv-wheel': 'wiki:Ljubljana Marshes Wheel', 'inv-writing': 'wiki:Proto-cuneiform', 'inv-press': 'wiki:Printing press',
    'inv-bulb': 'wiki:Incandescent light bulb', 'inv-telephone': 'wiki:Candlestick telephone', 'inv-plane': 'wiki:Wright Flyer',
    'inv-computer': 'wiki:ENIAC', 'inv-medicine': 'wiki:Alexander Fleming',
    # Bug Hall (its honeybee and firefly reuse lk-bee and fire-firefly)
    'bug-ants': 'wiki:Ant', 'bug-beetles': 'wiki:Lucanus cervus', 'bug-butterflies': 'File:Danaus plexippus (7).jpg',
    'bug-spiders': 'wiki:Araneus diadematus', 'bug-crickets': 'wiki:Grasshopper', 'bug-sticks': 'wiki:Phasmatodea',
    # Pixel Past
    'game-bleeps': 'wiki:Tennis for Two', 'game-arcade': 'File:Arcade Video Game.JPG', 'game-home': 'wiki:Magnavox Odyssey',
    'game-pixels': 'wiki:Pixel', 'game-handheld': 'wiki:Handheld game console', 'game-3d': 'wiki:Polygon mesh',
    'game-together': 'File:Winter 2004 DreamHack LAN Party.jpg', 'game-make': 'wiki:Game jam',
    # Plant Power
    'plant-seeds': 'wiki:Germination', 'plant-leaves': 'wiki:Leaf', 'plant-flowers': 'wiki:Hibiscus rosa-sinensis',
    'plant-trees': 'wiki:Sequoiadendron giganteum', 'plant-cactus': 'wiki:Saguaro', 'plant-flytrap': 'wiki:Venus flytrap',
    'plant-fungi': 'wiki:Amanita muscaria', 'plant-food': 'wiki:Paddy field',
    # Fossil Hunters
    'fos-form': 'wiki:Knightia', 'fos-ammonite': 'wiki:Ammonoidea', 'fos-trilobite': 'wiki:Elrathia kingii',
    'fos-tracks': 'wiki:Eubrontes', 'fos-amber': 'wiki:Amber', 'fos-wood': 'wiki:Petrified wood',
    'fos-megalodon': 'wiki:Otodus megalodon', 'fos-anning': 'wiki:Mary Anning',
    # Biomes of the World (the coral reef reuses dd-coral-reef)
    'bio-rainforest': 'wiki:Tropical rainforest', 'bio-desert': 'wiki:Dune', 'bio-tundra': 'wiki:Tundra',
    'bio-taiga': 'wiki:Taiga', 'bio-savanna': 'wiki:Savanna', 'bio-temperate': 'wiki:Temperate deciduous forest',
    'bio-grassland': 'wiki:Prairie',
    # Lookalikes: lk- plus the name in data/lookalikes.json, lower case, spaces as dashes
    'lk-crocodile': 'wiki:Nile crocodile', 'lk-alligator': 'File:Alligator head (9146952499).jpg', 'lk-frog': 'wiki:Common frog',
    'lk-toad': 'wiki:Common toad', 'lk-rabbit': 'wiki:European rabbit', 'lk-hare': 'wiki:European hare',
    'lk-butterfly': 'wiki:Aglais io', 'lk-moth': 'File:Polyphemus Moth (Antheraea polyphemus).JPG', 'lk-turtle': 'wiki:Green sea turtle',
    'lk-tortoise': 'wiki:Galápagos tortoise', 'lk-llama': 'File:A brown Llama (Lama glama) - geograph.org.uk - 1631821.jpg', 'lk-alpaca': 'File:Alpaca headshot.jpg',
    'lk-cheetah': 'wiki:Cheetah', 'lk-leopard': 'wiki:Leopard', 'lk-bee': 'wiki:Western honey bee',
    'lk-wasp': 'wiki:Vespula vulgaris', 'lk-seal': 'wiki:Harbor seal', 'lk-sea-lion': 'File:Zalophus californianus eared seal 0a.jpg',
    'lk-african-elephant': 'wiki:African bush elephant', 'lk-asian-elephant': 'wiki:Asian elephant',
    'lk-meteor': 'wiki:Perseids', 'lk-meteorite': 'wiki:Meteorite', 'lk-dolphin': 'wiki:Common bottlenose dolphin',
    'lk-porpoise': 'wiki:Harbour porpoise',
    # Instruments
    'ins-piano': 'wiki:Grand piano', 'ins-guitar': 'wiki:Guitar', 'ins-violin': 'wiki:Violin',
    'ins-cello': 'wiki:Cello', 'ins-harp': 'wiki:Paraguayan harp', 'ins-flute': 'wiki:Western concert flute',
    'ins-clarinet': 'wiki:Clarinet', 'ins-saxophone': 'wiki:Alto saxophone', 'ins-trumpet': 'wiki:Trumpet',
    'ins-tuba': 'wiki:Tuba', 'ins-xylophone': 'wiki:Balafon', 'ins-drums': 'wiki:Ludwig Drums',
    # Planet Parade
    'sol-sun': 'wiki:Sun', 'sol-mercury': 'wiki:Mercury (planet)', 'sol-venus': 'wiki:Venus', 'sol-earth': 'File:The Earth seen from Apollo 17.jpg',
    'sol-mars': 'wiki:Mars', 'sol-jupiter': 'wiki:Jupiter', 'sol-saturn': 'wiki:Saturn', 'sol-uranus': 'wiki:Uranus', 'sol-neptune': 'wiki:Neptune',
    # Daily Starshot, in the same order as OBJ in sky.html
    'sky-0': 'wiki:Orion Nebula', 'sky-1': 'wiki:Whirlpool Galaxy', 'sky-2': 'wiki:Pleiades', 'sky-3': 'wiki:Rings of Saturn',
    'sky-4': 'wiki:Comet Hale–Bopp', 'sky-5': 'wiki:Aurora', 'sky-6': 'wiki:Moon', 'sky-7': 'wiki:Ring Nebula',
    'sky-8': 'wiki:Andromeda Galaxy', 'sky-9': 'wiki:Omega Centauri',
    # Country Cruise
    'road-pine': 'wiki:Pine', 'road-oak': 'wiki:Quercus robur', 'road-farmhouse': 'wiki:Farmhouse', 'road-cow': 'wiki:Cattle',
    'road-sunflower': 'File:Sunflower Field (7848091146).jpg', 'road-sheep': 'wiki:Sheep', 'road-church': 'wiki:Parish church', 'road-wheat': 'wiki:Wheat',
    'road-tractor': 'wiki:Tractor',
    # Campfire Clearing
    'fire-campfire': 'wiki:Campfire', 'fire-owl': 'wiki:Tawny owl', 'fire-raccoon': 'wiki:Raccoon', 'fire-firefly': 'wiki:Firefly',
    'fire-stars': 'wiki:Milky Way', 'fire-marshmallow': 'wiki:Marshmallow',
    # Dinosaur Museum
    'dino-dig': 'wiki:Dinosaur National Monument', 'dino-trex': 'wiki:Tyrannosaurus', 'dino-sauropods': 'wiki:Giraffatitan',
    'dino-armour': 'wiki:Triceratops', 'dino-feathers': 'wiki:Archaeopteryx', 'dino-goodbye': 'wiki:Cretaceous–Paleogene boundary',
    'dino-sea': 'wiki:Plesiosauria', 'dino-babies': 'wiki:Dinosaur egg',
    # Storm Watch
    'storm-clouds': 'wiki:Cumulus cloud', 'storm-thunder': 'wiki:Cumulonimbus cloud', 'storm-lightning': 'wiki:Lightning',
    'storm-tornado': 'wiki:Tornado', 'storm-hurricane': 'wiki:Tropical cyclone', 'storm-hail': 'wiki:Hail',
    'storm-rainbow': 'wiki:Rainbow', 'storm-safety': 'wiki:Weather radar',
    # Cave Crawl
    'cave-made': 'wiki:Solutional cave', 'cave-stalactites': 'wiki:Stalactite', 'cave-son-doong': 'wiki:Hang Sơn Đoòng',
    'cave-glowworms': 'wiki:Arachnocampa luminosa', 'cave-creatures': 'wiki:Greater horseshoe bat', 'cave-crystals': 'wiki:Cave of the Crystals',
    'cave-ice': 'wiki:Glacier cave', 'cave-explorers': 'wiki:Caving',
    # Global Kitchen
    'food-japan': 'wiki:Bento', 'food-mexico': 'wiki:Taco', 'food-india': 'wiki:Dal', 'food-france': 'wiki:Baguette',
    'food-ethiopia': 'wiki:Injera', 'food-china': 'wiki:Jiaozi', 'food-italy': 'wiki:Pasta', 'food-brazil': 'wiki:Rice and beans',
    # History Museum
    'hist-stone-age': 'wiki:Hand axe', 'hist-farmers': 'File:Egyptian harvest.jpg', 'hist-egypt': 'wiki:Giza pyramid complex',
    'hist-greece': 'wiki:Parthenon', 'hist-castles': 'wiki:Castle', 'hist-explorers': 'wiki:Polynesian navigation',
    'hist-machines': 'wiki:Industrial Revolution', 'hist-space': 'wiki:Apollo 11',
}


def api(host, **p):
    p['format'] = 'json'
    url = f'https://{host}/w/api.php?' + urllib.parse.urlencode(p)
    for attempt in range(5):
        try:
            r = json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30))
            if 'error' not in r:
                return r
        except Exception:
            pass
        time.sleep(3 * (attempt + 1))
    raise RuntimeError(f'API failed: {url}')


def file_for(src):
    if src.startswith('File:'):
        return src
    title = src[5:]
    r = api('en.wikipedia.org', action='query', prop='pageimages', piprop='name', titles=title, redirects=1)
    for pg in r['query']['pages'].values():
        if 'pageimage' in pg:
            return 'File:' + pg['pageimage']
    raise RuntimeError(f'{title}: the article has no main picture')


def info(file):
    r = api('commons.wikimedia.org', action='query', prop='imageinfo', titles=file, iiprop='url|extmetadata', iiurlwidth=MAX_W * 2,
            iiextmetadatafilter='LicenseShortName|Artist|Credit')
    pg = next(iter(r['query']['pages'].values()))
    if 'imageinfo' not in pg:
        raise RuntimeError(f'{file}: not on Wikimedia Commons (probably not freely licensed)')
    ii = pg['imageinfo'][0]
    m = ii.get('extmetadata', {})
    text = lambda k: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', m.get(k, {}).get('value', ''))).strip()
    lic = text('LicenseShortName')
    if not FREE.match(lic):
        raise RuntimeError(f'{file}: licence "{lic}" is not one we use')
    return {'file': pg['title'], 'page': ii['descriptionurl'], 'thumb': ii.get('thumburl', ii['url']),
            'author': text('Artist') or text('Credit') or 'unknown', 'licence': lic}


def save(name, meta):
    from PIL import Image
    data = urllib.request.urlopen(urllib.request.Request(meta['thumb'], headers=UA), timeout=60).read()
    im = Image.open(io.BytesIO(data))
    im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
    im.thumbnail((MAX_W, MAX_H), Image.LANCZOS)
    im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=QUALITY, method=6)


def write_credits(metas):
    lines = ['# Photo credits', '',
             'Real photos on the Explore pages (`www/data/photos/`), from Wikimedia Commons. Each was made smaller',
             'and saved as WebP; nothing else was changed. Each keeps its own licence, listed below, and the',
             'CC BY-SA ones are shared under the same licence. Made by `tools/fetch_photos.py`.', '']
    for name in sorted(metas):
        m = metas[name]
        lines.append(f"- `{name}.webp`: {m['file'][5:]}, by {m['author']}, {m['licence']} ({m['page']})")
    with open(CREDITS, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines) + '\n')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('names', nargs='*')
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    metas = json.load(open(META)) if os.path.exists(META) else {}
    metas = {k: v for k, v in metas.items() if k in PHOTOS}
    failed = []
    for name, src in PHOTOS.items():
        path = os.path.join(OUT, name + '.webp')
        if not (a.force or name in a.names) and os.path.exists(path) and name in metas:
            continue
        if a.names and name not in a.names:
            continue
        try:
            meta = info(file_for(src))
            save(name, meta)
            meta.pop('thumb')
            metas[name] = meta
            print(f'ok    {name}: {meta["file"]} ({meta["licence"]})')
        except Exception as e:
            failed.append(name)
            print(f'FAIL  {name}: {e}', file=sys.stderr)
        time.sleep(3)   # Wikimedia limits how fast tools may ask
    for f in os.listdir(OUT):  # photos no longer listed
        if f.endswith('.webp') and f[:-5] not in PHOTOS:
            os.remove(os.path.join(OUT, f))
    with open(META, 'w', encoding='utf-8') as f:
        json.dump(metas, f, ensure_ascii=False, indent=1, sort_keys=True)
    write_credits(metas)
    if failed:
        sys.exit(f'{len(failed)} failed: {" ".join(failed)}')


if __name__ == '__main__':
    main()
