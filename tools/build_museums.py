#!/usr/bin/env python3
"""Writes sd/www/data/museums/*.json. Edit the text here, then re-run."""
import json, os

OUT = os.path.join(os.path.dirname(__file__), '..', 'sd', 'www', 'data', 'museums')

def ex(i, t, s, x, f=None, see=None, go=None):
    d = {'i': i, 't': t, 's': s, 'x': x}
    if f: d['f'] = f
    if see: d['see'] = see
    if go: d['go'] = {'u': go[0], 't': go[1]}  # a button to one of kinderweb's pages
    return d

M = {}

M['dinosaurs'] = dict(title='Dinosaur Museum', icon='🦕', tagline='Brush off the dust and unearth giants.',
  theme=dict(bg='#f4e3c3', card='#fffaf0', ink='#3b2a1a', accent='#c8642b'), egg=2, eggAt=6, exhibits=[
  ex('🦴', 'The Dig Site', 'How fossils are found',
     'Palaeontologists are scientists who study ancient life. They dig very slowly with small picks, brushes and even toothbrushes, so they do not crack the old bones.\nEvery bone is photographed and mapped before it is lifted, so scientists can remember exactly where it lay.',
     'Big bones are wrapped in plaster jackets, just like a cast for a broken arm, before they travel to the museum.', 'fossil'),
  ex('🦖', 'Tyrannosaurus rex', 'King of the tyrant lizards',
     'T. rex lived about 68 to 66 million years ago in what is now North America. It was around 12 metres long and had teeth as long as bananas.\nIts tiny arms were still strong: each one could probably lift more than a grown-up person.',
     'T. rex had one of the strongest bites of any land animal ever.', 'dinosaur'),
  ex('🦕', 'The Long-Necks', 'Sauropods',
     'Sauropods like Brachiosaurus and Argentinosaurus were the biggest animals ever to walk on land. They had long necks to reach leaves high in trees and long tails for balance.\nThey swallowed leaves without much chewing and laid eggs about the size of a football.',
     'Argentinosaurus may have weighed as much as 10 elephants.', 'dinosaur'),
  ex('🛡️', 'Armour and Horns', 'Triceratops and Ankylosaurus',
     'Triceratops had three horns and a big bony frill. Ankylosaurus was covered in bony plates and had a heavy club on the end of its tail.\nThese plant-eaters needed protection from hungry meat-eaters.',
     'Triceratops had one of the largest skulls of any land animal.'),
  ex('🪶', 'Feathers!', 'Dinosaurs that look like birds',
     'Many dinosaurs had feathers. Fossils from China show small dinosaurs covered in fluffy down and long feathers.\nBirds are living dinosaurs: a pigeon is related to T. rex!',
     'Velociraptor was about the size of a turkey and had feathers.', 'bird'),
  ex('☄️', 'The Big Goodbye', '66 million years ago',
     'A space rock about 10 kilometres wide crashed into the sea near what is now Mexico. It threw up dust and smoke that blocked the Sun, and the world became cold and dark.\nAll the big dinosaurs died out, but small birds, mammals, crocodiles and turtles survived.',
     'The crater from the impact, called Chicxulub, is about 180 kilometres wide.'),
  ex('🐚', 'Sea Monsters', 'Not dinosaurs, but just as cool',
     'While dinosaurs walked on land, other giant reptiles swam in the sea. Plesiosaurs had long necks and flippers. Mosasaurs were huge sea lizards with sharp teeth.\nAmmonites were shelled sea creatures with coiled shells. Their fossils are found all over the world.',
     'Mary Anning found some of the first ichthyosaur and plesiosaur fossils on an English beach in the early 1800s.', 'fossil'),
  ex('🥚', 'Dinosaur Babies', 'Nests and eggs',
     'Dinosaurs hatched from eggs. Maiasaura, whose name means "good mother lizard", made nests in big groups and fed its babies.\nSome dinosaur eggs have been found with tiny skeletons still curled up inside.',
     'The biggest dinosaur eggs were only about the size of a melon, so the babies started small and grew very fast.'),
])

M['history'] = dict(title='History Museum', icon='🏺', tagline='Meet the people who came before us.',
  theme=dict(bg='#efe6d8', card='#fffdf8', ink='#2e2a24', accent='#8a5a2b'), egg=7, eggAt=4, exhibits=[
  ex('🔥', 'Stone Age', 'Over 2 million years ago',
     'The first people made tools from stone, bone and wood. They learned to control fire for warmth, light and cooking.\nThey painted animals on cave walls with colours made from crushed rocks and charcoal.',
     'Some cave paintings in France and Spain are more than 30,000 years old.', 'cave'),
  ex('🌾', 'The First Farmers', 'About 12,000 years ago',
     'People learned to plant seeds and keep animals like goats and sheep. Instead of moving around, they built villages.\nFarming meant more food, so villages grew into towns and then cities.',
     'Wheat, barley and lentils were some of the very first crops.'),
  ex('🔺', 'Ancient Egypt', 'Pyramids by the Nile',
     'The ancient Egyptians lived beside the River Nile. They built enormous pyramids as tombs for their kings, called pharaohs.\nThey wrote with picture-symbols called hieroglyphs and made paper from a reed called papyrus.',
     'The Great Pyramid of Giza was the tallest building in the world for almost 4,000 years.', 'pyramid'),
  ex('🏛️', 'Ancient Greece', 'Ideas that still matter',
     'The ancient Greeks held the first Olympic Games, wrote plays and asked big questions about the world. In Athens, citizens voted on decisions, an early kind of democracy.\nThey built temples with tall stone columns.',
     'The first recorded Olympic Games were held in 776 BCE.'),
  ex('🏰', 'Castles and Knights', 'The Middle Ages',
     'In Europe about 1,000 years ago, lords built stone castles with thick walls, towers and moats.\nKnights wore armour and rode horses. Most people were farmers who worked the land around the castle.',
     'Castle toilets often emptied straight out of the wall into the moat. Yuck!', 'castle'),
  ex('🧭', 'Explorers', 'Crossing the oceans',
     'Sailors used the stars, compasses and maps to cross huge oceans. Polynesian navigators sailed across the Pacific using waves, winds and stars, without any instruments.\nTrade between faraway places spread foods, ideas and inventions.',
     'Polynesian voyagers reached Hawaii, New Zealand and Easter Island hundreds of years before Europeans did.'),
  ex('🏭', 'Machines Arrive', 'The Industrial Revolution',
     'About 250 years ago, people invented machines powered by steam. Factories could make cloth, tools and toys much faster than by hand.\nTrains and steamships carried people and goods farther than ever.',
     'The first public steam railway opened in England in 1825.', 'invention'),
  ex('🚀', 'Into Space', 'The 20th century',
     'In 1957 the first satellite, Sputnik, orbited Earth. In 1961 Yuri Gagarin became the first person in space.\nIn 1969 Neil Armstrong and Buzz Aldrin walked on the Moon.',
     'The footprints left on the Moon could last for millions of years because there is no wind to blow them away.', 'moon'),
])

M['art'] = dict(title='Art Museum', icon='🖼️', tagline='Kinds of art from all over the world.',
  theme=dict(bg='#fbf3ff', card='#ffffff', ink='#2b2140', accent='#b24cd6'), exhibits=[
  ex('🦬', 'Cave Art', 'The oldest pictures',
     'Long ago, people painted bison, horses and handprints on cave walls. They blew paint through hollow bones to make outlines of their hands.',
     'The colours came from earth, charcoal and crushed minerals.', 'cave'),
  ex('🧩', 'Mosaics', 'Pictures from tiny pieces',
     'A mosaic is a picture made from lots of small pieces of stone, glass or tile. The Romans covered floors with mosaics of animals, gods and sea creatures.',
     'Some Roman mosaics used over a million pieces.'),
  ex('🌅', 'Impressionism', 'Painting light',
     'Impressionist painters like Claude Monet painted outdoors, quickly, to catch how light changes. Up close their pictures look like dabs of colour, but step back and you see a pond, a garden or a sunset.',
     'Monet painted the water lilies in his garden around 250 times.', 'painting'),
  ex('🌀', 'Dots and Swirls', 'Seeing feelings',
     'Vincent van Gogh used thick swirly brushstrokes and bright colours to show feelings. In "The Starry Night" the sky looks alive and whirling.\nOther artists, like Georges Seurat, painted pictures made entirely of tiny dots.',
     'Van Gogh made about 900 paintings in only about 10 years.'),
  ex('🎭', 'Masks', 'Art you wear',
     'People all over the world make masks for festivals, plays and celebrations. Masks can be carved wood, papier-mache, feathers or beads.\nIn Venice, Italy, people wear fancy masks at Carnival.',
     'Ancient Greek actors wore masks with big mouths that helped their voices carry.'),
  ex('🟥', 'Shapes and Colours', 'Abstract art',
     'Abstract art does not try to look like a real thing. Artists like Wassily Kandinsky and Piet Mondrian used shapes, lines and colours the way musicians use notes.',
     'Kandinsky said he could "hear" colours, and he named paintings after music.'),
  ex('🗿', 'Sculpture', 'Art in 3D',
     'Sculptures are carved, moulded or built. The giant moai statues on Easter Island were carved from volcanic rock. Michelangelo carved his famous David from a single block of marble.',
     'Some moai are taller than a two-storey house.'),
  ex('🖍️', 'Your Turn!', 'Every kid is an artist',
     'Art is for everyone. Try painting in the Paint Pad studio, or make a comic or a flipbook. You might invent a whole new style!',
     'Pablo Picasso said every child is an artist.', go=('paint.html', '🖌️ Open Paint Pad')),
])

