// Pinpoint: both players drop a pin where they think a city is; the closer pin scores more.
// The rules half (dataset, distances, scoring, computer guesses) has no DOM access so node can test it.
(() => {
  'use strict';

  // ---------- dataset ----------
  // name | country | lat | lon | tier (1 famous … 3 obscure) | c = national capital
  const RAW = {
    EU: `
London|United Kingdom|51.51|-0.13|1|c
Edinburgh|United Kingdom|55.95|-3.19|1
Manchester|United Kingdom|53.48|-2.24|2
Glasgow|United Kingdom|55.86|-4.25|3
Belfast|United Kingdom|54.60|-5.93|3
Dublin|Ireland|53.35|-6.26|1|c
Paris|France|48.86|2.35|1|c
Marseille|France|43.30|5.37|2
Lyon|France|45.76|4.84|2
Bordeaux|France|44.84|-0.58|3
Berlin|Germany|52.52|13.40|1|c
Munich|Germany|48.14|11.58|1
Hamburg|Germany|53.55|9.99|2
Frankfurt|Germany|50.11|8.68|2
Madrid|Spain|40.42|-3.70|1|c
Barcelona|Spain|41.39|2.17|1
Seville|Spain|37.39|-5.98|2
Valencia|Spain|39.47|-0.38|3
Bilbao|Spain|43.26|-2.93|3
Lisbon|Portugal|38.72|-9.14|1|c
Porto|Portugal|41.15|-8.61|2
Rome|Italy|41.90|12.50|1|c
Milan|Italy|45.46|9.19|1
Venice|Italy|45.44|12.33|1
Naples|Italy|40.85|14.27|2
Palermo|Italy|38.12|13.36|3
Amsterdam|Netherlands|52.37|4.90|1|c
Rotterdam|Netherlands|51.92|4.48|3
Brussels|Belgium|50.85|4.35|1|c
Luxembourg|Luxembourg|49.61|6.13|2|c
Bern|Switzerland|46.95|7.45|2|c
Zurich|Switzerland|47.37|8.54|2
Geneva|Switzerland|46.20|6.14|2
Vienna|Austria|48.21|16.37|1|c
Copenhagen|Denmark|55.68|12.57|1|c
Stockholm|Sweden|59.33|18.07|1|c
Gothenburg|Sweden|57.71|11.97|3
Oslo|Norway|59.91|10.75|1|c
Bergen|Norway|60.39|5.32|3
Tromsø|Norway|69.65|18.96|3
Helsinki|Finland|60.17|24.94|1|c
Reykjavik|Iceland|64.15|-21.94|1|c
Warsaw|Poland|52.23|21.01|1|c
Kraków|Poland|50.06|19.94|2
Prague|Czechia|50.08|14.44|1|c
Bratislava|Slovakia|48.15|17.11|3|c
Budapest|Hungary|47.50|19.04|1|c
Ljubljana|Slovenia|46.06|14.51|3|c
Zagreb|Croatia|45.81|15.98|2|c
Sarajevo|Bosnia and Herzegovina|43.86|18.41|2|c
Belgrade|Serbia|44.79|20.45|2|c
Podgorica|Montenegro|42.44|19.26|3|c
Tirana|Albania|41.33|19.82|3|c
Skopje|North Macedonia|42.00|21.43|3|c
Athens|Greece|37.98|23.73|1|c
Thessaloniki|Greece|40.64|22.94|3
Sofia|Bulgaria|42.70|23.32|2|c
Bucharest|Romania|44.43|26.10|2|c
Chisinau|Moldova|47.01|28.86|3|c
Kyiv|Ukraine|50.45|30.52|1|c
Odesa|Ukraine|46.48|30.73|3
Minsk|Belarus|53.90|27.57|2|c
Vilnius|Lithuania|54.69|25.28|2|c
Riga|Latvia|56.95|24.11|2|c
Tallinn|Estonia|59.44|24.75|2|c
Valletta|Malta|35.90|14.51|2|c
Nicosia|Cyprus|35.17|33.36|2|c
Istanbul|Turkey|41.01|28.98|1
Moscow|Russia|55.76|37.62|1|c
Saint Petersburg|Russia|59.94|30.31|1
Kazan|Russia|55.80|49.11|3
Volgograd|Russia|48.71|44.51|3
Murmansk|Russia|68.97|33.08|3`,
    AS: `
Yekaterinburg|Russia|56.84|60.61|3
Novosibirsk|Russia|55.03|82.92|3
Irkutsk|Russia|52.29|104.28|3
Yakutsk|Russia|62.03|129.73|3
Vladivostok|Russia|43.12|131.89|2
Tokyo|Japan|35.68|139.76|1|c
Osaka|Japan|34.69|135.50|2
Kyoto|Japan|35.01|135.77|2
Hiroshima|Japan|34.39|132.46|2
Fukuoka|Japan|33.59|130.40|3
Sapporo|Japan|43.06|141.35|2
Seoul|South Korea|37.57|126.98|1|c
Busan|South Korea|35.18|129.08|2
Pyongyang|North Korea|39.02|125.75|2|c
Beijing|China|39.90|116.41|1|c
Shanghai|China|31.23|121.47|1
Hong Kong|China|22.32|114.17|1
Guangzhou|China|23.13|113.26|2
Shenzhen|China|22.54|114.06|2
Chengdu|China|30.57|104.07|2
Chongqing|China|29.56|106.55|3
Wuhan|China|30.59|114.31|2
Xi'an|China|34.34|108.94|2
Harbin|China|45.80|126.53|3
Ürümqi|China|43.83|87.62|3
Lhasa|China|29.65|91.12|2
Kunming|China|25.04|102.71|3
Taipei|Taiwan|25.03|121.57|1|c
Ulaanbaatar|Mongolia|47.92|106.92|2|c
Hanoi|Vietnam|21.03|105.85|1|c
Ho Chi Minh City|Vietnam|10.82|106.63|1
Bangkok|Thailand|13.76|100.50|1|c
Chiang Mai|Thailand|18.79|98.99|3
Vientiane|Laos|17.97|102.63|3|c
Phnom Penh|Cambodia|11.56|104.92|2|c
Yangon|Myanmar|16.87|96.20|2
Naypyidaw|Myanmar|19.76|96.08|3|c
Kuala Lumpur|Malaysia|3.14|101.69|1|c
Singapore|Singapore|1.35|103.82|1|c
Jakarta|Indonesia|-6.21|106.85|1|c
Surabaya|Indonesia|-7.26|112.75|3
Denpasar|Indonesia|-8.65|115.22|3
Makassar|Indonesia|-5.15|119.43|3
Medan|Indonesia|3.59|98.67|3
Manila|Philippines|14.60|120.98|1|c
Cebu City|Philippines|10.32|123.89|3
Davao|Philippines|7.07|125.61|3
Bandar Seri Begawan|Brunei|4.89|114.94|3|c
Dili|Timor-Leste|-8.56|125.57|3|c
New Delhi|India|28.61|77.21|1|c
Mumbai|India|19.08|72.88|1
Kolkata|India|22.57|88.36|1
Chennai|India|13.08|80.27|2
Bengaluru|India|12.97|77.59|2
Hyderabad|India|17.39|78.49|2
Ahmedabad|India|23.02|72.57|3
Jaipur|India|26.91|75.79|3
Varanasi|India|25.32|82.97|3
Kochi|India|9.93|76.27|3
Dhaka|Bangladesh|23.81|90.41|2|c
Kathmandu|Nepal|27.72|85.32|2|c
Thimphu|Bhutan|27.47|89.64|3|c
Colombo|Sri Lanka|6.93|79.86|2
Malé|Maldives|4.18|73.51|3|c
Islamabad|Pakistan|33.69|73.05|2|c
Karachi|Pakistan|24.86|67.01|2
Lahore|Pakistan|31.55|74.34|2
Kabul|Afghanistan|34.53|69.17|2|c
Tehran|Iran|35.69|51.39|1|c
Isfahan|Iran|32.65|51.67|3
Shiraz|Iran|29.59|52.58|3
Baghdad|Iraq|33.31|44.37|1|c
Basra|Iraq|30.51|47.78|3
Riyadh|Saudi Arabia|24.71|46.68|2|c
Jeddah|Saudi Arabia|21.49|39.19|3
Mecca|Saudi Arabia|21.39|39.86|2
Dubai|United Arab Emirates|25.20|55.27|1
Abu Dhabi|United Arab Emirates|24.45|54.38|2|c
Doha|Qatar|25.29|51.53|2|c
Kuwait City|Kuwait|29.38|47.98|2|c
Manama|Bahrain|26.23|50.59|3|c
Muscat|Oman|23.59|58.41|2|c
Sanaa|Yemen|15.37|44.19|2|c
Aden|Yemen|12.79|45.02|3
Amman|Jordan|31.95|35.93|2|c
Damascus|Syria|33.51|36.29|2|c
Aleppo|Syria|36.20|37.16|3
Beirut|Lebanon|33.89|35.50|2|c
Jerusalem|Israel|31.78|35.22|1
Tel Aviv|Israel|32.09|34.78|2
Ankara|Turkey|39.93|32.86|2|c
Izmir|Turkey|38.42|27.14|3
Antalya|Turkey|36.90|30.70|3
Tbilisi|Georgia|41.72|44.79|2|c
Yerevan|Armenia|40.18|44.51|2|c
Baku|Azerbaijan|40.41|49.87|2|c
Astana|Kazakhstan|51.17|71.43|2|c
Almaty|Kazakhstan|43.24|76.89|2
Tashkent|Uzbekistan|41.30|69.24|2|c
Samarkand|Uzbekistan|39.65|66.96|3
Bishkek|Kyrgyzstan|42.87|74.59|3|c
Dushanbe|Tajikistan|38.56|68.79|3|c
Ashgabat|Turkmenistan|37.95|58.38|3|c`,
    AF: `
Cairo|Egypt|30.04|31.24|1|c
Alexandria|Egypt|31.20|29.92|2
Luxor|Egypt|25.69|32.64|3
Tripoli|Libya|32.89|13.19|2|c
Benghazi|Libya|32.12|20.07|3
Tunis|Tunisia|36.81|10.18|2|c
Algiers|Algeria|36.75|3.06|2|c
Rabat|Morocco|34.02|-6.84|2|c
Casablanca|Morocco|33.57|-7.59|1
Marrakesh|Morocco|31.63|-7.99|2
Nouakchott|Mauritania|18.08|-15.98|3|c
Dakar|Senegal|14.72|-17.47|2|c
Banjul|Gambia|13.45|-16.58|3|c
Bissau|Guinea-Bissau|11.86|-15.60|3|c
Conakry|Guinea|9.54|-13.68|3|c
Freetown|Sierra Leone|8.47|-13.23|3|c
Monrovia|Liberia|6.30|-10.80|3|c
Abidjan|Côte d'Ivoire|5.36|-4.01|2
Yamoussoukro|Côte d'Ivoire|6.82|-5.28|3|c
Accra|Ghana|5.60|-0.19|2|c
Lomé|Togo|6.13|1.22|3|c
Cotonou|Benin|6.37|2.42|3
Lagos|Nigeria|6.52|3.38|1
Abuja|Nigeria|9.06|7.49|2|c
Kano|Nigeria|12.00|8.52|3
Bamako|Mali|12.64|-8.00|3|c
Timbuktu|Mali|16.77|-3.01|2
Ouagadougou|Burkina Faso|12.37|-1.52|3|c
Niamey|Niger|13.51|2.11|3|c
N'Djamena|Chad|12.11|15.05|3|c
Khartoum|Sudan|15.50|32.56|2|c
Juba|South Sudan|4.85|31.58|3|c
Addis Ababa|Ethiopia|9.03|38.74|1|c
Asmara|Eritrea|15.34|38.93|3|c
Djibouti|Djibouti|11.59|43.15|3|c
Mogadishu|Somalia|2.05|45.32|2|c
Nairobi|Kenya|-1.29|36.82|1|c
Mombasa|Kenya|-4.04|39.67|2
Kampala|Uganda|0.35|32.58|2|c
Kigali|Rwanda|-1.95|30.06|2|c
Bujumbura|Burundi|-3.38|29.36|3
Dar es Salaam|Tanzania|-6.79|39.21|2
Dodoma|Tanzania|-6.17|35.74|3|c
Zanzibar City|Tanzania|-6.16|39.19|3
Kinshasa|DR Congo|-4.33|15.31|2|c
Lubumbashi|DR Congo|-11.66|27.48|3
Brazzaville|Republic of the Congo|-4.27|15.28|3|c
Libreville|Gabon|0.39|9.45|3|c
Yaoundé|Cameroon|3.87|11.52|3|c
Douala|Cameroon|4.05|9.70|3
Bangui|Central African Republic|4.36|18.56|3|c
Luanda|Angola|-8.84|13.23|2|c
Lusaka|Zambia|-15.42|28.28|2|c
Harare|Zimbabwe|-17.83|31.05|2|c
Lilongwe|Malawi|-13.96|33.79|3|c
Maputo|Mozambique|-25.97|32.57|2|c
Windhoek|Namibia|-22.56|17.08|2|c
Gaborone|Botswana|-24.65|25.91|3|c
Pretoria|South Africa|-25.75|28.19|2|c
Johannesburg|South Africa|-26.20|28.05|1
Cape Town|South Africa|-33.92|18.42|1
Durban|South Africa|-29.86|31.02|2
Maseru|Lesotho|-29.31|27.48|3|c
Mbabane|Eswatini|-26.32|31.13|3|c
Antananarivo|Madagascar|-18.88|47.51|2|c
Port Louis|Mauritius|-20.16|57.50|3|c
Victoria|Seychelles|-4.62|55.45|3|c
Praia|Cabo Verde|14.93|-23.51|3|c`,
    NA: `
Washington, D.C.|United States|38.90|-77.04|1|c
New York|United States|40.71|-74.01|1
Los Angeles|United States|34.05|-118.24|1
Chicago|United States|41.88|-87.63|1
San Francisco|United States|37.77|-122.42|1
Seattle|United States|47.61|-122.33|1
Boston|United States|42.36|-71.06|1
Miami|United States|25.76|-80.19|1
Houston|United States|29.76|-95.37|2
Dallas|United States|32.78|-96.80|2
Denver|United States|39.74|-104.99|2
Atlanta|United States|33.75|-84.39|2
New Orleans|United States|29.95|-90.07|2
Las Vegas|United States|36.17|-115.14|2
Phoenix|United States|33.45|-112.07|2
Detroit|United States|42.33|-83.05|2
Philadelphia|United States|39.95|-75.17|2
Minneapolis|United States|44.98|-93.27|3
Salt Lake City|United States|40.76|-111.89|3
Anchorage|United States|61.22|-149.90|2
Ottawa|Canada|45.42|-75.70|1|c
Toronto|Canada|43.65|-79.38|1
Montreal|Canada|45.50|-73.57|1
Vancouver|Canada|49.28|-123.12|1
Quebec City|Canada|46.81|-71.21|2
Calgary|Canada|51.05|-114.07|2
Edmonton|Canada|53.55|-113.49|3
Winnipeg|Canada|49.90|-97.14|3
Halifax|Canada|44.65|-63.58|3
Nuuk|Greenland|64.18|-51.72|2
Mexico City|Mexico|19.43|-99.13|1|c
Guadalajara|Mexico|20.67|-103.35|2
Monterrey|Mexico|25.69|-100.32|3
Cancún|Mexico|21.16|-86.85|2
Tijuana|Mexico|32.51|-117.04|3
Guatemala City|Guatemala|14.63|-90.51|2|c
Belmopan|Belize|17.25|-88.77|3|c
San Salvador|El Salvador|13.69|-89.22|3|c
Tegucigalpa|Honduras|14.07|-87.19|3|c
Managua|Nicaragua|12.13|-86.25|3|c
San José|Costa Rica|9.93|-84.08|2|c
Panama City|Panama|8.98|-79.52|2|c
Havana|Cuba|23.11|-82.37|1|c
Kingston|Jamaica|18.00|-76.79|2|c
Port-au-Prince|Haiti|18.54|-72.34|2|c
Santo Domingo|Dominican Republic|18.47|-69.90|2|c
San Juan|Puerto Rico|18.47|-66.11|2
Nassau|Bahamas|25.05|-77.35|2|c
Port of Spain|Trinidad and Tobago|10.65|-61.51|3|c
Bridgetown|Barbados|13.10|-59.61|3|c`,
    SA: `
Bogotá|Colombia|4.71|-74.07|1|c
Medellín|Colombia|6.25|-75.56|2
Cartagena|Colombia|10.39|-75.48|3
Cali|Colombia|3.45|-76.53|3
Caracas|Venezuela|10.48|-66.90|1|c
Maracaibo|Venezuela|10.65|-71.64|3
Quito|Ecuador|-0.18|-78.47|2|c
Guayaquil|Ecuador|-2.19|-79.89|3
Lima|Peru|-12.05|-77.04|1|c
Cusco|Peru|-13.53|-71.97|2
Arequipa|Peru|-16.41|-71.54|3
La Paz|Bolivia|-16.50|-68.15|2
Sucre|Bolivia|-19.03|-65.26|3|c
Santa Cruz de la Sierra|Bolivia|-17.78|-63.18|3
Santiago|Chile|-33.45|-70.67|1|c
Valparaíso|Chile|-33.05|-71.62|3
Antofagasta|Chile|-23.65|-70.40|3
Punta Arenas|Chile|-53.16|-70.91|3
Buenos Aires|Argentina|-34.60|-58.38|1|c
Córdoba|Argentina|-31.42|-64.18|3
Mendoza|Argentina|-32.89|-68.84|3
Ushuaia|Argentina|-54.80|-68.30|2
Montevideo|Uruguay|-34.90|-56.19|2|c
Asunción|Paraguay|-25.28|-57.64|2|c
Brasília|Brazil|-15.79|-47.88|2|c
Rio de Janeiro|Brazil|-22.91|-43.17|1
São Paulo|Brazil|-23.55|-46.63|1
Salvador|Brazil|-12.97|-38.50|2
Recife|Brazil|-8.05|-34.88|3
Fortaleza|Brazil|-3.73|-38.53|3
Manaus|Brazil|-3.12|-60.02|2
Belém|Brazil|-1.46|-48.49|3
Porto Alegre|Brazil|-30.03|-51.23|3
Curitiba|Brazil|-25.43|-49.27|3
Belo Horizonte|Brazil|-19.92|-43.94|3
Georgetown|Guyana|6.80|-58.16|3|c
Paramaribo|Suriname|5.85|-55.20|3|c
Cayenne|French Guiana|4.94|-52.33|3
Stanley|Falkland Islands|-51.69|-57.86|3`,
    OC: `
Canberra|Australia|-35.28|149.13|2|c
Sydney|Australia|-33.87|151.21|1
Melbourne|Australia|-37.81|144.96|1
Brisbane|Australia|-27.47|153.03|2
Perth|Australia|-31.95|115.86|1
Adelaide|Australia|-34.93|138.60|2
Darwin|Australia|-12.46|130.84|2
Hobart|Australia|-42.88|147.33|2
Alice Springs|Australia|-23.70|133.88|3
Cairns|Australia|-16.92|145.77|3
Wellington|New Zealand|-41.29|174.78|2|c
Auckland|New Zealand|-36.85|174.76|1
Christchurch|New Zealand|-43.53|172.64|2
Port Moresby|Papua New Guinea|-9.44|147.18|2|c
Suva|Fiji|-18.14|178.44|2|c
Nouméa|New Caledonia|-22.28|166.46|3
Honiara|Solomon Islands|-9.43|159.95|3|c
Port Vila|Vanuatu|-17.73|168.32|3|c
Apia|Samoa|-13.83|-171.77|3|c
Nuku'alofa|Tonga|-21.14|-175.20|3|c
Papeete|French Polynesia|-17.54|-149.57|3
Honolulu|United States|21.31|-157.86|2
Hagåtña|Guam|13.48|144.75|3`,
  };

  const CITIES = [];
  Object.keys(RAW).forEach((continent) => {
    RAW[continent].trim().split('\n').forEach((line) => {
      const [name, country, lat, lon, tier, cap] = line.split('|');
      CITIES.push({ name, country, lat: +lat, lon: +lon, tier: +tier, capital: cap === 'c', continent });
    });
  });

  // ---------- rules (no DOM) ----------
  const RAD = Math.PI / 180;
  const EARTH_KM = 6371;

  // Great-circle distance in km between two [lon, lat] points.
  function haversine(a, b) {
    const dLat = (b[1] - a[1]) * RAD;
    const dLon = (b[0] - a[0]) * RAD;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  function points(km) {
    return Math.round(5000 * Math.exp(-km / 2000));
  }

  // The [lon, lat] reached by travelling `km` from `from` on an initial compass bearing (radians).
  function destination(from, bearing, km) {
    const d = km / EARTH_KM;
    const lat1 = from[1] * RAD;
    const lon1 = from[0] * RAD;
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(bearing));
    const lon2 = lon1 + Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
    const lon = ((((lon2 / RAD) + 540) % 360) + 360) % 360 - 180;
    return [lon, Math.max(-85, Math.min(85, lat2 / RAD))];
  }

  // How much each difficulty tier is favoured by each deck.
  const DECK_WEIGHTS = {
    capitals: [2.5, 1.5, 1],
    world: [3, 1.5, 0.35],
    hard: [0.3, 1.5, 3],
  };

  // Weighted draw without replacement, so a city never repeats within a game.
  function pickCities(deck, count, rng = Math.random) {
    const weights = DECK_WEIGHTS[deck] || DECK_WEIGHTS.world;
    const pool = CITIES.filter((c) => deck !== 'capitals' || c.capital).map((c) => ({ c, w: weights[c.tier - 1] }));
    const out = [];
    while (out.length < count && pool.length) {
      let r = rng() * pool.reduce((sum, p) => sum + p.w, 0);
      let i = 0;
      while (i < pool.length - 1 && r >= pool[i].w) { r -= pool[i].w; i += 1; }
      out.push(pool.splice(i, 1)[0].c);
    }
    return out;
  }

  // Typical miss in km per tier, and the chance of a real blunder on a tier-3 city.
  const CPU = {
    easy: { miss: [450, 1000, 1900], blunder: 0.28 },
    normal: { miss: [180, 450, 1000], blunder: 0.16 },
    hard: { miss: [60, 170, 450], blunder: 0.06 },
  };

  // The computer "knows" roughly where a city is: the truth pushed a random distance in a random direction.
  function cpuGuess(city, level, rng = Math.random) {
    const cfg = CPU[level] || CPU.normal;
    const blunderChance = city.tier === 3 ? cfg.blunder : city.tier === 2 ? cfg.blunder / 3 : 0;
    let km;
    if (rng() < blunderChance) {
      km = 2500 + rng() * 4500; // wrong part of the world entirely
    } else {
      // Sum of two uniforms: mostly near the typical miss, occasionally almost spot on or twice as far.
      km = cfg.miss[city.tier - 1] * (rng() + rng());
    }
    return destination([city.lon, city.lat], rng() * 2 * Math.PI, km);
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { CITIES, haversine, points, destination, pickCities, cpuGuess };
    return;
  }

  // ---------- map data (loaded once per page, shared by every new game) ----------
  const D3_URL = 'https://cdnjs.cloudflare.com/ajax/libs/d3/7.9.0/d3.min.js';
  const TOPO_URL = 'https://cdnjs.cloudflare.com/ajax/libs/topojson/3.0.2/topojson.min.js';
  const ATLAS_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json';
  const W = 1000;
  const H = 500;
  const MAX_K = 30;
  let world = null;
  let worldPromise = null;

  function loadScript(url, globalName) {
    if (window[globalName]) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = url;
      s.onload = () => (window[globalName] ? resolve() : reject(new Error('missing ' + globalName)));
      // Drop the failed tag so Retry can try again from scratch.
      s.onerror = () => { s.remove(); reject(new Error('failed ' + url)); };
      document.head.append(s);
    });
  }

  function loadWorld() {
    if (world) return Promise.resolve(world);
    if (!worldPromise) {
      worldPromise = (async () => {
        await loadScript(D3_URL, 'd3');
        await loadScript(TOPO_URL, 'topojson');
        const res = await fetch(ATLAS_URL);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const topo = await res.json();
        const d3 = window.d3;
        const topojson = window.topojson;
        // Plain equirectangular: x and y are linear in lon and lat, so projection.invert is exact.
        const projection = d3.geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
        const path = d3.geoPath(projection);
        if (path.digits) path.digits(2);
        const countries = topo.objects.countries;
        world = {
          projection,
          path,
          land: path(topojson.merge(topo, countries.geometries)),
          borders: path(topojson.mesh(topo, countries, (a, b) => a !== b)),
        };
        return world;
      })().catch((err) => { worldPromise = null; throw err; });
    }
    return worldPromise;
  }

  const km = (n) => Math.round(n).toLocaleString('en-US') + ' km';
  const num = (n) => n.toLocaleString('en-US');

  // ---------- game ----------
  function start(ctx) {
    const el = ctx.el;
    const prompt = el('div', 'pinpoint-prompt');
    const roundTag = el('span', 'pinpoint-round', 'Pinpoint');
    const question = el('strong', 'pinpoint-q', 'Getting the map ready');
    prompt.append(roundTag, question);

    const wrap = el('div', 'pinpoint-map');
    const loading = el('div', 'pinpoint-loading');
    const loadingText = el('p', '', 'Loading map…');
    const retry = el('button', 'primary', 'Retry');
    retry.type = 'button';
    retry.hidden = true;
    loading.append(loadingText, retry);
    wrap.append(loading);

    const panel = el('div', 'pinpoint-panel');
    ctx.stage.append(prompt, wrap, panel);
    ctx.setScore(0, 0);
    ctx.setScore(1, 0);

    async function boot() {
      loading.hidden = false;
      retry.hidden = true;
      loadingText.textContent = 'Loading map…';
      ctx.setStatus('Loading map…');
      let data;
      try {
        data = await loadWorld();
      } catch {
        if (!ctx.alive) return;
        loadingText.textContent = "The world map couldn't be loaded. Check your connection, then try again.";
        retry.hidden = false;
        ctx.setStatus('Map unavailable');
        return;
      }
      if (!ctx.alive) return;
      loading.hidden = true;
      play(ctx, data, { wrap, panel, roundTag, question });
    }
    retry.addEventListener('click', boot);
    boot();
  }

  function play(ctx, data, ui) {
    const d3 = window.d3;
    const el = ctx.el;
    const { wrap, panel, roundTag, question } = ui;
    const rounds = ctx.opt.rounds === '10' ? 10 : 5;
    const hard = ctx.opt.deck === 'hard';
    const cities = pickCities(ctx.opt.deck, rounds);
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const totals = [0, 0];
    const guesses = [null, null];
    let round = 0;
    let city = null;
    let current = 0;
    let canPin = false;

    // ----- map -----
    const svg = d3.select(wrap).insert('svg', ':first-child')
      .attr('class', 'pinpoint-svg')
      .attr('tabindex', 0)
      .attr('role', 'application')
      .attr('aria-label', 'World map. Tap to drop your pin; drag to pan; pinch or scroll to zoom.');
    const layer = svg.append('g');
    layer.append('rect').attr('class', 'pinpoint-sea').attr('width', W).attr('height', H);
    layer.append('path').attr('class', 'pinpoint-land').attr('d', data.land);
    layer.append('path').attr('class', 'pinpoint-borders').attr('d', data.borders);
    const arcs = [0, 1].map((i) => layer.append('path').attr('class', 'pinpoint-arc p' + i));

    // Pins live outside the zoomed layer so they keep their size at any zoom.
    const markLayer = svg.append('g');
    const target = { ll: null, g: markLayer.append('g').attr('class', 'pinpoint-target') };
    target.g.append('circle').attr('r', 11).attr('class', 'ring');
    target.g.append('circle').attr('r', 4.5).attr('class', 'dot');
    const pins = [0, 1].map((i) => {
      const g = markLayer.append('g').attr('class', 'pinpoint-pin p' + i);
      g.append('path').attr('d', 'M0 0C-3-8-10-12-10-20A10 10 0 1 1 10-20C10-12 3-8 0 0Z');
      g.append('circle').attr('cy', -20).attr('r', 4);
      const label = g.append('text').attr('y', -35).attr('text-anchor', 'middle');
      return { ll: null, g, label };
    });
    const marks = [target, pins[0], pins[1]];

    const size = { w: 0, h: 0 };
    const zoom = d3.zoom()
      .extent(() => [[0, 0], [size.w, size.h]])
      .translateExtent([[0, 0], [W, H]])
      .on('zoom', (e) => {
        layer.attr('transform', e.transform);
        placeMarks(e.transform);
      });
    svg.call(zoom).on('dblclick.zoom', null);

    function placeMarks(t = d3.zoomTransform(svg.node())) {
      marks.forEach((m) => {
        if (!m.ll) { m.g.attr('display', 'none'); return; }
        const p = t.apply(data.projection(m.ll));
        m.g.attr('display', null).attr('transform', `translate(${p[0].toFixed(1)},${p[1].toFixed(1)})`);
      });
    }

    // zoom.transform skips the pan limits, so apply them by hand before using it.
    function goTo(t, animate) {
      const fixed = zoom.constrain()(t, [[0, 0], [size.w, size.h]], [[0, 0], [W, H]]);
      svg.interrupt();
      (animate && !reducedMotion ? svg.transition().duration(900).ease(d3.easeCubicInOut) : svg).call(zoom.transform, fixed);
    }

    // Whole map height in view, centred on the Greenwich meridian.
    function home(animate) {
      const k = Math.max(size.w / W, size.h / H);
      goTo(d3.zoomIdentity.translate(size.w / 2, size.h / 2).scale(k).translate(-W / 2, -H / 2), animate);
    }

    function fit(lonlats) {
      const pts = lonlats.map((ll) => data.projection(ll));
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const pad = Math.min(70, size.w * 0.16);
      let k = Math.min((size.w - 2 * pad) / Math.max(x1 - x0, 1e-3), (size.h - 2 * pad) / Math.max(y1 - y0, 1e-3));
      k = Math.max(zoom.scaleExtent()[0], Math.min(k, 12));
      goTo(d3.zoomIdentity.translate(size.w / 2, size.h / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2), true);
    }

    let sized = false;
    function measure() {
      const box = wrap.getBoundingClientRect();
      if (box.width < 10 || box.height < 10) return;
      size.w = box.width;
      size.h = box.height;
      zoom.scaleExtent([size.w / W, MAX_K]);
      if (!sized) { sized = true; home(false); } else svg.call(zoom.scaleBy, 1); // re-clamp to the new box
    }
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    ctx.cleanup(() => observer.disconnect());
    measure();

    const ctl = el('div', 'pinpoint-ctl');
    [['+', 'Zoom in', () => svg.transition().duration(reducedMotion ? 0 : 220).call(zoom.scaleBy, 1.8)],
      ['−', 'Zoom out', () => svg.transition().duration(reducedMotion ? 0 : 220).call(zoom.scaleBy, 1 / 1.8)],
      ['⤢', 'Whole world', () => home(true)]].forEach(([text, label, fn]) => {
      const b = el('button', '', text);
      b.type = 'button';
      b.title = label;
      b.setAttribute('aria-label', label);
      b.addEventListener('click', fn);
      ctl.append(b);
    });
    wrap.append(ctl);

    // ----- pin input -----
    function setPin(ll) {
      if (!canPin || !ll) return;
      pins[current].ll = [Math.max(-180, Math.min(180, ll[0])), Math.max(-90, Math.min(90, ll[1]))];
      lockBtn.disabled = false;
      hint.textContent = 'Tap again to move your pin, then lock it in.';
      placeMarks();
    }

    function screenToLonLat(x, y) {
      const p = d3.zoomTransform(svg.node()).invert([x, y]);
      if (p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) return null; // the letterbox beside the map
      return data.projection.invert(p);
    }

    // A press that barely moves is a tap (drop the pin); anything else is d3-zoom panning or pinching.
    const node = svg.node();
    const down = new Set();
    let tap = null;
    const slop = ctx.coarse ? 12 : 6;
    ctx.on(node, 'pointerdown', (e) => {
      down.add(e.pointerId);
      tap = down.size === 1 && (e.pointerType !== 'mouse' || e.button === 0)
        ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;
    });
    ctx.on(node, 'pointermove', (e) => {
      if (tap && e.pointerId === tap.id && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > slop) tap = null;
    });
    ctx.on(window, 'pointerup', (e) => {
      down.delete(e.pointerId);
      if (!tap || e.pointerId !== tap.id) return;
      const ok = Math.hypot(e.clientX - tap.x, e.clientY - tap.y) <= slop && performance.now() - tap.t < 700;
      tap = null;
      if (!ok) return;
      const r = node.getBoundingClientRect();
      setPin(screenToLonLat(e.clientX - r.left, e.clientY - r.top));
    });
    ctx.on(window, 'pointercancel', (e) => { down.delete(e.pointerId); tap = null; });

    // Keyboard: arrows nudge the pin (dropping it mid-view first), + and - zoom, Enter locks in.
    ctx.on(node, 'keydown', (e) => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (step) {
        e.preventDefault();
        if (!canPin) return;
        const t = d3.zoomTransform(node);
        const dist = e.shiftKey ? 40 : 10;
        const at = pins[current].ll ? t.apply(data.projection(pins[current].ll)) : [size.w / 2 - step[0] * dist, size.h / 2 - step[1] * dist];
        const p = t.invert([at[0] + step[0] * dist, at[1] + step[1] * dist]);
        setPin(data.projection.invert([Math.max(0, Math.min(W, p[0])), Math.max(0, Math.min(H, p[1]))]));
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        svg.call(zoom.scaleBy, 1.5);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        svg.call(zoom.scaleBy, 1 / 1.5);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        lockIn();
      }
    });

    // ----- panel -----
    const hint = el('p', 'pinpoint-hint');
    const results = el('div', 'pinpoint-results');
    results.hidden = true;
    const lockBtn = el('button', 'primary pinpoint-go', 'Lock in');
    lockBtn.type = 'button';
    lockBtn.addEventListener('click', () => lockIn());
    const nextBtn = el('button', 'primary pinpoint-go', 'Next round');
    nextBtn.type = 'button';
    nextBtn.hidden = true;
    nextBtn.addEventListener('click', () => { round += 1; startRound(); });
    panel.append(hint, results, lockBtn, nextBtn);

    const placeName = () => (hard ? city.name : city.name + ', ' + city.country);

    function startRound() {
      city = cities[round];
      guesses[0] = guesses[1] = null;
      marks.forEach((m) => { m.ll = null; });
      pins.forEach((p) => p.label.text(''));
      arcs.forEach((a) => a.attr('d', null));
      results.hidden = true;
      nextBtn.hidden = true;
      lockBtn.hidden = false;
      roundTag.textContent = 'Round ' + (round + 1) + ' of ' + rounds;
      question.textContent = 'Where is ' + placeName() + '?';
      placeMarks();
      if (sized) home(false);
      beginTurn(0);
    }

    function beginTurn(p) {
      current = p;
      canPin = true;
      lockBtn.disabled = true;
      hint.hidden = false;
      hint.textContent = (ctx.coarse ? 'Tap' : 'Click') + ' the map to drop your pin. Drag to pan, pinch or scroll to zoom.';
      ctx.setTurn(p);
      ctx.setStatus(ctx.cpu ? 'Your pin: where is ' + city.name + '?' : ctx.names[p] + ', drop your pin on ' + city.name + '.');
    }

    async function lockIn() {
      if (!canPin || !pins[current].ll) return;
      canPin = false;
      lockBtn.disabled = true;
      guesses[current] = pins[current].ll;
      if (current === 1) { reveal(); return; }
      if (ctx.cpu) {
        ctx.setTurn(1);
        ctx.setStatus('Computer is choosing a spot…');
        hint.textContent = 'Pin locked.';
        ctx.after(800, () => {
          guesses[1] = cpuGuess(city, ctx.opt.level);
          reveal();
        });
        return;
      }
      // Hide the first pin and reset the view so neither gives the second player a clue.
      pins[0].ll = null;
      placeMarks();
      home(false);
      ctx.setStatus('');
      await ctx.handoff(1, 'Round ' + (round + 1) + ': where is ' + placeName() + '? ' + ctx.names[0] + "'s pin is hidden.");
      if (!ctx.alive) return;
      beginTurn(1);
    }

    function reveal() {
      const truth = [city.lon, city.lat];
      const dist = guesses.map((g) => haversine(g, truth));
      const pts = dist.map(points);
      target.ll = truth;
      [0, 1].forEach((i) => {
        totals[i] += pts[i];
        ctx.setScore(i, num(totals[i]));
        pins[i].ll = guesses[i];
        pins[i].label.text(km(dist[i]));
        // geoPath draws a LineString as the great-circle arc between its ends.
        arcs[i].attr('d', data.path({ type: 'LineString', coordinates: [guesses[i], truth] }));
      });
      placeMarks();
      fit([truth, guesses[0], guesses[1]]);

      results.textContent = '';
      const where = el('p', 'pinpoint-where');
      where.append(el('i', 'pinpoint-key'), el('span', '', city.name + ' is in ' + city.country + '.'));
      results.append(where);
      [0, 1].forEach((i) => {
        const row = el('div', 'pinpoint-row p' + i);
        row.append(el('i', 'dot'), el('span', 'who', ctx.names[i]), el('span', 'far', km(dist[i])), el('span', 'pts', '+' + num(pts[i])));
        results.append(row);
      });
      results.hidden = false;
      hint.hidden = true;
      lockBtn.hidden = true;
      ctx.setTurn(null);

      const closer = dist[0] === dist[1] ? null : dist[0] < dist[1] ? 0 : 1;
      const last = round === rounds - 1;
      if (!last) {
        ctx.setStatus(closer == null ? 'Dead level this round.'
          : ctx.names[closer] + (ctx.names[closer] === 'You' ? ' were' : ' was') + ' closer by ' + km(Math.abs(dist[0] - dist[1])) + '.');
        nextBtn.hidden = false;
        nextBtn.focus({ preventScroll: true });
        return;
      }
      ctx.setStatus('Final scores: ' + num(totals[0]) + ' to ' + num(totals[1]) + '.');
      const winner = totals[0] === totals[1] ? null : totals[0] > totals[1] ? 0 : 1;
      ctx.end({
        winner,
        text: winner == null ? "It's a draw at " + num(totals[0]) + ' points each.'
          : ctx.names[winner] + (ctx.names[winner] === 'You' ? ' win ' : ' wins ') + num(totals[winner]) + ' to ' + num(totals[1 - winner]) + '!',
      });
    }

    startRound();
  }

  window.Duo.init({
    id: 'pinpoint',
    title: 'Pinpoint',
    accent: '#c2571a',
    accentDark: '#f0a04b',
    players: ['Player 1', 'Player 2'],
    options: [
      { id: 'deck', label: 'Places', value: 'world', choices: [['capitals', 'Capitals'], ['world', 'World cities'], ['hard', 'Hard mode']] },
      { id: 'rounds', label: 'Rounds', value: '5', choices: [['5', '5'], ['10', '10']] },
      { id: 'level', label: 'Computer', value: 'normal', choices: [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']] },
    ],
    help: '<p>Each round names a city. Both players mark where they think it is on a blank world map; the nearer your pin, the more you score.</p>'
      + '<ul>'
      + '<li>Tap or click the map to drop your pin, and again to move it. Drag to pan; pinch, scroll or use the <kbd>+</kbd> <kbd>−</kbd> buttons to zoom.</li>'
      + '<li>Press <strong>Lock in</strong> when you are happy. With two players, the first pin is hidden and the device is passed across.</li>'
      + '<li>A perfect pin is worth 5,000 points. The score falls away with distance: about 3,000 at 1,000 km, 1,800 at 2,000 km and next to nothing on the wrong continent.</li>'
      + '<li>The highest total after the last round wins.</li>'
      + '<li><strong>Hard mode</strong> hides the country and favours less famous places.</li>'
      + '<li>Keyboard: focus the map, nudge the pin with the arrow keys (<kbd>Shift</kbd> for bigger steps), zoom with <kbd>+</kbd> <kbd>-</kbd>, lock in with <kbd>Enter</kbd>.</li>'
      + '</ul>',
    start,
  });
})();
