// Question bank for Byway, part 1: the atlas.
//
// Every question is broad and takes a long list of answers. A question looks like this:
//
// a:     accepted answers in five groups separated by ";" — from the answers most people
//        reach for (Highway) to the ones almost nobody says (Uncharted). Within a group,
//        answers are separated by "," and alternative spellings by "=".
//        The grouping is an editorial estimate, not measured player data.
// drop:  filler words ignored when matching (so "Lake Erie" and "Erie" both count).
// names: answers are people, so a surname alone is accepted.
// open:  the category has no fixed end, so the list is long but cannot be complete.
// note:  shown with the answer list after the stop.
//
// The country and US state questions are not written out by hand: they are built from the
// two tables below, so each place is typed once and used in several questions.

var BYWAY_PROMPTS = (() => {
  'use strict';

  // One entry per country: Name=other names | Capital=other names | how readily it comes to
  // mind worldwide (0 = everyone says it, 4 = almost nobody) | L if landlocked.
  // Within a continent the order runs from most to least obvious.
  const COUNTRIES = {
    Europe: `France|Paris|0, Germany|Berlin|0, Italy|Rome|0, Spain|Madrid|0, United Kingdom=UK=Britain=Great Britain=England|London|0, Russia=Russian Federation|Moscow|0,
      Greece|Athens|1, Ireland=Republic of Ireland|Dublin|1, Netherlands=Holland|Amsterdam|1, Sweden|Stockholm|1, Switzerland|Bern=Berne|1|L, Portugal|Lisbon|1, Norway|Oslo|1, Poland|Warsaw|1, Belgium|Brussels|1, Austria|Vienna|1|L, Denmark|Copenhagen|1, Ukraine|Kyiv=Kiev|1,
      Finland|Helsinki|2, Iceland|Reykjavik|2, Czech Republic=Czechia|Prague|2|L, Hungary|Budapest|2|L, Croatia|Zagreb|2, Romania|Bucharest|2, Serbia|Belgrade|2|L, Bulgaria|Sofia|2, Vatican City=Vatican=Holy See|Vatican City=Vatican|2|L, Monaco|Monaco=Monaco City|2, Luxembourg|Luxembourg=Luxembourg City|2|L,
      Slovakia|Bratislava|3|L, Slovenia|Ljubljana|3, Albania|Tirana|3, Estonia|Tallinn|3, Latvia|Riga|3, Lithuania|Vilnius|3, Belarus|Minsk|3|L, Malta|Valletta|3, Cyprus|Nicosia|3, Bosnia and Herzegovina=Bosnia|Sarajevo|3, Montenegro|Podgorica|3, Liechtenstein|Vaduz|3|L,
      North Macedonia=Macedonia|Skopje|4|L, Moldova|Chisinau|4|L, Kosovo|Pristina|4|L, Andorra|Andorra la Vella|4|L, San Marino|San Marino=City of San Marino|4|L`,
    Asia: `China|Beijing=Peking|0, Japan|Tokyo|0, India|New Delhi=Delhi|0,
      South Korea=Korea=Republic of Korea|Seoul|1, Thailand|Bangkok|1, Vietnam|Hanoi|1, Turkey=Turkiye|Ankara|1, Saudi Arabia|Riyadh|1, Iran|Tehran|1, Iraq|Baghdad|1, Israel|Jerusalem|1, North Korea|Pyongyang|1, Pakistan|Islamabad|1, Indonesia|Jakarta|1, Philippines=The Philippines|Manila|1, Afghanistan|Kabul|1|L,
      Singapore|Singapore=Singapore City|2, Malaysia|Kuala Lumpur|2, United Arab Emirates=UAE=Emirates|Abu Dhabi|2, Nepal|Kathmandu|2|L, Mongolia|Ulaanbaatar=Ulan Bator|2|L, Syria|Damascus|2, Bangladesh|Dhaka|2, Sri Lanka|Colombo=Sri Jayawardenepura Kotte=Kotte|2, Qatar|Doha|2, Taiwan|Taipei|2, Kazakhstan|Astana=Nur-Sultan|2|L, Cambodia|Phnom Penh|2, Lebanon|Beirut|2, Jordan|Amman|2,
      Kuwait|Kuwait City=Kuwait|3, Myanmar=Burma|Naypyidaw=Naypyitaw=Nay Pyi Taw|3, Yemen|Sanaa|3, Georgia|Tbilisi|3, Armenia|Yerevan|3|L, Uzbekistan|Tashkent|3|L, Laos|Vientiane|3|L, Oman|Muscat|3, Palestine=State of Palestine|Ramallah|3, Azerbaijan|Baku|3|L, Bahrain|Manama|3, Maldives=The Maldives|Male|3, Bhutan|Thimphu|3|L,
      Kyrgyzstan|Bishkek|4|L, Tajikistan|Dushanbe|4|L, Turkmenistan|Ashgabat|4|L, Brunei|Bandar Seri Begawan|4, Timor-Leste=East Timor|Dili|4`,
    Africa: `Egypt|Cairo|0, South Africa|Pretoria=Cape Town=Bloemfontein|0,
      Nigeria|Abuja|1, Kenya|Nairobi|1, Morocco|Rabat|1, Ethiopia|Addis Ababa|1|L, Ghana|Accra|1,
      Algeria|Algiers|2, Madagascar|Antananarivo|2, Tanzania|Dodoma=Dar es Salaam|2, Uganda|Kampala|2|L, Zimbabwe|Harare|2|L, Sudan|Khartoum|2, Libya|Tripoli|2, Somalia|Mogadishu|2, Tunisia|Tunis|2, Senegal|Dakar|2, Democratic Republic of the Congo=DR Congo=DRC=Democratic Republic of Congo=Congo-Kinshasa=Zaire|Kinshasa|2, Cameroon|Yaounde|2, Rwanda|Kigali|2|L,
      Angola|Luanda|3, Mozambique|Maputo|3, Zambia|Lusaka|3|L, Ivory Coast=Cote d'Ivoire|Yamoussoukro=Abidjan|3, Botswana|Gaborone|3|L, Namibia|Windhoek|3, Mali|Bamako|3|L, Chad|N'Djamena|3|L, Niger|Niamey|3|L, South Sudan|Juba|3|L, Sierra Leone|Freetown|3, Liberia|Monrovia|3, Mauritius|Port Louis|3, Seychelles=The Seychelles|Victoria|3, Malawi|Lilongwe|3|L, Republic of the Congo=Congo=Congo-Brazzaville=Congo Republic|Brazzaville|3,
      Gabon|Libreville|4, Togo|Lome|4, Benin|Porto-Novo=Cotonou|4, Burkina Faso|Ouagadougou|4|L, Guinea|Conakry|4, Eritrea|Asmara|4, Gambia=The Gambia|Banjul|4, Mauritania|Nouakchott|4, Lesotho|Maseru|4|L, Eswatini=Swaziland|Mbabane=Lobamba|4|L, Burundi|Gitega=Bujumbura|4|L, Djibouti|Djibouti=Djibouti City|4, Central African Republic=CAR|Bangui|4|L, Equatorial Guinea|Malabo|4, Guinea-Bissau|Bissau|4, Cape Verde=Cabo Verde|Praia|4, Comoros=The Comoros|Moroni|4, Sao Tome and Principe=Sao Tome|Sao Tome|4`,
    'North America': `United States=USA=US=America=United States of America|Washington=Washington DC=Washington D.C.|0, Canada|Ottawa|0, Mexico|Mexico City|0,
      Cuba|Havana|1, Jamaica|Kingston|1,
      Costa Rica|San Jose|2, Panama|Panama City=Panama|2, Bahamas=The Bahamas|Nassau|2, Haiti|Port-au-Prince|2, Dominican Republic|Santo Domingo|2,
      Guatemala|Guatemala City=Guatemala|3, Honduras|Tegucigalpa|3, Nicaragua|Managua|3, El Salvador|San Salvador|3, Barbados|Bridgetown|3, Trinidad and Tobago=Trinidad|Port of Spain|3, Belize|Belmopan|3,
      Grenada|St George's=Saint George's|4, Saint Lucia=St Lucia|Castries|4, Dominica|Roseau|4, Antigua and Barbuda=Antigua|St John's=Saint John's|4, Saint Kitts and Nevis=St Kitts and Nevis=St Kitts|Basseterre|4, Saint Vincent and the Grenadines=St Vincent and the Grenadines=St Vincent|Kingstown|4`,
    'South America': `Brazil|Brasilia|0, Argentina|Buenos Aires|0,
      Colombia|Bogota|1, Peru|Lima|1, Chile|Santiago|1,
      Venezuela|Caracas|2, Ecuador|Quito|2, Bolivia|La Paz=Sucre|2|L, Uruguay|Montevideo|2,
      Paraguay|Asuncion|3|L, Guyana|Georgetown|4, Suriname|Paramaribo|4`,
    Oceania: `Australia|Canberra|0, New Zealand|Wellington|0,
      Fiji|Suva|2, Papua New Guinea|Port Moresby|2,
      Samoa|Apia|3, Tonga|Nuku'alofa|3,
      Vanuatu|Port Vila|4, Solomon Islands=The Solomon Islands|Honiara|4, Palau|Ngerulmud|4, Micronesia=Federated States of Micronesia|Palikir|4, Kiribati|Tarawa=South Tarawa|4, Marshall Islands=The Marshall Islands|Majuro|4, Tuvalu|Funafuti|4, Nauru|Yaren|4`,
  };

  // Name | Capital | how obvious the state is (0-4) | how obvious its capital is (0-4).
  const STATES = `California|Sacramento|0|1, Texas|Austin|0|0, New York|Albany|0|2, Florida|Tallahassee|0|2,
    Hawaii|Honolulu|1|0, Alaska|Juneau|1|2, Washington|Olympia|1|3, Nevada|Carson City|1|3, Colorado|Denver|1|0, Arizona|Phoenix|1|0, Illinois|Springfield|1|2, Ohio|Columbus|1|1, Georgia|Atlanta|1|0, Massachusetts|Boston|1|0,
    Michigan|Lansing|2|3, Pennsylvania|Harrisburg|2|3, New Jersey|Trenton|2|3, Virginia|Richmond|2|2, Oregon|Salem|2|2, Utah|Salt Lake City|2|1, Louisiana|Baton Rouge|2|2, Tennessee|Nashville|2|0, North Carolina|Raleigh|2|2, Kentucky|Frankfort|2|4, Montana|Helena|2|3, Minnesota|Saint Paul=St Paul|2|2, Wisconsin|Madison|2|2,
    Oklahoma|Oklahoma City|3|1, Kansas|Topeka|3|3, Mississippi|Jackson|3|3, Alabama|Montgomery|3|2, Maine|Augusta|3|4, Indiana|Indianapolis|3|1, Missouri|Jefferson City|3|4, South Carolina|Columbia|3|3, Maryland|Annapolis|3|3, New Mexico|Santa Fe|3|2, Wyoming|Cheyenne|3|3, Iowa|Des Moines|3|2, Idaho|Boise|3|2, Arkansas|Little Rock|3|2,
    Vermont|Montpelier|4|4, Connecticut|Hartford|4|3, Nebraska|Lincoln|4|3, New Hampshire|Concord|4|4, West Virginia|Charleston|4|3, North Dakota|Bismarck|4|4, South Dakota|Pierre|4|4, Rhode Island|Providence|4|3, Delaware|Dover|4|3`;

  const parse = (text) => text.split(',').map((item) => item.split('|').map((part) => part.trim()));

  // Turns a list of [answer, tier] pairs into the five-group "a" text.
  const groups = (pairs) => [0, 1, 2, 3, 4].map((t) => pairs.filter((x) => x[1] === t).map((x) => x[0]).join(', ')).join('; ');

  // For a slice of the world, "obvious" is relative: Ghana is a back road for the whole
  // world but a main road within Africa. Rank within the list decides the group.
  function byRank(names) {
    const n = names.length;
    const cuts = [0.1, 0.25, 0.48, 0.74].map((share) => Math.max(1, Math.round(n * share)));
    return names.map((name, i) => [name, i < cuts[0] ? 0 : i < cuts[1] ? 1 : i < cuts[2] ? 2 : i < cuts[3] ? 3 : 4]);
  }

  const world = [];
  const out = [];
  const continents = Object.keys(COUNTRIES);

  for (const continent of continents) {
    const rows = parse(COUNTRIES[continent]).map(([name, capital, tier, flag]) => ({ name, capital, tier: Number(tier), landlocked: flag === 'L', continent }));
    world.push(...rows);
    out.push({ q: `Name a country in ${continent}`, a: groups(byRank(rows.map((r) => r.name))) });
  }

  // Sorting by worldwide tier keeps each continent's own order within a tier.
  const ranked = (rows) => rows.slice().sort((x, y) => x.tier - y.tier);
  const americas = world.filter((r) => r.continent.endsWith('America'));

  out.unshift({ q: 'Name any country in the world', a: groups(world.map((r) => [r.name, r.tier])) });
  out.push(
    { q: 'Name a capital city anywhere in the world', drop: ['city'], a: groups(world.map((r) => [r.capital, r.tier])) },
    { q: 'Name a capital city in Europe', drop: ['city'], a: groups(byRank(world.filter((r) => r.continent === 'Europe').map((r) => r.capital))) },
    { q: 'Name a capital city in Asia', drop: ['city'], a: groups(byRank(world.filter((r) => r.continent === 'Asia').map((r) => r.capital))) },
    { q: 'Name a capital city in Africa', drop: ['city'], a: groups(byRank(world.filter((r) => r.continent === 'Africa').map((r) => r.capital))) },
    { q: 'Name a capital city in the Americas', drop: ['city'], a: groups(byRank(ranked(americas).map((r) => r.capital))) },
    { q: 'Name a landlocked country', note: 'A landlocked country has no coast on the open sea. The Caspian Sea does not count.', a: groups(byRank(ranked(world.filter((r) => r.landlocked)).map((r) => r.name))) },
  );

  const states = parse(STATES).map(([name, capital, tier, capTier]) => ({ name, capital, tier: Number(tier), capTier: Number(capTier) }));
  out.push(
    { q: 'Name a US state', a: groups(states.map((s) => [s.name, s.tier])) },
    { q: 'Name a US state capital', drop: ['city'], a: groups(states.map((s) => [s.capital, s.capTier])) },
  );

  // ---------- the rest of the atlas, written out ----------

  out.push(
    { q: 'Name a river', open: true, drop: ['river', 'rio'],
      a: `Nile, Amazon, Mississippi, Thames;
        Danube, Ganges=Ganga, Yangtze=Chang Jiang, Seine, Rhine, Colorado, Congo, Volga, Hudson, Jordan;
        Mekong, Indus, Missouri, Euphrates, Tigris, Zambezi, Niger, Yellow River=Huang He=Huang, Rio Grande, Murray, Tiber, Columbia, Yukon, Ohio, Potomac, Brahmaputra, Loire, St Lawrence=Saint Lawrence, Severn, Shannon;
        Orinoco, Elbe, Rhone, Po, Dnieper=Dnipro, Don, Tagus, Ebro, Douro, Vistula, Oder, Darling, Limpopo, Orange, Irrawaddy=Ayeyarwady, Parana, Amur, Lena, Ob, Yenisei=Yenisey, Mackenzie, Snake, Tennessee, Arkansas, Red River, Mersey, Tyne, Clyde, Trent, Yamuna, Godavari, Krishna, Kaveri=Cauvery, Narmada, Senegal;
        Ural, Tay, Spey, Avon, Liffey, Garonne, Meuse=Maas, Moselle, Main, Weser, Drava, Sava, Tisza, Dniester, Neva, Pechora, Kolyma, Irtysh, Salween, Chao Phraya, Pearl River=Zhujiang, Han, Kabul, Helmand, Amu Darya=Oxus, Syr Darya, Okavango, Ubangi, Kasai, Volta, Gambia, Blue Nile, White Nile, Madeira, Negro, Tocantins, Sao Francisco, Uruguay, Paraguay, Magdalena, Fraser, Platte, Susquehanna, Delaware, Sacramento, Brazos, Pecos, Rubicon, Mahanadi, Sutlej, Jhelum, Chenab, Ravi, Beas, Tapti=Tapi` },
    { q: 'Name a sea, gulf or bay', open: true, drop: ['sea', 'gulf', 'bay', 'of', 'the'],
      a: `Mediterranean Sea, Red Sea, Dead Sea, Black Sea, Caribbean Sea, Gulf of Mexico;
        North Sea, Baltic Sea, Caspian Sea, Arabian Sea, South China Sea, Persian Gulf=Arabian Gulf, Bay of Bengal, Hudson Bay, Bay of Biscay;
        Aegean Sea, Adriatic Sea, Irish Sea, Coral Sea, Tasman Sea, Bering Sea, Sea of Japan=East Sea, Yellow Sea, East China Sea, Gulf of Aden, Gulf of Oman, Gulf of California=Sea of Cortez, Gulf of Alaska, Sargasso Sea, Sea of Galilee, Aral Sea, Chesapeake Bay, San Francisco Bay;
        Ionian Sea, Tyrrhenian Sea, Sea of Marmara, Sea of Azov, Norwegian Sea, Barents Sea, Celtic Sea, Labrador Sea, Beaufort Sea, Timor Sea, Arafura Sea, Java Sea, Philippine Sea, Andaman Sea, Sea of Okhotsk, Gulf of Thailand, Gulf of Tonkin, Gulf of Guinea, Gulf of Finland, Gulf of Bothnia, Gulf of Suez, Gulf of Aqaba, Gulf of St Lawrence=Gulf of Saint Lawrence, Gulf of Carpentaria, Baffin Bay, Bay of Fundy, James Bay, Great Australian Bight=Australian Bight, Weddell Sea, Ross Sea;
        Ligurian Sea, Alboran Sea, Balearic Sea, Greenland Sea, Kara Sea, Laptev Sea, East Siberian Sea, Chukchi Sea, White Sea, Wadden Sea, Celebes Sea=Sulawesi Sea, Sulu Sea, Banda Sea, Molucca Sea, Flores Sea, Bismarck Sea, Solomon Sea, Scotia Sea, Amundsen Sea, Bellingshausen Sea, Davis Sea, Lincoln Sea, Bohai Sea=Bohai, Laccadive Sea, Gulf of Panama, Gulf of Venezuela, Gulf of Honduras, Gulf of Riga, Gulf of Taranto, Gulf of Sidra=Gulf of Sirte, Gulf of Kutch, Gulf of Khambhat=Gulf of Cambay, Gulf of Mannar, Gulf of Tehuantepec, Bay of Campeche, Bay of Plenty, Botany Bay, Delaware Bay, Tampa Bay, Monterey Bay, Galway Bay, Cardigan Bay, Table Bay, Walvis Bay, Bay of Pigs, Halong Bay=Ha Long Bay, Manila Bay, Tokyo Bay, Ungava Bay` },
    { q: 'Name an island', open: true, drop: ['island', 'isle', 'islands', 'the', 'of'],
      a: `Hawaii, Iceland, Ireland, Great Britain=Britain, Cuba, Madagascar, Greenland;
        Sicily, Jamaica, Bali, Manhattan, Sri Lanka, Tasmania, Taiwan, Crete, Cyprus, Malta, Puerto Rico, Bermuda, Fiji, Tahiti, Ibiza, Borneo, Maui, Long Island;
        Sardinia, Corsica, Mallorca=Majorca, Java, Sumatra, Honshu, Newfoundland, Vancouver Island, Barbados, Santorini, Mykonos, Rhodes, Corfu, Capri, Zanzibar, Easter Island=Rapa Nui, Alcatraz, Guam, Oahu, Phuket, Okinawa, Hong Kong Island=Hong Kong, Isle of Man=Man, Isle of Wight=Wight, Skye, Jersey, Guernsey, Tenerife, Hispaniola, New Guinea, Galapagos, Singapore, Hokkaido, Mauritius, Staten Island, Elba, Lesbos, Antigua, Aruba, Trinidad, St Lucia=Saint Lucia;
        Menorca=Minorca, Lanzarote, Gran Canaria, Fuerteventura, Madeira, Kauai, Baffin Island, Prince Edward Island, Sulawesi=Celebes, Luzon, Mindanao, Kyushu, Shikoku, Sakhalin, Hainan, Jeju, Tierra del Fuego, Falkland Islands=Falklands, South Georgia, St Helena=Saint Helena, Tobago, Curacao, Bonaire, Grenada, Dominica, Martinique, Guadeloupe, Grand Cayman, Nantucket, Martha's Vineyard, Key West, Catalina=Santa Catalina, Kodiak, Anglesey, Orkney, Shetland, Lewis=Lewis and Harris, Mull, Islay, Arran, Lindisfarne=Holy Island, Zakynthos=Zante, Kos, Naxos, Paros, Kefalonia=Cephalonia, Ischia, Gotland, Svalbard=Spitsbergen, Faroe Islands=Faroes, Reunion, Socotra, Bora Bora, Moorea, Rarotonga, Guadalcanal, Iwo Jima, Stewart Island, Kangaroo Island, Langkawi, Penang, Lombok, Komodo, Flores, Timor, Boracay, Palawan, Cebu, Koh Samui=Samui, Bioko, Robben Island, Lampedusa;
        Ellesmere Island, Victoria Island, Banks Island, Devon Island, Anticosti, Cape Breton Island=Cape Breton, Manitoulin, Haida Gwaii=Queen Charlotte Islands, Unalaska, Attu, Molokai, Lanai, Niihau, Roatan, Cozumel, Isla Mujeres, Margarita, Chiloe, Marajo, Fernando de Noronha, Tristan da Cunha, Ascension, Gough Island, Bouvet Island, Kerguelen, Heard Island, Macquarie Island, Norfolk Island, Lord Howe Island, Christmas Island, Pitcairn, Niue, Tongatapu, Upolu, Savai'i, Viti Levu, Vanua Levu, Espiritu Santo, Bougainville, New Britain, New Ireland, New Caledonia, Halmahera, Seram, Sumba, Sumbawa, Bangka, Madura, Nias, Negros, Panay, Samar, Leyte, Mindoro, Bohol, Kunashir, Wrangel Island, Novaya Zemlya, Jan Mayen, Bornholm, Oland, Saaremaa, Hiiumaa, Rugen, Sylt, Texel, Ushant, Belle Ile, Sark, Alderney, Lundy, Iona, Jura, Barra, Skomer, Rathlin, Achill, Valentia, Pantelleria, Stromboli, Lipari, Gozo, Hvar, Brac, Korcula, Krk, Thasos, Samos, Chios, Lemnos, Ikaria, Patmos, Milos, Ios, Hydra, Aegina, Euboea=Evia, Lefkada, Ithaca, Djerba, Pemba, Mafia Island, Lamu, Mayotte, Principe, Sao Tome, Annobon, Sal, Boa Vista, Gomera=La Gomera, La Palma, El Hierro, Porto Santo, Sao Miguel, Terceira, Pico` },
    { q: 'Name a mountain or volcano', open: true, drop: ['mount', 'mt', 'mountain', 'peak', 'the'],
      a: `Everest, Kilimanjaro, Fuji=Fujiyama, Vesuvius;
        K2, Mont Blanc, Matterhorn, Denali=McKinley, Etna, Olympus, Rushmore, St Helens=Saint Helens, Ben Nevis, Krakatoa=Krakatau, Sinai;
        Kangchenjunga, Annapurna, Aconcagua, Elbrus, Eiger, Rainier, Whitney, Snowdon=Yr Wyddfa, Scafell Pike, Table Mountain, Ararat, Kenya, Cook=Aoraki, Kosciuszko, Mauna Kea, Mauna Loa, Kilauea, Pinatubo, Popocatepetl, Cotopaxi, Stromboli, Hood, Shasta, Pikes Peak, Sugarloaf, Half Dome, El Capitan, Zugspitze, Olympus Mons;
        Lhotse, Makalu, Cho Oyu, Nanga Parbat, Dhaulagiri, Manaslu, Vinson=Vinson Massif, Puncak Jaya=Carstensz Pyramid, Logan, Robson, Washington, Mitchell, Elbert, Baker, Adams, Jungfrau, Monte Rosa, Dom, Weisshorn, Grossglockner, Triglav, Musala, Mulhacen, Teide, Carrauntoohil, Slieve Donard, Snaefell, Helvellyn, Skiddaw, Ben Lomond, Cairn Gorm=Cairngorm, Hekla, Eyjafjallajokull, Katla, Santorini=Thera, Tambora, Merapi, Bromo, Agung, Mayon, Taal, Aso, Unzen, Sakurajima, Erebus, Pelee, Soufriere, Nevado del Ruiz, Chimborazo, Huascaran, Ojos del Salado, Fitz Roy, Cerro Torre, Kinabalu, Ama Dablam, Kailash, Damavand, Toubkal, Meru, Stanley, Nyiragongo, Ol Doinyo Lengai, Cameroon, Uluru=Ayers Rock, Taranaki=Egmont, Ruapehu, Tongariro, Ngauruhoe;
        Gasherbrum, Broad Peak, Shishapangma, Nanda Devi, Kamet, Trisul, Machapuchare, Pumori, Nuptse, Baruntse, Masherbrum, Rakaposhi, Tirich Mir, Noshaq, Muztagh Ata, Kongur Tagh, Gongga Shan=Minya Konka, Namcha Barwa, Khan Tengri, Ismoil Somoni=Communism Peak, Lenin Peak, Belukha, Klyuchevskaya Sopka=Klyuchevskaya, Kazbek, Shkhara, Dykh-Tau, Aragats, Erciyes, Hermon, Catherine, Ras Dashen, Elgon, Karisimbi, Emi Koussi, Tahat, Thabana Ntlenyana, Mulanje, Piton de la Fournaise, Piton des Neiges, Pico Duarte, Pico de Orizaba=Citlaltepetl, Iztaccihuatl, Colima, Paricutin, Tajumulco, Fuego, Arenal, Irazu, Chirripo, Roraima, Pico Bolivar, Cristobal Colon, Illimani, Sajama, Licancabur, Llullaillaco, Villarrica, Osorno, Lanin, Tronador, San Valentin, Sarmiento, Foraker, Hunter, Saint Elias=St Elias, Lucania, Fairweather, Waddington, Assiniboine, Columbia, Temple, Grand Teton, Longs Peak, Lassen Peak=Lassen, Mazama, Katahdin, Marcy, Mansfield, Monadnock, Le Conte, Guadalupe Peak, Humphreys Peak, Wheeler Peak, Kings Peak, Borah Peak, Gannett Peak, Granite Peak, Haleakala, Tarawera, Aspiring=Tititea, Tasman, Wilhelm, Giluwe, Trikora, Rinjani, Semeru, Kerinci, Sinabung, Apo, Pulag, Fansipan, Phou Bia, Doi Inthanon, Hkakabo Razi, Kirkjufell, Galdhopiggen, Kebnekaise, Halti, Gerlach=Gerlachovsky stit, Rysy, Moldoveanu, Korab, Olympos, Parnassus, Athos, Psiloritis=Ida, Gran Paradiso, Monte Cervino, Marmolada, Ortler, Piz Bernina, Finsteraarhorn, Monch, Aneto, Monte Perdido, Puy de Dome, Mont Ventoux, Brocken, Watzmann, Snezka, Slieve League, Croagh Patrick, Errigal, Lugnaquilla, Tryfan, Cadair Idris, Pen y Fan, Ben Macdui, Schiehallion, Buachaille Etive Mor, Great Gable, Ingleborough, Pen-y-ghent, Whernside, Kinder Scout` },
    { q: 'Name a desert', drop: ['desert', 'the'],
      a: `Sahara;
        Gobi, Kalahari, Mojave=Mohave, Arabian;
        Atacama, Namib, Sonoran=Sonora, Antarctic=Antarctica, Outback, Death Valley, Thar=Great Indian Desert, Negev, Sinai;
        Great Victoria, Simpson, Gibson, Great Sandy, Tanami, Chihuahuan=Chihuahua, Great Basin, Painted Desert, Patagonian=Patagonia, Taklamakan=Taklimakan, Karakum=Kara Kum, Kyzylkum=Kyzyl Kum, Syrian, Libyan, Nubian, Arctic, Rub' al Khali=Empty Quarter, Judean=Judaean;
        Nefud=An Nafud, Dasht-e Kavir=Kavir, Dasht-e Lut=Lut, Registan, Thal, Cholistan, Kharan, Ordos, Badain Jaran, Tengger, Gurbantunggut, Danakil, Chalbi, Ogaden, Karoo, Tenere, Ferlo, Eastern Desert, Western Desert, White Desert, Black Rock, Colorado Desert, Yuma, Red Desert, Sechura, Monte, Guajira=La Guajira, Tabernas, Bardenas Reales, Strzelecki, Sturt Stony, Little Sandy, Pinnacles, Tirari, Wahiba Sands=Sharqiya Sands, Dahna=Ad-Dahna, Bayuda, Lompoul, Ryn, Aralkum, Betpak-Dala, Accona, Oleshky Sands` },
    { q: 'Name a lake', open: true, drop: ['lake', 'loch', 'lough', 'the', 'lago'],
      a: `Superior, Michigan, Victoria, Loch Ness=Ness, Tahoe;
        Erie, Ontario, Huron, Titicaca, Geneva=Leman, Como, Great Salt Lake=Salt Lake, Baikal, Windermere, Lomond;
        Tanganyika, Malawi=Nyasa, Garda, Maggiore, Lucerne, Constance=Bodensee, Zurich, Champlain, Powell, Mead, Okeechobee, Crater Lake, Placid, Louise, Winnipeg, Great Bear Lake, Great Slave Lake, Caspian Sea, Dead Sea, Aral Sea, Sea of Galilee=Tiberias=Kinneret, Chad, Nasser, Taupo, Eyre=Kati Thanda, Balaton, Bled, Ullswater, Derwentwater, Coniston Water=Coniston, Neagh, Tonle Sap, Maracaibo, Nicaragua;
        Ladoga, Onega, Vanern, Vattern, Malaren, Saimaa, Inari, Peipus, Neuchatel, Thun, Brienz, Lugano, Iseo, Orta, Trasimeno, Bolsena, Annecy, Bourget, Chiemsee, Starnberg, Wolfgangsee, Neusiedl, Ohrid, Prespa, Skadar=Scutari, Van, Sevan, Urmia, Issyk-Kul, Balkhash, Qinghai=Koko Nor, Poyang, Dongting, Tai=Taihu, West Lake, Biwa, Toba, Dal, Chilika, Wular, Vembanad, Pangong=Pangong Tso, Manasarovar, Turkana=Rudolf, Albert, Edward, Kivu, Tana, Kariba, Volta, Bangweulu, Mweru, Natron, Naivasha, Nakuru, Rotorua, Wakatipu, Wanaka, Tekapo, Te Anau;
        Athabasca, Nipigon, Simcoe, Nipissing, Manitoba, Winnipegosis, Reindeer Lake, Okanagan, Kootenay, Moraine, Maligne, St Clair=Saint Clair, Winnebago, Pontchartrain, Flathead, Yellowstone, Jackson, Pend Oreille, Coeur d'Alene, Chelan, Mono, Pyramid, Havasu, Lanier, George, Seneca, Cayuga, Oneida, Winnipesaukee, Moosehead, Sebago, Texoma, Atitlan, Managua, Poopo, Argentino, Nahuel Huapi, Llanquihue, General Carrera=Buenos Aires, Awe, Tay, Katrine, Morar, Shiel, Maree, Leven, Erne, Corrib, Derg, Ree, Bala=Llyn Tegid, Vyrnwy, Buttermere, Thirlmere, Wastwater, Grasmere, Bassenthwaite, Rutland Water, Kielder Water=Kielder` },
    { q: 'Name a city in the United States', open: true, drop: ['city'],
      a: `New York=New York City=NYC, Los Angeles=LA, Chicago, Miami, Las Vegas=Vegas, San Francisco, Washington=Washington DC=Washington D.C.;
        Boston, Houston, Dallas, Seattle, Atlanta, Philadelphia=Philly, Denver, New Orleans, San Diego, Detroit, Phoenix, Orlando, Nashville, Austin, Honolulu;
        Portland, San Antonio, Baltimore, Pittsburgh, Minneapolis, Cleveland, St Louis=Saint Louis, Memphis, Salt Lake City, Kansas City, Indianapolis, Charlotte, Columbus, Cincinnati, Milwaukee, Sacramento, San Jose, Tampa, Oakland, Buffalo, Albuquerque, Tucson, Anchorage, Hollywood, Brooklyn, Beverly Hills, Atlantic City, Santa Fe, Savannah, Charleston, Oklahoma City, Louisville, Jacksonville, Fort Worth, El Paso, Raleigh, Omaha, Tulsa, Newark, Richmond, Boise, Reno, Long Beach, Malibu, Santa Monica, Palm Springs, Aspen, Salem, Key West;
        Virginia Beach, Colorado Springs, Mesa, Fresno, Arlington, Wichita, Bakersfield, Aurora, Anaheim, Santa Ana, Riverside, Corpus Christi, Lexington, Stockton, St Paul=Saint Paul, Greensboro, Lincoln, Plano, Henderson, Jersey City, Chula Vista, Fort Wayne, Durham, St Petersburg=Saint Petersburg, Laredo, Lubbock, Madison, Chandler, Scottsdale, Glendale, Norfolk, Baton Rouge, Birmingham, Rochester, Spokane, Tacoma, Des Moines, Montgomery, Little Rock, Providence, Hartford, New Haven, Syracuse, Albany, Akron, Toledo, Dayton, Grand Rapids, Ann Arbor, Knoxville, Chattanooga, Mobile, Jackson, Shreveport, Tallahassee, Fort Lauderdale, West Palm Beach, Pensacola, Daytona Beach, Sarasota, Naples, Galveston, Amarillo, Waco, Flagstaff, Sedona, Santa Barbara, Pasadena, Berkeley, Palo Alto, Napa, Eugene, Olympia, Juneau, Fairbanks, Billings, Cheyenne, Fargo, Sioux Falls, Topeka, Springfield, Peoria, Green Bay, Duluth, Burlington, Portsmouth, Concord, Augusta, Bangor, Trenton, Princeton, Annapolis, Dover, Wilmington, Asheville, Columbia, Myrtle Beach, Roswell, Gettysburg, Cambridge, Niagara Falls;
        Irvine, Gilbert, Irving, Garland, Hialeah, Fremont, San Bernardino, Modesto, Fontana, Oxnard, Moreno Valley, Huntington Beach, Yonkers, Worcester, Lowell, Bridgeport, Stamford, Paterson, Elizabeth, Allentown, Erie, Scranton, Harrisburg, Lancaster, Reading, Bethlehem, Youngstown, Canton, Flint, Lansing, Kalamazoo, Saginaw, South Bend, Evansville, Gary, Bloomington, Champaign, Rockford, Joliet, Naperville, Cedar Rapids, Davenport, Dubuque, Sioux City, Rapid City, Bismarck, Missoula, Helena, Bozeman, Butte, Great Falls, Casper, Laramie, Jackson Hole, Pueblo, Fort Collins, Boulder, Provo, Ogden, Park City, Moab, Carson City, Henderson, Tempe, Yuma, Las Cruces, Taos, Midland, Odessa, Abilene, Beaumont, Brownsville, McAllen, Texarkana, Fayetteville, Fort Smith, Hot Springs, Lafayette, Lake Charles, Biloxi, Gulfport, Hattiesburg, Tupelo, Huntsville, Tuscaloosa, Macon, Athens, Columbus, Gainesville, Ocala, Lakeland, Cape Coral, Fort Myers, Boca Raton, Clearwater, Greenville, Spartanburg, Winston-Salem, Wilmington, Roanoke, Lynchburg, Charlottesville, Alexandria, Newport News, Hampton, Chesapeake, Morgantown, Huntington, Frederick, Hagerstown, Wheeling, Utica, Binghamton, Ithaca, Poughkeepsie, Schenectady, Saratoga Springs, Montpelier, Manchester, Nashua, Portland, Lewiston, Newport, Pawtucket, Waterbury, New London, Plymouth, Springfield, New Bedford, Fall River, Nantucket, Bend, Medford, Bellingham, Yakima, Walla Walla, Olympia, Santa Cruz, Monterey, San Luis Obispo, Santa Rosa, Redding, Eureka, Hilo, Sitka, Ketchikan, Nome, Kodiak, Tombstone, Deadwood, Dodge City` },
    { q: 'Name a city in Europe', open: true, drop: ['city'],
      a: `London, Paris, Rome, Berlin, Madrid, Barcelona, Amsterdam;
        Venice, Athens, Vienna, Moscow, Dublin, Lisbon, Prague, Munich, Milan, Brussels, Istanbul, Manchester, Liverpool, Edinburgh, Florence;
        Budapest, Stockholm, Copenhagen, Oslo, Helsinki, Warsaw, Zurich, Geneva, Naples, Hamburg, Frankfurt, Glasgow, Birmingham, St Petersburg=Saint Petersburg, Kyiv=Kiev, Seville, Valencia, Porto=Oporto, Nice, Marseille, Lyon, Monaco, Krakow=Cracow, Reykjavik, Belfast, Cardiff, Oxford, Cambridge, Cologne=Koln, Turin, Pisa, Verona, Bruges, Salzburg, Dubrovnik, Bucharest, Belgrade, Sofia, Zagreb, Leeds, Newcastle, Bristol, Rotterdam, Antwerp, Monte Carlo, Cannes, Bordeaux;
        Stuttgart, Dusseldorf, Dortmund, Leipzig, Dresden, Nuremberg=Nurnberg, Hanover=Hannover, Bremen, Bonn, Heidelberg, Strasbourg, Toulouse, Lille, Nantes, Montpellier, Rennes, Reims, Dijon, Genoa, Bologna, Palermo, Bari, Catania, Siena, Padua=Padova, Trieste, Bilbao, Malaga, Granada, Zaragoza=Saragossa, Cordoba, Toledo, Palma, Salamanca, San Sebastian=Donostia, Braga, Coimbra, Faro, The Hague=Den Haag, Utrecht, Eindhoven, Ghent, Liege, Luxembourg, Basel, Bern=Berne, Lausanne, Lucerne, Innsbruck, Graz, Linz, Gothenburg, Malmo, Bergen, Aarhus, Tallinn, Riga, Vilnius, Minsk, Gdansk, Wroclaw, Poznan, Lodz, Bratislava, Ljubljana, Split, Sarajevo, Skopje, Tirana, Thessaloniki=Salonica, Valletta, Nicosia, Odesa=Odessa, Kharkiv, Lviv, Cork, Galway, Limerick, Aberdeen, Dundee, Inverness, Swansea, Sheffield, Nottingham, Leicester, Southampton, Portsmouth, Brighton, York, Bath, Canterbury, Coventry, Plymouth, Norwich, Chisinau, Podgorica, Pristina, Andorra la Vella, Vaduz, San Marino, Vatican City, Volgograd=Stalingrad, Sochi, Kazan;
        Essen, Duisburg, Bochum, Wuppertal, Bielefeld, Munster, Mannheim, Karlsruhe, Augsburg, Freiburg, Kiel, Lubeck, Rostock, Magdeburg, Erfurt, Potsdam, Aachen, Mainz, Wiesbaden, Regensburg, Wurzburg, Le Havre, Rouen, Caen, Brest, Tours, Orleans, Limoges, Clermont-Ferrand, Saint-Etienne, Grenoble, Toulon, Avignon, Nimes, Perpignan, Biarritz, Calais, Metz, Nancy, Amiens, Brescia, Parma, Modena, Ravenna, Rimini, Perugia, Ancona, Pescara, Salerno, Messina, Cagliari, Bergamo, Vicenza, Lucca, Murcia, Alicante, Vigo, Gijon, Oviedo, Santander, Pamplona, Valladolid, Burgos, Leon, Santiago de Compostela, Cadiz, Almeria, Girona, Tarragona, Las Palmas, Funchal, Setubal, Groningen, Maastricht, Leiden, Haarlem, Delft, Leuven, Namur, Charleroi, St Gallen, Lugano, Klagenfurt, Uppsala, Vasteras, Trondheim, Stavanger, Tromso, Odense, Aalborg, Tampere, Turku, Espoo, Tartu, Kaunas, Klaipeda, Daugavpils, Brest, Gomel, Szczecin, Lublin, Katowice, Bydgoszcz, Brno, Ostrava, Plzen=Pilsen, Kosice, Debrecen, Szeged, Pecs, Cluj-Napoca=Cluj, Timisoara, Iasi, Constanta, Brasov, Plovdiv, Varna, Burgas, Novi Sad, Nis, Rijeka, Zadar, Maribor, Mostar, Banja Luka, Durres, Patras, Heraklion, Rhodes, Dnipro, Donetsk, Zaporizhzhia, Nizhny Novgorod, Samara, Rostov-on-Don=Rostov, Kaliningrad, Murmansk, Derry=Londonderry, Waterford, Kilkenny, Stirling, Perth, Newport, Wrexham, Exeter, Gloucester, Worcester, Hereford, Chester, Durham, Carlisle, Lincoln, Peterborough, Ipswich, Reading, Derby, Stoke-on-Trent=Stoke, Wolverhampton, Sunderland, Hull=Kingston upon Hull, Bradford, Winchester, Salisbury, Blackpool, Bournemouth` },
  );

  return out;
})();