M['storms'] = dict(title='Storm Watch', icon='🌪️', tagline='Lightning, hail, hurricanes and twisters. What makes the sky so wild?',
  theme=dict(bg='#dfe8ef', card='#ffffff', ink='#1c2a36', accent='#3b6d8f'), exhibits=[
  ex('⛅', 'How Clouds Form', 'Water goes up',
     'The Sun warms water, which rises into the air as invisible water vapour. High up where it is cold, the vapour turns into tiny droplets, and lots of droplets make a cloud.',
     'A fluffy cumulus cloud can weigh as much as 100 elephants, but the drops are spread out so it floats.', 'water-cycle'),
  ex('⛈️', 'Thunderstorms', 'Giant cloud towers',
     'Thunderstorms grow from tall clouds called cumulonimbus, which can be taller than Mount Everest. Inside, air rushes up and down, and ice and water bump together.\nAll that bumping builds up static electricity, like rubbing a balloon on your hair. When enough builds up, it jumps across the sky as lightning.',
     'At any moment there are about 2,000 thunderstorms happening around the world.', 'weather'),
  ex('⚡', 'Lightning and Thunder', 'Flash! Boom!',
     'Lightning is a giant spark of electricity. It heats the air so fast that the air bursts outward, which we hear as thunder.\nCount the seconds between flash and boom: every 3 seconds means the storm is about 1 kilometre away.',
     'Lightning is about five times hotter than the surface of the Sun.', 'electricity'),
  ex('🌪️', 'Tornadoes', 'Spinning columns of air',
     'A tornado is a spinning column of air that reaches from a thunderstorm cloud down to the ground. The strongest tornadoes have winds over 300 km/h.\nThe middle of the United States has so many that people call it Tornado Alley.',
     'Most tornadoes last less than 10 minutes.', 'tornado'),
  ex('🌀', 'Hurricanes', 'The biggest storms',
     'Hurricanes grow over warm oceans. They are huge spinning storms hundreds of kilometres wide, with a calm "eye" in the middle.\nIn some parts of the world they are called typhoons or cyclones.',
     'From space, a hurricane looks like a giant pinwheel.'),
  ex('❄️', 'Snow and Hail', 'Frozen surprises',
     'Snowflakes form when water vapour freezes onto tiny specks in a cloud. Most snowflakes have six sides.\nHail forms when raindrops are blown up and down inside a storm, growing a new layer of ice each trip.',
     'The biggest hailstone measured in the USA was 20 centimetres across, bigger than a grapefruit.'),
  ex('🌈', 'Rainbows', 'Sunlight split apart',
     'When sunlight shines through raindrops, the drops bend the light and split it into colours: red, orange, yellow, green, blue, indigo and violet.\nYou can only see a rainbow when the Sun is behind you.',
     'From an aeroplane you can sometimes see a rainbow as a full circle.', 'light'),
  ex('🛟', 'Storm Safety', 'Be storm smart',
     'When thunder roars, go indoors! Stay away from water and tall trees in a storm. For tornadoes, go to the lowest floor, into a small room without windows, and cover your head.\nWeather scientists, called meteorologists, use radar and satellites to warn people early.',
     'Weather radar can see rain and even flocks of birds and swarms of insects.'),
])

M['caves'] = dict(title='Cave Crawl', icon='🦇', tagline='Grab a torch and squeeze through. There is a whole world under your feet.',
  theme=dict(bg='#2a2522', card='#3a332e', ink='#f2e8dc', accent='#e8a74c', onAccent='#2a2522'), exhibits=[
  ex('💧', 'How Caves Are Made', 'Water carves rock',
     'Most caves form in limestone. Rainwater soaks into the ground and picks up a little acid from soil. Over hundreds of thousands of years it slowly dissolves the rock, leaving tunnels and rooms.',
     'Some caves grow only about as fast as a fingernail\'s width every hundred years.', 'cave'),
  ex('🕯️', 'Stalactites and Stalagmites', 'Rock icicles',
     'Dripping water leaves behind tiny bits of minerals. Stalactites hang from the ceiling, and stalagmites grow up from the floor. When they meet, they make a column.\nA trick to remember: stalaCtites hold tight to the Ceiling, stalaGmites grow from the Ground.',
     'The longest stalactites are more than 20 metres long.'),
  ex('🏔️', 'Son Doong', 'Vietnam',
     'Son Doong in Vietnam is one of the largest cave passages on Earth. It is so big it has its own jungle and clouds inside!\nIn places, the roof has fallen in, letting sunlight reach the trees below.',
     'A whole city block of skyscrapers could fit inside parts of Son Doong.'),
  ex('✨', 'Glowworm Caves', 'New Zealand',
     'In the Waitomo Caves in New Zealand, the ceiling twinkles like a starry sky. The lights come from glowworms, fungus gnat larvae that glow to attract insects into sticky threads.',
     'Visitors float through the caves on boats in total silence so the glowworms keep shining.'),
  ex('🦇', 'Cave Creatures', 'Life in the dark',
     'Bats sleep in caves during the day and fly out at night. Some cave fish and salamanders live their whole lives in darkness and have no eyes at all.\nThey find food by feeling vibrations and by smell.',
     'The olm, a cave salamander from Europe, can live for about 100 years.', 'bat'),
  ex('💎', 'Crystal Cave', 'Mexico',
     'Deep under a mine in Naica, Mexico, there is a cave full of giant crystals of a mineral called selenite. Some are longer than a bus.\nIt is so hot inside that explorers had to wear special cooling suits.',
     'The biggest Naica crystals are about 12 metres long.'),
  ex('🧊', 'Ice Caves', 'Frozen palaces',
     'Some caves stay frozen all year. Inside Eisriesenwelt in Austria, there are ice waterfalls and frozen lakes.\nGlacier caves form inside glaciers when meltwater carves tunnels through the ice, and they glow blue.',
     'Glacier ice looks blue because thick ice soaks up red light.'),
  ex('🔦', 'Cave Explorers', 'Speleologists',
     'People who explore caves are called cavers or speleologists. They wear helmets with lights, carry three light sources, and never explore alone.\nSome caves have never been fully explored. There may be giant rooms nobody has ever seen.',
     'Mammoth Cave in Kentucky, USA, is the longest known cave system, with more than 680 kilometres of passages mapped.'),
])

M['kitchen'] = dict(title='Global Kitchen', icon='🍱', tagline='Pull up a chair. What is for dinner around the world tonight?',
  theme=dict(bg='#fff1e0', card='#ffffff', ink='#3a2618', accent='#e0572b'), exhibits=[
  ex('🍱', 'Japan', 'Bento box',
     'A bento is a packed lunch in a box with little sections: rice, fish or chicken, pickles and vegetables. Some parents make "kyaraben", bentos shaped like cute characters.',
     'Onigiri, rice balls wrapped in seaweed, are a favourite bento snack.'),
  ex('🌮', 'Mexico', 'Tacos',
     'Tacos are soft or crispy corn tortillas filled with meat, beans, cheese, salsa and lime. Corn has been grown in Mexico for about 9,000 years.',
     'Tortillas are made from corn that has been soaked in limewater, which makes it more nutritious.'),
  ex('🍛', 'India', 'Dal and roti',
     'Many lunches in India include dal, a stew made from lentils and spices, scooped up with a flatbread called roti. In Mumbai, people called dabbawalas deliver hundreds of thousands of home-cooked lunches to offices every day.',
     'Dabbawalas carry the lunch tins by bicycle, train and on foot, and almost never get one wrong.'),
  ex('🥐', 'France', 'A school lunch',
     'In France, school lunch often has several courses: a starter, a main dish, cheese and a dessert. Children sit down together and eat for up to an hour.',
     'France has more than 1,000 kinds of cheese.'),
  ex('🫓', 'Ethiopia', 'Injera',
     'Injera is a big, spongy, slightly sour pancake made from a tiny grain called teff. Stews are served on top, and everyone tears off pieces of injera to scoop them up. No forks needed!',
     'Teff grains are so small that about 150 of them weigh the same as one grain of wheat.'),
  ex('🥟', 'China', 'Dumplings',
     'Dumplings are little parcels of dough filled with meat or vegetables, then steamed, boiled or fried. Families often make them together for Lunar New Year.',
     'Some dumplings are folded to look like old gold coins, for good luck.'),
  ex('🍝', 'Italy', 'Pasta',
     'Italy has hundreds of pasta shapes: spaghetti (little strings), farfalle (butterflies), and orecchiette (little ears). Each shape holds sauce in a different way.',
     'Tomatoes came to Italy from the Americas about 500 years ago. Before that there was no tomato sauce!'),
  ex('🥪', 'Brazil', 'Rice and beans',
     'Arroz e feijao, rice and beans, is eaten almost every day in Brazil. It might come with meat, salad, and farofa, toasted cassava flour that is crunchy.',
     'Brazil grows more coffee than any other country, and lots of oranges too.'),
])

