// Prompt bank for Byway.
//
// a:     accepted answers in five groups separated by ";" — from the answer most people
//        reach for (Highway) to the one almost nobody says (Uncharted). Within a group,
//        answers are separated by "," and alternative spellings by "=".
//        The grouping is an editorial estimate, not measured player data.
// drop:  filler words ignored when matching (so "Lake Erie" and "Erie" both count).
// names: answers are people, so a surname alone is accepted.
// note:  shown with the answer list after the stop.

var BYWAY_PROMPTS = [
  // ---------- space & science ----------
  { q: 'Name a planet in our Solar System', a: 'Earth, Mars; Jupiter, Saturn; Venus; Mercury, Neptune; Uranus' },
  { q: 'Name one of the five officially recognised dwarf planets', a: 'Pluto; ; Ceres; Eris; Haumea, Makemake' },
  { q: 'Name a moon of Jupiter or Saturn', a: 'Europa, Titan; Io, Ganymede; Callisto, Enceladus; Mimas, Rhea, Iapetus, Dione, Tethys; Hyperion, Phoebe, Amalthea, Himalia, Thebe, Metis, Adrastea, Elara, Pasiphae, Sinope, Lysithea, Carme, Ananke, Leda, Janus, Epimetheus, Pandora, Prometheus, Atlas, Pan, Helene, Telesto, Calypso, Daphnis', note: 'Both planets have dozens more small moons; only the better-known named ones are counted here.' },
  { q: 'Name one of the eight phases of the Moon', a: 'Full moon=Full, New moon=New; Waxing crescent=Crescent; First quarter=Half moon, Waning crescent; Last quarter=Third quarter, Waxing gibbous=Gibbous; Waning gibbous' },
  { q: 'Name an astronaut who walked on the Moon', names: true, a: 'Neil Armstrong; Buzz Aldrin=Edwin Aldrin; ; Alan Shepard, Gene Cernan=Eugene Cernan, Harrison Schmitt=Jack Schmitt; Pete Conrad=Charles Conrad, Alan Bean, Edgar Mitchell, David Scott=Dave Scott, James Irwin=Jim Irwin, John Young, Charles Duke=Charlie Duke' },
  { q: 'Name a noble gas', a: 'Helium, Neon; Argon; Xenon, Krypton; Radon; Oganesson' },
  { q: 'Name a halogen', a: 'Chlorine, Fluorine; Iodine; Bromine; Astatine; Tennessine' },
  { q: 'Name an alkali metal', a: 'Sodium, Lithium; Potassium; ; Caesium=Cesium, Rubidium; Francium' },
  { q: 'Name a chemical element whose symbol is a single letter', a: 'Hydrogen, Oxygen, Carbon; Nitrogen; Sulfur=Sulphur, Potassium, Fluorine, Iodine; Phosphorus, Boron, Uranium; Vanadium, Yttrium, Tungsten' },
  { q: 'Name one of the seven metals known since antiquity', a: 'Gold, Iron; Silver, Copper; Lead; Tin; Mercury=Quicksilver' },
  { q: 'Name a mineral on the Mohs hardness scale', a: 'Diamond; Quartz, Talc; Topaz, Gypsum; Calcite, Corundum, Fluorite; Apatite, Orthoclase=Feldspar=Orthoclase feldspar' },
  { q: 'Name one of the seven SI base units', a: 'Metre=Meter, Kilogram=kg=Kilo; Second; Ampere=Amp; Kelvin; Mole, Candela' },
  { q: 'Name an SI prefix', a: 'Kilo, Milli, Mega; Giga, Micro, Centi, Nano; Tera, Pico, Deci; Peta, Femto, Hecto, Deca=Deka, Exa, Atto; Zetta, Yotta, Zepto, Yocto, Ronna, Quetta, Ronto, Quecto' },
  { q: 'Name a type of electromagnetic radiation', a: 'X-rays=X ray=X rays, Radio waves=Radio=Radio wave; Microwaves=Microwave, Ultraviolet=UV=Ultraviolet light; Visible light=Light=Visible, Infrared=IR=Infrared light; Gamma rays=Gamma=Gamma ray; ' },
  { q: 'Name one of the four fundamental forces of nature', drop: ['force', 'interaction'], a: 'Gravity=Gravitation=Gravitational; Electromagnetism=Electromagnetic=EM; Strong nuclear force=Strong; Weak nuclear force=Weak; ' },
  { q: 'Name a flavour of quark', drop: ['quark'], a: 'Up, Down; Strange, Charm=Charmed; Top=Truth; Bottom=Beauty; ' },
  { q: 'Name a logic gate', drop: ['gate'], a: 'AND, OR; NOT=Inverter; XOR=Exclusive OR, NAND; NOR; XNOR, Buffer' },
  { q: 'Name a colour used in the resistor colour code', a: 'Red, Black; Brown, Blue, Green; Yellow, Orange, White; Violet=Purple, Grey=Gray; Gold, Silver' },
  { q: 'Name a base found in DNA or RNA', a: 'Adenine=A, Thymine=T; Guanine=G, Cytosine=C; ; Uracil=U; ' },
  { q: 'Name a vitamin', drop: ['vitamin'], a: 'Vitamin C, Vitamin D; Vitamin A, Vitamin B12=B, Vitamin E; Vitamin K, Vitamin B6; Vitamin B1=Thiamine=Thiamin, Vitamin B2=Riboflavin, Vitamin B3=Niacin, Vitamin B9=Folate=Folic acid; Vitamin B5=Pantothenic acid, Vitamin B7=Biotin' },
  { q: 'Name a rank in biological classification', a: 'Species, Kingdom; Genus, Family; Class, Order; Phylum=Division; Domain' },
  { q: 'Name a layer of Earth\'s atmosphere', a: 'Stratosphere; Troposphere; Mesosphere, Exosphere; Thermosphere; Ionosphere', note: 'The ionosphere overlaps the upper layers rather than being a separate one, but it counts here.' },
  { q: 'Name one of the ten basic cloud types', drop: ['cloud', 'clouds'], a: 'Cumulus, Cirrus; Stratus, Cumulonimbus; Nimbostratus; Altocumulus, Stratocumulus, Cirrocumulus; Altostratus, Cirrostratus' },
  { q: 'Name a Platonic solid', a: 'Cube=Hexahedron; Tetrahedron; ; Dodecahedron, Octahedron; Icosahedron' },
  { q: 'Name a prime number below 50', a: '2, 3, 5, 7; 11, 13; 17, 19, 23; 29, 31, 37; 41, 43, 47' },
  { q: 'Name a Fibonacci number below 1000', a: '1, 2, 3, 5; 8, 13; 21, 34, 0; 55, 89, 144; 233, 377, 610, 987' },
  { q: 'Name a letter used in Roman numerals', a: 'X, V, I; ; C, M; L; D' },
  { q: 'Name a Greek letter', a: 'Alpha, Beta, Omega; Delta, Gamma, Pi, Sigma; Theta, Lambda, Epsilon, Phi, Mu; Zeta, Kappa, Psi, Rho, Tau, Chi, Eta, Iota; Nu, Xi, Omicron, Upsilon' },

  // ---------- animals & nature ----------
  { q: 'Name one of the five big cats in the genus Panthera', a: 'Lion, Tiger; Leopard; Jaguar; Snow leopard; ' },
  { q: 'Name one of the eight species of bear', drop: ['bear'], a: 'Polar bear, Brown bear=Grizzly, Giant panda=Panda; American black bear=Black bear; ; Sun bear, Asian black bear=Asiatic black bear=Moon bear; Sloth bear, Spectacled bear=Andean bear' },
  { q: 'Name one of Africa\'s "Big Five" game animals', a: 'Lion, Elephant=African elephant; Rhino=Rhinoceros; Leopard; Buffalo=Cape buffalo=African buffalo; ' },
  { q: 'Name one of the Seven Summits', drop: ['mount', 'mt'], a: 'Everest; Kilimanjaro; Denali=McKinley, Aconcagua; Elbrus, Vinson=Vinson Massif; Kosciuszko, Puncak Jaya=Carstensz Pyramid=Carstensz', note: 'The list has two versions, so both Kosciuszko and Puncak Jaya count.' },
  { q: 'Name a mountain over 8,000 metres high', drop: ['mount', 'mt'], a: 'Everest; K2; Kangchenjunga=Kanchenjunga, Annapurna; Lhotse, Nanga Parbat, Makalu; Cho Oyu, Dhaulagiri, Manaslu, Broad Peak, Gasherbrum I=Gasherbrum=Hidden Peak, Gasherbrum II, Shishapangma=Shisha Pangma' },
  { q: 'Name an ocean', drop: ['ocean'], a: 'Pacific Ocean, Atlantic Ocean; ; Indian Ocean; Arctic Ocean; Southern Ocean=Antarctic Ocean' },
  { q: 'Name a continent', a: 'Asia, Africa, Europe; North America, South America; Australia=Oceania=Australasia; ; Antarctica' },
  { q: 'Name one of the Great Lakes of North America', drop: ['lake'], a: 'Lake Superior, Lake Michigan; Lake Erie; Lake Huron; Lake Ontario; ' },

  // ---------- countries ----------
  { q: 'Name a country in South America', a: 'Brazil, Argentina; Peru, Chile, Colombia; Venezuela, Ecuador, Bolivia; Uruguay, Paraguay; Guyana, Suriname' },
  { q: 'Name a country in Central America', a: 'Costa Rica, Panama; Guatemala; Honduras, Nicaragua; El Salvador; Belize' },
  { q: 'Name a Nordic country', a: 'Sweden, Norway; Denmark; Finland; Iceland; ' },
  { q: 'Name a country whose name ends in "-stan"', a: 'Pakistan, Afghanistan; Kazakhstan; Uzbekistan; Turkmenistan, Kyrgyzstan; Tajikistan' },
  { q: 'Name a country that begins with "I"', a: 'India, Italy; Ireland, Iceland; Israel, Iran; Iraq; Indonesia, Ivory Coast=Cote d\'Ivoire' },
  { q: 'Name a country that begins with "P"', a: 'Portugal, Poland; Peru, Pakistan, Philippines; Panama, Paraguay; Palau, Papua New Guinea; Palestine' },
  { q: 'Name a country that begins with "B"', a: 'Brazil, Belgium; Bulgaria, Bolivia, Bangladesh, Bahamas, Barbados; Belarus, Botswana, Bosnia and Herzegovina=Bosnia, Bahrain, Belize; Bhutan, Brunei, Benin; Burkina Faso, Burundi' },
  { q: 'Name a country that borders Germany', a: 'France, Poland; Austria, Netherlands=Holland, Switzerland; Belgium, Denmark; Czechia=Czech Republic; Luxembourg' },
  { q: 'Name a country that borders France', a: 'Spain, Germany; Italy, Belgium, Switzerland; Luxembourg; Andorra, Monaco; Brazil, Suriname, Netherlands', note: 'France meets Brazil and Suriname in French Guiana, and the Netherlands on the island of Saint Martin.' },
  { q: 'Name a country that borders China', a: 'Russia, India; Mongolia, North Korea, Vietnam; Nepal, Pakistan, Kazakhstan; Myanmar=Burma, Laos, Afghanistan; Bhutan, Kyrgyzstan, Tajikistan' },
  { q: 'Name a country that borders Russia', a: 'China, Ukraine; Finland, Mongolia, Kazakhstan; Belarus, Norway, Poland, Georgia; Estonia, Latvia, Lithuania, North Korea; Azerbaijan' },
  { q: 'Name a country that borders Brazil', a: 'Argentina; Colombia, Peru, Venezuela, Uruguay; Paraguay, Bolivia; Guyana, Suriname; France=French Guiana', note: 'Brazil borders France through French Guiana.' },
  { q: 'Name a country that shares a land border with India', a: 'Pakistan, China; Nepal, Bangladesh; Bhutan; Myanmar=Burma; ' },
  { q: 'Name a landlocked country in Europe', a: 'Switzerland, Austria; Hungary, Czechia=Czech Republic, Luxembourg; Slovakia, Serbia, Belarus, Liechtenstein; Andorra, Vatican City=Vatican, San Marino, Moldova; North Macedonia=Macedonia, Kosovo' },
  { q: 'Name an African country on the Mediterranean coast', a: 'Egypt; Morocco, Libya; Tunisia, Algeria; ; ' },
  { q: 'Name a country the equator passes through', a: 'Ecuador, Brazil, Kenya; Indonesia, Colombia; Uganda, DR Congo=Democratic Republic of the Congo=DRC=Congo, Somalia; Gabon, Republic of the Congo=Congo Brazzaville; Sao Tome and Principe=Sao Tome, Maldives, Kiribati', note: 'For the Maldives and Kiribati the equator crosses their waters rather than their land.' },
  { q: 'Name one of the five largest countries by area', a: 'Russia; Canada, China, United States=USA=US=America=United States of America; ; Brazil; ' },
  { q: 'Name a permanent member of the UN Security Council', a: 'United States=USA=US=America=United States of America, China; Russia; United Kingdom=UK=Britain=Great Britain; France; ' },
  { q: 'Name a member of the G7', a: 'United States=USA=US=America=United States of America; Japan, Germany, United Kingdom=UK=Britain=Great Britain; France, Canada; Italy; ' },
  { q: 'Name one of the countries that make up the United Kingdom', a: 'England; Scotland; Wales; Northern Ireland; ' },

  // ---------- places ----------
  { q: 'Name a capital city in Europe', a: 'London, Paris; Rome, Berlin, Madrid; Athens, Dublin, Amsterdam, Vienna, Lisbon, Moscow; Brussels, Stockholm, Oslo, Copenhagen, Prague, Budapest, Warsaw, Helsinki, Kyiv=Kiev, Bern=Berne, Reykjavik, Bucharest, Sofia, Belgrade, Zagreb, Ankara; Bratislava, Minsk, Riga, Vilnius, Tallinn, Luxembourg=Luxembourg City, Monaco, Valletta, Ljubljana, Sarajevo, Skopje, Tirana, Podgorica, Chisinau, Pristina, Andorra la Vella, Vaduz, San Marino, Vatican City, Nicosia, Tbilisi, Yerevan, Baku' },
  { q: 'Name a capital city in South America', a: 'Buenos Aires, Lima; Bogota, Santiago, Brasilia, Caracas; Quito, Montevideo, La Paz; Asuncion, Sucre; Georgetown, Paramaribo', note: 'Bolivia has two capitals, La Paz and Sucre.' },
  { q: 'Name a Canadian province or territory', a: 'Ontario, Quebec; British Columbia=BC, Alberta; Manitoba, Nova Scotia, Saskatchewan; Newfoundland and Labrador=Newfoundland=Labrador, Yukon, New Brunswick; Prince Edward Island=PEI, Nunavut, Northwest Territories' },
  { q: 'Name an Australian state or territory', a: 'New South Wales=NSW, Queensland, Victoria; Tasmania, Western Australia; South Australia; Northern Territory; Australian Capital Territory=ACT' },
  { q: 'Name a US state that begins with "M"', a: 'Michigan, Massachusetts; Maine, Minnesota; Mississippi, Maryland; Missouri; Montana' },
  { q: 'Name a US state that begins with "N"', a: 'New York; New Jersey, Nevada; North Carolina, New Mexico; Nebraska, North Dakota; New Hampshire' },
  { q: 'Name a US state on the Pacific Ocean', a: 'California; Hawaii, Alaska; Oregon, Washington; ; ' },
  { q: 'Name a US state that borders Canada', a: 'Washington, New York, Maine; Michigan, Montana, Alaska; Minnesota, Vermont, North Dakota; Idaho, New Hampshire; Ohio, Pennsylvania', note: 'Ohio and Pennsylvania meet Canada in the middle of Lake Erie.' },
  { q: 'Name one of the original thirteen American colonies', a: 'Virginia, Massachusetts, New York; Pennsylvania, Georgia; New Jersey, Maryland, Connecticut; North Carolina, South Carolina, Delaware; Rhode Island, New Hampshire' },
  { q: 'Name one of the five boroughs of New York City', a: 'Manhattan, Brooklyn; ; Queens; The Bronx; Staten Island' },
  { q: 'Name a city that hosted the Summer Olympics between 1896 and 2024', a: 'London, Paris, Tokyo; Los Angeles=LA, Beijing, Rio de Janeiro=Rio, Athens, Sydney; Barcelona, Atlanta, Rome, Berlin, Moscow; Seoul, Munich, Montreal, Mexico City; Melbourne, Helsinki, Amsterdam, Stockholm, Antwerp, St Louis=Saint Louis' },

  // ---------- history & people ----------
  { q: 'Name one of the Seven Wonders of the Ancient World', a: 'Great Pyramid of Giza=Pyramids=Pyramid of Giza=Great Pyramid=Pyramids of Giza=Pyramid; Hanging Gardens of Babylon=Hanging Gardens; Colossus of Rhodes=Colossus, Lighthouse of Alexandria=Pharos=Pharos of Alexandria=Lighthouse; Statue of Zeus at Olympia=Statue of Zeus, Temple of Artemis=Temple of Artemis at Ephesus; Mausoleum at Halicarnassus=Mausoleum of Halicarnassus=Mausoleum' },
  { q: 'Name one of the six wives of Henry VIII', a: 'Anne Boleyn; Catherine of Aragon=Katherine of Aragon; Jane Seymour; Catherine Howard=Katherine Howard=Kathryn Howard, Catherine Parr=Katherine Parr; Anne of Cleves' },
  { q: 'Name a US president who served during the 20th century', names: true, a: 'John F. Kennedy=JFK, Franklin D. Roosevelt=FDR=Franklin Roosevelt; Ronald Reagan, Bill Clinton, Richard Nixon, Theodore Roosevelt=Teddy Roosevelt; Dwight D. Eisenhower=Ike, Harry S. Truman, Jimmy Carter, George H. W. Bush=George Bush=Bush Sr, Woodrow Wilson, Lyndon B. Johnson=LBJ=Lyndon Johnson; Gerald Ford, Herbert Hoover; William Howard Taft, Calvin Coolidge, Warren G. Harding, William McKinley' },
  { q: 'Name a major god or goddess of ancient Greece', a: 'Zeus; Poseidon, Athena, Apollo, Hades; Aphrodite, Ares, Hermes, Artemis, Hera; Hephaestus, Dionysus, Demeter; Hestia' },
  { q: 'Name one of the six official languages of the United Nations', a: 'English; French, Spanish; Chinese=Mandarin; Russian; Arabic' },
  { q: 'Name a Nobel Prize category', a: 'Peace; Literature, Physics; Chemistry; Medicine=Physiology or Medicine=Physiology; Economics=Economic Sciences' },
  { q: 'Name one of the seven deadly sins', a: 'Greed=Avarice, Lust; Gluttony, Wrath=Anger; Envy, Pride; Sloth; ' },
  { q: 'Name a sign of the zodiac', a: 'Leo, Scorpio; Gemini, Aries, Virgo; Taurus, Cancer, Pisces; Libra, Aquarius; Sagittarius, Capricorn' },
  { q: 'Name a word in the NATO phonetic alphabet', a: 'Alpha=Alfa, Bravo, Charlie; Delta, Foxtrot, Tango, Echo; Zulu, Whiskey=Whisky, Romeo, Juliett=Juliet, Victor, X-ray, Yankee; Golf, Hotel, India, Kilo, Lima, Mike, November, Oscar; Papa, Quebec, Sierra, Uniform' },
  { q: 'Name a colour of the rainbow', a: 'Red, Blue; Green, Yellow; Orange; Violet=Purple; Indigo' },
  { q: 'Name a day of the week', a: 'Monday, Friday; Sunday, Saturday; Wednesday; Tuesday; Thursday' },
  { q: 'Name a month of the year', a: 'January, December; July, June, May; March, April, August; October, February; September, November' },

  // ---------- books, music & stories ----------
  { q: 'Name a play by William Shakespeare', a: 'Romeo and Juliet, Hamlet; Macbeth, A Midsummer Night\'s Dream=Midsummer Nights Dream, Othello; King Lear, The Tempest, Julius Caesar, Much Ado About Nothing, Twelfth Night, The Merchant of Venice; As You Like It, The Taming of the Shrew, Richard III, Henry V, Antony and Cleopatra, The Winter\'s Tale, Measure for Measure, The Comedy of Errors; Coriolanus, Cymbeline, Titus Andronicus, Timon of Athens, Pericles, Troilus and Cressida, King John, Richard II, Henry IV Part 1=Henry IV=Henry IV Part One, Henry IV Part 2=Henry IV Part Two, Henry VI=Henry VI Part 1=Henry VI Part 2=Henry VI Part 3, Henry VIII, Love\'s Labour\'s Lost=Loves Labors Lost, The Merry Wives of Windsor, All\'s Well That Ends Well, The Two Gentlemen of Verona, The Two Noble Kinsmen' },
  { q: 'Name a novel by Charles Dickens', a: 'Oliver Twist, A Christmas Carol; Great Expectations, A Tale of Two Cities, David Copperfield; Bleak House, Hard Times, Nicholas Nickleby, The Pickwick Papers; Little Dorrit, The Old Curiosity Shop, Our Mutual Friend; Dombey and Son, Martin Chuzzlewit, Barnaby Rudge, The Mystery of Edwin Drood=Edwin Drood', note: 'A Christmas Carol is a novella, but it counts here.' },
  { q: 'Name one of Jane Austen\'s six novels', a: 'Pride and Prejudice; Emma, Sense and Sensibility; ; Persuasion, Mansfield Park; Northanger Abbey' },
  { q: 'Name a member of the Fellowship of the Ring', a: 'Frodo=Frodo Baggins, Gandalf; Aragorn=Strider, Legolas, Sam=Samwise=Samwise Gamgee; Gimli; Merry=Meriadoc, Pippin=Peregrin; Boromir' },
  { q: 'Name a Hogwarts house', a: 'Gryffindor, Slytherin; ; Hufflepuff; Ravenclaw; ' },
  { q: 'Name one of the seven dwarfs from Snow White', a: 'Dopey, Grumpy; Sleepy, Happy; Sneezy; Bashful; Doc' },
  { q: 'Name one of Santa\'s reindeer', a: 'Rudolph; Dasher, Dancer, Vixen, Comet; Prancer, Cupid; Blitzen; Donner=Donder' },
  { q: 'Name a member of the Beatles', names: true, a: 'John Lennon=John, Paul McCartney=Paul; ; Ringo Starr=Ringo; George Harrison=George; Pete Best, Stuart Sutcliffe=Stu Sutcliffe', note: 'Pete Best and Stuart Sutcliffe were members before the band became famous.' },
  { q: 'Name a string instrument in a symphony orchestra', a: 'Violin, Cello=Violoncello; Viola; Double bass=Bass=Contrabass; Harp; ' },
  { q: 'Name a brass instrument', a: 'Trumpet; Trombone, Tuba; French horn=Horn; ; Cornet, Euphonium, Flugelhorn, Bugle, Sousaphone' },
  { q: 'Name a woodwind instrument in a symphony orchestra', a: 'Flute, Clarinet; Oboe; Bassoon, Piccolo; Cor anglais=English horn, Saxophone; Contrabassoon, Bass clarinet' },

  // ---------- sport & games ----------
  { q: 'Name a chess piece', a: 'Queen, King; Knight=Horse, Pawn; Rook=Castle; Bishop; ' },
  { q: 'Name one of the four tennis Grand Slam tournaments', a: 'Wimbledon; US Open; French Open=Roland Garros; Australian Open; ' },
  { q: 'Name one of the four men\'s golf majors', a: 'The Masters=Masters=Masters Tournament; The Open=Open Championship=British Open; US Open; PGA Championship=PGA; ' },
  { q: 'Name a competitive swimming stroke', a: 'Freestyle=Front crawl=Crawl; Butterfly, Breaststroke; Backstroke; ; ' },
  { q: 'Name an event in the decathlon', a: 'Javelin=Javelin throw, 100m=100 metres=100 meters; Long jump, High jump, Pole vault; Shot put=Shot, Discus=Discus throw; 110m hurdles=Hurdles=110 metres hurdles=110 meters hurdles, 400m=400 metres=400 meters; 1500m=1500 metres=1500 meters' },
  { q: 'Name a country that won the men\'s FIFA World Cup in the 20th century', a: 'Brazil; Germany=West Germany, Italy; Argentina; England, France; Uruguay' },
  { q: 'Name a country that hosted the men\'s FIFA World Cup in the 20th century', a: 'Brazil, England; Italy, France, Mexico; Germany=West Germany, Argentina, Spain, United States=USA=US=America; Uruguay, Sweden; Switzerland, Chile' },
];
