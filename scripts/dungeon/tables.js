// tables.js — the generator's d6 and d66 tables (content unchanged from dungeon_script.js).
// d66 lookups use index (first die - 1) * 6 + (second die - 1); see generator.js for which pair feeds which table.

const ROOM_TYPE_TABLE = [
  'Abbatoir','Animal Pen','Armory','Bakery','Cabinets','Cavern',
  'Tunnel','Cistern','Clothier','Courtyard','Drug Den','Workshop',
  'Gallery','Game Room','Guard Room','Jail','Kitchen','Laboratory',
  'Labyrinth','Latrine','Library','Mechanical Room','Torture Chamber','Mill',
  'Mine','Mushroom Farm','Nursery','Observatory','Orrery','Quarters',
  'Sacresty','Shrine','Storeroom','Tomb','Bridge','Warren',
];

const ROOM_FEATURE_TABLE = [
  'A recent campsite','Altar','Barrels and Crates','Blood Stains','Bones','Brewing Equipment',
  'Chains','Chalk Markings','Collapsing Wall','Misty','Crystal Growth','Dead Adventurer',
  'Dice','Eggs','Food Scent','Fragmentary map on the wall','Furnishings','Glowing Fungus',
  'Herbs','Humble Tools','Impossible Vegetation','Lewd Graffiti','Obscure Writings','Sacred Art',
  'Scrawled Warning',"Scribe's desk, with equipment",'Secret Exit','Sewing tables, a loom, spinning wheels','Sofa','Tapestry',
  'Throne','Trap Door','Underground River','Wall Carvings','Waterfall or Fountain','Wrecked Furniture',
];

const ROOM_SHAPE = ['Dead End','Passage','Fork','Crossroads','Tower','Hall'];
const ROOM_SIZE  = ['Close','Near','Near','Near','Double Near','Far'];

const ENC_TYPES = [
  null,
  {name:'Social',          cls:'enc-social',      kind:'social'},
  {name:'Clue',            cls:'enc-clue',         kind:'clue'},
  {name:'Trap',            cls:'enc-trap',          kind:'trap'},
  {name:'Obstacle',        cls:'enc-obstacle',      kind:'obstacle'},
  {name:'Obstacle & Boon', cls:'enc-opportunity',   kind:'opportunity'},
  {name:'Trap & Boon',     cls:'enc-trapboon',      kind:'trapboon'},
];

const SCORE_TABLE = [
  null, null, null,
  'Cursed or Haunted',
  'Breaking or Broken',
  'Wet or Underwater',
  'Horrifying or Awful',
  'Derelict or Empty',
  'Loud or Bright',
  'Incomplete or Wrong',
  'Changing or Changed',
  'Hungry or In Need',
  'Clean or Perfect',
  'Filthy or Loathsome',
  'Stinking or Slimy',
  'Deceiving or Unreal',
  'Dead or Dying',
  'Impossible or Magical',
  'Blessed or Holy',
];

const SOCIAL_TABLE = [
  'Fighting','Arguing','Chasing','Murdering','Cursing','Guarding',
  'Destroying','Defacing','Mourning','Giving up','somewhere else','Robbing',
  'Bargaining','Begging','Weeping','Dying','Escaping','Sacrificing',
  'Collecting','Organizing','Learning','Planning','left alone','Building',
  'Sleeping','Eating','Cooking','Mending','Tending','Trading',
  'Celebrating','Laughing','Pretending','Competing','Making Out','Sleeping',
];

const CLUE_TABLE = [
  'a burning scent','a rotting scent','a food scent','a dung scent','a vegetal scent','a moldy scent',
  'something recently placed','something recently broken','something recently removed or obviously missing','something exactly like something else in another room','something that can\'t be understood without seeing something in another room','something that belongs in another room',
  'a sound like footsteps','a sound like scraping','a sound like a thud','a sound like metal clanging','a sound like voices','a sound like shouting, or singing',
  'something written','a set of tracks','an obvious sign of struggle','a claw or weapon mark','a strange symbol','a key',
  'something wet','something slimy or oily for some reason','something still hot','something colder than it should be','something that should be locked','something floating or suspended',
  'something out of context','something from another age or culture','something old','something new','something borrowed','something blue',
];

const STATS = ['STR','DEX','CON','INT','WIS','CHA'];

const BOON_TABLE = [
  'Knucklebones','Broken Weapon','Weapon in good repair','Armor Item','Musical Instrument','Dungeon denizen clothing or armor',
  'A barrel of salted meat','d4 rations in good order','1d4 gear items','Shield','Empty Sack','2d20 silver',
  'Gold Medallion','Jewelry','Book','d4 torches','lantern','Gems',
  'filler boon','Art Object','A map!','Gold!','Silver!','filler boon',
  'Blessing: Luck Token','Blessing: Healing','Blessing: Omen','filler boon','filler boon','filler boon',
  'Potion','Potion','Spell Scroll','Spell Scroll','Durable Magic item','Durable Magic item',
];