# Micro World is no longer on the home page: microscope.html shows each exhibit under its slide (by 'scope').
M['micro'] = dict(title='Micro World', icon='🔬', tagline='Shrink down to see the world too small for your eyes.',
  theme=dict(bg='#e6fbf4', card='#ffffff', ink='#123a30', accent='#13a37a'), exhibits=[
  ex('🔬', 'The Microscope', 'Making small things big',
     'A microscope uses lenses to make tiny things look much bigger. Over 350 years ago, Antonie van Leeuwenhoek made his own microscopes and was amazed to see "little animals" swimming in a drop of pond water.',
     'Some modern electron microscopes can see things a million times smaller than a millimetre.'),
  ex('🧫', 'Cells', 'Building blocks of life',
     'All living things are made of cells. Some living things, like bacteria, are just one cell. You are made of around 30 trillion cells!\nPlant cells have tough walls. Animal cells are softer.',
     'The biggest single cell you can easily see is an ostrich egg yolk.', 'cell'),
  ex('🦠', 'Bacteria', 'Tiny but mighty',
     'Bacteria are single-celled living things found everywhere: in soil, in water, and in you. Most are harmless or helpful. Bacteria in your tummy help digest food.\nA few kinds can make us sick, which is why we wash our hands.',
     'There are more bacteria in your body than there are people on Earth.', 'bacteria'),
  ex('🐻', 'Tardigrades', 'Water bears',
     'Tardigrades are tiny eight-legged animals, smaller than a grain of sand, that live in moss and water. They look like chubby bears.\nThey can survive freezing, boiling, and even a trip to outer space by drying up and waiting.',
     'Tardigrades have been found everywhere from mountaintops to the deep sea.'),
  ex('❄️', 'Snowflake Up Close', 'Ice crystals',
     'Under a microscope, snowflakes show beautiful six-sided patterns. Each one grows a little differently as it falls through the cloud, so no two look exactly alike.',
     'Wilson Bentley, a farmer in Vermont, USA, photographed over 5,000 snowflakes through a microscope.'),
  ex('🌼', 'Pollen', 'Flower dust',
     'Pollen grains are tiny specks made by flowers. Under a microscope, some are spiky balls, some look like footballs and some have little air bags to float on the wind.',
     'Scientists can tell which plants grew long ago by finding old pollen buried in mud.', 'plant'),
  ex('🧬', 'DNA', 'The recipe of life',
     'Inside cells is DNA, a long, twisty molecule shaped like a spiral ladder. DNA holds the instructions for how a living thing grows. It is why you might have your family\'s eyes or hair colour.',
     'If you uncoiled all the DNA in one of your cells, it would be about 2 metres long.', 'cell'),
  ex('🟢', 'Diatoms', 'Glass jewels of the sea',
     'Diatoms are tiny algae that live in water and build shells out of glass. Under a microscope they look like jewels: stars, circles, boats and triangles.\nThey make a lot of the oxygen we breathe.',
     'Diatoms and other tiny ocean plants make roughly half of the oxygen on Earth.', 'ocean'),
])

# An example of each art style (sd/www/data/museums/img/, from Wikimedia Commons: see
# sd/licenses/THIRD_PARTY_NOTICES.md for where each came from and its licence).
for e, (f, cap) in zip(M['art']['exhibits'], [
        ('art-cave', 'Handprints in the Cave of the Hands, Argentina, made more than 9,000 years ago'),
        ('art-mosaic', None),   # a real photo with labels, set below
        ('art-impressionism', '"Impression, Sunrise" by Claude Monet, 1872'),
        ('art-swirls', '"The Starry Night" by Vincent van Gogh, 1889'),
        ('art-mask', 'A carnival mask from Venice, Italy'),
        ('art-abstract', '"Composition VIII" by Wassily Kandinsky, 1923'),
        ('art-sculpture', 'Moai statues on Easter Island (Rapa Nui)')]):
    if cap: e['img'] = {'u': f'data/museums/img/{f}.webp', 't': cap}
# The mosaic is a photo from tools/fetch_photos.py, close enough to zoom in on its pieces.
M['art']['exhibits'][1]['img'] = {'u': 'data/photos/art-mosaic.webp', 't': 'A partridge in a Roman floor mosaic', 'spots': [
    ['Tiny pieces', 0.2, 0.1, 'Every little square is a piece of stone, called a tessera. Zoom in to see them.'],
    ['Partridge', 0.45, 0.5, 'Stones in greens, greys and browns, laid in curving rows, make the shape and feathers of the bird.'],
    ['Plants', 0.71, 0.6, 'Thin lines of green stones make the leaves.'],
    ['Border', 0.11, 0.6, 'A ring of red and black stones frames the picture.']]}

