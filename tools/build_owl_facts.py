#!/usr/bin/env python3
"""Build sd/www/assets/owlfacts.js, the Morning Owl's fun facts, from tools/owl_facts.txt.

owl_facts.txt has one fact per line; lines starting with # are topic headings. Each fact gets a page to
read more on: the first keyword rule that matches, or else its topic's page (or none). The facts are
shuffled with a fixed seed, so topics mix from day to day, and the paper takes them in turn, one
a day: every fact comes up once before any repeats. Adding facts reshuffles the order.
"""
import json
import os
import random
import re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'owl_facts.txt')
OUT = os.path.join(HERE, '..', 'sd', 'www', 'assets', 'owlfacts.js')

# Keyword rules, tried in order on every fact: (pattern, catalog site id).
RULES = [
    (r'video game', 'museum-games'),
    (r'dinosaur|T\. rex|Tyrannosaurus|Stegosaurus|Triceratops|Velociraptor|Ankylosaurus|Spinosaurus|Brachiosaurus|Diplodocus|'
     r'Argentinosaurus|Maiasaura|Muttaburrasaurus|Megalosaurus|pterosaur|Quetzalcoatlus|plesiosaur', 'museum-dinosaurs'),
    (r'fossil|amber|trilobite|ammonite|mammoth|Megalodon|Diprotodon|[Ss]abre-tooth|palaeontolog|Mary Anning|coprolite', 'museum-fossils'),
    (r'\bbats?\b|\bcaves?\b|stalact|stalagm', 'museum-caves'),
    (r'\b(Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto)\b', 'solar'),
    (r'\bstars?\b|galaxy|Milky Way|Southern Cross|black hole|neutron star|light-year|twinkle', 'planetarium'),
    (r'lightning|thunder|cyclone|hurricane|typhoon|tornado|\bhail|\bstorm|rainbow|snowflake|\bclouds?\b|\bfog\b|raindrop', 'museum-storms'),
    (r'microscope|germs?\b|bacteria|yeast', 'microscope'),
    (r'\b(ocean|sea|seas|seafloor|reef|coral|whales?|sharks?|dolphins?|octopus|octopuses|squid|jellyfish|seahorses?|starfish|'
     r'sea stars|fish|seals?|walrus|walruses|manatees|krill|clams?|sponges?|urchins|penguins?|crabs?|lobsters?|shrimps?|otters?)\b', 'deepdive'),
    (r'\b(insects?|spiders?|bees?|bumblebees|ants?|butterfl\w+|caterpillars?|moths?|beetles?|dragonfl\w+|fireflies|crickets?|'
     r'grasshoppers|fleas?|ladybirds|mosquito\w*|cockroaches|termites|scorpions|millipede\w*|centipedes|earthworms|snails?|slugs|'
     r'woodlice|tardigrades|mantis\w*|flies)\b', 'museum-bugs'),
    (r'desert|rainforest|savanna|tundra|Antarctica|Arctic', 'museum-biomes'),
]
# Pages for whole topics (the # headings), when no rule matched.
TOPICS = {
    'Mammals': 'museum-biomes', 'Birds': 'museum-biomes', 'Reptiles and amphibians': 'museum-biomes',
    'Sea life': 'deepdive', 'Insects and other creepy-crawlies': 'museum-bugs', 'Dinosaurs and fossils': 'museum-fossils',
    'Plants and trees': 'museum-plants', 'Space': 'sky', 'Planet Earth and weather': 'globe', 'The human body': 'museum-body',
    'Science': 'lab', 'History': 'museum-history', 'Inventions': 'museum-inventions', 'Food': 'museum-kitchen',
    'Places': 'globe', 'Music and art': 'musicexplorer', 'Getting around': 'globe', 'More amazing animals': 'museum-biomes',
}
# Facts the rules get wrong (by how they start): the page they should have, or '' for none.
OVERRIDES = {
    'Whales, bats and people': 'museum-biomes', 'The blue whale is the biggest': 'deepdive', 'Sloths can hold': 'museum-biomes',
    'Chimpanzees use sticks': 'museum-biomes', 'The rainbow lorikeet': 'museum-biomes', 'Tadpoles breathe': 'museum-biomes',
    'Mount Everest is the highest': 'globe', 'Mosquitoes have been around': 'museum-bugs', 'The Romans used a sauce': 'museum-history',
    'Kingfishers dive': 'museum-biomes', 'Crocodiles have been around': 'museum-biomes',
}
# Topics whose own page fits better than any keyword ('Venus flytraps' are not planets).
STRONG = {'Plants and trees', 'Food', 'History', 'Inventions', 'The human body', 'Places', 'Words and numbers',
          'Sport and games', 'Getting around', 'Everyday things', 'Music and art', 'Science'}
ART = r'paint|Mona Lisa|Picasso|Michelangelo|van Gogh|origami|dye|colours|\bart\b'
INSTRUMENT = r'piano|violin|didgeridoo|drums?\b|flutes?\b|instrument'

facts, topic = [], ''
for line in open(SRC, encoding='utf-8'):
    line = line.strip()
    if line.startswith('#'):
        topic = line[1:].strip()
    elif line:
        rules = RULES[:1] + RULES[7:8] if topic in STRONG else RULES  # strong topics: only video games and germs
        site = next((sid for pat, sid in rules if re.search(pat, line, 0 if sid == 'solar' else re.I)), TOPICS.get(topic, ''))
        site = next((v for k, v in OVERRIDES.items() if line.startswith(k)), site)
        if topic == 'Music and art':
            site = 'museum-art' if re.search(ART, line) else 'instruments' if re.search(INSTRUMENT, line) else 'musicexplorer'
        facts.append((line, site))
texts = [f for f, _ in facts]
dupes = {f for f in texts if texts.count(f) > 1}
if dupes:
    raise SystemExit('Repeated facts: ' + '; '.join(sorted(dupes)))
random.Random(2026).shuffle(facts)
with open(OUT, 'w', encoding='utf-8') as f:
    f.write('// The Morning Owl\'s fun facts, one a day in this order. Made by tools/build_owl_facts.py from\n')
    f.write('// tools/owl_facts.txt: edit that, not this.\n')
    f.write('window.KN_OWL_FACTS = [\n')
    f.write('// Each is [fact, catalog id of a page to find out more on, or ""].\n')
    f.write(',\n'.join(json.dumps(list(x), ensure_ascii=False) for x in facts))
    f.write('\n];\n')
linked = sum(1 for _, s in facts if s)
print(f'{linked} of {len(facts)} linked to a page')
print(f'{len(facts)} facts: {len(facts) / 365.25:.1f} years before the first repeat')