const OBSTACLE_TABLE = [
  'A river runs through it','A Yawning Chasm blocks your path, too wide to jump.','Anything that stays in this room will quickly get full of lice.','Choking Dust. Easily stirred up','Cliff Face (must be traversed to progress.)','Flooded',
  'Heavily Trafficked Room','Hot Beverage. It\'s clear someone will be back very soon.','Laughing Gas','Magnietic Field. Metal can\'t pass through this room.','Noxious Stench','Contagious Disease. There is an obvious source.',
  'Opening the door to this room dislodges an unstable shelf full of glass. The shattering sound is very loud.','Sticky ooze covers everything','The floor is a Bounce-House','The floor is lava.','The Floor is magically frictionless.','The floor is sharp.',
  'The floor isn\'t real: Hallucinatory Terrain','Weak Floor','Whispers. Staying here will slowly drive you mad.','Wind Tunnel','Very Cold','Very Hot',
  'Crushing','Thick Fog','Smoke','Heavy Stone Door','Regenerating Severed Troll Leg','Angry Prisoner',
  'Evil Runes','Memory Loss','Magical Silence','Magical Darkness','Rubble blocks one exit. It will take an hour without tools to clear.','Inexplicably, it is raining in this room. Equipment will be soaked unless precautions are taken.',
];

const TRAP_TABLE = [
  'Open pit onto deadly spikes. Both sides of the pit are sloped into it and greased up.','Concealed pit into piranha-filled water.','Metal sword audibly humming, hooked up to electric charge.','Green Devil Face with gaping mouth. Anything going into the mouth is annihilated.','A fishing rod propped up and cast into a lake. The rod is covered in fast-acting glue and tension on the line triggers a springboard beneath the victim, casting them into the lake.','A column of light. When a being enters they are frozen, and an evil duplicate of them is conjured. The victim is only freed when the duplicate is killed.',
  'Walls dotted with arrow-slots. Any movement in front of them fires the arrow, but each hole only has one arrow.','Upside-down spiked pit on the ceiling. Gravity is reversed under the pit.','Clusters of bright orange fungus growing on one or more corpses. Any disturbance triggers a deadly spore explosion.','Glass vials of green slime hung from a ceiling, a guard with a crossbow watching from behind a barricade.','Two panes of glass blocking passage, filled with deadly bugs.','Shimmering, thick air that slows all movement down to a quarter of normal. Guards with missile weapons waiting around the corner.',
  'Glossy, friction-less floor and spiked walls.','A metal room filled with crushed remains, visible moving parts to floor, and a sealed door leading forward. Two buttons. One opens the door, the other seals all doors and commences the crushing process.','A peephole blocked up with glass fragments. Breaking the fragments releases a toxic gas.','Giant chomping blade that must be passed through to progress. Visible pressure plate on either side. Blades are triggered when a pressure plate is released, unless the other plate is also depressed. Going slow poses no risk.','Stuck door with a gold snake-head handle. The handle will bite and poison anybody putting their hand near, unless they slip a coin into its mouth, allowing safe passage through the door.','Disguised springboard, launching the victim straight up into the air. There is a hanging bar they can grab to avoid the fall, but weight on the bar triggers the release of giant spiders onto it, and rained down onto anyone below.',
  'Room dusted with a deadly white powder. Any rapid movement disturbs the powder, sending it into the air and then the lungs of anybody breathing nearby. Hidden pressure plate in the center of the room triggers a loud siren, alerting any nearby threats.','Locked door, key visible in a stinky fountain. The liquid is fast-acting acid, the key made from a special resistant ceramic.','Rope bridge primed to split in the middle when the majority of the crossing weight has passed the mid-point. The characters can grab their half of the bridge and climb back up easily enough.','Damp, underwater tunnel with glowing treasure at a visible dead end. A pressure plate halfway through triggers flooding of the tunnel. A normal human could get back to the tunnel exit with breath to spare, but not if they try to grab the treasure first.','Two doors in sequence. First sprays anybody passing through with highly flammable liquid. Second spits out a flash of flame, harmless on its own but enough to ignite the liquid.','Sloped walkway in a freezing cold room. Pressure plate halfway up releases a flood of water down the slope, freezing near instantly.',
  'Haunted pots, audible screaming within, placed on wobbly plinths on an uneven floor. Any sort of weight on the floor is sure to release at least one angry wraith.','Pool of lava, a metal idol partially submerged in the center. It\'s glowing hot, but valuable.','Big metal skull with a gem in its open, toothy mouth. Obviously it bites anything put inside.','Quicksand, just like in cartoons.','Giant spider lair, huge boulders suspended in the highest webs. Too much disturbance might release a boulder, fire will definitely release them all.','Bear trap. Something is trapped in it.',
  'Sealed door with two identical handles on the adjacent wall. One releases snakes from above, the other opens the door.','Hidden jet spraying you with disgusting smelling liquid. Not harmful in itself, but might attract scent-based creatures or warn inhabitants that you\'ve been poking around where you shouldn\'t have.','Pressure plate triggers part of the floor to move down, slowly transporting the victim into the now-visible lair of a horrible monster.','Giant cauldron filled with treasure. Any weight added to the cauldron causes the lid to slam shut and a fire to spark to life underneath it.','Long access ladder, wasp-nest visible - and audible - halfway down.','Room where gravity is reversed for every second entrant. Ceiling by the door is cushioned, but the ladder is out.',
];