# Real photos for the Explore museums (sd/www/data/photos/, made by tools/fetch_photos.py; credits in
# sd/licenses/PHOTO_CREDITS.md). Each exhibit's photo opens in the drag-and-zoom viewer, with numbered
# spots: (label, x, y, what it is), x and y from 0 to 1 across the photo. Exhibits in the same order as above.
PHOTO = {
  'dinosaurs': [
    ('dino-dig', 'A Camarasaurus skull, still in the rock at Dinosaur National Monument, USA', [
      ('Skull', 0.45, 0.4, 'The skull of a long-necked dinosaur, left in the rock where it was found.'),
      ('Teeth', 0.55, 0.72, 'Its teeth were shaped like spoons, for stripping leaves off branches.')]),
    ('dino-trex', 'A Tyrannosaurus rex skeleton in a museum', [
      ('Teeth', 0.15, 0.33, 'T. rex teeth were as long as bananas, with jagged edges like a steak knife.'),
      ('Ribs', 0.6, 0.35, 'A huge rib cage held its big heart and lungs.'),
      ('Strong legs', 0.56, 0.74, 'Big, strong back legs carried all that weight. It walked on its toes, like a bird.'),
      ('Long tail', 0.86, 0.2, 'The heavy tail balanced the big head, like a seesaw.')]),
    ('dino-sauropods', 'A Giraffatitan skeleton, once called Brachiosaurus, in Berlin, Germany', [
      ('Long neck', 0.62, 0.3, 'Its neck was so long it could reach leaves as high as a four-storey building.'),
      ('Legs', 0.55, 0.75, 'Legs like tree trunks held up its huge weight.')]),
    ('dino-armour', 'A herd of Triceratops skeletons in a museum', [
      ('Frill', 0.27, 0.28, 'The bony frill may have protected its neck, and helped Triceratops show off to each other.'),
      ('Horns', 0.12, 0.45, 'Two long horns above the eyes, and a short one on the nose.'),
      ('Beak', 0.2, 0.78, 'A sharp beak, like a parrot\'s, snipped tough plants.'),
      ('Another one', 0.85, 0.25, 'Triceratops probably lived in groups, like these skeletons.')]),
    ('dino-feathers', 'Archaeopteryx in stone: the Berlin specimen', [
      ('Wing feathers', 0.25, 0.12, 'Look for the outline of long feathers pressed into the stone around the wings.'),
      ('Legs', 0.65, 0.65, 'It had legs and toes like a small dinosaur.'),
      ('Bony tail', 0.3, 0.82, 'Unlike birds today, it had a long bony tail with feathers along both sides.')]),
    ('dino-goodbye', 'Layers of rock in Alberta, Canada, from around the time the dinosaurs died out', [
      ('Layers of rock', 0.25, 0.3, 'Each stripe is mud and sand laid down long ago. Dinosaur fossils are found in the lower layers, but not in the ones above.')]),
    ('dino-sea', 'A plesiosaur skeleton in a museum', [
      ('Flippers', 0.3, 0.3, 'Four big flippers rowed it through the water.'),
      ('Long neck', 0.75, 0.78, 'A long neck to snap up fish.')]),
    ('dino-babies', 'A nest of fossil dinosaur eggs at Indroda, India', [
      ('Egg', 0.53, 0.47, 'Each round shape is a dinosaur egg, turned to stone.'),
      ('Broken shell', 0.33, 0.78, 'You can see the inside where the shell has broken open.')]),
  ],
  'storms': [
    ('storm-clouds', 'Fair-weather cumulus clouds over a meadow', [
      ('Puffy top', 0.6, 0.32, 'Cumulus clouds are heaps of tiny water droplets, carried up by warm, rising air.'),
      ('Flat bottom', 0.3, 0.47, 'The flat base is where rising air has cooled enough for droplets to form.')]),
    ('storm-thunder', 'A thundercloud (cumulonimbus) over Warsaw, Poland', [
      ('Anvil top', 0.5, 0.15, 'When the cloud reaches the top of the weather layer, it can\'t rise any more and spreads out flat, like an anvil.'),
      ('Tower', 0.5, 0.45, 'Warm, wet air shoots upwards here, faster than a lift.'),
      ('City', 0.55, 0.88, 'Look how small the buildings are next to the cloud!')]),
    ('storm-lightning', 'Lightning over the sea at Port-la-Nouvelle, France', [
      ('Lightning', 0.13, 0.45, 'A giant spark between the cloud and the ground. It is hotter than the surface of the Sun.'),
      ('Storm clouds', 0.5, 0.2, 'Ice and water bump around inside the cloud and build up electricity.'),
      ('Lighthouse', 0.16, 0.6, 'Tall things get hit most often, so lighthouses have lightning rods.')]),
    ('storm-tornado', 'A tornado in Manitoba, Canada, in 2007', [
      ('Funnel', 0.5, 0.45, 'A spinning column of air reaching down from the storm cloud.'),
      ('Dust cloud', 0.53, 0.75, 'Where the tornado touches the ground, it whips up dust and dirt.'),
      ('Storm cloud', 0.2, 0.15, 'Tornadoes grow under big, spinning thunderstorms.')]),
    ('storm-hurricane', 'Hurricane Florence seen from the International Space Station in 2018', [
      ('The eye', 0.5, 0.37, 'The middle of a hurricane is calm and often clear, while the strongest winds whirl all around it.'),
      ('Rain bands', 0.75, 0.62, 'Long spirals of thunderstorms swirl around the eye.'),
      ('Space station', 0.1, 0.3, 'This photo was taken by astronauts on the space station, about 400 km up.')]),
    ('storm-hail', 'A big hailstone cut in half', [
      ('Ice layers', 0.62, 0.45, 'Each ring of ice formed on another trip up and down inside the storm cloud.'),
      ('Ruler', 0.15, 0.82, 'The ruler shows how big it is.')]),
    ('storm-rainbow', 'A double rainbow in Alaska, USA', [
      ('Rainbow', 0.5, 0.12, 'Red is always on the outside of the main rainbow.'),
      ('Person', 0.5, 0.65, 'The Sun is behind the photographer, shining on the rain in front.')]),
    ('storm-safety', 'A weather radar under storm clouds', [
      ('Radar dome', 0.53, 0.76, 'Inside the dome, a dish spins round sending out radio waves. They bounce off rain, so forecasters can see storms coming.'),
      ('Storm clouds', 0.5, 0.3, 'Dark clouds building up: time to head indoors!')]),
  ],
  'caves': [
    ('cave-made', 'Gypsum "chandeliers" in Lechuguilla Cave, USA', [
      ('Crystals', 0.3, 0.35, 'These white crystals grew slowly from minerals in the cave water.')]),
    ('cave-stalactites', 'Stalactites, stalagmites and columns in a cave', [
      ('Stalactites', 0.68, 0.25, 'Stalactites hang tight to the ceiling.'),
      ('Stalagmites', 0.55, 0.72, 'Stalagmites grow up from the ground.'),
      ('Column', 0.28, 0.48, 'Where one grows down and another grows up, they can meet and make a column.')]),
    ('cave-son-doong', 'Son Doong cave in Vietnam', [
      ('Hole in the roof', 0.5, 0.22, 'Where the roof fell in long ago, sunlight pours into the cave.'),
      ('Jungle', 0.5, 0.45, 'Trees grow inside the cave, under the hole in the roof.'),
      ('Explorers', 0.75, 0.7, 'The tiny people show how gigantic the cave is.')]),
    ('cave-glowworms', 'Glowworm threads in New Zealand', [
      ('Glowworm', 0.45, 0.33, 'The glowworm hangs up here and glows to attract insects.'),
      ('Sticky threads', 0.35, 0.6, 'Threads covered in drops of glue catch insects that fly towards the light.')]),
    ('cave-creatures', 'A greater horseshoe bat asleep in a cave, wrapped up in its wings', [
      ('Nose leaf', 0.5, 0.62, 'The horseshoe-shaped flap round its nose aims the squeaks it uses to find its way in the dark.'),
      ('Wings', 0.6, 0.8, 'Its wings are skin stretched between very long finger bones. Asleep, it wraps them round itself like a cloak.')]),
    ('cave-crystals', 'The giant crystals of Naica, Mexico', [
      ('Crystal', 0.6, 0.4, 'Each beam is one single crystal of selenite.'),
      ('Explorer', 0.77, 0.75, 'Look how small the explorer is next to the crystals!')]),
    ('cave-ice', 'An ice cave in the Perito Moreno glacier, Argentina', [
      ('Ice cave', 0.65, 0.8, 'Water has melted a tunnel into the bottom of the glacier.'),
      ('Glacier', 0.5, 0.3, 'The glacier is a river of ice, slowly sliding down from the mountains.')]),
    ('cave-explorers', 'A caver squeezing through a cave', [
      ('Helmet light', 0.4, 0.42, 'A light on the helmet leaves both hands free for climbing.'),
      ('Crystals', 0.85, 0.12, 'Delicate crystals: cavers are careful never to touch them.')]),
  ],
  'kitchen': [
    ('food-japan', 'A bento box', [
      ('Rice', 0.3, 0.68, 'Rice fills the biggest part of the box.'),
      ('Fish', 0.6, 0.27, 'A piece of grilled fish.'),
      ('Pickles', 0.85, 0.75, 'Colourful pickled vegetables.')]),
    ('food-mexico', 'Tacos in Mexico', [
      ('Tortilla', 0.85, 0.65, 'A soft, flat corn bread wrapped round the filling.'),
      ('Lime', 0.3, 0.78, 'A squeeze of lime makes it zingy.'),
      ('Salsa', 0.1, 0.07, 'Salsa: a spicy sauce.')]),
    ('food-india', 'Three kinds of lentils, used to make dal', [
      ('Red lentils', 0.75, 0.35, 'Red lentils turn soft and golden when they cook.'),
      ('Green lentils', 0.4, 0.75, 'Green and brown lentils keep their shape better.')]),
    ('food-france', 'Baguettes in a bakery in Paris', [
      ('Baguette', 0.5, 0.4, 'A long, thin loaf with a crispy crust. Lots of French families buy one fresh every day.')]),
    ('food-ethiopia', 'Injera with eight kinds of stew', [
      ('Injera', 0.6, 0.6, 'The big, spongy pancake underneath is the plate and the spoon!'),
      ('Rolled injera', 0.45, 0.85, 'Tear off a piece and scoop up the stew.'),
      ('Salad', 0.47, 0.33, 'A fresh salad in the middle.')]),
    ('food-china', 'Dumplings in Taiwan', [
      ('Dumplings', 0.5, 0.55, 'Little parcels of dough with filling inside.'),
      ('Dipping sauce', 0.15, 0.15, 'Soy sauce for dipping.')]),
    ('food-italy', 'Lots of pasta shapes', [
      ('Ribbons', 0.65, 0.3, 'Long, flat ribbons, like tagliatelle.'),
      ('Spaghetti', 0.15, 0.2, 'Spaghetti means "little strings".'),
      ('Twists', 0.6, 0.85, 'Short shapes catch the sauce.')]),
    ('food-brazil', 'Rice and beans in Brazil', [
      ('Beans', 0.5, 0.3, 'Beans: full of protein to keep you going.'),
      ('Rice', 0.6, 0.45, 'Rice, eaten with beans almost every day.')]),
  ],
  'history': [
    ('hist-stone-age', 'A drawing of a stone hand axe, made by early people', [
      ('Chipped flakes', 0.5, 0.4, 'It was shaped by knocking flakes off a stone with another stone.'),
      ('Sharp edge', 0.25, 0.65, 'The sharp edge could cut meat, wood and animal skins.')]),
    ('hist-farmers', 'Farmers bringing in the harvest, painted on an Egyptian tomb wall about 3,200 years ago', [
      ('Harvesting', 0.56, 0.5, 'This farmer pulls up flax plants by hand. Flax was made into linen cloth, like the white clothes they are wearing.'),
      ('Helping', 0.27, 0.45, 'Whole families worked in the fields together at harvest time.'),
      ('The crop', 0.86, 0.6, 'Rows of flax still growing, waiting to be picked.'),
      ('Picture writing', 0.69, 0.3, 'Egyptian picture writing, called hieroglyphs, names the people in the painting.'),
      ('Orchard', 0.4, 0.88, 'Farmers also grew date palms and fruit trees.')]),
    ('hist-egypt', 'The pyramids of Giza, Egypt', [
      ('Big pyramids', 0.49, 0.25, 'Tombs for kings, built about 4,500 years ago.'),
      ('Small pyramids', 0.25, 0.65, 'Smaller pyramids were built for queens.')]),
    ('hist-greece', 'The Parthenon in Athens, Greece', [
      ('Columns', 0.5, 0.45, 'Rows of tall stone columns hold up the roof.'),
      ('Ruins', 0.4, 0.8, 'Broken stones lie all around: it is about 2,500 years old.')]),
    ('hist-castles', 'The Alcázar of Segovia, a castle in Spain', [
      ('Tower', 0.75, 0.2, 'Tall towers let guards see enemies coming from far away.'),
      ('Thick walls', 0.4, 0.45, 'Thick stone walls kept the people inside safe.'),
      ('Cliff', 0.6, 0.65, 'Built on a cliff, so it was very hard to attack.')]),
    ('hist-explorers', 'Hōkūleʻa, a Polynesian voyaging canoe', [
      ('Sails', 0.6, 0.3, 'Big sails catch the wind.'),
      ('Two hulls', 0.5, 0.88, 'Two hulls side by side keep the canoe steady on big waves.'),
      ('Crew', 0.35, 0.75, 'The crew steer by the stars, waves and birds, without maps or compasses.')]),
    ('hist-machines', 'A factory full of steam-powered looms in 1835', [
      ('Loom', 0.4, 0.7, 'A loom weaves threads into cloth. Steam engines made them run all day.'),
      ('Workers', 0.5, 0.55, 'People, even children, worked long hours in the factories.')]),
    ('hist-space', 'Buzz Aldrin on the Moon, photographed by Neil Armstrong in 1969', [
      ('Astronaut', 0.52, 0.36, 'Buzz Aldrin in his spacesuit, which kept him alive with air to breathe.'),
      ('Footprints', 0.3, 0.85, 'Footprints in the Moon dust.'),
      ('Reflection', 0.53, 0.12, 'Look closely at the visor: you can see Neil Armstrong taking the photo!')]),
  ],
}
for key, rows in PHOTO.items():
    for e, (f, cap, spots) in zip(M[key]['exhibits'], rows):
        if os.path.exists(os.path.join(OUT, '..', 'photos', f + '.webp')):
            e['img'] = {'u': f'data/photos/{f}.webp', 't': cap, 'spots': [list(s) for s in spots]}

