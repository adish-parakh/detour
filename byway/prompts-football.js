// Question bank for Byway, part 4: football. Topbinz (the football edition) plays from it,
// and so does a football-themed Byway trip, whenever the question writer can't supply questions.
// The format is described at the top of prompts.js.
//
// These questions are kept in a list of their own rather than added to BYWAY_PROMPTS, so that
// an ordinary trip isn't half football.
//
// Records move on, so every question about winners, hosts or scorers says which years it
// covers. An answer is only here if it is certain; a list marked open is long but not complete.

var BYWAY_FOOTBALL = (() => {
  'use strict';

  // Other names a club is typed by. Each club is spelled out once here and the questions below
  // use the full name; clubs() adds the short forms.
  const ALSO = {
    'Manchester United': 'Man United=Man Utd=Man U', 'Manchester City': 'Man City', 'Tottenham Hotspur': 'Tottenham=Spurs',
    'Wolverhampton Wanderers': 'Wolves', 'West Bromwich Albion': 'West Brom=WBA', 'West Ham United': 'West Ham',
    'Newcastle United': 'Newcastle', 'Leeds United': 'Leeds', 'Leicester City': 'Leicester', 'Nottingham Forest': 'Forest=Notts Forest',
    'Brighton & Hove Albion': 'Brighton', 'Queens Park Rangers': 'QPR', 'Sheffield Wednesday': 'Sheff Wed', 'Sheffield United': 'Sheff Utd',
    'Blackburn Rovers': 'Blackburn', 'Bolton Wanderers': 'Bolton', 'Norwich City': 'Norwich', 'Ipswich Town': 'Ipswich',
    'Derby County': 'Derby', 'Stoke City': 'Stoke', 'Hull City': 'Hull', 'Swansea City': 'Swansea', 'Cardiff City': 'Cardiff',
    'Birmingham City': 'Birmingham', 'Coventry City': 'Coventry', 'Charlton Athletic': 'Charlton', 'Wigan Athletic': 'Wigan',
    'Oldham Athletic': 'Oldham', 'Huddersfield Town': 'Huddersfield', 'Luton Town': 'Luton', 'Swindon Town': 'Swindon',
    'Bradford City': 'Bradford', 'Preston North End': 'Preston=PNE', 'Crystal Palace': 'Palace', 'Aston Villa': 'Villa',
    'Paris Saint-Germain': 'PSG=Paris SG=Paris', 'Bayern Munich': 'Bayern', 'Borussia Dortmund': 'Dortmund=BVB',
    'Borussia Monchengladbach': 'Monchengladbach=Gladbach', 'AC Milan': 'Milan', 'Inter Milan': 'Inter=Internazionale',
    'Juventus': 'Juve', 'Barcelona': 'Barca', 'Atletico Madrid': 'Atletico', 'Athletic Bilbao': 'Athletic Club=Bilbao',
    'Deportivo La Coruna': 'Deportivo=Depor', 'Real Betis': 'Betis', 'PSV Eindhoven': 'PSV', 'Red Star Belgrade': 'Red Star=Crvena Zvezda',
    'Steaua Bucharest': 'Steaua=FCSB', 'Marseille': 'Olympique de Marseille=OM', 'Hamburg': 'Hamburger SV=HSV',
    'Bayer Leverkusen': 'Leverkusen', 'Eintracht Frankfurt': 'Frankfurt', 'Werder Bremen': 'Bremen', 'Stuttgart': 'VfB Stuttgart',
    'Cologne': 'Koln=1 FC Koln', 'Kaiserslautern': '1 FC Kaiserslautern', '1860 Munich': 'TSV 1860 Munich=1860 Munchen=Munich 1860',
    'Eintracht Braunschweig': 'Braunschweig=Brunswick', 'Nuremberg': 'Nurnberg=1 FC Nurnberg', 'Wolfsburg': 'VfL Wolfsburg',
    'Sporting CP': 'Sporting Lisbon=Sporting', 'Dynamo Kyiv': 'Dynamo Kiev=Dinamo Kiev', 'IFK Gothenburg': 'IFK Goteborg=Gothenburg=Goteborg',
    'Zenit Saint Petersburg': 'Zenit=Zenit St Petersburg', 'Shakhtar Donetsk': 'Shakhtar', 'CSKA Moscow': 'CSKA', 'Real Zaragoza': 'Zaragoza',
    'Hellas Verona': 'Verona', 'Dundee United': 'Dundee Utd', 'Heart of Midlothian': 'Hearts', 'Hibernian': 'Hibs',
    'Schalke 04': 'Schalke', 'LDU Quito': 'Liga de Quito=LDU', 'Velez Sarsfield': 'Velez', 'Racing Club': 'Racing Club de Avellaneda',
    'Vasco da Gama': 'Vasco', 'Dinamo Tbilisi': 'Dynamo Tbilisi', 'Malmo FF': 'Malmo', 'LA Galaxy': 'Los Angeles Galaxy=Galaxy',
  };
  const clubs = (text) => text.split(';').map((tier) => tier.split(',').map((name) => {
    const full = name.trim();
    return ALSO[full] ? full + '=' + ALSO[full] : full;
  }).join(', ')).join(';');
  const CLUB = ['fc', 'cf', 'afc', 'club', 'the', 'football'];
  const GROUND = ['stadium', 'stadion', 'estadio', 'stadio', 'stade', 'the'];

  return [

    // ---------- nations ----------

    { q: 'Name a country that played in a men\'s World Cup final between 1930 and 2022',
      note: 'West Germany\'s finals count for Germany.',
      a: `Brazil, Argentina, Germany=West Germany, France;
        Italy, Spain, England;
        Netherlands=Holland, Uruguay, Croatia;
        Hungary, Sweden;
        Czechoslovakia` },
    { q: 'Name a country that hosted or co-hosted a men\'s World Cup between 1930 and 2026',
      a: `Brazil, Qatar, United States=USA=US=America, England;
        Germany=West Germany, Russia, South Africa, Mexico, France;
        Italy, Spain, Japan, South Korea=Korea=Korea Republic, Argentina, Canada;
        Uruguay, Switzerland;
        Sweden, Chile` },
    { q: 'Name a country that played in the final of a men\'s European Championship between 1960 and 2024',
      a: `Spain, England, Italy, Germany=West Germany, France;
        Portugal, Netherlands=Holland;
        Greece, Denmark;
        Belgium, Soviet Union=USSR, Czech Republic=Czechia;
        Czechoslovakia, Yugoslavia` },
    { q: 'Name a country that hosted or co-hosted a men\'s European Championship between 1960 and 2016',
      note: 'Euro 2020 was spread across the continent, so the question stops at 2016.',
      a: `France, England, Germany=West Germany;
        Spain, Italy, Portugal;
        Netherlands=Holland, Belgium, Poland, Ukraine;
        Austria, Switzerland, Sweden;
        Yugoslavia` },
    { q: 'Name a country that played at the men\'s World Cup finals at least once between 1930 and 2022',
      note: 'A country counts under its old name too: the Soviet Union for Russia, Zaire for DR Congo.',
      a: `Brazil, Germany=West Germany, Argentina, France, England, Spain, Italy;
        Netherlands=Holland, Portugal, Belgium, Croatia, Mexico, United States=USA=US=America, Uruguay, Japan, South Korea=Korea=Korea Republic, Morocco;
        Sweden, Denmark, Switzerland, Poland, Colombia, Chile, Nigeria, Cameroon, Ghana, Senegal, Australia, Saudi Arabia, Qatar, Russia=Soviet Union=USSR, Scotland, Wales, Serbia=Yugoslavia=Serbia and Montenegro, Iran, Ecuador, Costa Rica;
        Republic of Ireland=Ireland, Northern Ireland, Norway, Greece, Turkey=Turkiye, Ukraine, Austria, Hungary, Romania, Bulgaria, Czech Republic=Czechia=Czechoslovakia, Paraguay, Peru, Egypt, Tunisia, Algeria, Ivory Coast=Cote d'Ivoire, South Africa, Canada, Iceland;
        Slovenia, Slovakia, Bosnia and Herzegovina=Bosnia, Israel, East Germany, Bolivia, Honduras, El Salvador, Jamaica, Trinidad and Tobago=Trinidad, Haiti, Cuba, Panama, Angola, Togo, DR Congo=Zaire=Democratic Republic of the Congo, North Korea, China, Iraq, Kuwait, United Arab Emirates=UAE, Indonesia=Dutch East Indies, New Zealand` },
    { q: 'Name a country that played at the very first World Cup, in 1930',
      a: `Uruguay, Argentina, Brazil;
        France, United States=USA=US=America, Mexico;
        Chile, Belgium;
        Paraguay, Peru, Yugoslavia;
        Romania, Bolivia` },
    { q: 'Name a country that played in a Women\'s World Cup final between 1991 and 2023',
      a: `United States=USA=US=America, Spain, England;
        Germany, Japan;
        Netherlands=Holland, Sweden, Brazil;
        Norway;
        China=China PR` },
    { q: 'Name a country that won the Africa Cup of Nations between 1957 and 2023',
      a: `Egypt, Nigeria, Cameroon;
        Ghana, Ivory Coast=Cote d'Ivoire, Senegal, Algeria;
        Morocco, South Africa, Tunisia;
        Zambia, DR Congo=Zaire=Democratic Republic of the Congo=Congo-Kinshasa;
        Sudan, Ethiopia, Congo=Republic of the Congo=Congo-Brazzaville` },
    { q: 'Name a country whose national team plays in CONMEBOL, the South American confederation',
      a: `Brazil, Argentina;
        Uruguay, Colombia;
        Chile, Peru;
        Paraguay, Ecuador;
        Bolivia, Venezuela` },
    { q: 'Name a country or territory whose national team is a member of UEFA',
      a: `England, France, Germany, Spain, Italy, Portugal;
        Netherlands=Holland, Belgium, Scotland, Wales, Croatia, Republic of Ireland=Ireland, Northern Ireland, Sweden, Denmark, Norway, Switzerland, Poland;
        Austria, Greece, Turkey=Turkiye, Ukraine, Russia, Serbia, Czech Republic=Czechia, Hungary, Romania, Iceland, Finland, Bulgaria, Slovakia, Slovenia;
        Albania, Bosnia and Herzegovina=Bosnia, Montenegro, North Macedonia=Macedonia, Georgia, Israel, Cyprus, Malta, Luxembourg, Estonia, Latvia, Lithuania, Belarus, Kosovo;
        Faroe Islands=Faroes, Gibraltar, San Marino, Andorra, Liechtenstein, Moldova, Armenia, Azerbaijan, Kazakhstan` },

    // ---------- clubs ----------

    { q: 'Name a club that won the European Cup or Champions League between 1956 and 2025', drop: CLUB,
      a: clubs(`Real Madrid, Barcelona, Liverpool, Manchester United, Bayern Munich;
        AC Milan, Chelsea, Manchester City, Juventus, Inter Milan, Paris Saint-Germain;
        Ajax, Porto, Benfica, Celtic, Borussia Dortmund, Nottingham Forest;
        Aston Villa, Marseille, Feyenoord, PSV Eindhoven;
        Hamburg, Steaua Bucharest, Red Star Belgrade`) },
    { q: 'Name a club that played in the Premier League between 1992 and 2025', drop: CLUB,
      a: clubs(`Manchester United, Liverpool, Arsenal, Chelsea, Manchester City, Tottenham Hotspur;
        Everton, Newcastle United, Aston Villa, West Ham United, Leeds United, Leicester City, Crystal Palace, Southampton, Wolverhampton Wanderers, Brighton & Hove Albion, Fulham, Nottingham Forest;
        Sunderland, Blackburn Rovers, Middlesbrough, Bolton Wanderers, West Bromwich Albion, Stoke City, Norwich City, Burnley, Watford, Bournemouth, Brentford, Sheffield United, Derby County, Portsmouth, Ipswich Town;
        Charlton Athletic, Wigan Athletic, Coventry City, Sheffield Wednesday, Queens Park Rangers, Birmingham City, Hull City, Swansea City, Cardiff City, Reading, Huddersfield Town, Luton Town, Wimbledon;
        Blackpool, Bradford City, Barnsley, Oldham Athletic, Swindon Town`) },
    { q: 'Name a club that played in the first Premier League season, 1992–93', drop: CLUB,
      a: clubs(`Manchester United, Liverpool, Arsenal, Chelsea;
        Tottenham Hotspur, Everton, Manchester City, Aston Villa, Leeds United;
        Blackburn Rovers, Nottingham Forest, Southampton, Crystal Palace, Sheffield Wednesday, Norwich City;
        Middlesbrough, Queens Park Rangers, Ipswich Town, Sheffield United, Coventry City;
        Wimbledon, Oldham Athletic`) },
    { q: 'Name a club that has been champion of England', drop: CLUB,
      note: 'The old First Division and the Premier League both count.',
      a: clubs(`Manchester United, Liverpool, Arsenal, Manchester City, Chelsea;
        Leicester City, Everton, Blackburn Rovers, Leeds United, Aston Villa;
        Tottenham Hotspur, Nottingham Forest, Newcastle United, Sunderland, Derby County;
        Wolverhampton Wanderers, Ipswich Town, Burnley, Portsmouth, Sheffield Wednesday;
        Huddersfield Town, Preston North End, West Bromwich Albion, Sheffield United`) },
    { q: 'Name a club that won the FA Cup between 1872 and 2025', drop: CLUB,
      a: clubs(`Arsenal, Manchester United, Chelsea, Liverpool, Manchester City, Tottenham Hotspur;
        Everton, Aston Villa, Newcastle United, Leicester City, Crystal Palace, West Ham United, Wigan Athletic, Portsmouth;
        Blackburn Rovers, West Bromwich Albion, Wolverhampton Wanderers, Bolton Wanderers, Sheffield United, Sheffield Wednesday, Sunderland, Nottingham Forest, Leeds United, Southampton, Wimbledon, Coventry City, Ipswich Town;
        Preston North End, Derby County, Blackpool, Burnley, Cardiff City, Charlton Athletic, Huddersfield Town, Barnsley, Bury, Notts County, Bradford City;
        Wanderers, Old Etonians, Royal Engineers, Oxford University, Clapham Rovers, Old Carthusians, Blackburn Olympic`) },
    { q: 'Name a club that has been champion of Spain (La Liga)', drop: CLUB,
      a: clubs(`Real Madrid, Barcelona;
        Atletico Madrid;
        Valencia, Sevilla, Athletic Bilbao;
        Deportivo La Coruna, Real Sociedad;
        Real Betis`) },
    { q: 'Name a club that has been champion of Italy', drop: CLUB,
      note: 'Serie A and the championships before it both count.',
      a: clubs(`Juventus, AC Milan, Inter Milan;
        Napoli, Roma=AS Roma;
        Lazio, Fiorentina, Torino;
        Sampdoria, Bologna, Genoa, Hellas Verona, Cagliari;
        Pro Vercelli, Casale, Novese`) },
    { q: 'Name a club that has won the Bundesliga', drop: CLUB,
      note: 'The Bundesliga began in 1963; earlier German championships don\'t count here.',
      a: clubs(`Bayern Munich, Borussia Dortmund;
        Bayer Leverkusen, Borussia Monchengladbach;
        Werder Bremen, Hamburg, Stuttgart, Wolfsburg;
        Cologne, Kaiserslautern;
        Nuremberg, 1860 Munich, Eintracht Braunschweig`) },
    { q: 'Name a club that has been champion of Scotland', drop: CLUB,
      a: clubs(`Celtic, Rangers;
        Aberdeen;
        Heart of Midlothian, Hibernian, Dundee United;
        Dundee, Kilmarnock, Motherwell;
        Dumbarton, Third Lanark`) },
    { q: 'Name a club that won the UEFA Cup or Europa League between 1972 and 2025', drop: CLUB,
      a: clubs(`Sevilla, Manchester United, Chelsea, Tottenham Hotspur, Liverpool;
        Atletico Madrid, Real Madrid, Juventus, Inter Milan, Bayern Munich, Porto;
        Villarreal, Atalanta, Eintracht Frankfurt, Ajax, Napoli, Valencia, Feyenoord;
        Parma, Galatasaray, PSV Eindhoven, Bayer Leverkusen, Schalke 04, Ipswich Town, Anderlecht;
        Borussia Monchengladbach, IFK Gothenburg, CSKA Moscow, Zenit Saint Petersburg, Shakhtar Donetsk`) },
    { q: 'Name a club that won the European Cup Winners\' Cup (1961 to 1999)', drop: CLUB,
      a: clubs(`Barcelona, Chelsea, Manchester United, Arsenal;
        AC Milan, Juventus, Bayern Munich, Paris Saint-Germain, Tottenham Hotspur, Manchester City, Everton, West Ham United;
        Rangers, Aberdeen, Ajax, Atletico Madrid, Valencia, Lazio, Borussia Dortmund;
        Parma, Sampdoria, Fiorentina, Anderlecht, Hamburg, Werder Bremen, Sporting CP, Dynamo Kyiv, Real Zaragoza;
        Mechelen=KV Mechelen, Magdeburg=1 FC Magdeburg, Slovan Bratislava, Dinamo Tbilisi`) },
    { q: 'Name a club that won the Copa Libertadores between 1960 and 2025', drop: CLUB,
      a: clubs(`Boca Juniors, River Plate, Flamengo;
        Santos, Palmeiras, Sao Paulo, Corinthians;
        Independiente, Penarol, Gremio, Fluminense, Botafogo, Internacional, Nacional, Estudiantes=Estudiantes de La Plata;
        Cruzeiro, Atletico Mineiro, Vasco da Gama, Olimpia, Colo-Colo, Racing Club, San Lorenzo, Atletico Nacional;
        Velez Sarsfield, Argentinos Juniors, LDU Quito, Once Caldas`) },
    { q: 'Name a founder member of the Football League in 1888', drop: CLUB,
      a: clubs(`Everton, Aston Villa;
        Wolverhampton Wanderers, Blackburn Rovers, Burnley;
        West Bromwich Albion, Bolton Wanderers, Derby County, Stoke City;
        Preston North End, Notts County;
        Accrington`) },
    { q: 'Name a club with United in its name that has played in the Premier League or English Football League', open: true, drop: CLUB.concat('united', 'utd'),
      a: `Manchester United, Newcastle United, Leeds United, West Ham United;
        Sheffield United;
        Oxford United, Peterborough United, Rotherham United, Cambridge United, Carlisle United, Colchester United, Southend United;
        Scunthorpe United, Hartlepool United, Torquay United, Hereford United, Sutton United;
        Boston United, Maidstone United, Burton United` },
    { q: 'Name a club with City in its name that has played in the Premier League or English Football League', open: true, drop: CLUB.concat('city'),
      a: `Manchester City, Leicester City;
        Norwich City, Stoke City, Hull City, Cardiff City, Swansea City, Birmingham City, Coventry City, Bristol City;
        Bradford City, Lincoln City, Exeter City;
        Salford City, York City, Chester City;
        Leeds City, Durham City` },
    { q: 'Name a club with Town in its name that has played in the Premier League or English Football League', open: true, drop: CLUB.concat('town'),
      a: `Ipswich Town, Luton Town, Huddersfield Town;
        Swindon Town, Shrewsbury Town, Grimsby Town, Mansfield Town, Northampton Town;
        Cheltenham Town, Fleetwood Town, Crawley Town, Yeovil Town, Harrogate Town;
        Macclesfield Town, Halifax Town, Aldershot Town;
        Merthyr Town` },
    { q: 'Name a club that Zlatan Ibrahimovic played senior football for', drop: CLUB,
      a: clubs(`Paris Saint-Germain, AC Milan, Manchester United;
        Barcelona, Inter Milan, Juventus;
        Ajax;
        LA Galaxy;
        Malmo FF`) },
    { q: 'Name the nickname of a Premier League or English Football League club, past or present', open: true, drop: ['the'],
      note: 'Welsh clubs that play in the English leagues count too.',
      a: `Gunners, Red Devils, Reds, Blues, Spurs, Toffees, Hammers=Irons;
        Magpies, Foxes, Saints, Wolves, Eagles, Seagulls, Villans, Citizens, Bees, Cherries, Canaries, Black Cats, Owls, Blades;
        Hornets, Cottagers, Baggies, Potters, Tigers, Swans, Bluebirds, Royals, Hatters, Clarets, Rams, Terriers, Lions, Whites, Pompey, Sky Blues, Tractor Boys, Lilywhites, Hoops, Boro;
        Addicks, Trotters, Latics, Robins, Posh, Dons, Tykes, Bantams, Seasiders=Tangerines, Millers, Pilgrims, Imps, Mariners, Red Dragons, Brewers, Gills, Us, Os, Pirates=Gas;
        Shrimpers, Iron, Stags, Railwaymen, Cobblers, Chairboys, Glovers, Grecians, Shakers, Spireites, Valiants, Saddlers, Shrews, Monkey Hangers, Quakers, Silkmen, Cumbrians, Minstermen, Exiles, Cod Army, Sulphurites, Daggers, Dale` },
    { q: 'Name a football derby or rivalry that has a name of its own', open: true, drop: ['derby', 'derbi', 'the'],
      note: 'Such as El Clasico. The name of the fixture, not of the clubs.',
      a: `El Clasico=Clasico, Old Firm, North London derby, Merseyside derby, Manchester derby;
        Milan derby=Derby della Madonnina, Superclasico, Der Klassiker=Klassiker, Madrid derby=Derbi madrileno, Tyne-Wear derby, North West derby;
        Rome derby=Derby della Capitale, Derby d'Italia, Le Classique=Classique, Revierderby=Ruhr derby, De Klassieker=Klassieker, Steel City derby, Second City derby, Edinburgh derby, Seville derby=Gran Derbi=El Gran Derbi, West London derby, South Coast derby;
        East Anglian derby=Old Farm derby, South Wales derby, Black Country derby, M23 derby, East Midlands derby, Tees-Wear derby, Turin derby=Derby della Mole, Basque derby, O Classico, Lisbon derby, Fla-Flu, Intercontinental derby, Eternal derby, Roses derby, El Trafico;
        Derby della Lanterna=Genoa derby, Derby del Sole, Derby Paulista, Grenal, Avellaneda derby=Clasico de Avellaneda, Clasico del Astillero, Derby of the eternal enemies, Cairo derby, Soweto derby, Dundee derby, Potteries derby, Severnside derby, A420 derby, East Lancashire derby, Hudson River derby` },

    // ---------- grounds ----------

    { q: 'Name a stadium that staged a men\'s World Cup final between 1930 and 2022', drop: GROUND,
      a: `Wembley, Maracana;
        Santiago Bernabeu=Bernabeu, Lusail=Lusail Iconic, Stade de France, Azteca;
        Luzhniki, Soccer City=FNB Stadium=First National Bank Stadium, Rose Bowl, Olympiastadion Berlin=Berlin Olympic Stadium=Olympic Stadium Berlin=Berlin Olympiastadion, Stadio Olimpico=Rome Olympic Stadium;
        Olympiastadion Munich=Munich Olympic Stadium=Olympic Stadium Munich=Munich Olympiastadion, International Stadium Yokohama=Yokohama=Nissan Stadium, Estadio Monumental=El Monumental, Estadio Centenario;
        Wankdorf, Rasunda, Estadio Nacional=Estadio Nacional de Chile, Stade Olympique de Colombes=Colombes=Stade Yves-du-Manoir, Stadio Nazionale PNF=Stadio Nazionale` },
    { q: 'Name an English ground that staged matches at the 1966 World Cup or Euro 96', drop: GROUND,
      a: `Wembley, Old Trafford;
        Anfield, Villa Park;
        St James' Park=Saint James' Park, Elland Road, Goodison Park=Goodison, Hillsborough;
        City Ground;
        Roker Park, Ayresome Park, White City` },
    { q: 'Name a former ground that an English league club has moved away from for good', open: true, drop: GROUND,
      note: 'Such as Highbury. Grounds a club still plays at don\'t count.',
      a: `Highbury, White Hart Lane, Upton Park=Boleyn Ground, Maine Road;
        Filbert Street, Roker Park, The Dell, Baseball Ground, Ayresome Park;
        Burnden Park, Highfield Road, Victoria Ground, Ninian Park, Vetch Field, Griffin Park, Goldstone Ground=Goldstone;
        Elm Park, Leeds Road, Boothferry Park, Manor Ground, Springfield Park, Saltergate, Belle Vue, Millmoor;
        Feethams, Gay Meadow, Layer Road, Eastville, Fellows Park, Bootham Crescent, Underhill` },

    // ---------- the game itself ----------

    { q: 'Name a position or role in a football team', open: true,
      a: `Goalkeeper=Keeper=Goalie, Striker, Defender, Midfielder;
        Centre-back=Center back=Centre half=Central defender, Left-back, Right-back, Winger, Full-back, Forward, Centre forward=Center forward;
        Wing-back, Sweeper=Libero, Defensive midfielder=Holding midfielder=CDM, Attacking midfielder=CAM, Central midfielder=Centre midfielder, Playmaker=Number 10, Left winger=Left wing, Right winger=Right wing, Second striker=Support striker, Captain;
        False nine=False 9, Target man, Box-to-box midfielder=Box to box, Wide midfielder, Inside forward, Inverted winger, Sweeper-keeper, Stopper, Poacher, Anchor man=Anchor;
        Regista, Trequartista, Mezzala, Carrilero, Raumdeuter, Inverted full-back, Half-back, Wing half, Inside left, Inside right, Outside left, Outside right` },
    { q: 'Name a football formation', open: true,
      note: 'Type the numbers, with or without dashes: 4-4-2 or 442.',
      a: `4-4-2, 4-3-3;
        4-2-3-1, 3-5-2, 5-3-2, 4-5-1;
        3-4-3, 5-4-1, 4-1-4-1, 4-4-1-1, 4-3-2-1=Christmas tree, 4-1-2-1-2=Diamond=4-4-2 diamond;
        3-4-2-1, 3-4-1-2, 4-2-4, 4-3-1-2, 4-2-2-2, 3-1-4-2, 5-2-3;
        2-3-5=Pyramid, WM=3-2-2-3, 4-6-0, 3-3-1-3, 3-6-1` },
    { q: 'Name one of the ways play is started or restarted under the laws of football',
      a: `Throw-in=Throw, Corner=Corner kick, Free kick=Direct free kick;
        Goal kick, Penalty=Penalty kick=Spot kick;
        Kick-off;
        Indirect free kick;
        Dropped ball=Drop ball` },
    { q: 'Name a tournament contested by national football teams', open: true, drop: ['the', 'fifa', 'uefa', 'afc', 'caf', 'concacaf', 'conmebol'],
      a: `World Cup, European Championship=Euros=Euro=European Championships;
        Copa America, Africa Cup of Nations=AFCON=African Cup of Nations, Women's World Cup, Olympics=Olympic Games=Olympic football tournament, Nations League;
        Asian Cup, Gold Cup, Confederations Cup, Women's Euros=Women's European Championship=Women's Euro, Under-21 Euros=European Under-21 Championship=U21 Euros, Under-20 World Cup=U20 World Cup, Under-17 World Cup=U17 World Cup;
        Finalissima, Arab Cup, Gulf Cup=Arabian Gulf Cup, British Home Championship=Home Internationals=Home Championship, SheBelieves Cup, Copa America Femenina, Women's Africa Cup of Nations=WAFCON, OFC Nations Cup, Women's Asian Cup;
        Toulon Tournament, Algarve Cup, Kirin Cup, CECAFA Cup, COSAFA Cup, SAFF Championship, African Nations Championship=CHAN, Caribbean Cup, Baltic Cup, Rous Cup` },
    { q: 'Name a country\'s top football league by the name it is known by', open: true, drop: ['the'],
      note: 'Such as La Liga. Past and sponsored names are not all listed.',
      a: `Premier League=English Premier League=EPL, La Liga, Serie A, Bundesliga;
        Ligue 1, MLS=Major League Soccer, Saudi Pro League, Eredivisie, Scottish Premiership=SPFL Premiership;
        Primeira Liga=Liga Portugal, Super Lig, Brasileirao=Campeonato Brasileiro, Liga MX, A-League, J1 League=J League, Belgian Pro League=Jupiler Pro League, Chinese Super League;
        K League 1=K League, Allsvenskan, Eliteserien, Danish Superliga=Superliga=Superligaen, Ekstraklasa, Russian Premier League, Ukrainian Premier League, Swiss Super League, Austrian Bundesliga, Super League Greece=Greek Super League, Indian Super League;
        Veikkausliiga, League of Ireland Premier Division=League of Ireland, Cymru Premier=Welsh Premier League, NIFL Premiership=Irish Premiership, Czech First League, Serbian SuperLiga, Egyptian Premier League, Botola, Besta deild=Urvalsdeild, Meistriliiga, Virsliga, A Lyga` },
    { q: 'Name an official men\'s World Cup mascot (1966 to 2022)',
      a: `World Cup Willie=Willie, La'eeb;
        Footix, Zakumi, Fuleco;
        Zabivaka, Naranjito, Goleo=Goleo VI, Ciao;
        Striker, Pique, Juanito;
        Gauchito, Tip and Tap=Tip=Tap, Ato Kaz and Nik=Ato=Kaz=Nik=The Spheriks` },
    { q: 'Name an official men\'s World Cup match ball (1970 to 2022)', drop: ['adidas', 'the'],
      a: `Jabulani;
        Telstar, Brazuca, Al Rihla;
        Tango=Tango Durlast=Tango Espana, Teamgeist, Telstar 18;
        Fevernova, Azteca, Tricolore;
        Questra, Etrusco Unico=Etrusco` },

    // ---------- managers ----------

    { q: 'Name a manager who won the Premier League between 1993 and 2025', names: true,
      a: `Alex Ferguson=Sir Alex Ferguson=Fergie, Pep Guardiola, Jose Mourinho;
        Arsene Wenger, Jurgen Klopp;
        Claudio Ranieri, Antonio Conte, Carlo Ancelotti, Arne Slot;
        Roberto Mancini, Manuel Pellegrini;
        Kenny Dalglish` },
    { q: 'Name a manager who won the men\'s World Cup between 1930 and 2022', names: true,
      a: `Alf Ramsey=Sir Alf Ramsey, Lionel Scaloni, Didier Deschamps;
        Joachim Low=Jogi Low=Joachim Loew, Vicente del Bosque, Franz Beckenbauer, Luiz Felipe Scolari=Felipao=Big Phil;
        Marcello Lippi, Aime Jacquet, Mario Zagallo, Carlos Bilardo, Cesar Luis Menotti;
        Carlos Alberto Parreira, Enzo Bearzot, Helmut Schon, Sepp Herberger, Vittorio Pozzo;
        Vicente Feola, Aymore Moreira, Juan Lopez=Juan Lopez Fontana, Alberto Suppici` },
    { q: 'Name a manager who won the European Cup or Champions League between 1956 and 2025', names: true,
      a: `Pep Guardiola, Carlo Ancelotti, Alex Ferguson=Sir Alex Ferguson=Fergie, Zinedine Zidane, Jose Mourinho, Jurgen Klopp;
        Luis Enrique, Thomas Tuchel, Hansi Flick=Hans-Dieter Flick, Rafael Benitez=Rafa Benitez, Brian Clough, Bob Paisley, Roberto Di Matteo, Johan Cruyff;
        Frank Rijkaard, Vicente del Bosque, Jupp Heynckes, Louis van Gaal, Fabio Capello, Arrigo Sacchi, Marcello Lippi, Ottmar Hitzfeld, Matt Busby=Sir Matt Busby, Jock Stein;
        Giovanni Trapattoni, Guus Hiddink, Joe Fagan, Rinus Michels, Ernst Happel, Helenio Herrera, Udo Lattek, Bela Guttmann, Tony Barton;
        Nereo Rocco, Dettmar Cramer, Stefan Kovacs, Miguel Munoz, Luis Carniglia, Jose Villalonga, Artur Jorge, Emerich Jenei=Emeric Jenei, Ljupko Petrovic, Raymond Goethals` },
    { q: 'Name a manager of the England men\'s team between 1946 and 2025', names: true,
      note: 'Caretaker managers count as well.',
      a: `Gareth Southgate, Alf Ramsey=Sir Alf Ramsey, Thomas Tuchel;
        Sven-Goran Eriksson=Sven, Bobby Robson=Sir Bobby Robson, Fabio Capello, Roy Hodgson, Sam Allardyce=Big Sam;
        Terry Venables, Glenn Hoddle, Kevin Keegan, Graham Taylor, Steve McClaren;
        Don Revie, Ron Greenwood, Walter Winterbottom, Lee Carsley, Stuart Pearce;
        Joe Mercer, Howard Wilkinson, Peter Taylor` },

    // ---------- players ----------

    { q: 'Name a winner of the men\'s Ballon d\'Or between 1956 and 2025', names: true,
      note: 'The Luis Suarez on this list is the Spanish winner of 1960.',
      a: `Lionel Messi=Leo Messi, Cristiano Ronaldo=CR7, Ronaldo=Ronaldo Nazario, Zinedine Zidane, Ronaldinho;
        Luka Modric, Karim Benzema, Kaka, Rodri, Ousmane Dembele, Johan Cruyff, Michel Platini, George Best, Michael Owen, Luis Figo;
        Marco van Basten, Franz Beckenbauer, Bobby Charlton=Sir Bobby Charlton, Eusebio, Rivaldo, Fabio Cannavaro, Andriy Shevchenko, Pavel Nedved, Roberto Baggio, George Weah, Ruud Gullit, Kevin Keegan;
        Alfredo Di Stefano, Gerd Muller=Gerd Mueller, Lothar Matthaus, Karl-Heinz Rummenigge, Paolo Rossi, Hristo Stoichkov, Stanley Matthews=Sir Stanley Matthews, Denis Law, Lev Yashin, Jean-Pierre Papin, Matthias Sammer;
        Raymond Kopa, Luis Suarez=Luis Suarez Miramontes, Omar Sivori, Josef Masopust, Florian Albert, Gianni Rivera, Oleg Blokhin, Allan Simonsen, Igor Belanov` },
    { q: 'Name a top scorer at a men\'s World Cup between 1930 and 2022', names: true,
      note: 'Shared top scorers count: six players in 1962, two in 1994 and four on five goals in 2010.',
      a: `Kylian Mbappe, Harry Kane, Ronaldo=Ronaldo Nazario;
        Gary Lineker, James Rodriguez=James, Thomas Muller=Thomas Mueller, Miroslav Klose, Eusebio;
        Gerd Muller=Gerd Mueller, Paolo Rossi, Just Fontaine, Mario Kempes, Salvatore Schillaci=Toto Schillaci, David Villa, Diego Forlan, Wesley Sneijder, Garrincha;
        Hristo Stoichkov, Davor Suker, Grzegorz Lato, Sandor Kocsis, Oleg Salenko, Vava;
        Guillermo Stabile, Oldrich Nejedly, Leonidas=Leonidas da Silva, Ademir, Florian Albert, Valentin Ivanov, Drazan Jerkovic, Leonel Sanchez` },
    { q: 'Name a player who scored in a men\'s World Cup final between 1966 and 2022', names: true,
      note: 'Own goals and penalty shoot-outs don\'t count.',
      a: `Lionel Messi=Leo Messi, Kylian Mbappe, Geoff Hurst=Sir Geoff Hurst, Pele, Zinedine Zidane;
        Ronaldo=Ronaldo Nazario, Andres Iniesta, Mario Gotze=Mario Goetze, Angel Di Maria, Antoine Griezmann, Paul Pogba;
        Gerd Muller=Gerd Mueller, Mario Kempes, Paolo Rossi, Martin Peters, Marco Materazzi, Emmanuel Petit, Carlos Alberto=Carlos Alberto Torres, Jairzinho, Mario Mandzukic, Ivan Perisic;
        Johan Neeskens, Paul Breitner, Andreas Brehme, Marco Tardelli, Jorge Burruchaga, Karl-Heinz Rummenigge, Rudi Voller=Rudi Voeller, Gerson;
        Helmut Haller, Wolfgang Weber, Roberto Boninsegna, Daniel Bertoni, Dick Nanninga, Alessandro Altobelli, Jose Luis Brown, Jorge Valdano` },
    { q: 'Name a captain who lifted the men\'s World Cup between 1930 and 2022', names: true,
      a: `Lionel Messi=Leo Messi, Diego Maradona, Bobby Moore;
        Iker Casillas, Hugo Lloris, Philipp Lahm, Fabio Cannavaro, Cafu, Franz Beckenbauer;
        Didier Deschamps, Dunga, Lothar Matthaus, Dino Zoff, Carlos Alberto=Carlos Alberto Torres, Daniel Passarella;
        Fritz Walter, Giuseppe Meazza, Obdulio Varela, Bellini=Hilderaldo Bellini;
        Jose Nasazzi, Gianpiero Combi, Mauro Ramos=Mauro` },
    { q: 'Name a winner of the World Cup Golden Ball, for the best player at a men\'s tournament, between 1982 and 2022', names: true,
      a: `Lionel Messi=Leo Messi, Diego Maradona;
        Zinedine Zidane, Ronaldo=Ronaldo Nazario, Luka Modric;
        Paolo Rossi, Romario;
        Oliver Kahn, Diego Forlan;
        Salvatore Schillaci=Toto Schillaci` },
    { q: 'Name a player who had scored 100 Premier League goals by the end of the 2024–25 season', names: true,
      a: `Alan Shearer, Harry Kane, Wayne Rooney, Mohamed Salah=Mo Salah, Thierry Henry;
        Sergio Aguero, Frank Lampard, Cristiano Ronaldo, Steven Gerrard, Michael Owen, Jamie Vardy, Son Heung-min=Son=Heung-min Son;
        Andrew Cole=Andy Cole, Robbie Fowler, Robin van Persie, Didier Drogba, Jermain Defoe, Raheem Sterling, Romelu Lukaku, Sadio Mane, Ryan Giggs, Paul Scholes;
        Les Ferdinand, Teddy Sheringham, Jimmy Floyd Hasselbaink, Robbie Keane, Nicolas Anelka, Dwight Yorke, Ian Wright, Peter Crouch;
        Dion Dublin, Emile Heskey, Darren Bent, Matt Le Tissier=Matthew Le Tissier` },
    { q: 'Name a winner or joint winner of the Premier League Golden Boot between 1993 and 2025', names: true,
      a: `Erling Haaland, Mohamed Salah=Mo Salah, Harry Kane, Thierry Henry, Alan Shearer;
        Cristiano Ronaldo, Sergio Aguero, Luis Suarez, Jamie Vardy, Son Heung-min=Son=Heung-min Son, Didier Drogba;
        Robin van Persie, Ruud van Nistelrooy, Michael Owen, Sadio Mane, Pierre-Emerick Aubameyang, Carlos Tevez, Andrew Cole=Andy Cole;
        Dimitar Berbatov, Nicolas Anelka, Jimmy Floyd Hasselbaink, Dwight Yorke, Teddy Sheringham;
        Kevin Phillips, Dion Dublin, Chris Sutton` },
    { q: 'Name a player who had won 100 caps for the England men\'s team by the end of 2024', names: true,
      a: `David Beckham, Wayne Rooney, Harry Kane;
        Steven Gerrard, Frank Lampard, Bobby Moore;
        Bobby Charlton=Sir Bobby Charlton, Peter Shilton;
        Ashley Cole;
        Billy Wright` },
    { q: 'Name a player who played for England in the 1966 World Cup final', names: true,
      a: `Bobby Moore, Geoff Hurst=Sir Geoff Hurst, Bobby Charlton=Sir Bobby Charlton;
        Gordon Banks, Nobby Stiles;
        Jack Charlton=Jackie Charlton, Martin Peters, Alan Ball;
        Roger Hunt;
        George Cohen, Ray Wilson` },
    { q: 'Name a player who appeared for Manchester United in the 1999 Champions League final', names: true,
      note: 'Substitutes who came on count; Keane and Scholes were suspended.',
      a: `David Beckham, Ryan Giggs, Ole Gunnar Solskjaer;
        Peter Schmeichel, Teddy Sheringham;
        Gary Neville, Dwight Yorke, Andrew Cole=Andy Cole;
        Jaap Stam, Nicky Butt, Denis Irwin;
        Ronny Johnsen, Jesper Blomqvist` },
    { q: 'Name a player who appeared for Liverpool in the 2005 Champions League final', names: true,
      note: 'Substitutes who came on count.',
      a: `Steven Gerrard;
        Jamie Carragher, Xabi Alonso;
        Jerzy Dudek, Luis Garcia, Dietmar Hamann=Didi Hamann, John Arne Riise;
        Sami Hyypia, Harry Kewell, Vladimir Smicer, Djibril Cisse;
        Milan Baros, Steve Finnan, Djimi Traore` },
    { q: 'Name a player who appeared for France in the 1998 World Cup final', names: true,
      note: 'Substitutes who came on count.',
      a: `Zinedine Zidane;
        Didier Deschamps, Fabien Barthez, Patrick Vieira, Emmanuel Petit;
        Marcel Desailly, Lilian Thuram, Bixente Lizarazu;
        Youri Djorkaeff, Frank Leboeuf, Christian Karembeu;
        Christophe Dugarry, Stephane Guivarc'h, Alain Boghossian` },
    { q: 'Name a player who appeared for Brazil in the 2002 World Cup final', names: true,
      note: 'Substitutes who came on count.',
      a: `Ronaldo=Ronaldo Nazario, Ronaldinho;
        Rivaldo, Roberto Carlos, Cafu;
        Gilberto Silva, Lucio;
        Marcos, Juninho Paulista=Juninho, Denilson;
        Kleberson, Edmilson, Roque Junior` },
    { q: 'Name a player who appeared for Spain in the 2010 World Cup final', names: true,
      note: 'Substitutes who came on count.',
      a: `Andres Iniesta, Xavi=Xavi Hernandez, Iker Casillas;
        Sergio Ramos, Fernando Torres, David Villa, Carles Puyol, Gerard Pique;
        Xabi Alonso, Sergio Busquets, Cesc Fabregas;
        Pedro=Pedro Rodriguez, Jesus Navas;
        Joan Capdevila` },
    { q: 'Name a player who appeared for Germany in the 2014 World Cup final', names: true,
      note: 'Substitutes who came on count.',
      a: `Mario Gotze=Mario Goetze, Manuel Neuer, Thomas Muller=Thomas Mueller;
        Toni Kroos, Mesut Ozil=Mesut Oezil, Bastian Schweinsteiger, Philipp Lahm, Miroslav Klose;
        Mats Hummels, Jerome Boateng, Andre Schurrle=Andre Schuerrle;
        Per Mertesacker, Benedikt Howedes=Benedikt Hoewedes;
        Christoph Kramer` },
    { q: 'Name a player who appeared for Argentina in the 2022 World Cup final', names: true,
      note: 'Substitutes who came on count.',
      a: `Lionel Messi=Leo Messi;
        Angel Di Maria, Emiliano Martinez=Emi Martinez=Dibu Martinez, Julian Alvarez;
        Alexis Mac Allister, Enzo Fernandez, Rodrigo De Paul, Lautaro Martinez, Paulo Dybala;
        Cristian Romero, Nicolas Otamendi, Nahuel Molina, Gonzalo Montiel, Leandro Paredes;
        Nicolas Tagliafico, Marcos Acuna, German Pezzella` },
  ];
})();