// Monster tables: 12 environments, each 36 entries (d66)
const MONSTER_TABLES = {
  'Standard': ['Animated Armor', 'Bandit', 'Beastman', 'Cave Brute', 'Cave Creeper', 'Cloaker', 'Cultist', 'Darkmantle', 'Dragon, Fire', 'Dung Beetle, Giant', 'Gelatinous Cube', 'Gnome, Deep', 'Goblin', 'Golem, Stone', 'Gray Ooze', 'Grick', 'Hag, Weald', 'Hobgoblin', 'Kobold', 'Mimic', 'Naga, Bone', 'Ochre Jelly', 'Ogre', 'Owlbear', 'Purple Worm', 'Roper', 'Shadow', 'Skeleton', 'Spider, Giant', 'Spider, Swarm', 'Stingbat', 'Strangler', 'The Wandering Merchant', 'Troll', 'Violet Fungus', 'Will-O\'-Wisp'],
  'Cave': ['Ankheg','Bat, Giant','Bat, Swarm','Brain Eater','Bulette','Cave Brute','Cave Creeper','Centipede, Giant','Centipede, Swarm','Cloaker','Darkmantle','Dragon, Forest','Drow, Drider','Duergar','Ettercap','Gelatinous Cube','Ghoul','Goblin','Goblin, Boss','Goblin, Shaman','Gray Ooze','Grick','Kobold','Kobold, Sorcerer','Manticore','Mushroomfolk','Ochre Jelly','Orc','Roper','Spider, Giant','Spider, Swarm','Stingbat','The Wandering Merchant','Troll','Violet Fungus','Wyvern'],
  'Tomb': ['Acolyte','Angel, Seraph','Animated Armor','Assassin','Black Pudding','Dragon, Forest','Ghast','Ghost','Ghoul','Golem, Flesh','Golem, Iron','Golem, Stone','Lich','Mage','Mimic','Mummy','Naga, Bone','Oni','Rat','Rat, Dire','Rat, Swarm','Scarab, Swarm','Shadow','Skeleton','Spider, Giant','Spider, Swarm','Stingbat','The Wandering Merchant','Vampire','Vampire Spawn','Violet Fungus','Wererat','Wight','Wraith','Zombie','The Wandering Merchant'],
  'Deep Tunnels': ['Bat, Giant','Beastman','Brain Eater','Cave Brute','Centipede, Giant','Centipede, Swarm','Cloaker','Darkmantle','Deep One','Dragon, Forest','Drow','Drow, Drider','Drow, Priestess','Duergar','Gelatinous Cube','Gibbering Mouther','Gnome, Deep','Goblin','Gray Ooze','Grick','Hell Hound','Mimic','Minotaur','Mushroomfolk','Naga, Bone','Ochre Jelly','Outsider, Primordial Slime','Outsider, Void Spawn','Outsider, Void Spider','Purple Worm','Roper','Spider, Giant','Stingbat','Strangler','The Ten-Eyed Oracle','Violet Fungus'],
  'Ruins': ['Animated Armor','Bandit','Beastman','Cave Creeper','Cultist','Darkmantle','Dragon, Forest','Dryad','Dung Beetle, Giant','Ettercap','Gargoyle','Gelatinous Cube','Gnome, Deep','Goblin','Golem, Stone','Grick','Hag, Weald','Hobgoblin','Kobold','Mimic','Minotaur','Ogre','Owlbear','Rust Monster','Skeleton','Spider, Swarm','Stingbat','Strangler','The Wandering Merchant','Thug','Vampire','Wasp, Giant','Wight','Zombie','Zombie','Zombie'],
  'Desert': ['Ankheg','Bandit','Basilisk','Berserker','Bulette','Centaur','Cockatrice','Dragon, Forest','Efreeti','Elemental, Fire','Elf','Gladiator','Golem, Iron','Harpy','Hobgoblin','Kobold, Sorcerer','Lion','Lizardfolk','Mage','Manticore','Mummy','Naga, Bone','Peasant','Phoenix','Purple Worm','Rust Monster','Salamander','Scarab, Swarm','Scorpion, Giant','Shadow','Snake, Cobra','Sphinx','Stingbat','The Wandering Merchant','Vulture','Stingbat'],
  'Forest': ['Badger','Bear, Brown','Boar','Cave Creeper','Centaur','Centipede, Swarm','Cockatrice','Dragon, Forest','Dragon, Forest','Druid','Dryad','Elf','Fairy','Frog, Giant','Giant, Hill','Goblin','Hag, Weald','Hag, Weald','Knight','Kobold','Leprechaun','Ogre','Orc, Chieftain','Otyugh','Owlbear','Panther','Rot Flower','Shambling Mound','Snake, Giant','Spider, Giant','Stingbat','The Wandering Merchant','Treant','Troll','Unicorn','Violet Fungus'],
  'Grassland': ['Angel, Principi','Ankheg','Bandit','Basilisk','Berserkers','Boar','Bugbear','Centaur','Chimera','Cyclops','Dinosaur, Tyrannosaurus','Dinosaur, Velociraptor','Dragon, Forest','Druid','Dung Beetle, Giant','Elephant','Gnoll','Golem, Stone','Griffon','Hippogriff','Horse','Kobold','Lion','Mammoth','Orc','Peasant','Pegasus','Rhinoceros','Rhinoceros','Roc','Smilodon','Stingbat','The Wandering Merchant','Wyvern','Wyvern','Stingbat'],
  'Jungle': ['Ape','Basilisk','Berserker','Centipede, Giant','Couatl','Crocodile','Dinosaur, Brachiosaurus','Dinosaur, Pterodactyl','Dinosaur, Tyrannosaurus','Dinosaur, Velociraptor','Dragon, Forest','Drow','Drow, Drider','Druid','Dryad','Fairy','Frog, Giant','Gorilla','Hippopotamus','Kobold','Lizardfolk','Medusa','Mushroomfolk','Naga','Panther','Piranha (Swarm)','Piranha, Swarm','Shambling Mound','Snake, Giant','Sphinx','Stingbat','The Wandering Merchant','Treant','Troll','Viperian, Ophid','Zombie'],
  'Mountain': ['Ape, Snow','Bandit','Bat, Swarm','Berserker','Cockatrice','Cyclops','Dragon, Fire','Duergar','Ettercap','Giant, Fire','Giant, Frost','Goblin','Golem (Clay)','Griffon','Harpy','Hobgoblin','Knight','Kobold','Mage','Manticore','Minotaur','Ogre','Orc','Orc, Chieftain','Pegasus','Phoenix','Rathgamnon','Reaver','Roc','Salamander','Smilodon','Stingbat','The Wandering Merchant','Troll','Will-O\'-Wisp','Wyvern'],
  'River and Coast': ['Aboleth','Ape','Basilisk','Black Pudding','Chuul','Crab, Giant','Crocodile','Crocodile','Dinosaur, Plesiosaurus','Dragon (Sea)','Elephant','Fairy','Frog, Giant','Gladiator','Goblin','Hag, Sea','Hippopotamus','Horse','Hydra','Jellyfish','Kobold','Leech, Giant','Lizardfolk','Manta Ray, Giant','Merfolk','Octopus, Giant','Piranha, Swarm','Pirate','Sahuagin','Siren','Snake, Giant','Stingbat','The Wandering Merchant','Treant','Wasp, Giant','The Wandering Merchant'],
  'Temple': ['Acolyte','Angel, Domini','Angel, Seraph','Animated Armor','Archmage','Assassin','Bandit','Cultist','Demon, Balor','Demon, Dretch','Demon, Marilith','Demon, Vrock','Devil, Barbed','Devil, Erinyes','Doppelganger','Dragon, Forest','Elemental, Fire','Gargoyle','Ghost','Golem, Clay','Golem, Stone','Guard','Invisible Stalker','Knight','Kobold, Sorcerer','Mage','Medusa','Naga','Naga, Bone','Oni','Priest','Rakshasa','Shadow','Skeleton','Stingbat','The Wandering Merchant'],
};

const ENVIRONMENT_NAMES = Object.keys(MONSTER_TABLES);