# Micro World exhibits open the microscope viewer (sd/www/assets/microscope.js).
for e, key in zip(M['micro']['exhibits'], ['pond', 'cells', 'bacteria', 'tardigrade', 'snowflake', 'pollen', 'dna', 'diatoms']):
    e['scope'] = key

M['body'] = dict(title='The Human Body', icon='🫀', tagline='A tour of you, from the inside out.',
  theme=dict(bg='#ffeef0', card='#ffffff', ink='#3d1520', accent='#e0405e'), exhibits=[
  ex('🧠', 'The Brain', 'Your control centre',
     'Your brain controls everything you do: thinking, moving, remembering and dreaming. It sends messages along nerves to your whole body faster than a racing car.',
     'Your brain uses about a fifth of all the energy your body makes.', 'brain'),
  ex('🫀', 'The Heart', 'A tireless pump',
     'Your heart is a muscle about the size of your fist. It pumps blood all around your body through tubes called blood vessels. Put your hand on your chest and feel it beat!',
     'Your heart beats about 100,000 times every day.', 'heart'),
  ex('🫁', 'The Lungs', 'Breathe in, breathe out',
     'When you breathe in, your lungs fill with air. Oxygen from the air moves into your blood, and carbon dioxide moves out so you can breathe it away.',
     'If you spread out all the tiny air sacs in your lungs, they would cover about half a tennis court.'),
  ex('🦴', 'The Skeleton', 'Your frame',
     'Your bones hold you up, protect your insides and let you move. Adults have 206 bones. Babies are born with nearly 300, and some join together as they grow.',
     'The smallest bone, in your ear, is about the size of a grain of rice.', 'bones'),
  ex('💪', 'Muscles', 'Move it!',
     'You have more than 600 muscles. They pull on your bones to make you move. Muscles in your face help you smile, and your heart is a muscle too.',
     'It takes about 17 muscles to smile.'),
  ex('🍎', 'The Food Journey', 'Digestion',
     'Food goes from your mouth down a tube to your stomach, where it gets mashed with juices. Then it travels through your long, coiled intestines, where the good stuff soaks into your blood.',
     'Your small intestine is about as long as a bus, all folded up inside you.'),
  ex('👀', 'The Senses', 'See, hear, smell, taste, touch',
     'Your eyes, ears, nose, tongue and skin collect information and send it to your brain. Your brain puts it all together so you understand the world.',
     'Your nose can tell apart a huge number of different smells.'),
  ex('🛡️', 'Germ Fighters', 'Your immune system',
     'White blood cells are your body\'s guards. When germs get in, they find them and fight them off. Sleep, healthy food and washing your hands help your guards do their job.',
     'A scab is your body\'s own bandage while new skin grows underneath.', 'bacteria'),
])

M['bugs'] = dict(title='Bug Hall', icon='🐞', tagline='Six legs, eight legs, lots of legs. Meet the creepy-crawlies.',
  theme=dict(bg='#eef7e4', card='#ffffff', ink='#22331a', accent='#4f8f2a'), egg=5, eggAt=1, exhibits=[
  ex('🐜', 'Ants', 'Super-strong teamwork',
     'Ants live in colonies that can have millions of members. Each ant has a job: the queen lays eggs, workers find food and soldiers guard the nest.\nAnts talk by leaving smelly trails called pheromones.',
     'Some ants can carry many times their own body weight.', 'ant'),
  ex('🪲', 'Beetles', 'The biggest bug family',
     'There are more kinds of beetle than any other animal on Earth: about 400,000 known species! They have hard wing covers that protect their flying wings.\nDung beetles roll balls of dung and can steer by the Milky Way at night.',
     'Nearly one in every four known animal species is a beetle.', 'insect'),
  ex('🐝', 'Honeybees', 'The pollinators',
     'Bees visit flowers to collect nectar and pollen. As they go, they carry pollen from flower to flower, which helps plants make fruit and seeds.\nBees tell each other where flowers are by doing a "waggle dance".',
     'To make one jar of honey, bees visit around two million flowers.', 'bee'),
  ex('🦋', 'Butterflies', 'Amazing change',
     'A butterfly starts as an egg, hatches into a caterpillar, builds a chrysalis and comes out with wings. This change is called metamorphosis.\nMonarch butterflies fly thousands of kilometres between Canada and Mexico.',
     'Butterflies taste with their feet!', 'butterfly'),
  ex('🕷️', 'Spiders', 'Not insects!',
     'Spiders have eight legs, not six, so they are not insects: they are arachnids. They spin silk to make webs, wrap food and even fly on the wind.\nSpider silk is incredibly strong for how thin it is.',
     'Baby spiders can travel hundreds of kilometres by floating on silk threads. This is called ballooning.'),
  ex('🦗', 'Crickets and Grasshoppers', 'Insect music',
     'Crickets sing by rubbing their wings together. Grasshoppers rub their legs against their wings. Their "ears" are on their legs or bellies!',
     'You can estimate the temperature by counting how often a cricket chirps: they chirp faster when it is warmer.'),
  ex('✨', 'Fireflies', 'Living lights',
     'Fireflies are beetles that make light in their bellies. They flash patterns to find each other. In some places, thousands of fireflies flash together at the same time.',
     'Firefly light makes almost no heat, so it is called "cold light".'),
  ex('🪳', 'Stick Insects and Mantises', 'Masters of disguise',
     'Stick insects look like twigs, and leaf insects look like leaves. Praying mantises can be green like grass or pink like orchid flowers.\nHiding in plain sight is called camouflage.',
     'Some stick insects are longer than your forearm.', 'insect'),
])

M['inventions'] = dict(title='Inventors’ Workshop', icon='💡', tagline='Every clever thing started as somebody saying "what if...?"',
  theme=dict(bg='#fff8d6', card='#ffffff', ink='#2c2612', accent='#d68f00'), exhibits=[
  ex('🛞', 'The Wheel', 'About 5,500 years ago',
     'The wheel was first used for making pots before it was used on carts. With wheels and axles, people could move heavy loads much more easily.',
     'Wheels came quite late! People had boats, music and farming before wheels.', 'wheel'),
  ex('📜', 'Writing', 'Remembering on purpose',
     'Writing was invented about 5,000 years ago in Mesopotamia, with marks pressed into clay. Now ideas could be kept for later and sent far away.',
     'The earliest writing was mostly used for counting things like sheep and grain.'),
  ex('🖨️', 'The Printing Press', 'Books for everyone',
     'Around 1440, Johannes Gutenberg built a printing press with movable metal letters. Books could be made quickly and cheaply, so many more people learned to read.\nEven earlier, printers in China and Korea printed with wooden blocks and movable type.',
     'Before printing, every book had to be copied by hand, which could take months.'),
  ex('💡', 'The Light Bulb', 'Light at the flick of a switch',
     'Many inventors worked on electric light. In the late 1800s, Joseph Swan and Thomas Edison made bulbs that lasted long enough for homes.\nToday LED lights use much less electricity.',
     'An LED bulb can last more than 20 times longer than an old bulb.', 'electricity'),
  ex('☎️', 'The Telephone', 'Voices through wires',
     'In 1876 Alexander Graham Bell made the first telephone call. Today phones fit in your pocket and can send pictures around the world in seconds.',
     'Bell\'s first words on the phone were "Mr. Watson, come here, I want to see you."'),
  ex('✈️', 'The Aeroplane', 'Flying machines',
     'In 1903, Orville and Wilbur Wright made the first powered aeroplane flight. It lasted 12 seconds. Today, big planes carry hundreds of people across oceans.',
     'The Wright brothers\' first flight was shorter than the wingspan of a modern jumbo jet.'),
  ex('💻', 'The Computer', 'Thinking machines',
     'Early computers filled whole rooms. Ada Lovelace wrote what many call the first computer program in the 1840s, for a machine that was never finished.\nNow computers are in phones, cars, washing machines, and even this kinderweb box!',
     'The computer that helped land astronauts on the Moon was much less powerful than a modern calculator.', 'computer'),
  ex('🩹', 'Medicine Inventions', 'Keeping us well',
     'Vaccines teach your body to fight germs. Antibiotics like penicillin, discovered by Alexander Fleming in 1928, kill harmful bacteria. Simple inventions like soap save millions of lives.',
     'Fleming discovered penicillin by accident, when mould grew on a dish he had left out.', 'bacteria'),
])

