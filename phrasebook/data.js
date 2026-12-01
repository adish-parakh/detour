// Language data for Phrasebook.
//
// Each row: name, other accepted names, family, branch, group, latitude, longitude, homeland,
// then six phrasebook entries: water | one, two, three | house | thank you | hello | its own name.
// The last flag is true when the entries are romanised from another script.
//
// Classifications are simplified to three levels, and the position is the language's
// approximate homeland rather than everywhere it is spoken. "English" has no entries:
// it can be guessed but is never the answer.

var PHRASEBOOK_CLUES = ['water', 'one, two, three', 'house', 'thank you', 'hello', 'its own name'];

var PHRASEBOOK_LANGS = [
  // ---------- Indo-European: Germanic ----------
  ['English', '', 'Indo-European', 'Germanic', 'West Germanic', 52.5, -1.5, 'England'],
  ['German', 'Deutsch', 'Indo-European', 'Germanic', 'West Germanic', 51, 10, 'Germany', 'Wasser', 'eins · zwei · drei', 'Haus', 'danke', 'hallo', 'Deutsch', false],
  ['Dutch', 'Nederlands, Flemish', 'Indo-European', 'Germanic', 'West Germanic', 52.2, 5.3, 'the Netherlands', 'water', 'een · twee · drie', 'huis', 'dank je', 'hallo', 'Nederlands', false],
  ['Afrikaans', '', 'Indo-European', 'Germanic', 'West Germanic', -31, 22, 'South Africa', 'water', 'een · twee · drie', 'huis', 'dankie', 'hallo', 'Afrikaans', false],
  ['Swedish', 'Svenska', 'Indo-European', 'Germanic', 'North Germanic', 60, 15, 'Sweden', 'vatten', 'en · två · tre', 'hus', 'tack', 'hej', 'svenska', false],
  ['Norwegian', 'Norsk', 'Indo-European', 'Germanic', 'North Germanic', 61, 9, 'Norway', 'vann', 'en · to · tre', 'hus', 'takk', 'hei', 'norsk', false],
  ['Danish', 'Dansk', 'Indo-European', 'Germanic', 'North Germanic', 56, 10, 'Denmark', 'vand', 'en · to · tre', 'hus', 'tak', 'hej', 'dansk', false],
  ['Icelandic', '', 'Indo-European', 'Germanic', 'North Germanic', 65, -18, 'Iceland', 'vatn', 'einn · tveir · þrír', 'hús', 'takk', 'halló', 'íslenska', false],

  // ---------- Indo-European: Romance ----------
  ['French', 'Francais', 'Indo-European', 'Romance', 'Gallo-Romance', 47, 2, 'France', 'eau', 'un · deux · trois', 'maison', 'merci', 'bonjour', 'français', false],
  ['Spanish', 'Espanol, Castilian', 'Indo-European', 'Romance', 'Ibero-Romance', 40, -4, 'Spain', 'agua', 'uno · dos · tres', 'casa', 'gracias', 'hola', 'español', false],
  ['Portuguese', '', 'Indo-European', 'Romance', 'Ibero-Romance', 39.5, -8, 'Portugal', 'água', 'um · dois · três', 'casa', 'obrigado', 'olá', 'português', false],
  ['Italian', 'Italiano', 'Indo-European', 'Romance', 'Italo-Romance', 42.5, 12.5, 'Italy', 'acqua', 'uno · due · tre', 'casa', 'grazie', 'ciao', 'italiano', false],
  ['Catalan', '', 'Indo-European', 'Romance', 'Occitano-Romance', 41.7, 1.8, 'Catalonia', 'aigua', 'un · dos · tres', 'casa', 'gràcies', 'hola', 'català', false],
  ['Romanian', '', 'Indo-European', 'Romance', 'Eastern Romance', 46, 25, 'Romania', 'apă', 'unu · doi · trei', 'casă', 'mulțumesc', 'bună ziua', 'română', false],
  ['Latin', '', 'Indo-European', 'Romance', 'Latin', 41.9, 12.5, 'ancient Rome', 'aqua', 'unus · duo · tres', 'domus', 'gratias tibi ago', 'salve', 'lingua Latina', false],

  // ---------- Indo-European: Celtic ----------
  ['Irish', 'Gaeilge, Irish Gaelic', 'Indo-European', 'Celtic', 'Goidelic', 53.3, -8, 'Ireland', 'uisce', 'a haon · a dó · a trí', 'teach', 'go raibh maith agat', 'dia dhuit', 'Gaeilge', false],
  ['Scottish Gaelic', 'Gaelic, Scots Gaelic', 'Indo-European', 'Celtic', 'Goidelic', 57.3, -5.5, 'the Scottish Highlands', 'uisge', 'aon · dhà · trì', 'taigh', 'tapadh leat', 'halò', 'Gàidhlig', false],
  ['Welsh', 'Cymraeg', 'Indo-European', 'Celtic', 'Brythonic', 52.3, -3.7, 'Wales', 'dŵr', 'un · dau · tri', 'tŷ', 'diolch', 'shwmae', 'Cymraeg', false],
  ['Breton', '', 'Indo-European', 'Celtic', 'Brythonic', 48.2, -3.2, 'Brittany', 'dour', 'unan · daou · tri', 'ti', 'trugarez', 'demat', 'brezhoneg', false],

  // ---------- Indo-European: Slavic & Baltic ----------
  ['Russian', '', 'Indo-European', 'Slavic', 'East Slavic', 56, 38, 'Russia', 'voda', 'odin · dva · tri', 'dom', 'spasibo', 'privet', 'русский (russkiy)', true],
  ['Ukrainian', '', 'Indo-European', 'Slavic', 'East Slavic', 49, 32, 'Ukraine', 'voda', 'odyn · dva · try', 'dim', 'dyakuyu', 'pryvit', 'українська (ukrayinska)', true],
  ['Polish', 'Polski', 'Indo-European', 'Slavic', 'West Slavic', 52, 19, 'Poland', 'woda', 'jeden · dwa · trzy', 'dom', 'dziękuję', 'cześć', 'polski', false],
  ['Czech', '', 'Indo-European', 'Slavic', 'West Slavic', 49.8, 15.5, 'Czechia', 'voda', 'jeden · dva · tři', 'dům', 'děkuji', 'ahoj', 'čeština', false],
  ['Bulgarian', '', 'Indo-European', 'Slavic', 'South Slavic', 42.7, 25.3, 'Bulgaria', 'voda', 'edno · dve · tri', 'kăshta', 'blagodarya', 'zdravey', 'български (bălgarski)', true],
  ['Serbian', 'Serbo-Croatian', 'Indo-European', 'Slavic', 'South Slavic', 44, 21, 'Serbia', 'voda', 'jedan · dva · tri', 'kuća', 'hvala', 'zdravo', 'српски (srpski)', true],
  ['Slovene', 'Slovenian', 'Indo-European', 'Slavic', 'South Slavic', 46.1, 14.8, 'Slovenia', 'voda', 'ena · dve · tri', 'hiša', 'hvala', 'živjo', 'slovenščina', false],
  ['Lithuanian', '', 'Indo-European', 'Baltic', 'East Baltic', 55.3, 24, 'Lithuania', 'vanduo', 'vienas · du · trys', 'namas', 'ačiū', 'labas', 'lietuvių', false],
  ['Latvian', '', 'Indo-European', 'Baltic', 'East Baltic', 57, 25, 'Latvia', 'ūdens', 'viens · divi · trīs', 'māja', 'paldies', 'sveiki', 'latviešu', false],

  // ---------- Indo-European: others ----------
  ['Greek', '', 'Indo-European', 'Hellenic', '', 39, 22, 'Greece', 'neró', 'éna · dýo · tría', 'spíti', 'efcharistó', 'geia sou', 'Ελληνικά (elliniká)', true],
  ['Albanian', 'Shqip', 'Indo-European', 'Albanian', '', 41, 20, 'Albania', 'ujë', 'një · dy · tre', 'shtëpi', 'faleminderit', 'përshëndetje', 'shqip', false],
  ['Armenian', '', 'Indo-European', 'Armenian', '', 40.2, 44.5, 'Armenia', 'jur', 'mek · yerku · yerek', 'tun', 'shnorhakalutyun', 'barev', 'հայերեն (hayeren)', true],
  ['Persian', 'Farsi', 'Indo-European', 'Indo-Iranian', 'Iranian', 32.5, 53, 'Iran', 'āb', 'yek · do · se', 'khāne', 'mamnun', 'salām', 'فارسی (fārsi)', true],
  ['Kurdish', 'Kurmanji', 'Indo-European', 'Indo-Iranian', 'Iranian', 37.5, 42, 'Kurdistan', 'av', 'yek · du · sê', 'mal', 'spas', 'silav', 'Kurdî', false],
  ['Pashto', 'Pushto', 'Indo-European', 'Indo-Iranian', 'Iranian', 33, 67, 'Afghanistan', 'obə', 'yaw · dwa · dre', 'kor', 'manana', 'salām', 'پښتو (paṣhto)', true],
  ['Hindi', '', 'Indo-European', 'Indo-Iranian', 'Indo-Aryan', 27, 80, 'northern India', 'pānī', 'ek · do · tīn', 'ghar', 'dhanyavād', 'namaste', 'हिन्दी (hindī)', true],
  ['Urdu', '', 'Indo-European', 'Indo-Iranian', 'Indo-Aryan', 30.5, 72.5, 'Pakistan', 'pānī', 'ek · do · tīn', 'ghar', 'shukriyā', 'assalām ʿalaykum', 'اردو (urdū)', true],
  ['Bengali', 'Bangla', 'Indo-European', 'Indo-Iranian', 'Indo-Aryan', 24, 90, 'Bengal', 'jol', 'ek · dui · tin', 'bari', 'dhonnobad', 'nomoshkar', 'বাংলা (bangla)', true],
  ['Punjabi', 'Panjabi', 'Indo-European', 'Indo-Iranian', 'Indo-Aryan', 31, 75, 'Punjab', 'pāṇī', 'ikk · do · tinn', 'ghar', 'dhanvād', 'sat srī akāl', 'ਪੰਜਾਬੀ (panjābī)', true],
  ['Gujarati', '', 'Indo-European', 'Indo-Iranian', 'Indo-Aryan', 22.5, 71.5, 'Gujarat', 'pāṇī', 'ek · be · traṇ', 'ghar', 'ābhār', 'kem cho', 'ગુજરાતી (gujarātī)', true],
  ['Marathi', '', 'Indo-European', 'Indo-Iranian', 'Indo-Aryan', 19, 76, 'Maharashtra', 'pāṇī', 'ek · don · tīn', 'ghar', 'dhanyavād', 'namaskār', 'मराठी (marāṭhī)', true],
  ['Nepali', '', 'Indo-European', 'Indo-Iranian', 'Indo-Aryan', 28, 84, 'Nepal', 'pānī', 'ek · dui · tīn', 'ghar', 'dhanyabād', 'namaste', 'नेपाली (nepālī)', true],
  ['Sinhala', 'Sinhalese', 'Indo-European', 'Indo-Iranian', 'Indo-Aryan', 7.5, 80.7, 'Sri Lanka', 'watura', 'eka · deka · thuna', 'gedara', 'istuti', 'ayubowan', 'සිංහල (sinhala)', true],

  // ---------- Uralic, Turkic, Caucasus, Basque ----------
  ['Finnish', 'Suomi', 'Uralic', 'Finnic', '', 62, 26, 'Finland', 'vesi', 'yksi · kaksi · kolme', 'talo', 'kiitos', 'moi', 'suomi', false],
  ['Estonian', '', 'Uralic', 'Finnic', '', 58.7, 25.5, 'Estonia', 'vesi', 'üks · kaks · kolm', 'maja', 'aitäh', 'tere', 'eesti', false],
  ['Hungarian', 'Magyar', 'Uralic', 'Ugric', '', 47, 19.5, 'Hungary', 'víz', 'egy · kettő · három', 'ház', 'köszönöm', 'szia', 'magyar', false],
  ['Turkish', '', 'Turkic', 'Common Turkic', 'Oghuz', 39, 35, 'Turkey', 'su', 'bir · iki · üç', 'ev', 'teşekkür ederim', 'merhaba', 'Türkçe', false],
  ['Azerbaijani', 'Azeri', 'Turkic', 'Common Turkic', 'Oghuz', 40.4, 48, 'Azerbaijan', 'su', 'bir · iki · üç', 'ev', 'təşəkkür edirəm', 'salam', 'Azərbaycanca', false],
  ['Kazakh', '', 'Turkic', 'Common Turkic', 'Kipchak', 48, 67, 'Kazakhstan', 'su', 'bir · eki · üsh', 'üy', 'rakhmet', 'sälem', 'қазақша (qazaqsha)', true],
  ['Uzbek', '', 'Turkic', 'Common Turkic', 'Karluk', 41, 64, 'Uzbekistan', 'suv', 'bir · ikki · uch', 'uy', 'rahmat', 'salom', 'oʻzbekcha', false],
  ['Georgian', '', 'Kartvelian', '', '', 42, 43.5, 'Georgia', 'tsqali', 'erti · ori · sami', 'sakhli', 'madloba', 'gamarjoba', 'ქართული (kartuli)', true],
  ['Basque', 'Euskara', 'Basque (isolate)', '', '', 43, -2, 'the Basque Country', 'ur', 'bat · bi · hiru', 'etxe', 'eskerrik asko', 'kaixo', 'euskara', false],

  // ---------- Afro-Asiatic ----------
  ['Arabic', '', 'Afro-Asiatic', 'Semitic', 'Arabic', 24, 45, 'the Arabian Peninsula', 'māʼ', 'wāḥid · ithnān · thalātha', 'bayt', 'shukran', 'marḥaban', 'العربية (al-ʿarabiyya)', true],
  ['Maltese', 'Malti', 'Afro-Asiatic', 'Semitic', 'Arabic', 35.9, 14.4, 'Malta', 'ilma', 'wieħed · tnejn · tlieta', 'dar', 'grazzi', 'bonġu', 'Malti', false],
  ['Hebrew', '', 'Afro-Asiatic', 'Semitic', 'Canaanite', 31.5, 35, 'Israel', 'mayim', 'echad · shtayim · shalosh', 'bayit', 'toda', 'shalom', 'עברית (ivrit)', true],
  ['Amharic', '', 'Afro-Asiatic', 'Semitic', 'Ethiosemitic', 10, 38.5, 'Ethiopia', 'wiha', 'and · hulet · sost', 'bet', 'ameseginalehu', 'selam', 'አማርኛ (amarəñña)', true],
  ['Somali', '', 'Afro-Asiatic', 'Cushitic', '', 5, 46, 'Somalia', 'biyo', 'kow · laba · saddex', 'guri', 'mahadsanid', 'iska warran', 'Af-Soomaali', false],
  ['Hausa', '', 'Afro-Asiatic', 'Chadic', '', 12, 8.5, 'northern Nigeria', 'ruwa', 'ɗaya · biyu · uku', 'gida', 'na gode', 'sannu', 'Hausa', false],

  // ---------- Niger–Congo ----------
  ['Swahili', 'Kiswahili', 'Niger–Congo', 'Bantu', 'Sabaki', -6, 39, 'the East African coast', 'maji', 'moja · mbili · tatu', 'nyumba', 'asante', 'hujambo', 'Kiswahili', false],
  ['Zulu', 'isiZulu', 'Niger–Congo', 'Bantu', 'Nguni', -28.5, 31, 'KwaZulu-Natal, South Africa', 'amanzi', 'kunye · kubili · kuthathu', 'indlu', 'ngiyabonga', 'sawubona', 'isiZulu', false],
  ['Xhosa', 'isiXhosa', 'Niger–Congo', 'Bantu', 'Nguni', -32, 27.5, 'the Eastern Cape, South Africa', 'amanzi', 'nye · mbini · ntathu', 'indlu', 'enkosi', 'molo', 'isiXhosa', false],
  ['Shona', 'chiShona', 'Niger–Congo', 'Bantu', 'Shona', -18.5, 31, 'Zimbabwe', 'mvura', 'poshi · piri · tatu', 'imba', 'ndatenda', 'mhoro', 'chiShona', false],
  ['Yoruba', '', 'Niger–Congo', 'Volta–Niger', 'Yoruboid', 7.8, 4, 'south-western Nigeria', 'omi', 'ọ̀kan · èjì · ẹ̀ta', 'ilé', 'ẹ ṣé', 'báwo ni', 'Yorùbá', false],
  ['Igbo', 'Ibo', 'Niger–Congo', 'Volta–Niger', 'Igboid', 5.8, 7.3, 'south-eastern Nigeria', 'mmiri', 'otu · abụọ · atọ', 'ụlọ', 'daalụ', 'ndewo', 'Igbo', false],
  ['Wolof', '', 'Niger–Congo', 'Senegambian', '', 15, -16.5, 'Senegal', 'ndox', 'benn · ñaar · ñett', 'kër', 'jërëjëf', 'na nga def', 'Wolof', false],

  // ---------- South India ----------
  ['Tamil', '', 'Dravidian', 'South Dravidian', 'Tamil–Malayalam', 11, 78.5, 'Tamil Nadu', 'taṇṇīr', 'oṉṟu · iraṇṭu · mūṉṟu', 'vīṭu', 'naṉṟi', 'vaṇakkam', 'தமிழ் (tamiḻ)', true],
  ['Malayalam', '', 'Dravidian', 'South Dravidian', 'Tamil–Malayalam', 10, 76.5, 'Kerala', 'veḷḷam', 'onnu · raṇḍu · mūnnu', 'vīṭu', 'nanni', 'namaskāram', 'മലയാളം (malayāḷam)', true],
  ['Kannada', '', 'Dravidian', 'South Dravidian', 'Kannada', 14.5, 76, 'Karnataka', 'nīru', 'ondu · eraḍu · mūru', 'mane', 'dhanyavādagaḷu', 'namaskāra', 'ಕನ್ನಡ (kannaḍa)', true],
  ['Telugu', '', 'Dravidian', 'South-Central Dravidian', '', 16.5, 79.5, 'Andhra Pradesh and Telangana', 'nīḷḷu', 'okaṭi · reṇḍu · mūḍu', 'illu', 'dhanyavādālu', 'namaskāram', 'తెలుగు (telugu)', true],

  // ---------- East & Southeast Asia ----------
  ['Mandarin', 'Chinese, Mandarin Chinese, Putonghua', 'Sino-Tibetan', 'Sinitic', 'Mandarin', 39.9, 116.4, 'northern China', 'shuǐ', 'yī · èr · sān', 'fángzi', 'xièxie', 'nǐ hǎo', '普通话 (pǔtōnghuà)', true],
  ['Cantonese', 'Yue', 'Sino-Tibetan', 'Sinitic', 'Yue', 23, 113.3, 'Guangdong and Hong Kong', 'séui', 'yāt · yih · sāam', 'ūk', 'm̀h gōi', 'néih hóu', '廣東話 (gwóngdūng wá)', true],
  ['Tibetan', '', 'Sino-Tibetan', 'Tibeto-Burman', 'Bodish', 30, 91, 'Tibet', 'chu', 'chik · nyi · sum', 'khangpa', 'thuk-je-che', 'tashi delek', 'བོད་སྐད (bod skad)', true],
  ['Burmese', 'Myanmar', 'Sino-Tibetan', 'Tibeto-Burman', 'Lolo-Burmese', 21, 96, 'Myanmar', 'yei', 'tit · hnit · thoun', 'ein', 'kyeizu tin ba de', 'mingalaba', 'မြန်မာစာ (myanma sa)', true],
  ['Japanese', 'Nihongo', 'Japonic', '', '', 36, 138, 'Japan', 'mizu', 'ichi · ni · san', 'ie', 'arigatō', 'konnichiwa', '日本語 (nihongo)', true],
  ['Korean', '', 'Koreanic', '', '', 37, 127.5, 'Korea', 'mul', 'hana · dul · set', 'jip', 'gamsahamnida', 'annyeonghaseyo', '한국어 (hangugeo)', true],
  ['Mongolian', '', 'Mongolic', '', '', 47, 105, 'Mongolia', 'us', 'neg · khoyor · gurav', 'ger', 'bayarlalaa', 'sain baina uu', 'монгол хэл (mongol khel)', true],
  ['Thai', 'Siamese', 'Kra–Dai', 'Tai', 'Southwestern Tai', 15, 101, 'Thailand', 'nám', 'nùeng · sǎwng · sǎam', 'bâan', 'khàwp khun', 'sawàt dii', 'ภาษาไทย (phasa thai)', true],
  ['Lao', 'Laotian', 'Kra–Dai', 'Tai', 'Southwestern Tai', 18, 103, 'Laos', 'nâm', 'nueng · song · sam', 'heuan', 'khop chai', 'sabaidee', 'ພາສາລາວ (phasa lao)', true],
  ['Vietnamese', '', 'Austroasiatic', 'Vietic', '', 21, 105.8, 'Vietnam', 'nước', 'một · hai · ba', 'nhà', 'cảm ơn', 'xin chào', 'tiếng Việt', false],
  ['Khmer', 'Cambodian', 'Austroasiatic', 'Khmeric', '', 12.5, 105, 'Cambodia', 'tuk', 'muoy · pii · bei', 'pteah', 'arkun', 'suosdei', 'ភាសាខ្មែរ (phiəsaa khmae)', true],

  // ---------- Austronesian ----------
  ['Indonesian', 'Bahasa Indonesia', 'Austronesian', 'Western Malayo-Polynesian', 'Malayic', -6.2, 106.8, 'Indonesia', 'air', 'satu · dua · tiga', 'rumah', 'terima kasih', 'halo', 'bahasa Indonesia', false],
  ['Tagalog', 'Filipino', 'Austronesian', 'Western Malayo-Polynesian', 'Philippine', 14.6, 121, 'the Philippines', 'tubig', 'isa · dalawa · tatlo', 'bahay', 'salamat', 'kumusta', 'Tagalog', false],
  ['Malagasy', '', 'Austronesian', 'Western Malayo-Polynesian', 'Barito', -19, 47, 'Madagascar', 'rano', 'iray · roa · telo', 'trano', 'misaotra', 'manao ahoana', 'Malagasy', false],
  ['Maori', 'Te Reo, Te Reo Maori', 'Austronesian', 'Oceanic', 'Polynesian', -39, 176, 'New Zealand', 'wai', 'tahi · rua · toru', 'whare', 'ngā mihi', 'kia ora', 'te reo Māori', false],
  ['Hawaiian', '', 'Austronesian', 'Oceanic', 'Polynesian', 20.5, -157, 'Hawaii', 'wai', 'ʻekahi · ʻelua · ʻekolu', 'hale', 'mahalo', 'aloha', 'ʻŌlelo Hawaiʻi', false],
  ['Samoan', '', 'Austronesian', 'Oceanic', 'Polynesian', -13.8, -172, 'Samoa', 'vai', 'tasi · lua · tolu', 'fale', 'faʻafetai', 'talofa', 'gagana Sāmoa', false],
  ['Tongan', '', 'Austronesian', 'Oceanic', 'Polynesian', -21.2, -175.2, 'Tonga', 'vai', 'taha · ua · tolu', 'fale', 'mālō', 'mālō e lelei', 'lea faka-Tonga', false],
  ['Fijian', '', 'Austronesian', 'Oceanic', 'Fijian', -17.8, 178, 'Fiji', 'wai', 'dua · rua · tolu', 'vale', 'vinaka', 'bula', 'vosa vaka-Viti', false],

  // ---------- The Americas ----------
  ['Quechua', 'Runasimi', 'Quechuan', '', '', -13.5, -72, 'the Andes of Peru', 'yaku', 'huk · iskay · kimsa', 'wasi', 'sulpayki', 'allillanchu', 'Runa Simi', false],
  ['Guarani', '', 'Tupian', 'Tupi–Guarani', '', -24, -57, 'Paraguay', 'y', 'peteĩ · mokõi · mbohapy', 'óga', 'aguyje', 'mbaʼéichapa', 'avañeʼẽ', false],
  ['Nahuatl', 'Aztec', 'Uto-Aztecan', 'Nahuan', '', 19.3, -98.5, 'central Mexico', 'atl', 'ce · ome · eyi', 'calli', 'tlazohcamati', 'niltze', 'nāhuatl', false],
  ['Navajo', 'Dine', 'Na-Dene', 'Athabaskan', '', 36.2, -109.5, 'the south-western United States', 'tó', 'tʼááłáʼí · naaki · tááʼ', 'hooghan', 'ahéheeʼ', 'yáʼátʼééh', 'Diné bizaad', false],
  ['Greenlandic', 'Kalaallisut', 'Eskimo–Aleut', 'Inuit', '', 65, -51, 'Greenland', 'imeq', 'ataaseq · marluk · pingasut', 'illu', 'qujanaq', 'aluu', 'kalaallisut', false],
];

