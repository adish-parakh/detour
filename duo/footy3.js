// Football Tic-Tac-Toe: a 3 x 3 grid whose rows and columns are clubs, national teams or honours.
// Claim a square by naming a footballer who satisfies both its row and its column.
// The rules and the data (FootyLogic) never touch the DOM, so they can be exercised in node.
(() => {
  'use strict';

  // ---------- clubs: code -> [short name, league, tile colour, pool, full name] ----------
  // Leagues: E England, S Spain, I Italy, G Germany, F France, O elsewhere.
  // Pool 1 = "Fan" header, 2 = "Expert" header, 0 = never a header (only tells us the league).
  const CLUBS = {
    MUN: ['Man United', 'E', '#c8102e', 1, 'Manchester United'], MCI: ['Man City', 'E', '#6cabdd', 1, 'Manchester City'],
    LIV: ['Liverpool', 'E', '#b3122d', 1], ARS: ['Arsenal', 'E', '#e03a3e', 1], CHE: ['Chelsea', 'E', '#1c4fa1', 1],
    TOT: ['Tottenham', 'E', '#1d2b4f', 1, 'Tottenham Hotspur'], EVE: ['Everton', 'E', '#274488', 2], NEW: ['Newcastle', 'E', '#2b2b2b', 2, 'Newcastle United'],
    WHU: ['West Ham', 'E', '#7a263a', 2, 'West Ham United'], AVL: ['Aston Villa', 'E', '#670e36', 2], LEE: ['Leeds', 'E', '#c9a400', 2, 'Leeds United'],
    LEI: ['Leicester', 'E', '#0053a0', 2, 'Leicester City'], BLA: ['Blackburn', 'E', '#3b7dc4', 2, 'Blackburn Rovers'], SOU: ['Southampton', 'E', '#d71920', 2],
    FUL: ['Fulham', 'E', '#444', 2], CRY: ['Crystal Palace', 'E', '#1b458f', 2], WOL: ['Wolves', 'E', '', 0], BOL: ['Bolton', 'E', '', 0], MID: ['Middlesbrough', 'E', '#b5121b', 2],
    SUN: ['Sunderland', 'E', '#d1202f', 2], PMH: ['Portsmouth', 'E', '', 0], NFO: ['Nottingham Forest', 'E', '', 0], WBA: ['West Brom', 'E', '', 0],
    STK: ['Stoke', 'E', '', 0], BHA: ['Brighton', 'E', '', 0], BRE: ['Brentford', 'E', '', 0], BOU: ['Bournemouth', 'E', '', 0], WAT: ['Watford', 'E', '', 0],
    WIG: ['Wigan', 'E', '', 0], QPR: ['QPR', 'E', '', 0], BIR: ['Birmingham', 'E', '', 0], CHA: ['Charlton', 'E', '', 0], DER: ['Derby', 'E', '', 0],
    IPS: ['Ipswich', 'E', '', 0], COV: ['Coventry', 'E', '', 0], SHW: ['Sheffield Wednesday', 'E', '', 0], NOR: ['Norwich', 'E', '', 0], BUR: ['Burnley', 'E', '', 0],
    SWA: ['Swansea', 'E', '', 0], HUL: ['Hull', 'E', '', 0], RDG: ['Reading', 'E', '', 0],
    RMA: ['Real Madrid', 'S', '#b99a45', 1], BAR: ['Barcelona', 'S', '#a50044', 1], ATM: ['Atlético Madrid', 'S', '#cb3524', 1],
    SEV: ['Sevilla', 'S', '#d4021d', 2], VAL: ['Valencia', 'S', '#ee7d00', 2], VIL: ['Villarreal', 'S', '#c8a900', 2], RSO: ['Real Sociedad', 'S', '#0067b1', 2],
    ATH: ['Athletic Bilbao', 'S', '#ee2523', 2], BET: ['Real Betis', 'S', '#0bb363', 2], DEP: ['Deportivo', 'S', '', 0], CLT: ['Celta Vigo', 'S', '', 0],
    ESP: ['Espanyol', 'S', '', 0], MLG: ['Málaga', 'S', '', 0], MLL: ['Mallorca', 'S', '', 0], ZAR: ['Zaragoza', 'S', '', 0], GET: ['Getafe', 'S', '', 0],
    GIR: ['Girona', 'S', '', 0], LVT: ['Levante', 'S', '', 0], RAY: ['Rayo Vallecano', 'S', '', 0], OSA: ['Osasuna', 'S', '', 0], ALA: ['Alavés', 'S', '', 0],
    RAC: ['Racing Santander', 'S', '', 0],
    JUV: ['Juventus', 'I', '#2b2b2b', 1], MIL: ['AC Milan', 'I', '#c8102e', 1], INT: ['Inter Milan', 'I', '#0b3d91', 1],
    ROM: ['Roma', 'I', '#8e1f2f', 2], NAP: ['Napoli', 'I', '#12a0d7', 2], LAZ: ['Lazio', 'I', '#5aa9d6', 2], FIO: ['Fiorentina', 'I', '#592c82', 2],
    ATA: ['Atalanta', 'I', '#1e4fa0', 2], PAR: ['Parma', 'I', '#b59a00', 2], SAM: ['Sampdoria', 'I', '#1b5497', 2], TOR: ['Torino', 'I', '', 0], UDI: ['Udinese', 'I', '', 0],
    GEN: ['Genoa', 'I', '', 0], BGN: ['Bologna', 'I', '', 0], CAG: ['Cagliari', 'I', '', 0], BSC: ['Brescia', 'I', '', 0], LEC: ['Lecce', 'I', '', 0],
    VER: ['Verona', 'I', '', 0], PAL: ['Palermo', 'I', '', 0], SAS: ['Sassuolo', 'I', '', 0], EMP: ['Empoli', 'I', '', 0],
    BAY: ['Bayern Munich', 'G', '#dc052d', 1], BVB: ['Dortmund', 'G', '#c9a800', 1, 'Borussia Dortmund'], B04: ['Leverkusen', 'G', '#e32221', 2, 'Bayer Leverkusen'],
    RBL: ['RB Leipzig', 'G', '#dd0741', 2], S04: ['Schalke', 'G', '#004d9d', 2], WOB: ['Wolfsburg', 'G', '#4c9a2a', 2], BMG: ['Mönchengladbach', 'G', '', 0],
    SGE: ['Frankfurt', 'G', '', 0], WER: ['Werder Bremen', 'G', '#1d9053', 2], HSV: ['Hamburg', 'G', '#0a3f86', 2], VFB: ['Stuttgart', 'G', '#c8102e', 2],
    HOF: ['Hoffenheim', 'G', '', 0], KOE: ['Köln', 'G', '', 0], HER: ['Hertha', 'G', '', 0], FCK: ['Kaiserslautern', 'G', '', 0], MAI: ['Mainz', 'G', '', 0],
    PSG: ['PSG', 'F', '#004170', 1, 'Paris Saint-Germain'], OM: ['Marseille', 'F', '#2faee0', 2], OL: ['Lyon', 'F', '#1a3b8e', 2], ASM: ['Monaco', 'F', '#d4021d', 2],
    LIL: ['Lille', 'F', '#c8102e', 2], REN: ['Rennes', 'F', '', 0], BOR: ['Bordeaux', 'F', '#001b50', 2], NAN: ['Nantes', 'F', '', 0], NIC: ['Nice', 'F', '', 0],
    STE: ['Saint-Étienne', 'F', '', 0], LEN: ['Lens', 'F', '', 0], MPL: ['Montpellier', 'F', '', 0], AUX: ['Auxerre', 'F', '', 0], MET: ['Metz', 'F', '', 0],
    AJA: ['Ajax', 'O', '#c8102e', 2], PSV: ['PSV', 'O', '#e2001a', 2, 'PSV Eindhoven'], FEY: ['Feyenoord', 'O', '#c8102e', 2], FCP: ['Porto', 'O', '#00428c', 2, 'FC Porto'],
    BEN: ['Benfica', 'O', '#e30613', 2], SPO: ['Sporting CP', 'O', '#00804a', 2, 'Sporting CP (Lisbon)'], CEL: ['Celtic', 'O', '#018749', 2], RAN: ['Rangers', 'O', '#1b458f', 2],
    GAL: ['Galatasaray', 'O', '#a3262a', 2], FEN: ['Fenerbahçe', 'O', '#1c2d5a', 2], BES: ['Beşiktaş', 'O', '', 0],
  };

  const NATIONS = {
    ARG: 'Argentina', BRA: 'Brazil', FRA: 'France', ESP: 'Spain', ENG: 'England', GER: 'Germany', ITA: 'Italy', NED: 'Netherlands', POR: 'Portugal',
    BEL: 'Belgium', CRO: 'Croatia', URU: 'Uruguay', COL: 'Colombia', CHI: 'Chile', PAR: 'Paraguay', ECU: 'Ecuador', PER: 'Peru', MEX: 'Mexico', USA: 'USA',
    CAN: 'Canada', AUS: 'Australia', NOR: 'Norway', DEN: 'Denmark', SWE: 'Sweden', FIN: 'Finland', SCO: 'Scotland', WAL: 'Wales', IRL: 'Rep. of Ireland',
    NIR: 'Northern Ireland', POL: 'Poland', CZE: 'Czech Republic', SVK: 'Slovakia', HUN: 'Hungary', AUT: 'Austria', SUI: 'Switzerland', SRB: 'Serbia',
    SVN: 'Slovenia', BIH: 'Bosnia', MNE: 'Montenegro', BUL: 'Bulgaria', ROU: 'Romania', UKR: 'Ukraine', RUS: 'Russia', GEO: 'Georgia', GRE: 'Greece',
    TUR: 'Turkey', ARM: 'Armenia', MKD: 'North Macedonia', ISL: 'Iceland', ISR: 'Israel', EGY: 'Egypt', SEN: 'Senegal', CIV: 'Ivory Coast', CMR: 'Cameroon',
    LBR: 'Liberia', NGA: 'Nigeria', GHA: 'Ghana', ALG: 'Algeria', GAB: 'Gabon', MAR: 'Morocco', TOG: 'Togo', GUI: 'Guinea', RSA: 'South Africa', MLI: 'Mali',
    KOR: 'South Korea', JPN: 'Japan', IRN: 'Iran', CRC: 'Costa Rica', TRI: 'Trinidad & Tobago', JAM: 'Jamaica',
  };
  // Nations that can be headers: [code, colour, pool].
  const NATION_HEADERS = [
    ['BRA', '#1f9d55', 1], ['ARG', '#5aa7d8', 1], ['FRA', '#21409a', 1], ['ESP', '#c60b1e', 1], ['ENG', '#7d8794', 1], ['GER', '#333', 1],
    ['ITA', '#0066b2', 1], ['NED', '#f36c21', 1], ['POR', '#0a6b3d', 1],
    ['BEL', '#b5121b', 2], ['CRO', '#d0313a', 2], ['URU', '#4f9bd9', 2], ['COL', '#c9a400', 2], ['DEN', '#c8102e', 2], ['SWE', '#1f5fa8', 2],
    ['USA', '#3c3b6e', 2], ['CIV', '#f07f1a', 2], ['NGA', '#12804a', 2], ['GHA', '#8a6d00', 2], ['SEN', '#12804a', 2], ['SRB', '#b5253a', 2],
    ['WAL', '#c8102e', 2], ['IRL', '#169b62', 2], ['SCO', '#1b3f8b', 2], ['MEX', '#0b6e4f', 2], ['NOR', '#ba0c2f', 2], ['CMR', '#0b7a43', 2],
  ];

  // ---------- players ----------
  // name | extra accepted names | nation(s) | top-flight clubs with senior appearances | honours
  // A leading * marks a household name (the computer keeps those for you). "E*" etc. = another club in that league.
  // Honours: WC World Cup, CL Champions League / European Cup, BDO Ballon d'Or, EU European Championship
  // (the women's equivalents count too). Only spells and honours that are certain are listed.
  const RAW = `
*Lionel Messi|Leo Messi|ARG|BAR PSG|WC CL BDO
*Diego Maradona||ARG|BAR NAP SEV|WC
Gabriel Batistuta|Batigol|ARG|FIO ROM INT|
Hernán Crespo||ARG|PAR LAZ INT CHE MIL GEN|
Javier Zanetti||ARG|INT|CL
Juan Sebastián Verón|Seba Veron|ARG|SAM PAR LAZ MUN CHE INT|
Juan Román Riquelme||ARG|BAR VIL|
Carlos Tevez|Carlitos Tevez|ARG|WHU MUN MCI JUV|CL
Javier Mascherano||ARG|WHU LIV BAR|CL
*Sergio Agüero|Kun Aguero|ARG|ATM MCI BAR|
Ángel Di María||ARG|BEN RMA MUN PSG JUV|WC CL
Gonzalo Higuaín||ARG|RMA NAP JUV MIL CHE|
Esteban Cambiasso||ARG|RMA INT LEI|CL
Diego Milito||ARG|GEN ZAR INT|CL
Walter Samuel||ARG|ROM RMA INT|CL
Roberto Ayala||ARG|NAP MIL VAL ZAR|
Pablo Aimar||ARG|VAL ZAR BEN|
Javier Saviola||ARG|BAR ASM SEV RMA BEN MLG VER|
Fernando Redondo||ARG|RMA MIL S*|CL
Diego Simeone||ARG|SEV ATM INT LAZ I*|
Ariel Ortega||ARG|VAL SAM PAR|
Pablo Zabaleta||ARG|ESP MCI WHU|
Nicolás Otamendi||ARG|FCP VAL MCI BEN|WC
Ezequiel Lavezzi||ARG|NAP PSG|
Javier Pastore||ARG|PAL PSG ROM|
Paulo Dybala||ARG|PAL JUV ROM|WC
Lautaro Martínez||ARG|INT|WC
Julián Álvarez||ARG|MCI ATM|WC CL
Emiliano Martínez|Emi Martinez,Dibu Martinez|ARG|ARS AVL|WC
Enzo Fernández||ARG|BEN CHE|WC
Alexis Mac Allister||ARG|BHA LIV|WC
Rodrigo De Paul||ARG|VAL UDI ATM|WC
Cristian Romero|Cuti Romero|ARG|GEN ATA TOT|WC
Lisandro Martínez||ARG|AJA MUN|WC
Mario Kempes||ARG|VAL|WC
Daniel Passarella||ARG|FIO INT|WC
Jorge Valdano||ARG|ZAR RMA|WC
Alfredo Di Stéfano||ARG/ESP|RMA ESP|CL BDO
Gabriel Heinze||ARG|PSG MUN RMA OM ROM S*|
Maxi Rodríguez||ARG|ESP ATM LIV|
Erik Lamela||ARG|ROM TOT SEV|
Mauro Icardi||ARG|SAM INT PSG GAL|
Marcos Rojo||ARG|SPO MUN|
Giovani Lo Celso||ARG|PSG BET TOT VIL|
Leandro Paredes||ARG|ROM EMP PSG JUV|WC
Alejandro Garnacho||ARG|MUN CHE|
Nicolás Tagliafico||ARG|AJA OL|WC
Ángel Correa||ARG|ATM|WC
Sergio Romero||ARG|SAM ASM MUN|
Martín Demichelis||ARG|BAY MLG MCI ESP|
Nicolás Burdisso||ARG|INT ROM GEN TOR|
Fernando Gago||ARG|RMA ROM VAL|
Éver Banega||ARG|VAL ATM SEV INT|
Ezequiel Garay||ARG|RAC RMA BEN VAL|
Claudio López||ARG|VAL LAZ|
Santiago Solari||ARG|ATM RMA INT|CL
Lucho González||ARG|FCP OM|
*Pelé||BRA||WC
*Ronaldo Nazário|Ronaldo,R9,Ronaldo Fenomeno,Ronaldo Luis Nazario de Lima,Ronaldo Nazario de Lima|BRA|PSV BAR INT RMA MIL|WC BDO
*Ronaldinho|Ronaldinho Gaucho|BRA|PSG BAR MIL|WC CL BDO
Rivaldo||BRA|DEP BAR MIL|WC CL BDO
*Kaká|Ricardo Kaka|BRA|MIL RMA|WC CL BDO
Romário||BRA|PSV BAR VAL|WC
*Roberto Carlos||BRA|INT RMA|WC CL
Cafu||BRA|ROM MIL ZAR|WC CL
Bebeto||BRA|DEP SEV|WC
Dunga||BRA|FIO VFB I*|WC
Taffarel|Claudio Taffarel|BRA|PAR GAL|WC
Zico||BRA|UDI|
Sócrates||BRA|FIO|
Garrincha||BRA||WC
*Neymar|Neymar Jr,Neymar Junior|BRA|BAR PSG|CL
Dani Alves|Daniel Alves|BRA|SEV BAR JUV PSG|CL
Marcelo||BRA|RMA|CL
Casemiro||BRA|RMA FCP MUN|CL
Thiago Silva||BRA|MIL PSG CHE|CL
David Luiz||BRA|BEN CHE PSG ARS|CL
*Vinícius Júnior|Vini Jr,Vinicius Jr,Vinicius,Vini|BRA|RMA|CL
Rodrygo||BRA|RMA|CL
Alisson|Alisson Becker|BRA|ROM LIV|CL
Ederson|Ederson Moraes|BRA|BEN MCI FEN|CL
Roberto Firmino|Bobby Firmino|BRA|HOF LIV|CL
Fabinho||BRA|RMA ASM LIV|CL
Philippe Coutinho||BRA|INT ESP LIV BAR BAY AVL|CL
Gabriel Jesus||BRA|MCI ARS|
Raphinha||BRA|SPO REN LEE BAR|
Willian||BRA|CHE ARS FUL|
Oscar||BRA|CHE|
Ramires||BRA|BEN CHE|CL
Fernandinho||BRA|MCI|
Lúcio||BRA|B04 BAY INT JUV|WC CL
Maicon||BRA|ASM INT MCI ROM|CL
Júlio César||BRA|INT QPR BEN|CL
Adriano||BRA|INT FIO PAR ROM|
Robinho||BRA|RMA MCI MIL|
Juninho Pernambucano|Juninho|BRA|OL|
Juninho Paulista|Juninho|BRA|MID ATM CEL|WC
Gilberto Silva||BRA|ARS|WC
Edmílson||BRA|OL BAR VIL|WC CL
Juliano Belletti||BRA|VIL BAR CHE|WC CL
Dida||BRA|MIL|WC CL
Aldair||BRA|BEN ROM|WC
Leonardo||BRA|VAL PSG MIL|WC
Raí||BRA|PSG|WC
Alexandre Pato||BRA|MIL CHE VIL|
Hulk||BRA|FCP|
Marquinhos||BRA|ROM PSG|CL
Richarlison||BRA|WAT EVE TOT|
Gabriel Martinelli||BRA|ARS|
Bruno Guimarães||BRA|OL NEW|
Antony||BRA|AJA MUN BET|
Douglas Costa||BRA|BAY JUV|
Paulinho||BRA|TOT BAR|
Lucas Moura||BRA|PSG TOT|
Giovane Élber||BRA|VFB BAY OL BMG|CL
Zé Roberto||BRA|RMA B04 BAY HSV|
Sylvinho||BRA|ARS CLT BAR MCI|CL
Éder Militão||BRA|FCP RMA|CL
Gabriel Magalhães|Gabriel|BRA|LIL ARS F*|
Marta||BRA||
Kléberson||BRA|MUN|WC
Anderson||BRA|FCP MUN FIO|CL
Denílson||BRA|BET BOR|WC
Roque Júnior||BRA|MIL LEE B04|WC CL
Lucas Paquetá||BRA|MIL OL WHU|
Matheus Cunha||BRA|RBL HER ATM WOL MUN|
João Pedro||BRA|WAT BHA CHE|
Bremer|Gleison Bremer|BRA|TOR JUV|
Alex Sandro||BRA|FCP JUV|
Danilo||BRA|FCP RMA MCI JUV|CL
Filipe Luís||BRA|DEP ATM CHE|
Miranda||BRA|ATM INT|
*Zinedine Zidane|Zizou|FRA|BOR JUV RMA F*|WC CL BDO EU
*Thierry Henry||FRA|ASM JUV ARS BAR|WC EU CL
Patrick Vieira||FRA|MIL ARS JUV INT MCI F*|WC EU
Didier Deschamps||FRA|NAN OM BOR JUV CHE VAL|WC EU CL
Marcel Desailly||FRA|NAN OM MIL CHE|WC EU CL
Laurent Blanc||FRA|MPL NAP STE AUX BAR OM INT MUN|WC EU
Lilian Thuram||FRA|ASM PAR JUV BAR|WC EU
Bixente Lizarazu||FRA|BOR ATH BAY OM|WC EU CL
Fabien Barthez||FRA|OM ASM MUN NAN|WC EU CL
Emmanuel Petit||FRA|ASM ARS BAR CHE|WC EU
Youri Djorkaeff||FRA|ASM PSG INT FCK BOL BLA|WC EU
Robert Pirès||FRA|MET OM ARS VIL AVL|WC EU
Sylvain Wiltord||FRA|REN BOR ARS OL OM|EU
David Trezeguet||FRA|ASM JUV S*|WC EU
Nicolas Anelka||FRA|PSG ARS RMA LIV MCI FEN BOL CHE JUV WBA|EU CL
Claude Makélélé||FRA|NAN OM CLT RMA CHE PSG|CL
William Gallas||FRA|OM CHE ARS TOT|
Franck Ribéry||FRA|MET GAL OM BAY FIO I*|CL
Karim Benzema||FRA|OL RMA|CL BDO
Michel Platini||FRA|STE JUV|EU BDO CL
Jean-Pierre Papin||FRA|OM MIL BAY BOR|BDO CL
Eric Cantona||FRA|AUX OM BOR MPL LEE MUN|
David Ginola||FRA|PSG NEW TOT AVL EVE|
Raymond Kopa||FRA|RMA F*|BDO CL
*Kylian Mbappé||FRA|ASM PSG RMA|WC
Antoine Griezmann||FRA|RSO ATM BAR|WC
Paul Pogba||FRA|MUN JUV ASM|WC
N'Golo Kanté||FRA|LEI CHE F*|WC CL
Hugo Lloris||FRA|NIC OL TOT|WC
Raphaël Varane||FRA|LEN RMA MUN|WC CL
Olivier Giroud||FRA|MPL ARS CHE MIL LIL|WC CL
Ousmane Dembélé||FRA|REN BVB BAR PSG|WC CL BDO
Blaise Matuidi||FRA|STE PSG JUV|WC
Samuel Umtiti||FRA|OL BAR LEC LIL|WC
Benjamin Pavard||FRA|LIL VFB BAY INT OM|WC CL
Lucas Hernández||FRA|ATM BAY PSG|WC CL
Theo Hernández||FRA|ALA RMA RSO MIL|CL
Presnel Kimpembe||FRA|PSG|WC
Kingsley Coman||FRA|PSG JUV BAY|CL
Aurélien Tchouaméni||FRA|BOR ASM RMA|CL
Eduardo Camavinga||FRA|REN RMA|CL
William Saliba||FRA|STE NIC OM ARS|
Mike Maignan||FRA|LIL MIL|
Jules Koundé||FRA|BOR SEV BAR|
Dayot Upamecano||FRA|RBL BAY|
Marcus Thuram||FRA|BMG INT F*|
Randal Kolo Muani||FRA|NAN SGE PSG JUV TOT|
Adrien Rabiot||FRA|PSG JUV OM MIL|
Alexandre Lacazette||FRA|OL ARS|
Dimitri Payet||FRA|NAN STE LIL OM WHU|
Samir Nasri||FRA|OM ARS MCI SEV WHU|
Patrice Evra||FRA|ASM MUN JUV OM WHU|CL
Eric Abidal||FRA|ASM LIL OL BAR|CL
Bacary Sagna||FRA|AUX ARS MCI|
Gaël Clichy||FRA|ARS MCI|
Laurent Koscielny||FRA|ARS BOR F*|
Mathieu Flamini||FRA|OM ARS MIL CRY GET|
Florent Malouda||FRA|OL CHE|CL
Ludovic Giuly||FRA|OL ASM BAR ROM PSG|CL
Louis Saha||FRA|MET NEW FUL MUN EVE TOT SUN LAZ|CL
Djibril Cissé||FRA|AUX LIV OM SUN LAZ QPR|CL
Christian Karembeu||FRA|NAN SAM RMA MID|WC EU CL
Frank Leboeuf||FRA|CHE OM F*|WC EU
Mikaël Silvestre||FRA|REN INT MUN ARS WER|CL
Wendie Renard||FRA|OL|CL
Eugénie Le Sommer||FRA|OL|CL
Amandine Henry||FRA|OL PSG|CL
Kadidiatou Diani||FRA|PSG OL|
Nabil Fekir||FRA|OL BET|WC
Thomas Lemar||FRA|ASM ATM GIR|WC
Ibrahima Konaté||FRA|RBL LIV|
Michael Olise||FRA|CRY BAY|
Bradley Barcola||FRA|OL PSG|CL
Désiré Doué||FRA|REN PSG|CL
Christopher Nkunku||FRA|PSG RBL CHE MIL|
Anthony Martial||FRA|OL ASM MUN SEV|
Willy Sagnol||FRA|STE ASM BAY|CL
Yohan Cabaye||FRA|LIL NEW PSG CRY|
Mamadou Sakho||FRA|PSG LIV CRY|
Steve Mandanda||FRA|OM CRY REN|WC
Alphonse Areola||FRA|PSG VIL RMA FUL WHU|WC
Ferland Mendy||FRA|OL RMA|CL
Benjamin Mendy||FRA|OM ASM MCI|WC
Corentin Tolisso||FRA|OL BAY|WC CL
Steven Nzonzi||FRA|BLA STK SEV ROM GAL REN|WC
Adil Rami||FRA|LIL VAL MIL SEV OM|WC
Rayan Cherki||FRA|OL MCI|
Warren Zaïre-Emery||FRA|PSG|CL
Hugo Ekitike||FRA|PSG SGE LIV F*|
Xavi|Xavi Hernandez|ESP|BAR|WC EU CL
*Andrés Iniesta||ESP|BAR|WC EU CL
Iker Casillas||ESP|RMA FCP|WC EU CL
*Sergio Ramos||ESP|SEV RMA PSG|WC EU CL
Carles Puyol||ESP|BAR|WC EU CL
Gerard Piqué||ESP|MUN ZAR BAR|WC EU CL
Sergio Busquets||ESP|BAR|WC EU CL
Xabi Alonso||ESP|RSO LIV RMA BAY|WC EU CL
David Villa||ESP|ZAR VAL BAR ATM|WC EU CL
*Fernando Torres||ESP|ATM LIV CHE MIL|WC EU CL
David Silva||ESP|CLT VAL MCI RSO|WC EU
Cesc Fàbregas|Francesc Fabregas|ESP|ARS BAR CHE ASM|WC EU
Pedro|Pedro Rodriguez|ESP|BAR CHE ROM LAZ|WC EU CL
Juan Mata||ESP|VAL CHE MUN|WC EU CL
Santi Cazorla||ESP|VIL MLG ARS S*|EU
Raúl|Raul Gonzalez,Raul Gonzalez Blanco|ESP|RMA S04|CL
Fernando Hierro||ESP|RMA BOL S*|CL
Fernando Morientes||ESP|ZAR RMA ASM LIV VAL OM|CL
Pep Guardiola|Josep Guardiola|ESP|BAR BSC ROM|CL
Luis Enrique||ESP|RMA BAR S*|
Gaizka Mendieta||ESP|VAL LAZ BAR MID|
Míchel Salgado||ESP|CLT RMA BLA|CL
Guti||ESP|RMA|CL
Iván Helguera||ESP|ROM ESP RMA VAL|CL
Víctor Valdés||ESP|BAR MUN MID|WC EU CL
Pepe Reina||ESP|BAR VIL LIV NAP BAY MIL AVL LAZ|WC EU
David de Gea||ESP|ATM MUN FIO|
Jordi Alba||ESP|VAL BAR|EU CL
Thiago Alcântara|Thiago|ESP|BAR BAY LIV|CL
Isco||ESP|VAL MLG RMA SEV BET|CL
Marco Asensio||ESP|ESP RMA PSG AVL FEN|CL
Dani Carvajal|Daniel Carvajal|ESP|B04 RMA|CL EU
Álvaro Morata||ESP|RMA JUV CHE ATM MIL GAL|CL EU
Diego Costa||ESP|ATM RAY CHE WOL S*|
Koke||ESP|ATM|
Rodri||ESP|VIL ATM MCI|CL EU BDO
Lamine Yamal|Yamal|ESP|BAR|EU
Pedri||ESP|BAR|EU
Gavi||ESP|BAR|
Dani Olmo||ESP|RBL BAR|EU
Nico Williams||ESP|ATH|EU
Mikel Oyarzabal||ESP|RSO|EU
Aymeric Laporte||ESP|ATH MCI|CL EU
Unai Simón||ESP|ATH|EU
Mikel Merino||ESP|BVB NEW RSO ARS|EU
Fabián Ruiz||ESP|BET NAP PSG|EU CL
Marc Cucurella||ESP|BAR GET BHA CHE S*|EU
Ferran Torres||ESP|VAL MCI BAR|EU
César Azpilicueta||ESP|OSA OM CHE ATM SEV|CL
Mikel Arteta||ESP|PSG RAN RSO EVE ARS|
Joaquín||ESP|BET VAL MLG FIO|
Fernando Llorente||ESP|ATH JUV SEV SWA TOT NAP UDI|WC EU
Jesús Navas||ESP|SEV MCI|WC EU
Javi Martínez||ESP|ATH BAY|WC EU CL
Ansu Fati||ESP|BAR BHA ASM|
Emilio Butragueño||ESP|RMA|
Andoni Zubizarreta||ESP|ATH BAR VAL|CL
Alexia Putellas|Alexia|ESP|BAR S*|WC CL BDO
Aitana Bonmatí|Aitana|ESP|BAR|WC CL BDO
Jenni Hermoso|Jennifer Hermoso|ESP|BAR ATM PSG|WC CL
Salma Paralluelo||ESP|VIL BAR|WC CL
Irene Paredes||ESP|ATH PSG BAR|WC CL
Olga Carmona||ESP|SEV RMA PSG|WC
Mariona Caldentey|Mariona|ESP|BAR ARS|WC CL
Kepa Arrizabalaga|Kepa|ESP|ATH CHE RMA BOU ARS|CL
Nacho|Nacho Fernandez|ESP|RMA|CL EU
Lucas Vázquez||ESP|ESP RMA B04|CL
Bojan Krkić|Bojan|ESP|BAR ROM MIL AJA STK MAI ALA|CL
Iago Aspas||ESP|CLT LIV SEV|
Raúl Albiol||ESP|GET VAL RMA NAP VIL|WC EU
Álvaro Arbeloa||ESP|DEP LIV RMA WHU|WC EU CL
Dani Ceballos||ESP|BET RMA ARS|CL
Marcos Alonso||ESP|RMA BOL FIO SUN CHE BAR CLT|CL
Héctor Bellerín||ESP|ARS BET BAR SPO|
Nacho Monreal||ESP|OSA MLG ARS RSO|
Saúl Ñíguez|Saul|ESP|ATM RAY CHE SEV|
Gerard Deulofeu||ESP|BAR EVE SEV MIL WAT UDI|
Adama Traoré||ESP|BAR AVL MID WOL FUL|
Álvaro Negredo||ESP|SEV MCI VAL MID S*|EU
Juanfran||ESP|RMA ESP OSA ATM|EU
David Raya||ESP|BRE ARS|EU
Martín Zubimendi||ESP|RSO ARS|EU
Pau Cubarsí||ESP|BAR|
Dean Huijsen||ESP|JUV ROM BOU RMA|
Robin Le Normand||ESP|RSO ATM|EU
Álex Grimaldo|Alejandro Grimaldo|ESP|BEN B04|EU
*David Beckham||ENG|MUN RMA MIL PSG|CL
*Wayne Rooney||ENG|EVE MUN|CL
*Steven Gerrard||ENG|LIV|CL
Frank Lampard||ENG|WHU CHE MCI|CL
Paul Scholes||ENG|MUN|CL
Rio Ferdinand||ENG|WHU LEE MUN QPR|CL
John Terry||ENG|CHE|CL
Ashley Cole||ENG|ARS CHE ROM|CL
Gary Neville||ENG|MUN|CL
Phil Neville||ENG|MUN EVE|CL
Michael Owen||ENG|LIV RMA NEW MUN STK|BDO
Alan Shearer||ENG|SOU BLA NEW|
Gary Lineker||ENG|LEI EVE BAR TOT|
Paul Gascoigne|Gazza|ENG|NEW TOT LAZ RAN MID EVE|
Bobby Charlton||ENG|MUN|WC CL BDO
Bobby Moore||ENG|WHU|WC
Geoff Hurst||ENG|WHU STK|WC
Gordon Banks||ENG|LEI STK|WC
Kevin Keegan||ENG|LIV HSV SOU|BDO CL
Stanley Matthews||ENG|STK E*|BDO
Glenn Hoddle||ENG|TOT ASM CHE|
David Seaman||ENG|QPR BIR ARS MCI|
Tony Adams||ENG|ARS|
Sol Campbell||ENG|TOT ARS PMH NEW|
Ian Wright||ENG|CRY ARS WHU|
Teddy Sheringham||ENG|NFO TOT MUN PMH WHU|CL
Andy Cole|Andrew Cole|ENG|ARS NEW MUN BLA FUL MCI PMH SUN|CL
Robbie Fowler||ENG|LIV LEE MCI BLA|
Steve McManaman||ENG|LIV RMA MCI|CL
Paul Ince||ENG|WHU MUN INT LIV MID WOL|
Joe Cole||ENG|WHU CHE LIV LIL AVL|
Michael Carrick||ENG|WHU TOT MUN|CL
Owen Hargreaves||ENG|BAY MUN MCI|CL
Peter Crouch||ENG|AVL SOU LIV PMH TOT STK BUR|
Jermain Defoe||ENG|WHU TOT PMH SUN BOU|
Emile Heskey||ENG|LEI LIV BIR WIG AVL|
Jamie Carragher||ENG|LIV|CL
Gareth Barry||ENG|AVL MCI EVE WBA|
James Milner||ENG|LEE NEW AVL MCI LIV BHA|CL
Joe Hart||ENG|MCI BIR TOR WHU BUR TOT CEL|
*Harry Kane||ENG|TOT NOR BAY|
Raheem Sterling||ENG|LIV MCI CHE ARS|
Jordan Henderson||ENG|SUN LIV AJA BRE|CL
Marcus Rashford||ENG|MUN AVL BAR|
*Jude Bellingham||ENG|BVB RMA|CL
Bukayo Saka||ENG|ARS|
Phil Foden||ENG|MCI|CL
Declan Rice||ENG|WHU ARS|
Jack Grealish||ENG|AVL MCI EVE|CL
Trent Alexander-Arnold|Trent,TAA|ENG|LIV RMA|CL
Kyle Walker||ENG|TOT AVL MCI MIL BUR|CL
John Stones||ENG|EVE MCI|CL
Harry Maguire||ENG|HUL LEI MUN|
Jordan Pickford||ENG|SUN EVE|
Jadon Sancho||ENG|BVB MUN CHE AVL|
Mason Mount||ENG|CHE MUN|CL
Reece James||ENG|CHE|CL
Ben Chilwell||ENG|LEI CHE CRY F*|CL
Jamie Vardy||ENG|LEI|
Dele Alli|Dele|ENG|TOT EVE BES|
Daniel Sturridge||ENG|MCI CHE BOL LIV WBA|CL
Danny Welbeck||ENG|MUN SUN ARS WAT BHA|
Theo Walcott||ENG|ARS EVE SOU|
Alex Oxlade-Chamberlain||ENG|ARS LIV BES|CL
Jack Wilshere||ENG|ARS BOL BOU WHU|
Ashley Young||ENG|WAT AVL MUN INT EVE|
Chris Smalling||ENG|FUL MUN ROM|
Tammy Abraham||ENG|CHE SWA ROM MIL BES|CL
Fikayo Tomori||ENG|CHE MIL|
Cole Palmer||ENG|MCI CHE|CL
Ollie Watkins||ENG|AVL|
Kieran Trippier||ENG|BUR TOT ATM NEW|
Conor Gallagher||ENG|CRY WBA CHE ATM|
Eric Dier||ENG|SPO TOT BAY ASM|
Chris Waddle||ENG|NEW TOT OM SHW|
Stuart Pearce||ENG|COV NFO NEW WHU MCI|
David Platt||ENG|AVL JUV SAM ARS I*|
Les Ferdinand||ENG|QPR NEW TOT WHU LEI BOL|
Matt Le Tissier||ENG|SOU|
Ledley King||ENG|TOT|
Leighton Baines||ENG|WIG EVE|
Nicky Butt||ENG|MUN NEW BIR|CL
Wes Brown||ENG|MUN SUN|CL
Jonathan Woodgate||ENG|LEE NEW RMA MID TOT STK|
Scott Parker||ENG|CHA CHE NEW WHU TOT FUL|
Glen Johnson||ENG|WHU CHE PMH LIV STK|
Adam Lallana||ENG|SOU LIV BHA|CL
Andy Carroll||ENG|NEW LIV WHU|
Bryan Robson||ENG|WBA MUN MID|
John Barnes||ENG|WAT LIV NEW CHA|
Peter Beardsley||ENG|NEW LIV EVE|
Anthony Gordon||ENG|EVE NEW|
Eberechi Eze||ENG|CRY ARS|
Dominic Solanke||ENG|CHE LIV BOU TOT|
Luke Shaw||ENG|SOU MUN|
Kobbie Mainoo||ENG|MUN|
Jarrod Bowen||ENG|HUL WHU|
James Maddison||ENG|LEI TOT|
Gary Cahill||ENG|AVL BOL CHE CRY|CL
Ross Barkley||ENG|EVE CHE AVL NIC E*|
Ruben Loftus-Cheek||ENG|CHE CRY FUL MIL|
Jesse Lingard||ENG|MUN WHU NFO|
Ryan Bertrand||ENG|CHE AVL SOU LEI|CL
Joe Gomez||ENG|LIV|CL
Noni Madueke||ENG|PSV CHE ARS|
Lucy Bronze||ENG|SUN EVE LIV MCI OL BAR CHE|EU CL
Leah Williamson||ENG|ARS|EU CL
Beth Mead||ENG|SUN ARS|EU CL
Alessia Russo||ENG|BHA MUN ARS|EU CL
Lauren James||ENG|ARS MUN CHE|EU
Mary Earps||ENG|RDG WOB MUN PSG E*|EU
Keira Walsh||ENG|MCI BAR CHE|EU CL
Ella Toone||ENG|MCI MUN|EU
Chloe Kelly||ENG|ARS EVE MCI|EU CL
Millie Bright||ENG|CHE|EU
Lauren Hemp||ENG|MCI E*|EU
Georgia Stanway||ENG|MCI BAY|EU
Fran Kirby||ENG|RDG CHE BHA|EU
Steph Houghton||ENG|SUN ARS MCI E*|
Kelly Smith||ENG|ARS|CL
Alex Scott||ENG|ARS BIR|CL
Ellen White||ENG|CHE ARS MCI BIR E*|EU
Jill Scott||ENG|SUN EVE MCI AVL|EU
Hannah Hampton||ENG|BIR AVL CHE|EU
Franz Beckenbauer||GER|BAY HSV|WC EU CL BDO
Gerd Müller||GER|BAY|WC EU CL BDO
Lothar Matthäus||GER|BMG BAY INT|WC EU BDO
Jürgen Klinsmann||GER|VFB INT ASM TOT BAY SAM|WC EU
Karl-Heinz Rummenigge||GER|BAY INT|EU BDO CL
Rudi Völler||GER|WER ROM OM B04 G*|WC CL
Andreas Brehme||GER|FCK BAY INT ZAR|WC
Matthias Sammer||GER|VFB INT BVB|EU CL BDO
Oliver Kahn||GER|BAY G*|CL EU
Oliver Bierhoff||GER|HSV BMG UDI MIL ASM I*|EU
Michael Ballack||GER|FCK B04 BAY CHE|
Philipp Lahm||GER|VFB BAY|WC CL
Bastian Schweinsteiger||GER|BAY MUN|WC CL
Miroslav Klose||GER|FCK WER BAY LAZ|WC
Lukas Podolski||GER|KOE BAY ARS INT GAL|WC
Thomas Müller||GER|BAY|WC CL
Manuel Neuer||GER|S04 BAY|WC CL
Toni Kroos||GER|BAY B04 RMA|WC CL
Mesut Özil||GER|S04 WER RMA ARS FEN|WC
Sami Khedira||GER|VFB RMA JUV HER|WC CL
Mats Hummels||GER|BAY BVB ROM|WC
Jérôme Boateng||GER|HER HSV MCI BAY OL I*|WC CL
Mario Götze||GER|BVB BAY PSV SGE|WC
Marco Reus||GER|BMG BVB|
André Schürrle||GER|MAI B04 CHE WOB BVB FUL|WC
Per Mertesacker||GER|WER ARS G*|WC
İlkay Gündoğan||GER|BVB MCI BAR GAL G*|CL
Leroy Sané||GER|S04 MCI BAY GAL|
Joshua Kimmich||GER|BAY|CL
Serge Gnabry||GER|ARS WBA WER HOF BAY|CL
Leon Goretzka||GER|S04 BAY|CL
Kai Havertz||GER|B04 CHE ARS|CL
Timo Werner||GER|VFB RBL CHE TOT|CL
Antonio Rüdiger||GER|VFB ROM CHE RMA|CL
Marc-André ter Stegen||GER|BMG BAR|CL
Jamal Musiala||GER|BAY|CL
Florian Wirtz||GER|B04 LIV|
Julian Draxler||GER|S04 WOB PSG BEN|WC
Jens Lehmann||GER|S04 MIL BVB ARS VFB|
Dietmar Hamann|Didi Hamann|GER|BAY NEW LIV MCI|CL
Christian Ziege||GER|BAY MIL MID LIV TOT BMG|EU
Andreas Möller||GER|BVB SGE JUV S04|WC EU CL
Stefan Effenberg||GER|BMG BAY FIO WOB|CL
Mehmet Scholl||GER|BAY G*|EU CL
Jürgen Kohler||GER|KOE BAY JUV BVB|WC EU CL
Uwe Seeler||GER|HSV|
Sepp Maier||GER|BAY|WC EU CL
Paul Breitner||GER|BAY RMA G*|WC EU CL
Günter Netzer||GER|BMG RMA|WC EU
Emre Can||GER|BAY B04 LIV JUV BVB|
Niklas Süle||GER|HOF BAY BVB|CL
Mario Gómez||GER|VFB BAY FIO WOB BES|CL
Birgit Prinz||GER|G*|WC EU CL
Alexandra Popp||GER|WOB G*|CL
Dzsenifer Marozsán||GER|OL G*|EU CL
Lena Oberdorf||GER|WOB BAY G*|
Jonathan Tah||GER|HSV B04 BAY|
Robert Huth||GER|CHE MID STK LEI|
Thomas Hitzlsperger||GER|AVL VFB LAZ WHU WOB EVE|
Benedikt Höwedes||GER|S04 JUV|WC
Shkodran Mustafi||GER|SAM VAL ARS S04 LVT|WC
Bernd Leno||GER|B04 ARS FUL|
Kevin Trapp||GER|FCK SGE PSG|
Julian Brandt||GER|B04 BVB|
Niclas Füllkrug||GER|WER BVB WHU G*|
Thilo Kehrer||GER|S04 PSG WHU ASM|
Paolo Maldini||ITA|MIL|CL
Franco Baresi||ITA|MIL|WC CL
Roberto Baggio||ITA|FIO JUV MIL BGN INT BSC|BDO
Alessandro Del Piero||ITA|JUV|WC CL
Francesco Totti||ITA|ROM|WC
Gianluigi Buffon|Gigi Buffon|ITA|PAR JUV PSG|WC
Fabio Cannavaro||ITA|NAP PAR INT JUV RMA|WC BDO
Andrea Pirlo||ITA|BSC INT MIL JUV I*|WC CL
Gennaro Gattuso||ITA|RAN MIL I*|WC CL
Alessandro Nesta||ITA|LAZ MIL|WC CL
Filippo Inzaghi|Pippo Inzaghi|ITA|PAR ATA JUV MIL|WC CL
Christian Vieri|Bobo Vieri|ITA|TOR ATA JUV ATM LAZ INT MIL ASM FIO|
Luca Toni||ITA|BSC PAL FIO BAY ROM GEN JUV VER|WC
Gianluca Zambrotta||ITA|JUV BAR MIL I*|WC
Daniele De Rossi||ITA|ROM|WC
Marco Materazzi||ITA|EVE INT I*|WC CL
Fabio Grosso||ITA|PAL INT OL JUV I*|WC
Gianfranco Zola||ITA|NAP PAR CHE CAG|
Paolo Di Canio||ITA|LAZ JUV NAP MIL CEL SHW WHU CHA|
Gianluca Vialli||ITA|SAM JUV CHE I*|CL
Roberto Mancini||ITA|BGN SAM LAZ LEI|
Paolo Rossi||ITA|JUV MIL VER I*|WC BDO CL
Dino Zoff||ITA|UDI NAP JUV|WC EU
Giuseppe Bergomi||ITA|INT|WC
Antonio Conte||ITA|LEC JUV|CL
Giorgio Chiellini||ITA|FIO JUV|EU
Leonardo Bonucci||ITA|INT JUV MIL FEN I* G*|EU
Marco Verratti||ITA|PSG|EU
Gianluigi Donnarumma|Gigio Donnarumma|ITA|MIL PSG MCI|EU CL
Federico Chiesa||ITA|FIO JUV LIV|EU
Nicolò Barella||ITA|CAG INT|EU
Jorginho||ITA|VER NAP CHE ARS|EU CL
Lorenzo Insigne||ITA|NAP|EU
Ciro Immobile||ITA|JUV GEN TOR BVB SEV LAZ BGN BES|EU
Mario Balotelli||ITA|INT MCI MIL LIV NIC OM BSC GEN|CL
Antonio Cassano||ITA|ROM RMA SAM MIL INT PAR I*|
Andrea Barzagli||ITA|PAL WOB JUV I*|WC
Claudio Marchisio||ITA|JUV EMP|
Alberto Gilardino||ITA|VER PAR MIL FIO GEN BGN PAL|WC CL
Sandro Tonali||ITA|BSC MIL NEW|
Federico Dimarco||ITA|INT EMP PAR VER|
Alessandro Bastoni||ITA|ATA PAR INT|EU
Christian Panucci||ITA|GEN MIL RMA INT CHE ASM ROM PAR|CL
Demetrio Albertini||ITA|MIL ATM LAZ ATA BAR|CL
Roberto Donadoni||ITA|ATA MIL|CL
Alessandro Costacurta|Billy Costacurta|ITA|MIL|CL
Gianni Rivera||ITA|MIL|BDO CL EU
Luigi Riva|Gigi Riva|ITA|CAG|EU
Stephan El Shaarawy||ITA|GEN MIL ASM ROM|
Moise Kean||ITA|JUV VER EVE PSG FIO|
Riccardo Calafiori||ITA|ROM GEN BGN ARS|
Thiago Motta||ITA|BAR ATM GEN INT PSG|CL
Manuel Locatelli||ITA|MIL SAS JUV|EU
Andrea Belotti||ITA|PAL TOR ROM FIO|EU
Federico Bernardeschi||ITA|FIO JUV|EU
Leonardo Spinazzola||ITA|ATA JUV ROM NAP|EU
Emerson Palmieri||ITA|PAL ROM CHE OL WHU OM|EU CL
Matteo Darmian||ITA|MIL PAL TOR MUN PAR INT|
Antonio Di Natale||ITA|EMP UDI|
Mauro Camoranesi||ITA|VER JUV VFB|WC
Vincenzo Montella||ITA|SAM ROM FUL I*|
Fabrizio Ravanelli||ITA|JUV MID OM LAZ DER I*|CL
Francesco Toldo||ITA|FIO INT|CL
Salvatore Schillaci|Toto Schillaci|ITA|JUV INT|
Gaetano Scirea||ITA|ATA JUV|WC CL
Marco Tardelli||ITA|JUV INT I*|WC CL
Giacinto Facchetti||ITA|INT|EU CL
Johan Cruyff|Johan Cruijff|NED|AJA BAR FEY|BDO CL
Marco van Basten||NED|AJA MIL|EU BDO CL
Ruud Gullit||NED|FEY PSV MIL SAM CHE|EU BDO CL
Frank Rijkaard||NED|AJA ZAR MIL|EU CL
Ronald Koeman||NED|AJA PSV BAR FEY|EU CL
Dennis Bergkamp||NED|AJA INT ARS|
Patrick Kluivert||NED|AJA MIL BAR NEW VAL PSV LIL|CL
Edgar Davids||NED|AJA MIL JUV BAR INT TOT|CL
Clarence Seedorf||NED|AJA SAM RMA INT MIL|CL
Edwin van der Sar||NED|AJA JUV FUL MUN|CL
Frank de Boer||NED|AJA BAR GAL RAN|CL
Ronald de Boer||NED|AJA BAR RAN|CL
Marc Overmars||NED|AJA ARS BAR|CL
Ruud van Nistelrooy||NED|PSV MUN RMA HSV MLG|
Arjen Robben||NED|PSV CHE RMA BAY|CL
Robin van Persie|RVP|NED|FEY ARS MUN FEN|
Wesley Sneijder||NED|AJA RMA INT GAL NIC|CL
Rafael van der Vaart||NED|AJA HSV RMA TOT BET|
Mark van Bommel||NED|PSV BAR BAY MIL|CL
Giovanni van Bronckhorst||NED|FEY RAN ARS BAR|CL
Jaap Stam||NED|PSV MUN LAZ MIL AJA|CL
Phillip Cocu||NED|PSV BAR|
Jimmy Floyd Hasselbaink||NED|LEE ATM CHE MID CHA|
Roy Makaay||NED|DEP BAY FEY S*|
Klaas-Jan Huntelaar||NED|PSV AJA RMA MIL S04|
Nigel de Jong||NED|AJA HSV MCI MIL GAL|
Virgil van Dijk||NED|CEL SOU LIV|CL
Frenkie de Jong||NED|AJA BAR|
Matthijs de Ligt||NED|AJA JUV BAY MUN|
Memphis Depay|Memphis|NED|PSV MUN OL BAR ATM|
Georginio Wijnaldum|Gini Wijnaldum|NED|FEY PSV NEW LIV PSG ROM|CL
Daley Blind||NED|AJA MUN BAY GIR|
Cody Gakpo||NED|PSV LIV|
Xavi Simons||NED|PSG PSV RBL TOT|
Denzel Dumfries||NED|PSV INT|
Donny van de Beek||NED|AJA MUN EVE SGE GIR|
Ryan Gravenberch||NED|AJA BAY LIV|
Micky van de Ven||NED|WOB TOT|
Dirk Kuyt||NED|FEY LIV FEN|
Vivianne Miedema||NED|BAY ARS MCI|EU
Lieke Martens||NED|BAR PSG|EU CL
Johan Neeskens||NED|AJA BAR|CL
Luuk de Jong||NED|PSV BMG NEW SEV BAR|
Tijjani Reijnders||NED|MIL MCI|
Jurriën Timber||NED|AJA ARS|
Stefan de Vrij||NED|FEY LAZ INT|
Nathan Aké||NED|CHE WAT BOU MCI|CL
Steven Bergwijn||NED|PSV TOT AJA|
Teun Koopmeiners||NED|ATA JUV|
Ibrahim Afellay||NED|PSV BAR S04 STK|CL
Ryan Babel||NED|AJA LIV HOF FUL GAL|
Pierre van Hooijdonk||NED|CEL NFO BEN FEY FEN|
Boudewijn Zenden|Bolo Zenden|NED|PSV BAR CHE MID LIV OM SUN|
Winston Bogarde||NED|AJA MIL BAR CHE|CL
Michael Reiziger||NED|AJA MIL BAR MID PSV|CL
Joshua Zirkzee||NED|BAY PAR BGN MUN|CL
*Cristiano Ronaldo|Ronaldo,CR7|POR|SPO MUN RMA JUV|CL BDO EU
Luís Figo||POR|SPO BAR RMA INT|BDO CL
Eusébio||POR|BEN|BDO CL
Rui Costa||POR|BEN FIO MIL|CL
Deco||POR|FCP BAR CHE|CL
Ricardo Carvalho||POR|FCP CHE RMA ASM|CL EU
Pepe||POR|FCP RMA BES|CL EU
Nani||POR|SPO MUN VAL LAZ FEN|CL EU
Ricardo Quaresma||POR|SPO BAR FCP INT CHE BES|EU
Bruno Fernandes||POR|UDI SAM SPO MUN|
Bernardo Silva||POR|BEN ASM MCI|CL
João Félix||POR|BEN ATM CHE BAR MIL|
Rúben Dias||POR|BEN MCI|CL
João Cancelo||POR|BEN VAL INT JUV MCI BAY BAR|
Diogo Jota||POR|FCP WOL LIV|
Rafael Leão||POR|SPO LIL MIL|
Vitinha||POR|FCP WOL PSG|CL
João Neves||POR|BEN PSG|CL
Nuno Mendes||POR|SPO PSG|CL
Renato Sanches||POR|BEN BAY SWA LIL PSG ROM|EU
João Moutinho||POR|SPO FCP ASM WOL|EU
Rui Patrício||POR|SPO WOL ROM|EU
Raphaël Guerreiro||POR|BVB BAY F*|EU
André Gomes||POR|BEN VAL BAR EVE LIL|EU
Paulo Futre||POR|SPO FCP ATM BEN OM MIL WHU I*|CL
Pauleta||POR|DEP BOR PSG|
Simão|Simao Sabrosa|POR|SPO BAR BEN ATM|
Maniche||POR|BEN FCP CHE ATM INT KOE SPO|CL
Vítor Baía||POR|FCP BAR|CL
Gonçalo Ramos||POR|BEN PSG|CL
Diogo Dalot||POR|FCP MUN MIL|
Rúben Neves||POR|FCP WOL|
Paulo Sousa||POR|BEN SPO JUV BVB INT PAR ESP|CL
Raul Meireles||POR|FCP LIV CHE FEN|CL
José Bosingwa||POR|FCP CHE QPR|CL
Paulo Ferreira||POR|FCP CHE|CL
Nuno Gomes||POR|BEN FIO|
Fábio Coentrão||POR|BEN RMA ASM SPO|CL
Cédric Soares|Cedric|POR|SPO SOU INT ARS FUL|EU
Francisco Conceição||POR|FCP AJA JUV|
Sérgio Conceição||POR|FCP LAZ PAR INT|
João Palhinha||POR|SPO FUL BAY TOT|
Diogo Costa||POR|FCP|
Matheus Nunes||POR|SPO WOL MCI|
Kevin De Bruyne|KDB|BEL|CHE WER WOB MCI NAP|CL
Eden Hazard||BEL|LIL CHE RMA|CL
Romelu Lukaku||BEL|CHE WBA EVE MUN INT ROM NAP|
Thibaut Courtois||BEL|ATM CHE RMA|CL
Vincent Kompany||BEL|HSV MCI|
Marouane Fellaini||BEL|EVE MUN|
Jan Vertonghen||BEL|AJA TOT BEN|
Toby Alderweireld||BEL|AJA ATM SOU TOT|
Dries Mertens||BEL|PSV NAP GAL|
Yannick Carrasco||BEL|ASM ATM|
Axel Witsel||BEL|BEN BVB ATM GIR|
Mousa Dembélé||BEL|FUL TOT|
Christian Benteke||BEL|AVL LIV CRY|
Thomas Vermaelen||BEL|AJA ARS BAR ROM|
Youri Tielemans||BEL|ASM LEI AVL|
Leandro Trossard||BEL|BHA ARS|
Jérémy Doku||BEL|REN MCI|
Radja Nainggolan||BEL|CAG ROM INT|
Divock Origi||BEL|LIL LIV WOB MIL NFO|CL
Enzo Scifo||BEL|INT BOR AUX TOR ASM|
Simon Mignolet||BEL|SUN LIV|CL
Luka Modrić||CRO|TOT RMA MIL|CL BDO
Ivan Rakitić||CRO|S04 SEV BAR|CL
Mario Mandžukić||CRO|WOB BAY ATM JUV MIL|CL
Davor Šuker||CRO|SEV RMA ARS WHU|CL
Zvonimir Boban||CRO|MIL CLT I*|CL
Ivan Perišić||CRO|BVB WOB INT BAY TOT PSV|CL
Mateo Kovačić||CRO|INT RMA CHE MCI|CL
Joško Gvardiol||CRO|RBL MCI|
Dejan Lovren||CRO|OL SOU LIV|CL
Marcelo Brozović||CRO|INT|
Robert Prosinečki||CRO|RMA BAR SEV S*|CL
Ivica Olić||CRO|HSV BAY WOB|
Andrej Kramarić||CRO|LEI HOF|
Slaven Bilić||CRO|WHU EVE G*|
Alen Bokšić||CRO|OM LAZ JUV MID|CL
Vedran Ćorluka||CRO|MCI TOT B04|
Niko Kranjčar||CRO|PMH TOT QPR|
*Luis Suárez||URU|AJA LIV BAR ATM|CL
Edinson Cavani||URU|PAL NAP PSG MUN VAL|
Diego Forlán||URU|MUN VIL ATM INT|
Diego Godín||URU|VIL ATM INT CAG|
Federico Valverde|Fede Valverde|URU|DEP RMA|CL
Darwin Núñez||URU|BEN LIV|
Ronald Araújo||URU|BAR|
Álvaro Recoba||URU|INT TOR I*|
Enzo Francescoli||URU|OM CAG TOR F*|
Rodrigo Bentancur||URU|JUV TOT|
José María Giménez||URU|ATM|
Fernando Muslera||URU|LAZ GAL|
Lucas Torreira||URU|SAM ARS ATM FIO GAL|
Manuel Ugarte||URU|SPO PSG MUN|
Gus Poyet|Gustavo Poyet|URU|ZAR CHE TOT|
James Rodríguez||COL|FCP ASM RMA BAY EVE RAY|CL
Radamel Falcao||COL|FCP ATM ASM MUN CHE GAL RAY|
Carlos Valderrama||COL|MPL S*|
Luis Díaz||COL|FCP LIV BAY|
Juan Cuadrado||COL|UDI LEC FIO CHE JUV INT ATA|
Davinson Sánchez||COL|AJA TOT GAL|
Faustino Asprilla|Tino Asprilla|COL|PAR NEW|
Iván Córdoba||COL|INT|CL
David Ospina||COL|NIC ARS NAP|
Yerry Mina||COL|BAR EVE FIO CAG|
Linda Caicedo||COL|RMA|
Alexis Sánchez||CHI|UDI BAR ARS MUN INT OM SEV|
Arturo Vidal||CHI|B04 JUV BAY BAR INT|
Iván Zamorano||CHI|SEV RMA INT|
Marcelo Salas||CHI|LAZ JUV|
Claudio Bravo||CHI|RSO BAR MCI BET|CL
Roque Santa Cruz||PAR|BAY BLA MCI BET MLG|CL
Miguel Almirón||PAR|NEW|
Antonio Valencia||ECU|WIG MUN|
Moisés Caicedo||ECU|BHA CHE|
Piero Hincapié||ECU|B04 ARS|
Claudio Pizarro||PER|WER BAY CHE KOE|CL
Nolberto Solano|Nobby Solano|PER|NEW AVL WHU|
Hugo Sánchez||MEX|ATM RMA RAY|
Javier Hernández|Chicharito|MEX|MUN RMA B04 WHU SEV|
Rafael Márquez|Rafa Marquez|MEX|ASM BAR VER|CL
Raúl Jiménez||MEX|ATM BEN WOL FUL|
Hirving Lozano|Chucky Lozano|MEX|PSV NAP|
Carlos Vela||MEX|ARS OSA WBA RSO|
Andrés Guardado||MEX|DEP VAL B04 PSV BET|
Edson Álvarez||MEX|AJA WHU FEN|
Santiago Giménez||MEX|FEY MIL|
Christian Pulisic||USA|BVB CHE MIL|CL
Landon Donovan||USA|B04 BAY EVE|
Clint Dempsey||USA|FUL TOT|
Tim Howard||USA|MUN EVE|
Weston McKennie||USA|S04 JUV LEE|
Mia Hamm||USA||WC
Abby Wambach||USA||WC
Megan Rapinoe||USA|OL|WC BDO
Alex Morgan||USA|OL TOT|WC CL
Carli Lloyd||USA|MCI|WC
Hope Solo||USA||WC
Rose Lavelle||USA|MCI|WC
Tobin Heath||USA|PSG MUN ARS|WC
Christen Press||USA|MUN|WC
Lindsey Horan|Lindsey Heaps|USA|PSG OL|WC
Sam Mewis|Samantha Mewis|USA|MCI|WC
Crystal Dunn||USA|CHE PSG|WC
Catarina Macario||USA|OL CHE|CL
Naomi Girma||USA|CHE|
Emily Fox||USA|ARS|CL
Alphonso Davies||CAN|BAY|CL
Jonathan David||CAN|LIL JUV|
Christine Sinclair||CAN||
Sam Kerr|Samantha Kerr|AUS|CHE|
Mary Fowler||AUS|MPL MCI|
Caitlin Foord||AUS|ARS|CL
Tim Cahill||AUS|EVE|
Harry Kewell||AUS|LEE LIV GAL|CL
Mark Viduka||AUS|CEL LEE MID NEW|
Mark Schwarzer||AUS|MID FUL CHE LEI|
Ada Hegerberg||NOR|OL|BDO CL
Caroline Graham Hansen||NOR|WOB BAR|CL
Guro Reiten||NOR|CHE|
*Erling Haaland||NOR|BVB MCI|CL
Martin Ødegaard||NOR|RMA RSO ARS|
Ole Gunnar Solskjær||NOR|MUN|CL
John Arne Riise||NOR|ASM LIV ROM FUL|CL
Tore André Flo||NOR|CHE RAN SUN I*|
Alexander Sørloth||NOR|CRY RBL RSO VIL ATM|
Pernille Harder||DEN|WOB CHE BAY|
Peter Schmeichel||DEN|MUN SPO AVL MCI|EU CL
Michael Laudrup||DEN|LAZ JUV BAR RMA AJA|CL
Brian Laudrup||DEN|BAY FIO MIL RAN CHE AJA G*|EU CL
Christian Eriksen||DEN|AJA TOT INT BRE MUN WOB|
Kasper Schmeichel||DEN|MCI LEI NIC CEL|
Daniel Agger||DEN|LIV|
Simon Kjær||DEN|PAL WOB ROM LIL SEV ATA MIL FEN|
Rasmus Højlund||DEN|ATA MUN NAP|
Andreas Christensen||DEN|CHE BMG BAR|CL
Pierre-Emile Højbjerg||DEN|BAY S04 SOU TOT OM|
Thomas Gravesen||DEN|HSV EVE RMA CEL|
Jon Dahl Tomasson||DEN|NEW FEY MIL VFB VIL|CL
Nicklas Bendtner||DEN|ARS SUN JUV WOB|
Allan Simonsen||DEN|BMG BAR|BDO
*Zlatan Ibrahimović|Zlatan|SWE|AJA JUV INT BAR MIL PSG MUN|
Henrik Larsson||SWE|FEY CEL BAR MUN|CL
Freddie Ljungberg|Fredrik Ljungberg|SWE|ARS WHU CEL|
Alexander Isak||SWE|BVB RSO NEW LIV|
Viktor Gyökeres||SWE|SPO ARS|
Dejan Kulusevski||SWE|ATA PAR JUV TOT|
Victor Lindelöf||SWE|BEN MUN AVL|
Emil Forsberg||SWE|RBL|
Olof Mellberg||SWE|RAC AVL JUV VIL|
Tomas Brolin||SWE|PAR LEE CRY|
Fridolina Rolfö||SWE|BAY WOB BAR MUN|CL
Stina Blackstenius||SWE|MPL ARS|CL
Magdalena Eriksson||SWE|CHE BAY|
Jari Litmanen||FIN|AJA BAR LIV FUL|CL
Sami Hyypiä||FIN|LIV B04|CL
Ryan Giggs||WAL|MUN|CL
Gareth Bale||WAL|TOT RMA|CL
Aaron Ramsey||WAL|ARS JUV NIC RAN|
Ian Rush||WAL|LIV JUV LEE NEW|CL
Mark Hughes||WAL|MUN BAR BAY CHE SOU EVE BLA|
Neville Southall||WAL|EVE|
Craig Bellamy||WAL|COV NEW CEL BLA LIV WHU MCI E*|
Kenny Dalglish||SCO|CEL LIV|CL
Andy Robertson|Andrew Robertson|SCO|HUL LIV|CL
Scott McTominay||SCO|MUN NAP|
Graeme Souness||SCO|MID LIV SAM RAN|CL
Denis Law||SCO|MCI TOR MUN|BDO
John McGinn||SCO|AVL|
Kieran Tierney||SCO|CEL ARS RSO|
Darren Fletcher||SCO|MUN WBA STK|CL
Ally McCoist||SCO|SUN RAN|
Kim Little||SCO|ARS|CL
Roy Keane||IRL|NFO MUN CEL|CL
Robbie Keane||IRL|COV INT LEE TOT LIV CEL WHU AVL|
Damien Duff||IRL|BLA CHE NEW FUL|
Shay Given||IRL|BLA NEW MCI AVL STK|
Denis Irwin||IRL|MUN WOL|CL
Paul McGrath||IRL|MUN AVL DER|
John O'Shea||IRL|MUN SUN|CL
Séamus Coleman||IRL|EVE|
Katie McCabe||IRL|ARS|CL
George Best||NIR|MUN|BDO CL
Jonny Evans||NIR|MUN SUN WBA LEI|CL
*Robert Lewandowski||POL|BVB BAY BAR|CL
Wojciech Szczęsny||POL|ARS ROM JUV BAR|
Piotr Zieliński||POL|UDI EMP NAP INT|
Jerzy Dudek||POL|FEY LIV RMA|CL
Zbigniew Boniek||POL|JUV ROM|CL
Arkadiusz Milik||POL|B04 AJA NAP OM JUV G*|
Ewa Pajor||POL|WOB BAR|
Pavel Nedvěd||CZE|LAZ JUV|BDO
Petr Čech||CZE|REN CHE ARS|CL
Tomáš Rosický||CZE|BVB ARS|
Jan Koller||CZE|BVB ASM G*|
Patrik Schick||CZE|SAM ROM RBL B04|
Karel Poborský||CZE|MUN BEN LAZ|
Milan Baroš||CZE|LIV AVL OL PMH GAL|CL
Vladimír Šmicer||CZE|LEN LIV BOR|CL
Tomáš Souček||CZE|WHU|
Marek Hamšík||SVK|BSC NAP|
Milan Škriniar||SVK|SAM INT PSG FEN|
Martin Škrtel||SVK|LIV FEN|
Ferenc Puskás||HUN/ESP|RMA|CL
Dominik Szoboszlai||HUN|RBL LIV|
David Alaba||AUT|BAY HOF RMA|CL
Marko Arnautović||AUT|INT WER STK WHU BGN|
Granit Xhaka||SUI|BMG ARS B04 SUN|
Xherdan Shaqiri||SUI|BAY INT STK LIV OL|CL
Yann Sommer||SUI|BMG BAY INT|
Manuel Akanji||SUI|BVB MCI INT|CL
Stephan Lichtsteiner||SUI|LIL LAZ JUV ARS|
Nemanja Vidić||SRB|MUN INT|CL
Dejan Stanković||SRB|LAZ INT|CL
Nemanja Matić||SRB|BEN CHE MUN ROM REN OL SAS|
Dušan Vlahović||SRB|FIO JUV|
Aleksandar Mitrović||SRB|NEW FUL|
Dušan Tadić||SRB|SOU AJA FEN|
Aleksandar Kolarov||SRB|LAZ MCI ROM INT|
Branislav Ivanović||SRB|CHE WBA|CL
Sergej Milinković-Savić||SRB|LAZ|
Jan Oblak||SVN|BEN ATM|
Samir Handanović||SVN|UDI INT|
Benjamin Šeško||SVN|RBL MUN|
Edin Džeko||BIH|WOB MCI ROM INT FEN FIO|
Miralem Pjanić||BIH|MET OL ROM JUV BAR BES|
Sead Kolašinac||BIH|S04 ARS OM ATA|
Stevan Jovetić||MNE|FIO MCI INT SEV ASM HER|
Hristo Stoichkov||BUL|BAR PAR|BDO CL
Dimitar Berbatov||BUL|B04 TOT MUN FUL ASM|
Gheorghe Hagi||ROU|RMA BSC BAR GAL|
Adrian Mutu||ROU|INT VER PAR CHE JUV FIO I*|
Cristian Chivu||ROU|AJA ROM INT|CL
Andriy Shevchenko||UKR|MIL CHE|BDO CL
Oleksandr Zinchenko||UKR|PSV MCI ARS NFO|
Mykhailo Mudryk||UKR|CHE|
Andrey Arshavin|Andrei Arshavin|RUS|ARS|
Khvicha Kvaratskhelia|Kvara|GEO|NAP PSG|CL
Theodoros Zagorakis||GRE|LEI BGN|EU
Giorgos Karagounis||GRE|INT BEN FUL|EU
Hakan Çalhanoğlu||TUR|HSV B04 MIL INT|
Arda Güler||TUR|FEN RMA|CL
Arda Turan||TUR|GAL ATM BAR|
Hakan Şükür||TUR|GAL TOR INT PAR BLA|
Kenan Yıldız||TUR|JUV|
Nuri Şahin||TUR|BVB FEY RMA LIV WER|
Emre Belözoğlu||TUR|GAL INT NEW FEN ATM|
Henrikh Mkhitaryan||ARM|BVB MUN ARS ROM INT|
Goran Pandev||MKD|LAZ INT NAP GAL GEN|CL
Eidur Gudjohnsen|Eidur Gudjohnsen,Eidur Smari Gudjohnsen|ISL|PSV CHE BAR ASM TOT STK FUL|CL
Gylfi Sigurdsson||ISL|HOF SWA TOT EVE|
Yossi Benayoun||ISR|RAC WHU LIV CHE ARS QPR|
*Mohamed Salah|Mo Salah|EGY|CHE FIO ROM LIV|CL
Omar Marmoush||EGY|WOB VFB SGE MCI|
Mido|Ahmed Hossam Mido,Ahmed Hossam|EGY|AJA CLT OM ROM TOT MID WIG WHU|
Sadio Mané||SEN|SOU LIV BAY|CL
Kalidou Koulibaly||SEN|NAP CHE|
Édouard Mendy||SEN|REN CHE|CL
Idrissa Gueye|Idrissa Gana Gueye,Gana Gueye|SEN|LIL AVL EVE PSG|
Demba Ba||SEN|HOF WHU NEW CHE BES|
Nicolas Jackson||SEN|VIL CHE BAY|
Ismaïla Sarr||SEN|MET REN WAT OM CRY|
El Hadji Diouf||SEN|REN LEN LIV BOL SUN BLA RAN F*|
Didier Drogba||CIV|OM CHE GAL F*|CL
Yaya Touré||CIV|ASM BAR MCI|CL
Kolo Touré||CIV|ARS MCI LIV CEL|
Wilfried Zaha||CIV/ENG|MUN CRY GAL OL|
Sébastien Haller||CIV|SGE WHU AJA BVB|
Gervinho||CIV|LIL ARS ROM PAR F*|
Salomon Kalou||CIV|FEY CHE LIL HER|CL
Emmanuel Eboué||CIV|ARS GAL|
Wilfried Bony||CIV|SWA MCI STK|
Franck Kessié||CIV|ATA MIL BAR|
Samuel Eto'o||CMR|RMA MLL BAR INT CHE EVE SAM|CL
Bryan Mbeumo||CMR|BRE MUN|
André Onana||CMR|AJA INT MUN|
Rigobert Song||CMR|MET LIV WHU KOE LEN GAL|
Alex Song|Alexandre Song|CMR|ARS CHA BAR WHU|
Geremi||CMR|RMA MID CHE NEW|CL
Joël Matip||CMR|S04 LIV|CL
Eric Maxim Choupo-Moting||CMR|HSV MAI S04 STK PSG BAY|
George Weah||LBR|ASM PSG MIL CHE MCI OM|BDO
Jay-Jay Okocha|Augustine Okocha|NGA|SGE FEN PSG BOL|
Nwankwo Kanu||NGA|AJA INT ARS WBA PMH|CL
Victor Osimhen||NGA|WOB LIL NAP GAL|
Mikel John Obi|John Obi Mikel,Jon Obi Mikel|NGA|CHE|CL
Alex Iwobi||NGA|ARS EVE FUL|
Ademola Lookman||NGA|EVE RBL FUL LEI ATA|
Obafemi Martins||NGA|INT NEW WOB BIR LVT|
Victor Moses||NGA|WIG CHE LIV STK WHU FEN INT|
Kelechi Iheanacho||NGA|MCI LEI SEV CEL|
Finidi George||NGA|AJA BET MLL IPS|CL
Asisat Oshoala||NGA|LIV ARS BAR|CL
Michael Essien||GHA|OL CHE RMA MIL F*|CL
Thomas Partey||GHA|ATM ARS VIL|
Mohammed Kudus||GHA|AJA WHU TOT|
Abedi Pele|Abedi Ayew|GHA|OM LIL OL TOR|CL
Tony Yeboah|Anthony Yeboah|GHA|SGE LEE HSV|
Iñaki Williams||GHA|ATH|
Sulley Muntari||GHA|UDI PMH INT SUN MIL|CL
Kevin-Prince Boateng||GHA|HER TOT BVB PMH MIL S04 SGE SAS BAR FIO|
Asamoah Gyan||GHA|UDI REN SUN|
Kwadwo Asamoah||GHA|UDI JUV INT CAG|
André Ayew||GHA|OM SWA WHU NFO|
Riyad Mahrez||ALG|LEI MCI|CL
Islam Slimani||ALG|SPO LEI NEW FEN ASM OL|
Pierre-Emerick Aubameyang||GAB|LIL ASM STE BVB ARS BAR CHE OM|
Achraf Hakimi||MAR|RMA BVB INT PSG|CL
Hakim Ziyech||MAR|AJA CHE GAL|CL
Brahim Díaz||MAR|MCI RMA MIL|CL
Medhi Benatia||MAR|UDI ROM BAY JUV|
Noussair Mazraoui||MAR|AJA BAY MUN|
Emmanuel Adebayor||TOG|MET ASM ARS MCI RMA TOT CRY|
Naby Keïta||GUI|RBL LIV WER|CL
Serhou Guirassy||GUI|LIL KOE REN VFB BVB|
Benni McCarthy||RSA|AJA CLT FCP BLA WHU|CL
Steven Pienaar||RSA|AJA BVB EVE TOT SUN|
Seydou Keita||MLI|OM LEN SEV BAR VAL ROM|CL
Frédéric Kanouté||MLI|OL WHU TOT SEV|
Son Heung-min|Son,Sonny,Heung-min Son|KOR|HSV B04 TOT|
Park Ji-sung|Park,Ji-sung Park|KOR|PSV MUN QPR|CL
Kim Min-jae|Min-jae Kim|KOR|NAP BAY|
Hwang Hee-chan|Hee-chan Hwang|KOR|RBL WOL|
Lee Kang-in|Kang-in Lee|KOR|VAL MLL PSG|CL
Hidetoshi Nakata||JPN|ROM PAR BGN FIO BOL I*|
Shinji Kagawa||JPN|BVB MUN|
Keisuke Honda||JPN|MIL|
Kaoru Mitoma||JPN|BHA|
Takefusa Kubo|Take Kubo|JPN|MLL VIL GET RSO|
Wataru Endo||JPN|VFB LIV|
Takumi Minamino||JPN|LIV SOU ASM|
Shunsuke Nakamura||JPN|CEL ESP I*|
Takehiro Tomiyasu||JPN|BGN ARS|
Daichi Kamada||JPN|SGE LAZ CRY|
Yuto Nagatomo||JPN|INT GAL OM I*|
Saki Kumagai||JPN|OL BAY ROM|WC CL
Yui Hasegawa||JPN|MIL WHU MCI|
Homare Sawa||JPN||WC
Mehdi Taremi||IRN|FCP INT|
Keylor Navas||CRC|LVT RMA PSG NFO|CL
Dwight Yorke||TRI|AVL MUN BLA BIR SUN|CL
Leon Bailey||JAM|B04 AVL ROM|
Khadija Shaw|Bunny Shaw|JAM|BOR MCI|
`;

  // ---------- text matching ----------
  const SPECIAL = { ø: 'o', đ: 'd', ł: 'l', ß: 'ss', æ: 'ae', ı: 'i', ð: 'd', þ: 'th', œ: 'oe' };
  // Lower case, no accents, no punctuation: "N'Golo Kanté" -> "ngolo kante".
  const norm = (s) => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[øđłßæıðþœ]/g, (c) => SPECIAL[c]).replace(/['’`.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

  // True when a and b differ by at most one inserted, deleted or changed letter.
  function within1(a, b) {
    if (a === b) return true;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0;
    while (i < la && i < lb && a[i] === b[i]) i += 1;
    if (la === lb) return a.slice(i + 1) === b.slice(i + 1);
    return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }

  const PLAYERS = RAW.trim().split('\n').map((line, index) => {
    const [rawName, aliases, nat, clubs, tags] = line.split('|');
    const star = rawName[0] === '*';
    const name = star ? rawName.slice(1) : rawName;
    const codes = clubs ? clubs.split(' ') : [];
    const leagues = new Set();
    const clubSet = new Set();
    codes.forEach((c) => {
      if (c[1] === '*') { leagues.add(c[0]); return; }
      if (!CLUBS[c]) throw new Error('Unknown club ' + c + ' for ' + name);
      clubSet.add(c);
      leagues.add(CLUBS[c][1]);
    });
    return {
      index, name, star, key: norm(name), nats: nat.split('/'), clubs: clubSet, leagues,
      tags: new Set(tags ? tags.split(' ') : []), aliases: aliases ? aliases.split(',') : [],
    };
  });

  // ---------- Transfermarkt extras (footy3-tm.js) ----------
  // Facts for the list above (position, foot, peak value, top fee, birth year, height) and a few
  // thousand more players from 2012 on. Those extra players carry only the clubs they are recorded
  // as appearing for, so the game never treats their record as complete (see `verdict`).
  const TM = typeof FOOTY3_TM !== 'undefined' ? FOOTY3_TM
    : (typeof require === 'function' ? (() => { try { return require('./footy3-tm.js'); } catch (e) { return null; } })() : null);
  const setFacts = (p, f) => { p.tm = true; p.pos = f[0]; p.foot = f[1]; p.peak = +f[2] || 0; p.fee = +f[3] || 0; p.born = +f[4] || 0; p.height = +f[5] || 0; };
  if (TM) {
    const byName = new Map(PLAYERS.map((p) => [p.name, p]));
    TM.A.split('\n').forEach((line) => {
      const f = line.split('|');
      const p = byName.get(f[0]);
      if (!p) return;
      setFacts(p, f.slice(1, 7));
      (f[7] || '').split(' ').forEach((c) => { if (CLUBS[c]) p.clubs.add(c); });
    });
    const have = new Set(PLAYERS.map((p) => p.key));
    TM.N.split('\n').forEach((line) => {
      const f = line.split('|');
      const key = norm(f[0]);
      if (!key || have.has(key)) return;
      have.add(key);
      const clubSet = new Set();
      const leagues = new Set();
      (f[2] || '').split(' ').forEach((c) => {
        if (c[1] === '*') leagues.add(c[0]);
        else if (CLUBS[c]) clubSet.add(c);
      });
      const p = { index: PLAYERS.length, name: f[0], star: false, ext: true, key, nats: f[1] && NATIONS[f[1]] ? [f[1]] : [], clubs: clubSet, leagues, tags: new Set(), aliases: [] };
      setFacts(p, f.slice(3, 9));
      PLAYERS.push(p);
    });
  }

  // Strong names (full name, listed nicknames) beat weak ones (surname and other trailing parts).
  const strong = new Map();
  const weak = new Map();
  const put = (map, key, p) => {
    if (!key) return;
    if (!map.has(key)) map.set(key, new Set());
    map.get(key).add(p);
  };
  PLAYERS.forEach((p) => {
    put(strong, p.key, p);
    p.aliases.forEach((a) => put(strong, norm(a), p));
    const t = p.key.split(' ');
    for (let i = 1; i < t.length; i += 1) put(weak, t.slice(i).join(' '), p);
    if (t.length > 2) put(weak, t[0] + ' ' + t[t.length - 1], p);
  });
  const ALL_KEYS = [...new Set([...strong.keys(), ...weak.keys()])];

  // Who does this text mean? { one: player } | { many: [players] } | {} when nobody in the dataset.
  function resolve(text) {
    const k = norm(text);
    if (!k) return {};
    for (const map of [strong, weak]) {
      const hit = map.get(k);
      if (hit) return narrow([...hit]);
    }
    if (k.length < 6) return {};
    // One slip of the finger is forgiven on longer names.
    const near = new Set();
    for (const key of ALL_KEYS) {
      if (key.length < 5 || !within1(k, key)) continue;
      (strong.get(key) || []).forEach((p) => near.add(p));
      (weak.get(key) || []).forEach((p) => near.add(p));
    }
    return near.size ? narrow([...near]) : {};
  }
  // Several players share the typed name: a household name wins, then the hand-written list,
  // and only then the long tail, so "Messi" never becomes ambiguous.
  function narrow(list) {
    if (list.length === 1) return { one: list[0] };
    const rank = (p) => (p.ext ? 2 : p.star ? 0 : 1);
    const best = Math.min(...list.map(rank));
    const top = list.filter((p) => rank(p) === best);
    return top.length === 1 && best < 2 ? { one: top[0] } : { many: top };
  }

  // Type-ahead: up to 6 names from the whole dataset in plain alphabetical order, so the list
  // never hints at who fits the square.
  const BY_NAME = PLAYERS.slice().sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  function suggest(text, max = 6) {
    const k = norm(text);
    if (k.length < 2) return [];
    const out = [];
    for (const p of BY_NAME) {
      const hit = p.key.startsWith(k) || (' ' + p.key).includes(' ' + k) || p.aliases.some((a) => norm(a).startsWith(k));
      if (hit) { out.push(p.name); if (out.length >= max) break; }
    }
    return out;
  }

  // ---------- headers ----------
  const LEAGUES = {
    E: ['English top flight', 'Premier League / First Division / WSL', '#3d195b', "played in England's top division", 'ENG'],
    S: ['La Liga', "Spain's top flight", '#b3541e', "played in Spain's top division (La Liga)", 'ESP'],
    I: ['Serie A', "Italy's top flight", '#0a5c8f', "played in Italy's top division (Serie A)", 'ITA'],
    G: ['Bundesliga', "Germany's top flight", '#a1121a', "played in Germany's top division (Bundesliga)", 'GER'],
    F: ['Ligue 1', "France's top flight", '#44546a', "played in France's top division (Ligue 1)", 'FRA'],
  };
  const TAGS = {
    WC: ['World Cup winner', 'as a player', '#9a7b0a', 'won the World Cup as a player', 1],
    CL: ['Champions League winner', 'or European Cup', '#1b2a6b', 'won the Champions League/European Cup', 1],
    EU: ['Euros winner', 'European Championship', '#0e5a8a', 'won the European Championship (Euros)', 1],
    BDO: ["Ballon d'Or winner", '', '#7a5c00', "won the Ballon d'Or", 2],
  };

  // Facts from Transfermarkt: code -> [label, small print, colour, condition, pool, family, test].
  // A test answers true / false, or null when the fact isn't recorded for that player.
  const ATTRS = {
    G: ['Goalkeeper', 'position', '#475569', 'is a goalkeeper', 2, 'pos', (p) => (p.pos ? p.pos === 'G' : null)],
    D: ['Defender', 'position', '#475569', 'is a defender', 2, 'pos', (p) => (p.pos ? p.pos === 'D' : null)],
    M: ['Midfielder', 'position', '#475569', 'is a midfielder', 2, 'pos', (p) => (p.pos ? p.pos === 'M' : null)],
    A: ['Forward', 'position', '#475569', 'is a forward (attacker)', 2, 'pos', (p) => (p.pos ? p.pos === 'A' : null)],
    V50: ['Valued €50m+', 'peak market value', '#0f766e', 'had a peak Transfermarkt market value of €50 million or more', 2, 'val', (p) => (p.peak ? p.peak >= 50 : null)],
    V100: ['Valued €100m+', 'peak market value', '#0f766e', 'had a peak Transfermarkt market value of €100 million or more', 3, 'val', (p) => (p.peak ? p.peak >= 100 : null)],
    F40: ['€40m+ transfer', 'biggest fee paid', '#9d174d', 'was once transferred for a fee of €40 million or more', 3, 'fee', (p) => (p.fee ? p.fee >= 40 : null)],
    B80: ['Born in the 1980s', '', '#6d28d9', 'was born in the 1980s', 3, 'born', (p) => (p.born ? p.born >= 1980 && p.born <= 1989 : null)],
    B90: ['Born in the 1990s', '', '#6d28d9', 'was born in the 1990s', 2, 'born', (p) => (p.born ? p.born >= 1990 && p.born <= 1999 : null)],
    B00: ['Born in 2000 or later', '', '#6d28d9', 'was born in 2000 or later', 3, 'born', (p) => (p.born ? p.born >= 2000 : null)],
    LF: ['Left-footed', '', '#b45309', 'is left-footed', 3, 'foot', (p) => (p.foot ? p.foot === 'L' : null)],
    TALL: ['190 cm or taller', 'height', '#1d4ed8', 'is 190 cm or taller', 3, 'height', (p) => (p.height ? p.height >= 190 : null)],
    SHORT: ['170 cm or shorter', 'height', '#1d4ed8', 'is 170 cm or shorter', 3, 'height', (p) => (p.height ? p.height <= 170 : null)],
  };
  const PLAIN = '#3a4658';   // tile colour for the smaller clubs and nations

  // Pools: 1 = everyone knows it, 2 = fans know it, 3 = deep cuts (Very hard and Impossible only).
  const HEADERS = [];
  Object.keys(CLUBS).forEach((code) => {
    const [name, league, color, pool, full] = CLUBS[code];
    HEADERS.push({ id: 'c:' + code, type: 'club', code, league, label: name, sub: '', color: color || PLAIN, pool: pool || 3, weight: pool === 1 ? 3 : pool === 2 ? 1 : 0.4, cond: 'played for ' + (full || name) });
  });
  NATION_HEADERS.forEach(([code, color, pool]) => {
    HEADERS.push({ id: 'n:' + code, type: 'nat', code, label: NATIONS[code], sub: 'national team', color, pool, weight: pool === 1 ? 2.2 : 0.8, cond: 'played for the ' + NATIONS[code] + ' national team' });
  });
  Object.keys(NATIONS).forEach((code) => {
    if (NATION_HEADERS.some((n) => n[0] === code)) return;
    HEADERS.push({ id: 'n:' + code, type: 'nat', code, label: NATIONS[code], sub: 'national team', color: PLAIN, pool: 3, weight: 0.3, cond: 'played for the ' + NATIONS[code] + ' national team' });
  });
  if (TM) Object.keys(ATTRS).forEach((code) => {
    const [label, sub, color, cond, pool, family, test] = ATTRS[code];
    HEADERS.push({ id: 'a:' + code, type: 'attr', code, family, test, label, sub, color, pool, weight: 1.3, cond });
  });
  Object.keys(LEAGUES).forEach((code) => {
    const [label, sub, color, cond, home] = LEAGUES[code];
    HEADERS.push({ id: 'l:' + code, type: 'league', code, home, label, sub, color, pool: code === 'G' || code === 'F' ? 2 : 1, weight: 1, cond });
  });
  Object.keys(TAGS).forEach((code) => {
    const [label, sub, color, cond, pool] = TAGS[code];
    HEADERS.push({ id: 't:' + code, type: 'tag', code, label, sub, color, pool, weight: 1.6, cond });
  });

  function fits(p, h) {
    if (h.type === 'club') return p.clubs.has(h.code);
    if (h.type === 'nat') return p.nats.includes(h.code);
    if (h.type === 'league') return p.leagues.has(h.code);
    if (h.type === 'attr') return h.test(p) === true;
    return p.tags.has(h.code);
  }
  // Can a "no" from `fits` be trusted? Not for the extra players (their records are partial) and
  // not for a fact that simply isn't recorded.
  function sure(p, h) {
    if (h.type === 'attr') return h.test(p) !== null;
    return !p.ext;
  }

  const answerCache = new Map();
  // Every dataset player who fits both headers.
  function answers(a, b) {
    const key = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
    if (!answerCache.has(key)) answerCache.set(key, PLAYERS.filter((p) => fits(p, a) && fits(p, b)));
    return answerCache.get(key);
  }

  // Pairs that make a pointless square: a club with its own league, a nation with its home league.
  function trivial(a, b) {
    for (const [x, y] of [[a, b], [b, a]]) {
      if (x.type === 'league' && y.type === 'club' && y.league === x.code) return true;
      if (x.type === 'league' && y.type === 'nat' && x.home === y.code) return true;
    }
    if (a.type === 'attr' && b.type === 'attr') return a.family === b.family || (a.family === 'val' && b.family === 'fee') || (a.family === 'fee' && b.family === 'val');
    return a.type === 'nat' && b.type === 'nat';
  }

  // Difficulty: which header pools are in play, how many dataset answers every square must have,
  // how much each pool is favoured, how many of the six headers must come from pool 2+ (`fans`)
  // or pool 3 (`deep`), and how the computer plays (chance it draws a blank, whether it plays perfectly).
  const LEVELS = {
    // Computer: `perfect` plays the squares by full look-ahead; `steal` names the player who also
    // answers the squares you need most; `deny` takes the squares you'd find easiest first.
    easy:       { pools: [1], min: 8, lean: { 1: 1 }, blank: 0.45 },
    normal:     { pools: [1], min: 5, lean: { 1: 1 }, blank: 0.18 },
    hard:       { pools: [1, 2], min: 2, lean: { 1: 1, 2: 1 }, blank: 0.05, perfect: true, steal: true },
    vhard:      { pools: [1, 2, 3], min: 2, lean: { 1: 0.35, 2: 1, 3: 1 }, fans: 4, deep: 1, blank: 0, perfect: true, steal: true, deny: true },
    impossible: { pools: [2, 3], min: 1, lean: { 2: 0.7, 3: 1.4 }, deep: 3, blank: 0, perfect: true, steal: true, deny: true },
  };
  LEVELS.fan = LEVELS.normal;       // the names these two levels had before the slider
  LEVELS.expert = LEVELS.hard;
  const levelOf = (level) => LEVELS[level] || LEVELS.normal;
  const MIN_ANSWERS = {};
  const BLANK = {};
  Object.keys(LEVELS).forEach((k) => { MIN_ANSWERS[k] = LEVELS[k].min; BLANK[k] = LEVELS[k].blank; });
  const pairOk = (a, b, min) => a !== b && !trivial(a, b) && answers(a, b).length >= min;

  function weighted(list, rnd, lean) {
    const w = (h) => h.weight * ((lean && lean[h.pool]) || 1);
    let total = 0;
    list.forEach((h) => { total += w(h); });
    let r = rnd() * total;
    for (const h of list) { r -= w(h); if (r <= 0) return h; }
    return list[list.length - 1];
  }

  function gridOk(grid, level) {
    const min = levelOf(level).min;
    const all = grid.rows.concat(grid.cols);
    if (new Set(all).size !== 6) return false;
    return grid.rows.every((r) => grid.cols.every((c) => pairOk(r, c, min)));
  }

  // Random headers, retried until every one of the nine squares has enough dataset answers.
  function makeGrid(level, rnd = Math.random) {
    const L = levelOf(level);
    const pool = HEADERS.filter((h) => L.pools.includes(h.pool));
    for (let attempt = 0; attempt < 6000; attempt += 1) {
      const rows = [];
      while (rows.length < 3) {
        const h = weighted(pool, rnd, L.lean);
        if (!rows.includes(h)) rows.push(h);
      }
      const able = pool.filter((h) => rows.every((r) => pairOk(r, h, L.min)));
      if (able.length < 3) continue;
      const cols = [];
      for (let guard = 0; cols.length < 3 && guard < 60; guard += 1) {
        const h = weighted(able, rnd, L.lean);
        if (!cols.includes(h)) cols.push(h);
      }
      if (cols.length < 3) continue;
      const all = rows.concat(cols);
      const count = (type) => all.filter((h) => h.type === type).length;
      // Keep it a football-club grid at heart: at least two clubs, and honours, leagues and facts in moderation.
      if (count('club') < 2 || count('league') > 1 || count('tag') > 2 || count('attr') > 2 || count('tag') + count('league') + count('attr') > 3) continue;
      if (L.fans && all.filter((h) => h.pool >= 2).length < L.fans) continue;
      if (L.deep && all.filter((h) => h.pool === 3).length < L.deep) continue;
      const grid = rnd() < 0.5 ? { rows, cols } : { rows: cols, cols: rows };
      if (gridOk(grid, level)) return grid;
    }
    const h = (id) => HEADERS.find((x) => x.id === id);
    return { rows: [h('c:RMA'), h('c:BAR'), h('c:CHE')], cols: [h('n:BRA'), h('n:FRA'), h('n:ESP')] };
  }

  // ---------- rules ----------
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const cellHeaders = (grid, cell) => [grid.rows[Math.floor(cell / 3)], grid.cols[cell % 3]];
  const cellAnswers = (grid, cell) => answers(...cellHeaders(grid, cell));

  function newState(grid) {
    return { grid, owner: Array(9).fill(null), names: Array(9).fill(''), turn: 0, used: new Set(), passes: 0, over: null };
  }
  const counts = (s) => [0, 1].map((i) => s.owner.filter((o) => o === i).length);

  function settle(s) {
    for (const line of LINES) {
      const o = s.owner[line[0]];
      if (o != null && line.every((c) => s.owner[c] === o)) { s.over = { winner: o, line, how: 'line' }; return; }
    }
    const full = s.owner.every((o) => o != null);
    if (full || s.passes >= 4) {
      const [a, b] = counts(s);
      s.over = { winner: a === b ? null : a > b ? 0 : 1, line: null, how: full ? 'full' : 'passes' };
    }
  }
  const next = (s) => { if (!s.over) s.turn = 1 - s.turn; };

  // The player to move takes a square with a footballer (usedKey makes the name unusable again).
  function claim(s, cell, usedKey, name) {
    if (s.over || s.owner[cell] != null || s.used.has(usedKey)) return false;
    s.owner[cell] = s.turn;
    s.names[cell] = name;
    s.used.add(usedKey);
    s.passes = 0;
    settle(s);
    next(s);
    return true;
  }
  // A wrong answer: the square stays open and the turn passes.
  function miss(s) { if (s.over) return; s.passes = 0; next(s); }
  // A pass or a timeout. Four in a row (each player twice) ends the game on squares held.
  function pass(s) { if (s.over) return; s.passes += 1; settle(s); next(s); }

  const playerKey = (p) => 'p' + p.index;
  const judgedKey = (name) => 'j' + norm(name);

  // Local verdict on a typed answer for a square.
  // ok | used | wrong (known player, doesn't fit) | ambiguous | unknown (not in the dataset)
  // | unsure (doesn't fit as far as we know, but our record of the player or the fact is partial)
  function check(s, cell, text) {
    const r = resolve(text);
    if (r.many) return { kind: 'ambiguous', players: r.many };
    if (!r.one) return { kind: 'unknown' };
    const p = r.one;
    if (s.used.has(playerKey(p))) return { kind: 'used', player: p };
    const [a, b] = cellHeaders(s.grid, cell);
    const off = [a, b].filter((h) => !fits(p, h));
    if (!off.length) return { kind: 'ok', player: p };
    return { kind: off.every((h) => sure(p, h)) ? 'wrong' : 'unsure', player: p };
  }

  const question = (grid, cell) => {
    const [a, b] = cellHeaders(grid, cell);
    return 'Name a footballer who ' + a.cond + ' and ' + b.cond;
  };

  // ---------- computer ----------
  const openAnswers = (s, cell) => cellAnswers(s.grid, cell).filter((p) => !s.used.has(playerKey(p)));

  function cpuCell(s, level, rnd = Math.random) {
    const free = [];
    for (let c = 0; c < 9; c += 1) if (s.owner[c] == null && openAnswers(s, c).length) free.push(c);
    if (!free.length) return -1;
    const any = () => free[Math.floor(rnd() * free.length)];
    if (level === 'easy' && rnd() < 0.55) return any();
    if (levelOf(level).perfect) return perfectCell(s, free, rnd, levelOf(level).deny);
    const finish = (who) => {
      for (const line of LINES) {
        const mine = line.filter((c) => s.owner[c] === who).length;
        const gap = line.find((c) => s.owner[c] == null);
        if (mine === 2 && gap != null && free.includes(gap)) return gap;
      }
      return -1;
    };
    const win = finish(s.turn);
    if (win >= 0) return win;
    const block = finish(1 - s.turn);
    if (block >= 0) return block;
    if (free.includes(4)) return 4;
    const corners = [0, 2, 6, 8].filter((c) => free.includes(c));
    if (corners.length) return corners[Math.floor(rnd() * corners.length)];
    return any();
  }

  // How easily a person finds an answer for a square: household names count most.
  const ease = (s, cell) => openAnswers(s, cell).reduce((n, p) => n + (p.star ? 1 : 0.15), 0);

  // Best square by full look-ahead (plain noughts and crosses, then squares held if the grid fills).
  // Squares nobody can answer any more are dead: neither side can ever take them.
  // With `deny`, ties go to the square the opponent would find easiest, leaving them the hard ones.
  function perfectCell(s, free, rnd, deny) {
    const me = s.turn;
    const DEAD = -1;
    const board = s.owner.map((o, c) => (o != null ? o : openAnswers(s, c).length ? null : DEAD));
    const lineWin = () => {
      for (const l of LINES) if (board[l[0]] != null && board[l[0]] !== DEAD && board[l[0]] === board[l[1]] && board[l[1]] === board[l[2]]) return board[l[0]];
      return null;
    };
    // Value of the position for `who`, who is about to move.
    const value = (who, depth) => {
      const w = lineWin();
      if (w != null) return (w === who ? 1 : -1) * (20 - depth);
      const empty = [];
      for (let c = 0; c < 9; c += 1) if (board[c] == null) empty.push(c);
      if (!empty.length) {
        const mine = board.filter((o) => o === who).length;
        return Math.sign(mine - board.filter((o) => o === 1 - who).length);
      }
      let best = -Infinity;
      for (const c of empty) {
        board[c] = who;
        best = Math.max(best, -value(1 - who, depth + 1));
        board[c] = null;
        if (best >= 19 - depth) break;
      }
      return best;
    };
    let top = -Infinity, picks = [];
    for (const c of free) {
      board[c] = me;
      const v = -value(1 - me, 1);
      board[c] = null;
      if (v > top) { top = v; picks = [c]; } else if (v === top) picks.push(c);
    }
    if (deny && picks.length > 1) {
      const most = Math.max(...picks.map((c) => ease(s, c)));
      picks = picks.filter((c) => ease(s, c) >= most - 0.5);
    }
    return picks[Math.floor(rnd() * picks.length)];
  }

  // How much naming player p (and so using them up) hurts the opponent: every other open square p
  // also answers loses an answer, which matters more the fewer it has and the more the opponent
  // needs it. Killing the last answer to one of our own winning squares is avoided.
  function stealValue(s, p, cell) {
    const me = s.turn, them = 1 - me;
    let v = 0;
    for (let c = 0; c < 9; c += 1) {
      if (c === cell || s.owner[c] != null) continue;
      const [a, b] = cellHeaders(s.grid, c);
      if (!fits(p, a) || !fits(p, b)) continue;
      const n = openAnswers(s, c).length;
      let theirs = 0, ours = 0;
      for (const l of LINES) {
        if (!l.includes(c)) continue;
        const owners = l.map((x) => (x === cell ? me : s.owner[x]));
        if (!owners.includes(me)) theirs = Math.max(theirs, owners.filter((o) => o === them).length);
        if (!owners.includes(them)) ours = Math.max(ours, owners.filter((o) => o === me).length);
      }
      v += (1 + 2 * theirs) / n;
      if (n === 1 && ours >= 1) v -= 3 * ours;   // that was our only way into a line of our own
    }
    return v;
  }

  // Picks a fitting player, leaning away from the household names a human would think of first.
  function cpuAnswer(s, cell, rnd = Math.random, level) {
    const list = openAnswers(s, cell);
    if (!list.length) return null;
    if (level && levelOf(level).steal) {
      let best = -Infinity, picks = [];
      for (const p of list) {
        const v = stealValue(s, p, cell) + (p.star ? 0 : 0.05);   // an obscure name breaks ties
        if (v > best + 1e-9) { best = v; picks = [p]; } else if (Math.abs(v - best) <= 1e-9) picks.push(p);
      }
      if (best > 0.05 + 1e-9) return picks[Math.floor(rnd() * picks.length)];
    }
    const w = list.map((p) => (p.star ? 1 : 5));
    let r = rnd() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i += 1) { r -= w[i]; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }

  // A few answers to show after the game: best-known first.
  function reveal(grid, cell, max = 8) {
    const list = cellAnswers(grid, cell).slice().sort((a, b) => (b.star - a.star) || (b.tags.size - a.tags.size) || a.key.localeCompare(b.key));
    return { names: list.slice(0, max).map((p) => p.name), total: list.length };
  }

  const Logic = {
    PLAYERS, HEADERS, CLUBS, NATIONS, LINES, LEVELS, MIN_ANSWERS, BLANK, sure, perfectCell, norm, within1, resolve, suggest, fits, answers, trivial, gridOk, makeGrid,
    newState, counts, claim, miss, pass, check, question, cellHeaders, cellAnswers, openAnswers, cpuCell, cpuAnswer, stealValue, reveal, playerKey, judgedKey,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
  if (typeof window === 'undefined' || !window.Duo) return;

  // ---------- page ----------
  const AI_URL = String(window.BYWAY_AI_URL || '').replace(/\/+$/, '');

  // Dark tiles get white text, light ones dark text.
  function ink(hex) {
    const h = hex.length === 4 ? hex.replace(/#(.)(.)(.)/, '#$1$1$2$2$3$3') : hex;
    const n = parseInt(h.slice(1), 16);
    const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return lum > 0.62 ? '#18202b' : '#fff';
  }

  window.Duo.init({
    id: 'footy3',
    title: 'Football Tic-Tac-Toe',
    firstMove: true,
    accent: '#1f8a4c',
    accentDark: '#3ccf7c',
    players: ['Player X', 'Player O'],
    options: [
      { id: 'diff', label: 'Difficulty', type: 'range', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['vhard', 'Very hard'], ['impossible', 'Impossible']] },
      { id: 'timer', label: 'Timer', value: '30', choices: [['off', 'Off'], ['30', '30s'], ['60', '60s']] },
    ],
    help: '<p>Every square needs a footballer who matches <b>both</b> its row and its column, for example someone who played for that club <i>and</i> that national team.</p>' +
      '<ul><li>On your turn pick an empty square, type a name and press <kbd>Enter</kbd>. Right: the square is yours. Wrong: it stays open and the turn passes.</li>' +
      '<li>Each footballer can be used only once per game. Surnames work when only one well-known player has them, and small typos are forgiven.</li>' +
      '<li>Three in a row wins. If the grid fills up, most squares wins. Running out of time or pressing <b>Pass</b> hands over the turn; four passes in a row end the game on squares held.</li>' +
      '<li>Clubs count for senior appearances (men’s or women’s team). Honours count as a player, and the women’s World Cup, Euros, Champions League and Ballon d’Or count too.</li>' +
      '<li>The <b>Difficulty</b> slider sets both the grid and the computer. Easy and Normal use the biggest clubs and nations. Hard adds smaller clubs, honours and facts such as position or peak market value. Very hard and Impossible bring in deep cuts (minor clubs and nations, transfer fees, height, birth decade), switch off name suggestions, and the computer stops making mistakes.</li>' +
      '<li>Positions, market values, fees, heights and many of the players come from the open Transfermarkt dataset, which covers players active from 2012 on.</li>' +
      '<li>Names outside the built-in list, and answers the list can’t settle, are checked online when the checker can be reached.</li>' +
      '<li>After the game, tap any square to see some answers.</li></ul>',
    start(ctx) {
      const el = ctx.el;
      const diff = LEVELS[ctx.opt.diff] ? ctx.opt.diff : 'normal';
      const noHints = diff === 'vhard' || diff === 'impossible';
      const s = newState(makeGrid(diff));
      s.turn = ctx.first; // marks stay with their seats (you are X); only who opens changes
      const limit = ctx.opt.timer === 'off' ? 0 : Number(ctx.opt.timer);
      const marks = ['X', 'O'];
      let sel = null;        // square the player has picked
      let busy = true;       // input is locked (computer's turn, checking, between turns)
      let left = 0;          // ms left on the turn clock
      let ticking = false;
      let lastTick = 0;

      // ----- board -----
      const board = el('div', 'footy3-grid');
      const clock = el('div', 'footy3-clock');
      board.append(clock);
      const tile = (h, cls) => {
        const t = el('div', 'footy3-head ' + cls);
        t.style.background = h.color;
        t.style.color = ink(h.color);
        if (h.label.length > 10 && !h.label.includes(' ')) t.classList.add(h.label.length > 12 ? 'footy3-xlong' : 'footy3-long');
        t.append(el('b', '', h.label));
        if (h.sub) t.append(el('small', '', h.sub));
        return t;
      };
      s.grid.cols.forEach((h) => board.append(tile(h, 'footy3-col')));
      const cells = [];
      s.grid.rows.forEach((h, r) => {
        board.append(tile(h, 'footy3-row'));
        for (let c = 0; c < 3; c += 1) {
          const cell = r * 3 + c;
          const b = el('button', 'footy3-cell');
          b.type = 'button';
          b.append(el('span', 'footy3-mark'), el('span', 'footy3-name'));
          b.addEventListener('click', () => tapCell(cell));
          cells.push(b);
          board.append(b);
        }
      });

      // ----- answer panel -----
      const panel = el('div', 'footy3-panel');
      const prompt = el('p', 'footy3-prompt');
      const form = el('form', 'footy3-form');
      const input = el('input', 'footy3-input');
      input.type = 'text';
      input.placeholder = 'Type a footballer';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.setAttribute('autocapitalize', 'words');
      input.setAttribute('autocorrect', 'off');
      input.setAttribute('aria-label', 'Footballer');
      input.maxLength = 50;
      const go = el('button', 'primary', 'Answer');
      go.type = 'submit';
      const passBtn = el('button', 'ghost', 'Pass');
      passBtn.type = 'button';
      form.append(input, go, passBtn);
      const hints = el('div', 'footy3-hints');
      const note = el('p', 'footy3-note');
      note.setAttribute('aria-live', 'polite');
      panel.append(prompt, form, hints, note);
      ctx.stage.append(board, panel);

      const cellLabel = (cell) => {
        const [a, b] = cellHeaders(s.grid, cell);
        return a.label + ' × ' + b.label;
      };
      const say = (text, tone) => { note.textContent = text || ''; note.dataset.tone = tone || ''; };

      function paint() {
        cells.forEach((b, i) => {
          const o = s.owner[i];
          b.dataset.owner = o == null ? '' : String(o);
          b.classList.toggle('footy3-sel', sel === i);
          b.classList.toggle('footy3-win', !!(s.over && s.over.line && s.over.line.includes(i)));
          b.children[0].textContent = o == null ? '' : marks[o];
          b.children[1].textContent = s.names[i];
          b.setAttribute('aria-label', cellLabel(i) + (o == null ? ', empty' : ', ' + ctx.names[o] + ': ' + s.names[i]));
        });
        const c = counts(s);
        ctx.setScore(0, c[0]);
        ctx.setScore(1, c[1]);
        board.dataset.turn = s.over ? '' : String(s.turn);
        const mine = !busy && !s.over;
        input.disabled = !mine || sel == null;
        go.disabled = !mine || sel == null;
        passBtn.disabled = !mine;
        prompt.textContent = s.over ? 'Tap a square to see some answers.' : sel == null ? 'Pick an empty square.' : cellLabel(sel);
      }

      function showClock() {
        if (!limit || s.over) { clock.textContent = ''; return; }
        const secs = Math.max(0, Math.ceil(left / 1000));
        clock.textContent = ticking || left > 0 ? String(secs) : '';
        clock.classList.toggle('footy3-low', secs <= 5);
      }
      ctx.onFrame((dt, now) => {
        if (!ticking) return;
        left -= now - lastTick;
        lastTick = now;
        if (left <= 0) { left = 0; ticking = false; showClock(); timeUp(); return; }
        showClock();
      });
      const startClock = () => { if (!limit) return; left = limit * 1000; ticking = true; lastTick = performance.now(); showClock(); };
      const pauseClock = () => { ticking = false; };
      const resumeClock = () => { if (limit && left > 0) { ticking = true; lastTick = performance.now(); } };

      function clearHints() { hints.textContent = ''; }
      function showHints() {
        clearHints();
        if (busy || sel == null || noHints) return;
        suggest(input.value).forEach((name) => {
          const b = el('button', 'footy3-hint', name);
          b.type = 'button';
          b.addEventListener('click', () => { input.value = name; clearHints(); input.focus(); });
          hints.append(b);
        });
      }

      // ----- turn flow -----
      function turnStart() {
        sel = null;
        input.value = '';
        clearHints();
        if (s.over) return finish();
        ctx.setTurn(s.turn);
        if (ctx.isCpu(s.turn)) {
          busy = true;
          left = 0;
          showClock();
          paint();
          ctx.setStatus('Computer is thinking…');
          ctx.after(900, cpuPick);
          return;
        }
        busy = false;
        paint();
        ctx.setStatus(ctx.cpu ? 'Your turn: pick a square and name a player.' : ctx.names[s.turn] + ' (' + marks[s.turn] + '): pick a square and name a player.');
        startClock();
      }

      // Lock everything, show what happened, then hand over.
      function turnEnd(text, tone, delay) {
        busy = true;
        pauseClock();
        left = 0;
        showClock();
        sel = null;
        clearHints();
        say(text, tone);
        paint();
        ctx.after(delay || 1100, turnStart);
      }

      function tapCell(cell) {
        if (s.over) { showAnswers(cell); return; }
        if (busy || s.owner[cell] != null) return;
        sel = cell;
        say('');
        paint();
        showHints();
        input.focus({ preventScroll: true });
      }

      function take(cell, key, name, who) {
        const label = cellLabel(cell);
        claim(s, cell, key, name);
        turnEnd(who + ' took ' + label + ' with ' + name + '.', 'good');
      }

      // A known dataset player, judged locally. Returns false when the turn carries on.
      function settleLocal(cell, r, typed) {
        const who = ctx.names[s.turn];
        if (r.kind === 'ok') { take(cell, playerKey(r.player), r.player.name, who); return true; }
        if (r.kind === 'wrong') {
          miss(s);
          turnEnd(r.player.name + ' doesn’t fit ' + cellLabel(cell) + '.', 'bad');
          return true;
        }
        if (r.kind === 'used') say(r.player.name + ' has already been used. Try someone else.', 'bad');
        else if (r.kind === 'ambiguous') say('More than one player matches “' + typed + '”. Type the full name.', 'bad');
        return false;
      }

      async function submit() {
        if (busy || s.over || sel == null) return;
        const text = input.value.trim();
        if (!text) return;
        const cell = sel;
        const r = check(s, cell, text);
        if (r.kind !== 'unknown' && r.kind !== 'unsure') { settleLocal(cell, r, text); return; }
        if (!AI_URL) {
          miss(s);
          turnEnd(r.kind === 'unsure' ? r.player.name + ' doesn’t fit ' + cellLabel(cell) + ' as far as this game knows.' : '“' + text + '” isn’t on this game’s list.', 'bad');
          return;
        }
        // Not in the dataset: ask the site's answer judge, with the clock stopped.
        busy = true;
        pauseClock();
        clearHints();
        paint();
        say('Checking…');
        let out;
        try {
          const res = await fetch(AI_URL + '/judge', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              q: question(s.grid, cell),
              note: 'Senior appearances only. Both conditions must be true of the same player.',
              answer: text,
              examples: [reveal(s.grid, cell, 6).names, [], [], [], []],
            }),
            signal: AbortSignal.timeout(8000),
          });
          if (!res.ok) throw new Error('judge ' + res.status);
          out = await res.json();
        } catch { out = null; }
        if (!ctx.alive || s.over) return;
        if (!out) {
          miss(s);
          turnEnd(r.kind === 'unsure' ? r.player.name + ' couldn’t be confirmed for ' + cellLabel(cell) + ' (the answer checker couldn’t be reached).' : '“' + text + '” wasn’t recognised (the answer checker couldn’t be reached).', 'bad', 1800);
          return;
        }
        if (out.valid !== true) {
          miss(s);
          turnEnd('“' + text + '” wasn’t accepted.', 'bad');
          return;
        }
        const name = String(out.name || text).slice(0, 60);
        // The judge may hand back the proper name of someone the dataset knows after all.
        const known = resolve(name);
        if (known.one) {
          const again = check(s, cell, known.one.name);
          // The checker vouches for something our partial record couldn't settle.
          if (again.kind === 'unsure') { take(cell, playerKey(known.one), known.one.name, ctx.names[s.turn]); return; }
          if (settleLocal(cell, again, name)) return;
        } else if (!s.used.has(judgedKey(name))) {
          take(cell, judgedKey(name), name, ctx.names[s.turn]);
          return;
        } else {
          say(name + ' has already been used. Try someone else.', 'bad');
        }
        busy = false;
        paint();
        resumeClock();
        input.select();
      }

      function doPass(text) {
        if (busy || s.over) return;
        pass(s);
        turnEnd(text, '');
      }
      function timeUp() {
        if (busy || s.over) return;
        doPass('Time’s up for ' + (ctx.cpu ? 'you' : ctx.names[s.turn]) + '.');
      }

      function cpuPick() {
        const cell = cpuCell(s, diff);
        if (cell < 0) { pass(s); turnEnd('Computer passes.', ''); return; }
        sel = cell;
        paint();
        ctx.setStatus('Computer is thinking about ' + cellLabel(cell) + '…');
        ctx.after(1000, () => {
          const p = Math.random() < BLANK[diff] ? null : cpuAnswer(s, cell, Math.random, diff);
          if (!p) { pass(s); turnEnd('Computer couldn’t think of anyone for ' + cellLabel(cell) + '.', ''); return; }
          take(cell, playerKey(p), p.name, 'Computer');
        });
      }

      function showAnswers(cell) {
        sel = cell;
        paint();
        const r = reveal(s.grid, cell);
        const more = r.total > r.names.length ? ' and ' + (r.total - r.names.length) + ' more on the list' : '';
        say(cellLabel(cell) + ': ' + r.names.join(', ') + more + '.', '');
      }

      function finish() {
        busy = true;
        pauseClock();
        form.hidden = true;
        hints.hidden = true;
        paint();
        showClock();
        const o = s.over;
        const c = counts(s);
        const score = Math.max(c[0], c[1]) + '–' + Math.min(c[0], c[1]);
        ctx.setStatus(o.how === 'line' ? 'Three in a row!' : o.how === 'full' ? 'Grid full.' : 'Both players passed twice.');
        let text;
        if (o.winner == null) text = 'A draw, ' + score + ' on squares.';
        else if (o.how !== 'line') text = ctx.names[o.winner] + (ctx.names[o.winner] === 'You' ? ' win ' : ' wins ') + score + ' on squares.';
        ctx.end({ winner: o.winner, text });
      }

      form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
      input.addEventListener('input', showHints);
      passBtn.addEventListener('click', () => doPass((ctx.cpu ? 'You' : ctx.names[s.turn]) + ' passed.'));

      turnStart();
    },
  });
})();