M['games'] = dict(title='Pixel Past', icon='🕹️', tagline='PRESS START. From blips on a screen to whole worlds.',
  theme=dict(bg='#0b0420', card='#160a35', ink='#e9e4ff', accent='#ff3df2', style='neon'), exhibits=[
  ex('🎾', 'The First Bleeps', '1958 and 1972',
     'In 1958, a scientist named William Higinbotham made a tennis game on a laboratory screen for visitors. In 1972, an arcade game of table tennis with two paddles and a dot became a huge hit.',
     'Early game machines had no pictures stored inside: the dots were drawn by the circuits themselves.', 'video-game'),
  ex('👾', 'The Arcade Age', 'Late 1970s and 1980s',
     'Arcades were rooms full of big game cabinets. You put in a coin and tried to beat the high score. Space shooters and maze games had players lining up.',
     'High-score tables let players type just three letters for their name.'),
  ex('📺', 'Games at Home', 'Consoles',
     'Game consoles plugged into the family TV. Games came on cartridges, plastic cases with chips inside. Now the arcade could be in your living room.',
     'Some early cartridges held less information than a single photo on a phone today.'),
  ex('🟩', 'Pixels', 'Tiny squares',
     'Early game characters were made of a few chunky squares called pixels. Artists had to show a whole hero with just a few colours in a small grid. That chunky look is called pixel art.',
     'Pixel art is still popular, and some new games are made in that style on purpose.', 'computer'),
  ex('🎮', 'Handhelds', 'Games in your pocket',
     'Handheld game machines let you play anywhere: in the car, on a trip, under the covers. Early ones had small green-and-black screens and ran on AA batteries.',
     'Some handhelds could run for over 10 hours on four AA batteries.'),
  ex('🧊', 'The Third Dimension', 'The 1990s',
     'In the 1990s, games started using 3D shapes called polygons. Players could run around whole worlds and move the camera.',
     'The first 3D characters were made from just a few hundred triangles.'),
  ex('🌐', 'Playing Together', 'Online and side by side',
     'Games became a way to play with friends, from two players on one couch to whole teams. Building games let players create their own worlds block by block.',
     'Many game makers started as kids who made their own simple games.'),
  ex('🛠️', 'You Can Make Games', 'Game designers',
     'Games are made by artists, musicians, writers and programmers working together. You can start by drawing your own game level on paper, or by making up rules for a game with friends.',
     'Board games are thousands of years old: the Royal Game of Ur was played in Mesopotamia over 4,000 years ago.'),
])

M['plants'] = dict(title='Plant Power', icon='🌱', tagline='They make their own food from sunlight. What else can plants do?',
  theme=dict(bg='#e8f5e1', card='#ffffff', ink='#1f3317', accent='#3f8a2e'), exhibits=[
  ex('🌱', 'Seeds', 'From tiny to tall',
     'A seed is a baby plant packed with food, inside a tough coat. Give it water, warmth and air and it wakes up: a root pushes down and a shoot pushes up towards the light.\nSeeds travel to new places on the wind, in water, stuck to fur, or inside animals that eat fruit.',
     'Some lotus seeds have sprouted after more than 1,000 years.', 'seed'),
  ex('☀️', 'Leaves', 'Food from sunlight',
     'Leaves are a plant\'s kitchen. They use sunlight to turn water and a gas from the air, carbon dioxide, into sugar for food. This is called photosynthesis.\nWhile they do it, they give out oxygen, the gas we breathe.',
     'The green colour comes from chlorophyll, which soaks up the sunlight.', 'plant'),
  ex('🌸', 'Flowers', 'Bright on purpose',
     'Flowers are how many plants make seeds. Their colours and smells invite bees, butterflies and birds, which carry pollen from flower to flower. This is called pollination.\nOnce a flower is pollinated, it can grow seeds, often inside a fruit.',
     'Some flowers have patterns only bees can see, like landing lights pointing to the nectar.', 'flower'),
  ex('🌳', 'Giant Trees', 'The biggest living things',
     'Trees are plants with a woody trunk that grows a little thicker every year. Giant sequoias in California can be taller than a 25-storey building.\nCount the rings in a cut trunk and you can tell how old the tree was.',
     'Some giant sequoias are more than 3,000 years old.', 'tree'),
  ex('🌵', 'Cactuses', 'Water savers',
     'Cactuses live in deserts where it hardly ever rains. Their fat stems store water, and their leaves are spines, which lose almost no water and keep hungry animals away.',
     'A big saguaro cactus can soak up hundreds of litres of water after one storm.', 'desert'),
  ex('🪤', 'Plants That Eat Bugs', 'Snap!',
     'Venus flytraps grow where the soil has little food in it, so they catch insects instead. When a bug touches the tiny hairs inside a trap twice, the trap snaps shut.',
     'A flytrap trap closes in about a tenth of a second.', 'plant'),
  ex('🍄', 'Fungi', 'Not plants at all!',
     'Mushrooms are fungi. They don\'t make food from sunlight like plants do. They feed on dead leaves and wood, and turn them back into soil.\nMost of a fungus is hidden underground: a web of thin threads.',
     'Some fungi glow in the dark.', 'mushroom'),
  ex('🌾', 'Plants We Eat', 'Every meal',
     'Bread, rice, pasta, fruit and vegetables all come from plants. Rice feeds more people than any other plant and grows in flooded fields called paddies.\nEven chocolate comes from the seeds of the cacao tree.',
     'A strawberry wears its seeds on the outside: about 200 of them.', 'seed'),
])

M['fossils'] = dict(title='Fossil Hunters', icon='🐚', tagline='Clues in stone from life long, long ago.',
  theme=dict(bg='#f1e7d6', card='#fffaf1', ink='#3a2c1c', accent='#9a6a2f'), exhibits=[
  ex('🪨', 'How Fossils Form', 'Turned to stone',
     'When a plant or animal dies and is quickly buried in mud or sand, its hard parts can last. Over millions of years, minerals from water seep in and slowly turn them to stone.\nMost living things never become fossils, so every fossil is lucky to exist.',
     'The oldest fossils are about 3.5 billion years old: mats left by tiny microbes.', 'fossil'),
  ex('🐚', 'Ammonites', 'Spiral shells',
     'Ammonites were sea animals related to squid and octopuses. They lived inside coiled shells and swam in the seas for over 300 million years, then died out with the dinosaurs.',
     'Some ammonite shells were as wide as a car tyre is tall.', 'fossil'),
  ex('🦐', 'Trilobites', 'Old bugs of the sea',
     'Trilobites crawled on the sea floor long before the dinosaurs. They had hard shells in three parts and some of the first really good eyes, made of crystal.\nThey could roll up into a ball, like a woodlouse.',
     'There were more than 20,000 kinds of trilobite.', 'fossil'),
  ex('🦶', 'Footprints', 'Fossils of what animals did',
     'Some fossils are not bodies at all, but tracks, burrows and even droppings. Dinosaur footprints show how they walked, how fast they went, and whether they travelled in groups.',
     'Fossil dung has a name: coprolite.', 'dinosaur'),
  ex('🟠', 'Amber', 'Trapped in sticky resin',
     'Amber is tree resin that hardened over millions of years. Insects, spiders, feathers and even tiny lizards got stuck in the sticky resin and were kept perfectly, right down to the hairs on their legs.',
     'Some amber is about 100 million years old, from the time of the dinosaurs.', 'fossil'),
  ex('🌲', 'Stone Trees', 'Petrified wood',
     'When fallen trees were buried, minerals slowly replaced the wood, cell by cell. The result is wood made of stone, often in bright colours, still showing its rings and bark.',
     'Petrified Forest National Park in the USA is full of stone logs 225 million years old.', 'tree'),
  ex('🦈', 'Megalodon', 'Teeth as big as your hand',
     'Megalodon was a giant shark that lived until about 3 million years ago. Its skeleton was soft cartilage, which rarely fossilises, so we know it mostly from its huge teeth.',
     'Sharks grow new teeth all their lives, so one shark could leave thousands of fossil teeth.', 'shark'),
  ex('👩‍🔬', 'Mary Anning', 'A famous fossil hunter',
     'Mary Anning searched the crumbling cliffs of Lyme Regis in England 200 years ago. As a girl she helped find the first complete ichthyosaur skeleton, a sea reptile, and later found many more.\nScientists of her time often didn\'t let women join in, but they came to her to learn.',
     'The tongue-twister "She sells seashells on the seashore" may be about Mary Anning.', 'fossil'),
])