// The first five entries in each language's own script, for the languages whose rows above
// are romanised. The game shows the script first with the Latin letters underneath.
var PHRASEBOOK_SCRIPT = {
  Russian: ['вода', 'один · два · три', 'дом', 'спасибо', 'привет'],
  Ukrainian: ['вода', 'один · два · три', 'дім', 'дякую', 'привіт'],
  Bulgarian: ['вода', 'едно · две · три', 'къща', 'благодаря', 'здравей'],
  Serbian: ['вода', 'један · два · три', 'кућа', 'хвала', 'здраво'],
  Greek: ['νερό', 'ένα · δύο · τρία', 'σπίτι', 'ευχαριστώ', 'γεια σου'],
  Armenian: ['ջուր', 'մեկ · երկու · երեք', 'տուն', 'շնորհակալություն', 'բարև'],
  Persian: ['آب', 'یک · دو · سه', 'خانه', 'ممنون', 'سلام'],
  Pashto: ['اوبه', 'يو · دوه · درې', 'کور', 'مننه', 'سلام'],
  Hindi: ['पानी', 'एक · दो · तीन', 'घर', 'धन्यवाद', 'नमस्ते'],
  Urdu: ['پانی', 'ایک · دو · تین', 'گھر', 'شکریہ', 'السلام علیکم'],
  Bengali: ['জল', 'এক · দুই · তিন', 'বাড়ি', 'ধন্যবাদ', 'নমস্কার'],
  Punjabi: ['ਪਾਣੀ', 'ਇੱਕ · ਦੋ · ਤਿੰਨ', 'ਘਰ', 'ਧੰਨਵਾਦ', 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ'],
  Gujarati: ['પાણી', 'એક · બે · ત્રણ', 'ઘર', 'આભાર', 'કેમ છો'],
  Marathi: ['पाणी', 'एक · दोन · तीन', 'घर', 'धन्यवाद', 'नमस्कार'],
  Nepali: ['पानी', 'एक · दुई · तीन', 'घर', 'धन्यवाद', 'नमस्ते'],
  Sinhala: ['වතුර', 'එක · දෙක · තුන', 'ගෙදර', 'ස්තුතියි', 'ආයුබෝවන්'],
  Kazakh: ['су', 'бір · екі · үш', 'үй', 'рақмет', 'сәлем'],
  Georgian: ['წყალი', 'ერთი · ორი · სამი', 'სახლი', 'მადლობა', 'გამარჯობა'],
  Arabic: ['ماء', 'واحد · اثنان · ثلاثة', 'بيت', 'شكرا', 'مرحبا'],
  Hebrew: ['מים', 'אחד · שתיים · שלוש', 'בית', 'תודה', 'שלום'],
  Amharic: ['ውሃ', 'አንድ · ሁለት · ሶስት', 'ቤት', 'አመሰግናለሁ', 'ሰላም'],
  Tamil: ['தண்ணீர்', 'ஒன்று · இரண்டு · மூன்று', 'வீடு', 'நன்றி', 'வணக்கம்'],
  Malayalam: ['വെള്ളം', 'ഒന്ന് · രണ്ട് · മൂന്ന്', 'വീട്', 'നന്ദി', 'നമസ്കാരം'],
  Kannada: ['ನೀರು', 'ಒಂದು · ಎರಡು · ಮೂರು', 'ಮನೆ', 'ಧನ್ಯವಾದಗಳು', 'ನಮಸ್ಕಾರ'],
  Telugu: ['నీళ్ళు', 'ఒకటి · రెండు · మూడు', 'ఇల్లు', 'ధన్యవాదాలు', 'నమస్కారం'],
  Mandarin: ['水', '一 · 二 · 三', '房子', '谢谢', '你好'],
  Cantonese: ['水', '一 · 二 · 三', '屋', '唔該', '你好'],
  Tibetan: ['ཆུ', 'གཅིག · གཉིས · གསུམ', 'ཁང་པ', 'ཐུགས་རྗེ་ཆེ', 'བཀྲ་ཤིས་བདེ་ལེགས'],
  Burmese: ['ရေ', 'တစ် · နှစ် · သုံး', 'အိမ်', 'ကျေးဇူးတင်ပါတယ်', 'မင်္ဂလာပါ'],
  Japanese: ['水', '一 · 二 · 三', '家', 'ありがとう', 'こんにちは'],
  Korean: ['물', '하나 · 둘 · 셋', '집', '감사합니다', '안녕하세요'],
  Mongolian: ['ус', 'нэг · хоёр · гурав', 'гэр', 'баярлалаа', 'сайн байна уу'],
  Thai: ['น้ำ', 'หนึ่ง · สอง · สาม', 'บ้าน', 'ขอบคุณ', 'สวัสดี'],
  Lao: ['ນ້ຳ', 'ໜຶ່ງ · ສອງ · ສາມ', 'ເຮືອນ', 'ຂອບໃຈ', 'ສະບາຍດີ'],
  Khmer: ['ទឹក', 'មួយ · ពីរ · បី', 'ផ្ទះ', 'អរគុណ', 'សួស្តី'],
};