M['biomes'] = dict(title='Biomes of the World', icon='🌍', tagline='Hot, cold, wet or dry: every kind of home on Earth.',
  theme=dict(bg='#e2f2f1', card='#ffffff', ink='#14302e', accent='#24807a'), exhibits=[
  ex('🌴', 'Rainforest', 'Hot, wet and packed with life',
     'Tropical rainforests grow near the equator, where it is warm all year and rains almost every day. More kinds of plants and animals live here than anywhere else on land.\nThe tall treetops make a roof called the canopy, full of monkeys, birds and frogs.',
     'The Amazon rainforest is about as big as Australia.', 'rainforest'),
  ex('🏜️', 'Desert', 'Very little rain',
     'A desert is a place that gets very little rain. Many are hot in the day and cold at night. Plants and animals there are experts at saving water: camels, for example, can go days without drinking.',
     'Antarctica is a desert too: it hardly ever snows there.', 'desert'),
  ex('🧊', 'Tundra', 'Frozen ground',
     'Tundra is cold, flat land in the far north. Just under the surface the ground stays frozen all year, so trees can\'t grow. In the short summer, mosses and tiny flowers cover it, and caribou come to eat.',
     'In the tundra summer, the Sun doesn\'t set for weeks.', 'snow'),
  ex('🌲', 'Taiga', 'The great northern forest',
     'The taiga is a huge forest of pine, spruce and fir trees that circles the top of the world, across Canada, Scandinavia and Russia. Winters are long and snowy. Moose, wolves, bears and lynx live here.',
     'The taiga is the biggest forest on land.', 'tree'),
  ex('🦓', 'Savanna', 'Grass with a few trees',
     'Savannas are warm grasslands dotted with trees, with a wet season and a dry season. In Africa they are home to zebras, elephants, giraffes and lions.\nHerds travel long distances to follow the rain and fresh grass.',
     'Over a million wildebeest walk in a giant loop across the Serengeti every year.', 'giraffe'),
  ex('🍂', 'Temperate Forest', 'Four seasons',
     'Temperate forests have warm summers and cold winters. Trees like oak, maple and beech drop their leaves in autumn and grow new ones in spring. Deer, foxes, owls and squirrels live here.',
     'Leaves change colour in autumn because the green chlorophyll breaks down, showing the yellows and reds underneath.', 'tree'),
  ex('🌾', 'Grassland', 'Seas of grass',
     'Grasslands are wide, open lands where grasses grow but few trees do. They are called prairies in North America and steppes in Asia. Bison, prairie dogs and hawks live on them.\nMuch of the world\'s wheat now grows on old grasslands.',
     'Grass grows from the bottom, not the tip, so it keeps growing when animals nibble it.', 'plant'),
  ex('🐠', 'Coral Reef', 'Rainforests of the sea',
     'Coral reefs grow in warm, clear, shallow seas. Each coral is made of tiny animals that build a stony skeleton. Reefs cover a tiny part of the ocean but are home to about a quarter of all sea creatures.',
     'The Great Barrier Reef in Australia can be seen from space.', 'coral-reef'),
])

# Real photos for the later museums, like PHOTO above (made by tools/fetch_photos.py).
PHOTO2 = {
  'inventions': [
    ('inv-wheel', 'The Ljubljana Marshes Wheel from Slovenia, about 5,200 years old: one of the oldest wooden wheels ever found', [
      ('Wheel', 0.35, 0.25, 'Made from planks of ash wood, joined together and cut into a circle.'),
      ('Axle', 0.62, 0.55, 'The axle, made of oak, joined two wheels under a cart.')]),
    ('inv-writing', 'A clay tablet from Uruk, in today\'s Iraq, about 5,200 years old', [
      ('Picture signs', 0.42, 0.35, 'The earliest writing used little pictures pressed into wet clay with a reed. This tablet is a list of food handed out to workers.'),
      ('Numbers', 0.76, 0.27, 'The round dents are numbers, pressed in with the round end of the reed.')]),
    ('inv-press', "A copy of Johannes Gutenberg's printing press, from the 1450s", [
      ('Big screw', 0.3, 0.33, 'Turning the big screw pressed the paper hard onto inked metal letters.'),
      ('Paper frame', 0.78, 0.45, 'The paper was held in this frame, then folded down over the letters.')]),
    ('inv-bulb', 'A light bulb with a glowing wire inside', [
      ('Filament', 0.45, 0.55, 'A very thin wire that glows white hot when electricity flows through it.'),
      ('Glass', 0.3, 0.25, 'The air is taken out of the glass, so the hot wire doesn\'t burn away.'),
      ('Screw base', 0.45, 0.9, 'The metal base screws into the lamp and brings in the electricity.')]),
    ('inv-telephone', 'A candlestick telephone, about 100 years old', [
      ('Mouthpiece', 0.27, 0.12, 'You spoke into this cone.'),
      ('Earpiece', 0.21, 0.5, 'You held this to your ear to listen.'),
      ('Dial', 0.3, 0.83, 'Turn the dial for each number to choose who to call.')]),
    ('inv-plane', 'The first aeroplane flight, by the Wright brothers, 17 December 1903', [
      ('Wright Flyer', 0.5, 0.36, 'Orville Wright lay on the bottom wing to steer. The first flight lasted 12 seconds.'),
      ('Wilbur', 0.92, 0.47, 'His brother Wilbur ran alongside to watch.')]),
    ('inv-computer', 'Part of ENIAC, one of the first electronic computers, built in 1945', [
      ('Panels', 0.55, 0.55, 'ENIAC filled a whole room with panels like these, full of switches and glowing tubes.'),
      ('Cables', 0.88, 0.72, 'To give ENIAC a new job, people moved its cables around by hand.')]),
    ('inv-medicine', 'Alexander Fleming, who discovered penicillin, in his laboratory', [
      ('Fleming', 0.33, 0.25, 'Alexander Fleming was a doctor who studied germs.'),
      ('Dish', 0.62, 0.5, 'He grew bacteria in flat glass dishes. Mould on one of them led to penicillin.')]),
  ],
  'bugs': [
    ('bug-ants', 'A red ant on a flower', [
      ('Head', 0.33, 0.38, 'Ants smell and touch with their antennae, and talk to each other with smells.'),
      ('Six legs', 0.57, 0.68, 'Like all insects, ants have six legs.')]),
    ('bug-beetles', 'A stag beetle', [
      ('Jaws', 0.5, 0.2, 'These big "antlers" are jaws. Male stag beetles use them to wrestle.'),
      ('Wing cases', 0.5, 0.7, 'Hard wing cases cover and protect the beetle\'s flying wings.')]),
    ('lk-bee', 'A honeybee collecting pollen', [
      ('Pollen basket', 0.62, 0.45, 'Bees pack pollen onto their back legs to carry it home.'),
      ('Fuzzy hairs', 0.45, 0.3, 'Pollen sticks to the bee\'s fuzzy hairs.'),
      ('Wings', 0.7, 0.12, 'Bees beat their wings about 200 times a second, which makes the buzz.')]),
    ('bug-butterflies', 'A monarch butterfly drinking from a passion flower', [
      ('Wings', 0.75, 0.3, 'Orange and black warn birds: monarchs taste horrible.'),
      ('Flower', 0.3, 0.5, 'Butterflies drink sweet nectar through a long tube, like a straw.')]),
    ('bug-spiders', 'A garden spider on its web', [
      ('Body', 0.5, 0.42, 'A cross of white spots on its back gives the garden spider its other name: cross spider.'),
      ('Eight legs', 0.8, 0.78, 'Count them: eight legs, so it is not an insect.'),
      ('Web', 0.15, 0.2, 'The silk comes out of the back of the spider\'s body.')]),
    ('bug-crickets', 'A grasshopper', [
      ('Back legs', 0.62, 0.62, 'Big back legs for jumping, and for making music by rubbing them on the wings.'),
      ('Antennae', 0.1, 0.3, 'Grasshoppers have short antennae; crickets have very long ones.'),
      ('Wings', 0.75, 0.48, 'Folded wings, for flying away.')]),
    ('fire-firefly', 'A firefly, which is really a beetle', [
      ('Head shield', 0.42, 0.45, 'A shield covers its head.'),
      ('Tail', 0.82, 0.6, 'The light comes from the end of its belly.')]),
    ('bug-sticks', 'A stick insect on a plant', [
      ('Thin body', 0.45, 0.6, 'Long, thin and green, it looks just like a stem.'),
      ('Legs', 0.25, 0.3, 'When the wind blows, it sways to look like a twig moving in the breeze.')]),
  ],
  'games': [
    ('game-bleeps', 'Tennis for Two, from 1958, played on an oscilloscope screen', [
      ('Ball', 0.55, 0.4, 'The ball was a dot of light bouncing over the net.'),
      ('Knobs', 0.08, 0.25, 'Players had a box each with a knob and a button to hit the ball.')]),
    ('game-arcade', 'An arcade game cabinet', [
      ('Screen', 0.5, 0.28, 'The game showed on a big screen inside the cabinet.'),
      ('Controls', 0.5, 0.45, 'A joystick and buttons, and a slot for coins underneath.')]),
    ('game-home', 'The Magnavox Odyssey, the first home game console, from 1972', [
      ('Console', 0.6, 0.35, 'It plugged into a TV and drew simple white squares and lines.'),
      ('Controller', 0.15, 0.55, 'Each player turned knobs to move.')]),
    ('game-pixels', 'Close up, a picture on a screen is made of tiny squares', [
      ('Pixels', 0.85, 0.4, 'Zoom in on a screen and lines become steps of tiny squares: pixels.')]),
    ('game-handheld', 'A handheld game console with two screens', [
      ('Screens', 0.55, 0.3, 'Two screens; the bottom one could be touched.'),
      ('Buttons', 0.7, 0.65, 'Buttons for your thumbs.')]),
    ('game-3d', 'A dolphin made of flat triangles, called polygons', [
      ('Triangles', 0.5, 0.4, 'Lots of small flat shapes joined together make a 3D shape a computer can draw.')]),
    ('game-together', 'Thousands of players at a LAN party in Sweden, 2004', [
      ('Players', 0.5, 0.75, 'Players bring their own computers and connect them together to play.'),
      ('Screens', 0.5, 0.3, 'Every light is a screen: this hall held thousands of players.')]),
    ('game-make', 'People making games together at a game jam', [
      ('Laptop', 0.55, 0.45, 'Programmers write the code that makes a game work.'),
      ('Game pieces', 0.4, 0.82, 'Many games start as paper and card versions, to test the rules.')]),
  ],
  'plants': [
    ('plant-seeds', 'Sunflower seeds sprouting in a pot', [
      ('Seed coat', 0.48, 0.19, 'The empty seed shell, pushed up as the shoot grows.'),
      ('Shoot', 0.62, 0.45, 'The shoot grows up towards the light.'),
      ('Soil', 0.45, 0.82, 'Roots grow down into the soil to find water.')]),
    ('plant-leaves', 'A leaf from a lime tree', [
      ('Veins', 0.4, 0.45, 'Veins carry water into the leaf and food out, like pipes.'),
      ('Stalk', 0.52, 0.88, 'The stalk joins the leaf to the plant.')]),
    ('plant-flowers', 'A hibiscus flower', [
      ('Petals', 0.55, 0.65, 'Big bright petals invite insects and birds.'),
      ('Pollen', 0.13, 0.43, 'The yellow tips are covered in pollen.'),
      ('Bud', 0.53, 0.1, 'A flower bud, waiting to open.')]),
    ('plant-trees', 'A giant sequoia tree in California', [
      ('Trunk', 0.5, 0.6, 'Its trunk can be wider than a car is long.'),
      ('Bark', 0.5, 0.88, 'Thick, spongy bark protects it from forest fires.')]),
    ('plant-cactus', 'Saguaro cactuses in the Sonoran Desert, USA', [
      ('Stem', 0.66, 0.45, 'The fat stem folds like an accordion and swells up to store water.'),
      ('Arms', 0.4, 0.38, 'A saguaro only grows arms when it is about 50 to 75 years old.'),
      ('Desert', 0.3, 0.88, 'Dry, rocky ground where it hardly ever rains.')]),
    ('plant-flytrap', 'A Venus flytrap, open and waiting', [
      ('Trap', 0.5, 0.45, 'Two halves that snap shut when an insect touches the hairs inside.'),
      ('Spikes', 0.15, 0.35, 'The spiky edges lock together like the bars of a cage.')]),
    ('plant-fungi', 'Fly agaric mushrooms in a forest', [
      ('Cap', 0.25, 0.25, 'A red cap with white spots. It is poisonous: never touch wild mushrooms!'),
      ('Young mushroom', 0.2, 0.85, 'A young one, just pushing up out of the ground.')]),
    ('plant-food', 'Rice terraces in the Philippines', [
      ('Terraces', 0.5, 0.75, 'Steps cut into the hills make flat, flooded fields for growing rice.'),
      ('Mountains', 0.5, 0.2, 'People have farmed these mountains for hundreds of years.')]),
  ],
  'fossils': [
    ('fos-form', 'A fossil fish, about 50 million years old', [
      ('Fish', 0.4, 0.45, 'This fish was buried in mud at the bottom of a lake, which turned to stone.'),
      ('Fins', 0.85, 0.35, 'You can still see its tail and fins.'),
      ('Ruler', 0.6, 0.85, 'The ruler shows it is about 10 centimetres long.')]),
    ('fos-ammonite', 'A fossil ammonite shell', [
      ('Spiral', 0.5, 0.45, 'The animal lived in the newest, biggest part of the shell, at the open end.'),
      ('Ribs', 0.75, 0.3, 'Ribs made the shell stronger.')]),
    ('fos-trilobite', 'A fossil trilobite, about 500 million years old', [
      ('Head', 0.5, 0.15, 'The head shield. Trilobites had eyes made of crystal.'),
      ('Three lobes', 0.25, 0.55, 'Trilobite means "three lobes": a middle part and two sides.'),
      ('Segments', 0.5, 0.6, 'Lots of segments let it bend, and roll up into a ball.')]),
    ('fos-tracks', 'Dinosaur footprints in stone', [
      ('Footprint', 0.4, 0.67, 'A three-toed footprint, left by a meat-eating dinosaur walking on soft mud.'),
      ('More prints', 0.55, 0.35, 'Another print: the dinosaurs kept walking.')]),
    ('fos-amber', 'A spider trapped in amber', [
      ('Spider', 0.45, 0.4, 'A spider caught in sticky resin, millions of years ago.'),
      ('Amber', 0.3, 0.75, 'Hardened tree resin: golden and see-through.')]),
    ('fos-wood', 'A slice of petrified wood', [
      ('Rings', 0.5, 0.3, 'The tree rings are still there, now made of stone.'),
      ('Colours', 0.6, 0.75, 'Minerals such as iron give the bright reds and yellows.')]),
    ('fos-megalodon', 'A model of megalodon jaws, with real fossil teeth', [
      ('Teeth', 0.45, 0.12, 'Each tooth could be as big as your hand.'),
      ('Jaws', 0.1, 0.6, 'The jaws were big enough for a grown-up to stand inside.')]),
    ('fos-anning', 'Mary Anning, painted about 1842', [
      ('Mary', 0.27, 0.2, 'Mary Anning, with her fossil-hunting basket.'),
      ('Dog', 0.75, 0.9, 'Her dog, Tray, came with her on her fossil hunts.')]),
  ],
  'biomes': [
    ('bio-rainforest', 'The Amazon rainforest from above', [
      ('Canopy', 0.5, 0.8, 'The treetops make a thick green roof called the canopy.'),
      ('River', 0.6, 0.62, 'Rivers wind through the forest. The Amazon carries more water than any other river.')]),
    ('bio-desert', 'Sand dunes in a desert', [
      ('Dunes', 0.4, 0.6, 'Wind piles sand into hills called dunes, which slowly move.')]),
    ('bio-tundra', 'Tundra in autumn, in Greenland', [
      ('Low plants', 0.3, 0.6, 'Only low bushes and mosses grow here. In autumn they turn red.'),
      ('Icebergs', 0.4, 0.25, 'Icebergs float in the cold sea nearby.')]),
    ('bio-taiga', 'Taiga forest by a lake', [
      ('Conifers', 0.6, 0.85, 'Pines and spruces keep their needles all winter.'),
      ('Lake', 0.4, 0.45, 'Many lakes were left behind by old glaciers.')]),
    ('bio-savanna', 'Savanna in Tanzania', [
      ('Acacia trees', 0.15, 0.68, 'Flat-topped acacia trees give shade.'),
      ('Elephants', 0.45, 0.63, 'A family of elephants walking by.')]),
    ('bio-temperate', 'A temperate forest in summer', [
      ('Tall trees', 0.45, 0.4, 'Broad-leaved trees, which drop their leaves in autumn.'),
      ('Fallen log', 0.55, 0.85, 'Fallen logs rot and feed the soil, and are homes for beetles and fungi.')]),
    ('bio-grassland', 'Tall-grass prairie in summer', [
      ('Grasses', 0.5, 0.75, 'Grasses with deep roots survive fires and dry summers.'),
      ('Wildflowers', 0.72, 0.5, 'Wildflowers grow among the grasses.')]),
    ('dd-coral-reef', 'A coral reef', [
      ('Starfish', 0.33, 0.7, 'A sea star, moving slowly over the reef.'),
      ('Coral', 0.6, 0.4, 'Coral is made of tiny animals that build stony homes.'),
      ('Fish', 0.6, 0.1, 'Bright fish hide among the corals.')]),
  ],
}
for key, rows in PHOTO2.items():
    for e, (f, cap, spots) in zip(M[key]['exhibits'], rows):
        if f and os.path.exists(os.path.join(OUT, '..', 'photos', f + '.webp')):
            e['img'] = {'u': f'data/photos/{f}.webp', 't': cap, 'spots': [list(s) for s in spots]}

os.makedirs(OUT, exist_ok=True)
for key, m in M.items():
    with open(os.path.join(OUT, key + '.json'), 'w', encoding='utf-8') as f:
        json.dump(m, f, ensure_ascii=False, indent=1)
print('wrote', len(M), 'museums')
