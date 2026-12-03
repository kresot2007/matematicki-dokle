// Matematički Dokle: node server.js  ->  otvori http://localhost:3000 na projektoru
const http = require('http'), os = require('os'), fs = require('fs'), path = require('path');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000;
const THINK = 5, TIME = 30; // sekundi za razmišljanje (bez pisanja) pa sekundi za pisanje
const FAST = 5, NORMAL = 15; // bonus za brzinu (sekunde od otvaranja pisanja): do FAST ×1.2, do NORMAL ×1, kasnije ×0.8
const THINK_B = 3, TIME_B = 7; // brzopotezni bonus: ukupno 10 s (3 s razmišljanja + 7 s za odgovor)
const timing = q => (qType(q) === 'bonus' ? { think: THINK_B, time: q.time || TIME_B } : { think: THINK, time: TIME });
const speedMult = sec => (sec <= FAST ? 1.2 : sec <= NORMAL ? 1 : 0.8);
const PAL = ['#e53935', '#d81b60', '#8e24aa', '#5e35b1', '#3949ab', '#1e88e5', '#00acc1', '#00897b', '#43a047', '#7cb342', '#fdd835', '#ffb300', '#fb8c00', '#6d4c41', '#607d8b']; // 15 boja profila
// Karta: [godina, naziv, simbol, boja, slika (mapa portraits), zanimljivost]
const MS = [
  [-3000, 'Brojevi', '1', '#8d6e4b', null, 'Prvi zapisani brojevi pojavljuju se u Sumeru i Egiptu, otprilike prije 5000 godina.', 'Kost iz Ishanga stara je oko 20 000 godina i ima urezane crtice, možda jedan od prvih zapisa brojanja.', 'f'],
  [-1800, 'Babilon', '🕐', '#2f6fd6', null, 'Babilonci su računali u sustavu s bazom 60. Zato i danas sat ima 60 minuta.', 'Glinena pločica Plimpton 322 stara je oko 3800 godina i sadrži popis pitagorinih trojki.', 'f'],
  [-530, 'Pitagora', 'a²', '#d6322b', 'pitagora', 'Pripisuje mu se poučak o pravokutnom trokutu: a² + b² = c².', 'Pitagorejci su vjerovali da se svijet i glazba mogu opisati omjerima brojeva.', 'f'],
  [-300, 'Euklid', '△', '#e8731a', 'euklid', 'U djelu Elementi izgradio je geometriju iz nekoliko aksioma i dokaza.', 'Prema predaji, kralju Ptolemeju je rekao: Do geometrije nema kraljevskog puta.', 'q'],
  [-250, 'Arhimed', 'π', '#1e7a4a', 'arhimed', 'Približno je izračunao broj π, između 3,140 i 3,143.', 'Predaja kaže da je u kadi otkrio zakon uzgona i uzviknuo: Eureka!', 'f'],
  [820, 'Al-Hvarizmi', 'x', '#e2007a', 'alhvarizmi', 'Od njegova imena potječe riječ algoritam, a od naslova njegove knjige riječ algebra.', 'Latinska inačica njegova imena, Algoritmi, dala nam je riječ algoritam.', 'f'],
  [1202, 'Fibonacci', 'F', '#6c3fb5', 'fibonacci', 'U knjizi Liber abaci donio je u Europu indijsko-arapske brojke i niz 1, 1, 2, 3, 5, 8…', 'Njegov niz proizlazi iz zadatka o razmnožavanju zečeva.', 'f'],
  [1637, 'Descartes', 'y', '#8d6e4b', 'descartes', 'Uveo je koordinatni sustav koji povezuje algebru i geometriju.', 'Mislim, dakle jesam.', 'q'],
  [1687, 'Newton i Leibniz', '∫', '#2f6fd6', 'newton', 'Neovisno su razvili diferencijalni i integralni račun.', 'Newton: Ako sam vidio dalje, to je zato što stojim na ramenima divova.', 'q'],
  [1748, 'Euler', 'e', '#d6322b', 'euler', 'Zaslužan je za oznake poput e, π i i te za identitet e^(iπ) + 1 = 0.', 'Čak i nakon što je oslijepio, nastavio je stvarati diktirajući radove.', 'f'],
  [1936, 'Turing', '01', '#e8731a', 'turing', 'Turingov stroj opisao je što je računanje i postao temelj računala.', 'Turing: Vidimo tek malo unaprijed, ali vidimo mnogo toga što treba učiniti.', 'q'],
  [2026, 'Danas', '∞', '#7cb342', null, 'Danas matematika stoji iza računala, interneta, šifriranja i umjetne inteligencije.', 'Fermatov posljednji teorem, postavljen 1637., dokazan je tek 1994. godine.', 'f'],
];
const START = MS[0][0], END = MS[MS.length - 1][0];
const yearOf = sc => Math.min(END, START + sc); // sc = zbroj godina iz svih dobivenih kategorija
// Kategorije: što je odgovor rjeđi, to viša kategorija i veći pomak u godinama (n = naziv, y = godine, c = boja, i = ikona).
const TIERS = [
  { n: 'Linearna funkcija', y: 40, c: '#8d6e4b', i: "<svg viewBox='0 0 40 40'><path d='M9 6V32H34' fill='none' stroke='#f2eee3' stroke-width='2.5' stroke-linecap='round'/><path d='M11 29L31 11' fill='none' stroke='#ffd166' stroke-width='3.5' stroke-linecap='round'/></svg>" },
  { n: 'Pi', y: 110, c: '#2f6fd6', i: 'π' },
  { n: 'Eksponencijalna funkcija', y: 220, c: '#d6322b', i: 'e<sup>x</sup>' },
  { n: 'Faktorijel', y: 350, c: '#e8731a', i: 'n!' },
  { n: 'Matrica', y: 520, c: '#1e7a4a', i: "<svg viewBox='0 0 40 40'><path d='M14 8H9V32H14M26 8H31V32H26' fill='none' stroke='#f2eee3' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/><g fill='#ffd166'><circle cx='17' cy='15' r='2.6'/><circle cx='23' cy='15' r='2.6'/><circle cx='17' cy='25' r='2.6'/><circle cx='23' cy='25' r='2.6'/></g></svg>" },
  { n: 'Integral', y: 740, c: '#e2007a', i: '∫' },
  { n: 'Limes', y: 1000, c: '#6c3fb5', i: 'lim' },
];
// u: 0 = svi su dali isti odgovor, 1 = nitko drugi nije dao isti odgovor
const AVS = ['π', '∑', '√', '∫', '∞', '△', 'θ', 'Δ', 'φ', '≈', '÷', 'e']; // matematički avatari
const NEUTRAL = { k: 'neutral', n: 'Neutralni element', i: '0', c: '#4a5a63' };
const parseNum = t => { const x = String(t).trim().toLowerCase().replace(/\s+/g, '').replace(',', '.'); if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/.test(x)) return null; const v = parseFloat(x); return Number.isFinite(v) ? v : null; };
const qType = q => q.type || (q.correct ? 'bonus' : 'open');
const qInfo = q => { const type = qType(q), years = q.years || (type === 'risk' ? 200 : type === 'bonus' ? 150 : type === 'estimate' ? 300 : 0); return { type, years, numeric: !!q.numeric, penalty: type === 'risk' ? (q.penalty || Math.round(years / 2)) : 0 }; };
// Broj točnih decimala: -1 = krivi cijeli dio; zaokružena zadnja znamenka također se priznaje.
function decimalsRight(text, truth) {
  const t = String(text).trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$/.test(t)) return -1;
  const [ti, tf = ''] = t.split('.'), [ri, rf] = truth.split('.');
  if (ti !== ri) return -1;
  let d = 0; while (d < tf.length && tf[d] === rf[d]) d++;
  if (d < tf.length && tf.length <= rf.length - 1) { const n = rf.slice(0, tf.length), up = String(BigInt(n) + (rf[tf.length] >= '5' ? 1n : 0n)).padStart(n.length, '0'); if (tf === up) d = tf.length; }
  return d;
}
const digitFactor = d => (d >= 12 ? 1 : d >= 8 ? 0.85 : d >= 5 ? 0.65 : d >= 3 ? 0.45 : d >= 2 ? 0.3 : d >= 1 ? 0.15 : d === 0 ? 0.05 : 0);
const estFactor = e => (e <= 0.1 ? 1 : e <= 0.2 ? 0.75 : e <= 0.4 ? 0.5 : e <= 0.7 ? 0.25 : 0);
const tierOf = u => (u <= 0 ? -1 : u >= 1 ? 6 : Math.min(5, Math.floor(u / 0.17)));

// Pitanja: bez "correct" = što je odgovor rjeđi u sobi, to više bodova; s "correct" = točan odgovor + brzina.
// T('kat0 | kat1 | ... | kat6'): odgovori odvojeni zarezima; kategorije od najpoznatijih (Linearna funkcija) do najrjeđih (Limes).
// Poredak je prilagođen srednjoškolcima: što učenik prosječno zna ide u niže kategorije, a Limes su stvarno rijetki pojmovi.
const T = s => s.split('|').map(g => g.split(',').map(x => x.trim()).filter(Boolean));

const QUESTIONS = [
  { q: 'Navedi granu matematike.', cats: T(`
    algebra, geometrija, aritmetika |
    trigonometrija, analiza, statistika, vjerojatnost, planimetrija, stereometrija, matematika, skupovi, funkcije, nizovi, brojevi, jednadžbe, nejednadžbe, potencije, korijeni, razlomci, računanje, vjerojatnost i statistika |
    račun vjerojatnosti, kombinatorika, logika, matematička logika, analitička geometrija, teorija brojeva, geometrija u ravnini, geometrija u prostoru, matrice, derivacije, integrali, kompleksni brojevi, vektori, financijska matematika, linearno programiranje, analitička geometrija u ravnini, kombinatorika i vjerojatnost, racionalni brojevi, realni brojevi |
    matematička statistika, deskriptivna geometrija, matematička analiza, diferencijalni račun, integralni račun, primijenjena matematika, čista matematika, teorija skupova, matematička indukcija, nelinearno programiranje, geometrija prostora, linearna optimizacija |
    teorija igara, optimizacija, kriptografija, teorija kaosa, matematičko modeliranje, apstraktna algebra, diferencijalna geometrija, teorija vjerojatnosti, teorija kodiranja, računalna matematika, operacijska istraživanja, linearna algebra, teorija grafova, diferencijalne jednadžbe, numerička matematika, diskretna matematika |
    teorija grupa, funkcionalna analiza, teorija mjere, algebarska geometrija, teorija kategorija, dinamički sustavi, stohastika, harmonijska analiza, teorija polja, algebarska topologija, topologija, kompleksna analiza |
    teorija prstenova, analitička teorija brojeva, algebarska teorija brojeva, homološka algebra, ergodna teorija, teorija reprezentacija, kombinatorna geometrija, geometrijska topologija, tropska geometrija, nestandardna analiza, teorija modela, teorija dokaza, teorija izračunljivosti, teorija čvorova, hiperbolička geometrija, diofantska geometrija, Lieva algebra`) },
  { q: 'Navedi grčko slovo.', cats: T(`
    pi, alfa, alpha, beta, omega, delta, α, β, ω, δ, π |
    sigma, gama, gamma, lambda, teta, theta, fi, phi, mi, mu, epsilon, σ, γ, λ, θ, φ, μ, ε |
    ro, rho, tau, kapa, kappa, psi, eta, ksi, xi, hi, chi, zeta, ni, nu, ρ, τ, κ, ψ, η, ξ, χ, ζ, ν |
    ipsilon, upsilon, jota, iota, omikron, omicron, υ, ι, ο |
    digama, koppa |
    stigma |
    sampi, san, heta`) },
  { q: 'Što točnije napiši broj √2.', type: 'estimate', digits: true, answer: '1.414213562373095048801688', years: 300 },
  { q: 'Navedi geometrijski lik.', cats: T(`
    kvadrat, trokut, krug, pravokutnik |
    kružnica, romb, trapez, paralelogram, peterokut, šesterokut, elipsa, romboid, jednakokračni trokut, jednakostranični trokut |
    deltoid, jednakokračan trokut, jednakostraničan trokut, pravokutni trokut, osmerokut, četverokut, mnogokut, polukrug, zvijezda, sedmerokut, oval, zmaj, pravilni peterokut, pravilni šesterokut |
    deveterokut, deseterokut, dvanaesterokut, pentagram, raznostraničan trokut, jednakokračni trapez, pravokutni trapez, kružni isječak, kružni odsječak, pravilni mnogokut, poligon, tupokutni trokut, šiljastokutni trokut, heksagram, kružni vijenac, prsten, polukružnica, kružni luk, jednakokračni pravokutni trokut, pravilni osmerokut |
    tetivni četverokut, tangencijalni četverokut, lunula, jedanaesterokut, astroida, kardioida, spirala, pravilni deseterokut |
    vesica piscis, trinaesterokut, petnaesterokut, šesnaesterokut, Reuleauxov trokut, dvadeseterokut |
    Sierpińskijev trokut, Kochova pahuljica, arbelos, salinon, heptadekagon, ikozagon, Einsteinov šešir, Penroseov zmaj, Penroseova strelica, trikontagon, hektogon, Kochova krivulja, Pitagorino stablo`) },
  { q: 'Točno ili netočno: mjera unutarnjeg kuta pravilnog dvanaesterokuta iznosi 110°.', type: 'bonus', truth: false, years: 150 },
  { q: 'Navedi matematičara ili fizičara.', cats: T(`
    Einstein, Newton, Pitagora, Albert Einstein, Isaac Newton, Tesla, Nikola Tesla |
    Euklid, Arhimed, Galileo, Galilei, Hawking, Gauss, Euler, Pascal, Descartes, Curie, Marie Curie, Fibonacci, Kepler, Kopernik, Leibniz, Faraday, Bohr, Turing, Tales, Stephen Hawking, Carl Friedrich Gauss, Leonhard Euler, Blaise Pascal, Galileo Galilei, Johannes Kepler, Nikolaj Kopernik, Pythagoras, Archimedes, Euclid, Leonardo Fibonacci, René Descartes |
    Fermat, Maxwell, Planck, Ohm, Volta, Ampère, Boyle, Joule, Kelvin, Hooke, Heisenberg, Schrödinger, Ruđer Bošković, Bošković, Eratosten, Vieta, Thales, Aristotel, Demokrit, Sokrat, Platon, Edison, Thomas Edison, Alexander Graham Bell, Max Planck |
    Noether, Gödel, Boole, Napier, Hertz, Doppler, Coulomb, Lorentz, Torricelli, Huygens, Pauli, Fermi, Rutherford, Poincaré, Hamilton, Mandelbrot, Erdős, Cardano, Tartaglia, Alhvarizmi, Hipatija, Diofant, Apolonije, Ramanujan, Nash, von Neumann, Shannon, Riemann, Hilbert, Cantor, Lagrange, Laplace, Cauchy, Bernoulli, Feynman, Ptolemej, Taylor, L'Hôpital, Ada Lovelace, Alan Turing, Hipokrat, Katherine Johnson |
    Perelman, Wiles, Hardy, Weierstrass, Dedekind, Jacobi, Abel, Galois, Legendre, Zenon, Pappus, Brahmagupta, Lovelace, Babbage, Tao, Terence Tao, Mirzakhani, Kovalevskaja, Germain, Omar Hajjam, Aryabhata, Lobačevski, Bolyai, Kolmogorov, Grothendieck, Fourier, Dirac, Maclaurin, Rolle, Bolzano, Cavalieri, Srinivasa Ramanujan, Andrew Wiles, Emmy Noether, Kurt Gödel, John Nash, Paul Erdős |
    Ramsey, Banach, Tarski, Sierpiński, Peano, Russell, Whitehead, Frege, Conway, Dirichlet, Klein, Lie, Hermite, Minkowski, Lebesgue, Borel, Hausdorff, Brouwer, Wallis, Sylvester, Cayley, Bézout |
    Čebišev, Markov, Ljapunov, Zermelo, Kummer, Kronecker, Ulam, Selberg, Atiyah, Serre, Deligne, Langlands, Thurston, Smale, Milnor, Gromov, Zelmanov, Kontsevich, Witten, Okounkov, Scholze, Vijazovska, Birkhoff, Cartan, Wiener, Hadamard, Vinogradov, Hurwitz, Bombelli`) },
  { q: 'Koliko bridova ima kocka?', type: 'risk', options: ['8', '12', '16'], correct: '12', years: 200, penalty: 100 },
  { q: 'Navedi neki prost broj do 100.', cats: T(`
    2, 3, 5, 7 |
    11, 13, 17, 19 |
    23, 29, 31, 37 |
    41, 43, 47, 53 |
    59, 61, 67, 71, 73 |
    79, 83, 89 |
    97`) },
  { q: 'Što točnije napiši broj e.', type: 'estimate', digits: true, answer: '2.718281828459045235360287', years: 300 },
  { q: 'Koji je najmanji zajednički višekratnik brojeva 12 i 18?', type: 'bonus', numeric: true, answer: 36, years: 150, time: 10 },
  { q: 'Navedi formulu ili poučak.', cats: T(`
    Pitagorin poučak, Pitagorin teorem, kvadratna formula, a^2+b^2=c^2, a²+b²=c², površina kruga, opseg kruga, Talesov poučak, formula za rješavanje kvadratne jednadžbe, Pitagorina formula, površina kvadrata, opseg pravokutnika |
    Vietove formule, binomna formula, razlika kvadrata, kvadrat zbroja, kvadrat razlike, Heronova formula, sinusov poučak, kosinusov poučak, Euklidov poučak, Eulerov identitet, E=mc², e=mc^2, površina trokuta, volumen kocke, volumen kugle, opseg kvadrata, površina pravokutnika, osnovni trigonometrijski identitet, Ohmov zakon, Newtonovi zakoni, Arhimedov zakon, Talesov teorem, površina trapeza, volumen valjka, volumen stošca, volumen piramide, oplošje kocke, oplošje kvadra, aritmetička sredina, diskriminanta, F=ma, v=s/t, kamatni račun, Gaussova formula, zbroj prvih n prirodnih brojeva, formula za aritmetički niz, formula za geometrijski niz |
    Fermatov posljednji teorem, nejednakost trokuta, adicijski teoremi, složeni kamatni račun, poučak o obodnom i središnjem kutu, adicijske formule, formule dvostrukog kuta, logaritamska pravila, pravila potenciranja, derivacija umnoška, derivacija kvocijenta, pravilo lančane derivacije |
    Cauchy-Schwarzova nejednakost, Jensenova nejednakost, Bernoullijeva nejednakost, Stokesov teorem, Greenov teorem, teorem o divergenciji, Fubinijev teorem, Cayley-Hamiltonov teorem, Wilsonov teorem, Eulerov teorem, kineski teorem o ostacima, Dirichletov princip, Bézoutov identitet, Weierstrassov teorem, Stewartov poučak, Pickov teorem, Eulerova formula, Bayesov teorem, Bayesova formula, Moivreova formula, Eulerova poliedarska formula, Cramerovo pravilo, Newton-Leibnizova formula, osnovni teorem računa, Ptolemejev poučak, osnovni teorem algebre, Fermatov mali teorem, Cavalierijev princip, L'Hôpitalovo pravilo |
    Gödelovi teoremi o nepotpunosti, Banach-Tarskijev paradoks, Banachov teorem o fiksnoj točki, Brouwerov teorem o fiksnoj točki, Heine-Borelov teorem, Bolzano-Weierstrassov teorem, Hahn-Banachov teorem, Lagrangeov teorem o četiri kvadrata, Zeckendorfov teorem, Eisensteinov kriterij, Ramseyjev teorem, Parsevalova jednakost, Taylorov red, Taylorova formula, Lagrangeov teorem, Rolleov teorem, Bolzanov teorem, teorem o srednjoj vrijednosti, Menelajev poučak, Cevin poučak, Stirlingova formula |
    Stone-Weierstrassov teorem, Radon-Nikodymov teorem, teorem o dominiranoj konvergenciji, Arzelà-Ascolijev teorem, Gauss-Bonnetov teorem, Atiyah-Singerov teorem o indeksu, Riemann-Rochov teorem, teorem o prostim brojevima, Green-Taoov teorem, Burnsideova lema, Cauchyjeva integralna formula, Liouvilleov teorem, Rouchéov teorem, Montelov teorem |
    teorem o modularnosti, Riemannova hipoteza, Goldbachova slutnja, Collatzova slutnja, Poincaréova slutnja, Hodgeova slutnja, Langlandsov program`) },
  { q: 'Što je asocijativnost?', type: 'risk', options: ['a + b = b + a', '(a + b) + c = a + (b + c)', 'a · (b + c) = a·b + a·c'], correct: '(a + b) + c = a + (b + c)', years: 200, penalty: 100 },
  { q: 'Navedi neki iracionalan broj.', cats: T(`
    pi, π, e, korijen iz 2, √2, korijen od 2, koren iz 2, sqrt(2), sqrt 2, broj pi, broj e |
    korijen iz 3, √3, zlatni rez, fi, φ, korijen iz 5, √5, Eulerov broj, koren iz 3, koren iz 5, korijen od 3, zlatni omjer, Ludolfov broj |
    2π, π/2, korijen iz 6, korijen iz 7, korijen iz 8, korijen iz 10, √6, √7, √8, √10, kubni korijen iz 2, kubni korijen iz 3, π², π^2, Napierova konstanta, √2/2, 2√2 |
    ln 2, ln 3, log 2, log 3, srebrni rez, e^π, Gelfondova konstanta, korijen iz 11, √11, korijen iz 12, √12, korijen iz 13, √13, korijen iz 14, √14, korijen iz 15, √15, korijen iz 17, √17, korijen iz 18, √18, korijen iz 19, √19, korijen iz 20, √20, 1+√2, ln 10, log 5, ln 5, (1+√5)/2 |
    Apéryjeva konstanta, Liouvilleova konstanta, Champernowneova konstanta, plastična konstanta, 2^√2, sin 1, cos 1, korijen iz 21, √21, korijen iz 22, √22, korijen iz 23, √23, korijen iz 24, √24, korijen iz 26, √26, korijen iz 27, √27, korijen iz 28, √28, korijen iz 29, √29, korijen iz 30, √30, korijen iz 31, √31, korijen iz 32, √32, korijen iz 33, √33, korijen iz 34, √34, korijen iz 35, √35 |
    korijen iz 37, √37, korijen iz 38, √38, korijen iz 39, √39, korijen iz 40, √40, korijen iz 41, √41, korijen iz 42, √42, korijen iz 43, √43, korijen iz 44, √44, korijen iz 45, √45, korijen iz 46, √46, korijen iz 47, √47, korijen iz 48, √48, korijen iz 50, √50 |
    `) },
  { q: 'Ako je α = 37° i α i β su sukuti, koliko stupnjeva iznosi β?', type: 'bonus', numeric: true, answer: 143, years: 150, time: 10 },
  { q: 'Navedi krivulju ili funkciju.', cats: T(`
    parabola, kružnica, pravac, sinus, kosinus, linearna funkcija, kvadratna funkcija, tangens, x², x^2, sin x, cos x |
    kotangens, elipsa, korijen, apsolutna vrijednost, polinom, kubna funkcija, racionalna funkcija, sinusoida, konstantna funkcija, funkcija identiteta, potencijalna funkcija, kvadratni korijen, inverzna funkcija, trigonometrijska funkcija, periodična funkcija, hiperbola, eksponencijalna funkcija, logaritamska funkcija, ln, logaritam, e^x, ctg, recipročna funkcija, funkcija korijena, neparna funkcija, parna funkcija, bijekcija |
    arkus sinus, arkus kosinus, arkus tangens, spirala, Arhimedova spirala, Gaussova krivulja, normalna distribucija |
    traktrisa, brahistohrona, Besselova funkcija, beta funkcija, zeta funkcija, Riemannova zeta funkcija, funkcija pogreške, Dirichletova funkcija, Weierstrassova funkcija, Cantorova funkcija, Kochova krivulja, Peanova krivulja, Hilbertova krivulja, Lissajousova krivulja, epicikloida, hipocikloida, Bézierova krivulja, splajn, Descartesov list, Lambertova W funkcija, Möbiusova funkcija, Eulerova funkcija fi, lemniskata, kardioida, astroida, cikloida, lančanica, signum, sinus hiperbolni, kosinus hiperbolni, logistička funkcija, parametarska krivulja, logaritamska spirala, sigmoida, stožasti presjek, krivulja drugog reda, konika |
    Ackermannova funkcija, Thomaeova funkcija, Airyjeva funkcija, digama funkcija, poligama funkcija, Legendreov polinom, Čebiševljev polinom, Hermiteov polinom, Laguerreov polinom, eliptička funkcija, eliptička krivulja, theta funkcija, nefroida, Pascalov puž, Talbotova krivulja, krivulja zmaja, Sierpińskijeva krivulja, konhoida, cisoida, Agnesina krivulja, Cassinijev oval, Fermatova spirala, trohoida, gama funkcija, Heavisideova funkcija |
    dilogaritam, Hurwitzova zeta funkcija, Struveova funkcija, Whittakerova funkcija, Meijerova G-funkcija, hipergeometrijska funkcija, Mittag-Lefflerova funkcija, Fresnelov integral, Weierstrassova p-funkcija, Dedekindova eta funkcija, Kleinova kvartika, Maclaurinova trisektrisa |
    Weierstrassova sigma funkcija, Jacobijeva theta funkcija, Barnesova G-funkcija, Painlevéova transcendenta, Takagijeva krivulja, krivulja blancmange, Gosperova krivulja, Osgoodova krivulja, Mooreova krivulja, Lévyjeva C krivulja, Minkowskijeva upitnik funkcija, Conwayeva funkcija bazne 13`) },
  { q: 'Točno ili netočno: zbroj unutarnjih kutova 36-terokuta iznosi 3240°.', type: 'bonus', truth: false, years: 150, time: 10 },
  { q: 'Koliko dijagonala ima pravilni deseterokut?', type: 'risk', options: ['35', '27', '43'], correct: '35', years: 200, penalty: 100 },
  { q: 'Navedi geometrijsko tijelo.', cats: T(`
    kocka, kugla, valjak, stožac, piramida, kvadar, prizma |
    tetraedar, oktaedar, sfera, polukugla, cilindar, konus, trostrana prizma, četverostrana piramida, krnji stožac, krnja piramida, dodekaedar, ikozaedar, torus, lopta, trostrana piramida, pravilna trostrana piramida, četverostrana prizma, pravilni poliedar |
    paralelepiped, elipsoid, heksaedar, poliedar, Platonovo tijelo, romboedar, kuglin isječak, kuglin odsječak, kuglin sloj, kalota, kuglin pojas, rotacijsko tijelo, tesserakt, hiperkocka, uspravna prizma, kosa prizma, pravilna piramida, šesterostrana prizma, pravilna četverostrana piramida, poluvaljak, pravilna šesterostrana piramida |
    antiprizma, paraboloid, hiperboloid, trapezoedar, bipiramida, Arhimedovo tijelo, krnji tetraedar, sferoid, kuboktaedar, krnji ikozaedar, poluvalj |
    ikozidodekaedar, rombikuboktaedar, Keplerovo tijelo, mali zvjezdasti dodekaedar, Kepler-Poinsotovo tijelo, Johnsonovo tijelo, romboidni dodekaedar |
    veliki dodekaedar, veliki ikozaedar, snub kocka, snub dodekaedar, krnji kuboktaedar, krnji ikozidodekaedar |
    rombski triakontaedar, Catalanovo tijelo, Szilassijev poliedar, Császárov poliedar, Schönhardtov poliedar, Bricardov oktaedar, Gömböc, Steinmetzovo tijelo, Reuleauxov tetraedar, Meissnerovo tijelo, oloid, sphericon`) },
  { q: 'Točno ili netočno: postoji beskonačno mnogo prostih brojeva.', type: 'bonus', truth: true, years: 150 },
  { q: 'Navedi neki matematički simbol.', cats: T(`
    +, -, ×, *, ·, ÷, :, /, =, plus, minus, puta, podijeljeno, jednako, π, pi |
    <, >, ≤, ≥, ≠, %, √, ∞, (, ), x, y, korijen, beskonačno, postotak, manje, veće, različito, zagrada, !, faktorijel, °, stupanj, razlomačka crta, ^, potencija, kvadrat, x², ², apsolutna vrijednost |
    ∑, ∫, ≈, ±, ∈, ∉, ⊂, ∪, ∩, ∅, ∀, ∃, Δ, ∠, ⊥, ∥, suma, sigma, integral, približno, plus minus, element, unija, presjek, prazan skup, za svaki, postoji, delta, kut, okomito, paralelno, e, i, log, ln, sin, cos, tg, lim, ∆, ℕ, ℤ, ℚ, ℝ, ⇒, ⇔, ∧, ∨, ≅, ∼, α, β, θ, φ, ω, λ, lg, ctg, binom, n!, mod, skup realnih brojeva, skup prirodnih brojeva |
    ∂, ∇, ∝, ≡, ¬, ⊆, ⊇, ∮, ∏, parcijalna derivacija, nabla, proporcionalno, kongruentno, implikacija, ekvivalencija, konjunkcija, disjunkcija, negacija, podskup, umnožak, ℂ, ⌀, ⊄, ⊃ |
    ⊕, ⊗, ∘, ∴, ∵, ℵ, ∗, ⌊x⌋, ⌈x⌉, aleph, dakle, jer, tenzorski produkt, kompozicija |
    ⊢, ⊨, ⊤, ‰, ℏ, ℘, ℑ, ℜ, ∛, ∜, ≪, ≫, ⟨, ⟩, ∁, promil |
    ∭, ∯, ℶ, ⨁, ⨂, ⋈, ⊞, ⊠, trostruki integral`) },
  { q: 'Procijeni: koliko je 2^17?', type: 'estimate', answer: 131072, years: 300 },
  { q: 'Koji je od ponuđenih likova paralelogram?', type: 'risk', options: ['pravokutnik', 'četverokut', 'deltoid'], correct: 'pravokutnik', years: 200, penalty: 100 },
  { q: 'Navedi mjernu jedinicu.', hint: 'Samo mjerna jedinica, bez prefiksa (npr. ne "kilo" ili "mili").', cats: T(`
    metar, kilogram, litra, sekunda, gram, m, kg, l, s, g |
    minuta, sat, dan, stupanj, Celzijev stupanj, stupanj Celzija, tona, hektar, kvadratni metar, kubni metar, vat, njutn, volt, amper, džul, herc, kelvin, paskal, om, milja, mol, kalorija, godina, tjedan, metar u sekundi, n, j, w, v, a, hz, k, pa, ha, min, h, t, °c, metar kvadratni, kubični metar, kvadratni kilometar |
    inč, stopa, jard, funta, unca, kandela, radijan, bar, atmosfera, bit, bajt, konjska snaga, decibel, mjesec, farad, henri, tesla, kulon, lumen, luks, bekerel, simens, veber, ar |
    grej, sivert, katal, nautička milja, svjetlosna godina, astronomska jedinica, parsek, angstrem, galon, pinta, barel, hvat, lakat, jutro, oka, pedalj, palac, torr, milimetar žive, dioptrija, karat, elektronvolt, gon, lučna minuta, lučna sekunda |
    gaus, rad, rem, kiri, rendgen, nit, stilb, poaz, stoks, erg, dina, gal, bel, neper, mikron, fermi, barn, dalton, atomska jedinica mase |
    svjetlosna sekunda, Planckova duljina, Planckovo vrijeme, slug, poundal, ersted, maksvel, gilbert, baud |
    hartree, rydberg, stere, furlong, lanac, štap, liga, fathom, bušel, hogshead, stadij, tola, shaku, okka`) },
  { q: 'Točno ili netočno: volumen piramide jednak je V = B · h.', type: 'bonus', truth: false, years: 150 },
  { q: 'Navedi neki geometrijski pojam.', cats: T(`
    točka, pravac, kut, dužina, ravnina |
    polupravac, polumjer, promjer, radijus, opseg, površina, volumen, visina, dijagonala, simetrala, paralela, okomica, tetiva, tangenta, vrh, stranica, oplošje, obujam, duljina, ploha, brid, osnovka, osnovica, baza, plašt, krak, kvadrat, pravi kut, šiljasti kut, tupi kut, ispruženi kut, puni kut, mjera kuta, mnogokut, trokut, krug, kružnica, kocka, krakovi |
    sukladnost, sličnost, simetrija, os simetrije, središte, težište, ortocentar, opisana kružnica, upisana kružnica, vektor, koordinatni sustav, vanjski kut, unutarnji kut, susjedni kut, sukuti, vršni kutovi, srednjica, težišnica, hipotenuza, kateta, luk, kružni luk, isječak, sekanta, kutovi uz transverzalu, Talesova kružnica, vršni kut, nasuprotni kut, komplementarni kutovi, suplementarni kutovi, centralni kut, obodni kut, središnji kut, prostorna dijagonala, apotema, tijelo, poluravnina, skalarni umnožak, orijentirani kut, mjera luka, opisani kut, mreža tijela, presjek tijela, nacrt, tlocrt, bokocrt, kut između pravaca, kut pravca i ravnine, udaljenost točke od pravca |
    homotetija, translacija, rotacija, osna simetrija, središnja simetrija, refleksija, transformacija, izometrija, ortogonalna projekcija, projekcija, razmjer, omjer, Eulerov pravac, kružnica devet točaka, pripisana kružnica, normala, kolinearnost, konkurentnost, popločavanje, mozaik, konveksnost, vektorski umnožak, skalarni produkt, paralelogramsko pravilo, središnjica, kutna simetrala, simetrala dužine, srednjica trokuta, opisani četverokut, tetivni četverokut, kružni vijenac, polarni koordinatni sustav, kružni isječak, kružni odsječak |
    euklidski prostor, aksiom, postulat, Euklidovi aksiomi, Hilbertovi aksiomi, paralelni postulat, neeuklidska geometrija, eliptička geometrija, projektivna geometrija, fraktal, zakrivljenost, Möbiusova vrpca, Kleinova boca, Eulerova karakteristika, potencija točke, inverzija, afina transformacija |
    Gergonneova točka, Nagelova točka, Fermatova točka, Torricellijeva točka, Simsonov pravac, Steinerov pravac, Desarguesov teorem, Pascalov teorem, geodezik, mnogostrukost, pol i polara |
    Lemoineova točka, Brocardova točka, Morleyjev teorem, Napoleonov teorem, Miquelov teorem, Poncelet, Brianchonov teorem, Spiekerova kružnica, Gaussova zakrivljenost, afini prostor`) },
  { q: 'Kojem od ponuđenih skupova pripada broj {√3|2√3}?', type: 'risk', options: ['skupu prirodnih brojeva ℕ', 'skupu racionalnih brojeva ℚ', 'skupu iracionalnih brojeva 𝕀'], correct: 'skupu racionalnih brojeva ℚ', years: 200, penalty: 100 },
  { q: 'Navedi matematičku ili fizikalnu konstantu.', cats: T(`
    pi, π, e, c, brzina svjetlosti, g |
    ubrzanje sile teže, gravitacijsko ubrzanje, zlatni rez, fi, φ, Eulerov broj, i, imaginarna jedinica, Avogadrov broj, nula, jedan, gravitacijska konstanta, Avogadrova konstanta, Avogadro, ubrzanje, konstanta g |
    Planckova konstanta, Boltzmannova konstanta, korijen iz 2, korijen iz 3, plinska konstanta, Pitagorina konstanta, Coulombova konstanta, Faradayeva konstanta, Hubbleova konstanta, h, k, R, apsolutna nula, elementarni naboj, naboj elektrona, brzina zvuka |
    Eulerova konstanta, gama, konstanta fine strukture, Stefan-Boltzmannova konstanta, srebrni rez, Rydbergova konstanta, Euler-Mascheronijeva konstanta, Wienova konstanta, masa elektrona, masa protona, masa neutrona |
    Catalanova konstanta, Apéryjeva konstanta, Feigenbaumova konstanta, plastična konstanta, Josephsonova konstanta, Bohrov radijus |
    Khinčinova konstanta, Glaisher-Kinkelinova konstanta, Mertensova konstanta, Brunova konstanta, Kaprekarova konstanta, Liouvilleova konstanta, Champernowneova konstanta, Ramanujanova konstanta, Lévyjeva konstanta, Conwayeva konstanta, Gaussova konstanta |
    Erdős-Borweinova konstanta, Fransén-Robinsonova konstanta, Gauss-Kuzmin-Wirsingova konstanta, Prouhet-Thue-Morseova konstanta, Backhouseova konstanta, Viswanathova konstanta, Hafner-Sarnak-McCurleyeva konstanta, Sierpińskijeva konstanta, Dottiejeva konstanta`) },
  { q: 'Točno ili netočno: zbroj vanjskih kutova trokuta iznosi 180°.', type: 'bonus', truth: false, years: 150 },
  { q: 'Što točnije napiši broj π.', type: 'estimate', digits: true, answer: '3.141592653589793238462643', years: 300 },
];
// Vrste pitanja: (bez type) = rijetkost odgovora; 'bonus' = brzopotezni bonus, tvrdnja točno/netočno (truth: true/false), ukupno 10 s, bez bonusa za brzinu;
// 'risk' = igrač prvo odluči želi li riskirati, onda bira jedan od 3 ponuđena odgovora (options, correct), bez vremena; točno daje godine, netočno oduzima (penalty);
// 'estimate' = što bliža procjena, to više godina (answer).

const WORDS = 'nula jedan dva tri cetiri pet sest sedam osam devet deset jedanaest dvanaest'.split(' ');
const norm = s => {
  s = String(s).toLowerCase().normalize('NFD').replace(/(\p{L})[\u0300-\u036f]+/gu, '$1').replace(/đ/g, 'd')
    .replace(/,/g, '.').replace(/\s+/g, ' ').trim();
  const i = WORDS.indexOf(s);
  return i >= 0 ? String(i) : s;
};

// Svaki odgovor s popisa ima fiksnu kategoriju (indeks u TIERS); popis služi i kao dopušteni odgovori.
const HUB_PASS = process.env.HUB_PASS || '1235';
function prepQ(q) {
  if (!q.cats) return;
  q.cmap = new Map(); q.known = [];
  q.cats.forEach((g, t) => g.forEach(a => {
    const k = norm(a);
    if (q.cmap.has(k) && q.cmap.get(k) !== t) throw new Error('Dvostruki odgovor u različitim kategorijama: ' + a + ' (' + q.q + ')');
    q.cmap.set(k, t); q.known.push(a);
  }));
  q.ctok = [...q.cmap].map(([k, t]) => [k, t, toks(k)]);
}
QUESTIONS.forEach(prepQ);

// Blago prepoznavanje: tipfeleri se ne gledaju ovdje, nego nastavci riječi (kvadratna/kvadratne), redoslijed riječi i općenite riječi (funkcija, teorem, pravilni…).
const GEN = new Set(['funkcija', 'konstanta', 'jedinica', 'teorem', 'poucak', 'formula', 'tijelo', 'lik', 'broj', 'krivulja', 'zakon', 'nejednakost', 'identitet', 'slutnja', 'hipoteza', 'pravilni', 'pravilna', 'pravilno', 'slovo']);
function toks(s) { return norm(s).split(/[\s-]+/).filter(Boolean); }
function sameW(a, b) {
  if (a === b) return true;
  const m = Math.min(a.length, b.length);
  if (m < 4 || Math.abs(a.length - b.length) > 3) return false;
  let p = 0; while (p < m && a[p] === b[p]) p++;
  return p >= Math.max(4, m - 2);
}
function covers(small, big) { // svaka riječ iz small ima par u big, a neuparene riječi iz big su općenite
  const used = new Set();
  for (const w of small) { const j = big.findIndex((x, k) => !used.has(k) && sameW(w, x)); if (j < 0) return false; used.add(j); }
  return big.every((x, k) => used.has(k) || GEN.has(x));
}
function resolveAnswer(q, text) {
  const n = norm(text);
  if (q.cmap.has(n)) return n;
  const tt = toks(text);
  if (!tt.length || tt.every(w => GEN.has(w))) return null;
  let best = null, bt = 99;
  for (const [k, t, kt] of q.ctok) {
    if (!kt.length || t >= bt) continue;
    const cs = tt.filter(w => !GEN.has(w)), ck = kt.filter(w => !GEN.has(w)); // isti pojmovi bez općenitih riječi (teorem/poučak…)
    if (covers(tt, kt) || covers(kt, tt) || (cs.length && cs.length === ck.length && covers(cs, ck))) { best = k; bt = t; }
  }
  return best;
}

const rooms = new Map();
const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const newCode = () => {
  const A = 'ABCDEFGHJKLMNPRSTUVZ';
  let c;
  do { c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); } while (rooms.has(c));
  return c;
};
const board = r => [...r.players.values()].sort((a, b) => b.score - a.score);

function push(r) {
  const b = board(r), cur = QUESTIONS[r.i], qi = cur ? qInfo(cur) : null, aw = r.phase === 'final' ? awardsOf(r) : [];
  const tm = cur ? timing(cur) : { think: THINK, time: TIME }, now = Date.now(), risk = !!qi && qi.type === 'risk', yes = r.dec ? [...r.dec.values()].filter(Boolean).length : 0;
  const hm = {
    t: 'host', code: r.code, phase: r.phase, i: r.i, n: QUESTIONS.length, q: risk && r.phase === 'offer' ? undefined : cur && cur.q, hint: cur && cur.hint, key: r.key, appealDone: [...r.players.values()].filter(p => p.rej.length && p.appealed).length, appealNeed: [...r.players.values()].filter(p => p.rej.length).length, appealItems: r.appeals ? r.appeals.size : 0, qt: qi && qi.type, qinfo: qi, awards: aw.map(a => ({ icon: a.icon, n: a.n, name: a.p.name })),
    opts: risk && r.phase !== 'offer' ? cur.options : undefined, decided: r.dec ? r.dec.size : 0, riskYes: yes, rtotal: r.riskers ? r.riskers.size : 0,
    think: Math.max(0, r.openAt - now), left: Math.max(0, r.endsAt - now), time: tm.time, answered: r.answers.size, total: r.players.size, reveal: r.reveal,
    board: b.map(p => ({ id: p.pub, name: p.name, score: p.score, gained: p.gained, year: yearOf(p.score), gy: p.gained, col: p.col, av: p.av, tier: p.tier })),
  };
  send(r.host, hm);
  b.forEach((p, k) => {
    const risked = risk && r.riskers ? r.riskers.has(p.id) : false, dec = r.dec && r.dec.has(p.id) ? r.dec.get(p.id) : null;
    const showQ = cur && !(risk && (r.phase === 'offer' || (r.phase === 'q' && !risked)));
    send(p.ws, {
      t: 'me', phase: r.phase, name: p.name, q: showQ ? cur.q : undefined, hint: showQ && cur ? cur.hint : undefined, i: r.i, n: QUESTIONS.length, think: Math.max(0, r.openAt - now), left: Math.max(0, r.endsAt - now), thinkTot: tm.think * 1000, timeTot: tm.time * 1000,
      answered: r.answers.has(p.id), gained: p.gained, score: p.score, yr: yearOf(p.score), gy: p.gained, col: p.col, av: p.av, tier: p.tier, same: p.same, mult: p.mult, last: p.last, hist: p.hist, pop: p.pop, qt: qi && qi.type, qinfo: qi,
      risk: risk ? { decided: dec, risked } : null, opts: risk && r.phase === 'q' && risked ? r.opts.get(p.id).map(j => cur.options[j]) : undefined,
      awards: aw.filter(a => a.p === p).map(a => ({ icon: a.icon, n: a.n })), rank: k + 1, total: b.length,
      rej: r.phase === 'appeal' ? unresolved(r, p).map(x => ({ i: x.i, n: x.i + 1, q: QUESTIONS[x.i].q.slice(0, 48), text: x.text })) : undefined, appealed: p.appealed, fixed: r.phase === 'final' ? p.fixed : undefined, verdicts: r.phase === 'verdict' ? p.verdicts : undefined,
    });
  });
  pushHubs(r, hm); r.lastSeen = Date.now(); pushAdmin();
}

function startQ(r) {
  r.i++;
  r.reveal = null;
  clearTimeout(r.timer);
  r.players.forEach(p => { p.gained = 0; p.tier = -1; p.same = 0; p.mult = 1; p.last = ''; p.pop = null; });
  if (r.i >= QUESTIONS.length) {
    retro(r); r.players.forEach(p => { p.needA = unresolved(r, p).length > 0; p.appealed = !p.needA; });
    r.phase = [...r.players.values()].some(p => p.needA) ? 'appeal' : r.appeals.size ? 'review' : 'final'; return push(r);
  }
  const q = QUESTIONS[r.i], tm = timing(q);
  r.answers.clear(); r.dec = null; r.riskers = null; r.opts = null;
  if (qType(q) === 'risk') { r.phase = 'offer'; r.dec = new Map(); r.openAt = r.endsAt = Date.now(); return push(r); }
  r.phase = 'q'; r.openAt = Date.now() + tm.think * 1000; r.endsAt = r.openAt + tm.time * 1000;
  r.timer = setTimeout(() => reveal(r), (tm.think + tm.time) * 1000 + 300);
  push(r);
}

// rizično pitanje: nakon što su se svi odlučili (ili voditelj nastavi), pitanje dobivaju samo oni koji riskiraju
function openRisk(r) {
  if (r.phase !== 'offer') return;
  const q = QUESTIONS[r.i];
  r.riskers = new Set(); r.opts = new Map();
  r.players.forEach((p, id) => {
    if (r.dec.get(id) !== true) return;
    r.riskers.add(id);
    const idx = q.options.map((_, k) => k);
    for (let k = idx.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [idx[k], idx[j]] = [idx[j], idx[k]]; }
    r.opts.set(id, idx);
  });
  r.phase = 'q'; r.openAt = Date.now(); r.endsAt = r.openAt + 3600 * 1000; // rizik nema vremensko ograničenje
  if (r.riskers.size === 0) return reveal(r);
  push(r);
}

// prijave neprihvaćenih odgovora: anonimno se zbrajaju, voditelj ih pregledava u zasebnom tabu (/review)
function rvItems(r) { return r.appeals ? [...r.appeals.entries()].map(([id, a]) => ({ id, i: a.i, n: a.i + 1, q: QUESTIONS[a.i].q, text: a.text, count: a.count })) : []; }
function pushHubs(r, hm) {
  if (!r.hubs || !r.hubs.size) return;
  const ps = [...r.players.values()], rv = { items: rvItems(r), tiers: TIERS.map(t => ({ n: t.n, c: t.c })), need: ps.filter(p => p.needA).length, done: ps.filter(p => p.needA && p.appealed).length };
  const cur = QUESTIONS[r.i], isRisk = cur && qType(cur) === 'risk';
  const live = r.phase === 'q' && cur ? [...r.answers.entries()].map(([id, a]) => {
    const p = r.players.get(id), ty = qType(cur), k = cur.cmap ? cur.cmap.get(a.n) : undefined; let ok;
    if (ty === 'bonus') ok = cur.numeric ? parseNum(a.text) === Number(cur.answer) : (a.i === 0) === cur.truth; else if (ty === 'risk') ok = cur.options[a.i] === cur.correct;
    return { name: p ? p.name : '?', text: a.text, sec: Math.round((a.t - r.openAt) / 100) / 10, ok, tn: k != null ? TIERS[k].n : null, tc: k != null ? TIERS[k].c : null };
  }) : [];
  const waiting = r.phase === 'q' ? [...r.players.entries()].filter(([id]) => !r.answers.has(id) && (!isRisk || (r.riskers && r.riskers.has(id)))).map(([, p]) => p.name) : [];
  const kicked = r.kicked ? [...r.kicked.values()].map(p => ({ id: p.pub, name: p.name, score: p.score })) : [];
  const first = firstEditable(); r.hubs.forEach(h => send(h, { ...(hm || {}), t: 'hub', rv, live, waiting, kicked, first }));
}
const qList = () => QUESTIONS.map(q => { const ty = qType(q); return { type: ty, q: q.q, hint: q.hint || '', years: q.years || 0, time: q.time || 0, truth: q.truth !== false, numeric: !!q.numeric, answer: q.answer == null ? '' : String(q.answer), digits: !!q.digits, options: q.options ? q.options.slice() : ['', '', ''], correct: q.options ? Math.max(0, q.options.indexOf(q.correct)) : 0, penalty: q.penalty || 100, cats: q.cats ? q.cats.map(g => g.slice()) : Array.from({ length: TIERS.length }, () => []) }; });
function cleanQ(d) {
  const type = ['open', 'bonus', 'risk', 'estimate'].includes(d.type) ? d.type : 'open', text = String(d.q || '').trim().slice(0, 220);
  if (!text) throw new Error('Pitanje ne smije biti prazno.');
  const q = { q: text }, yrs = Math.max(0, Math.min(3000, Number(d.years) || 0));
  if (d.hint && String(d.hint).trim()) q.hint = String(d.hint).trim().slice(0, 140);
  if (type === 'open') {
    q.cats = Array.from({ length: TIERS.length }, (_, t) => ((d.cats && d.cats[t]) || []).map(x => String(x).trim().slice(0, 60)).filter(Boolean));
    if (!q.cats.some(g => g.length)) throw new Error('Dodaj barem jedan odgovor.');
  } else if (type === 'bonus') {
    q.type = 'bonus'; q.years = yrs || 150; q.time = Math.max(5, Math.min(60, Number(d.time) || 7));
    if (d.numeric) { const n = parseNum(d.answer); if (n === null) throw new Error('Točan odgovor mora biti broj.'); q.numeric = true; q.answer = n; } else q.truth = !!d.truth;
  } else if (type === 'risk') {
    const o = (d.options || []).map(x => String(x).trim().slice(0, 90)).filter(Boolean);
    if (o.length !== 3 || new Set(o).size !== 3) throw new Error('Upiši tri različita ponuđena odgovora.');
    q.type = 'risk'; q.options = o; q.correct = o[Math.max(0, Math.min(2, d.correct | 0))]; q.years = yrs || 200; q.penalty = Math.max(0, Math.min(3000, Number(d.penalty) || 100));
  } else {
    q.type = 'estimate'; q.years = yrs || 300;
    if (d.digits) { const a = String(d.answer).trim().replace(',', '.'); if (!/^[0-9]+[.][0-9]{3,}$/.test(a)) throw new Error('Za bodovanje po decimalama upiši broj s barem 3 decimale, npr. 3.14159.'); q.digits = true; q.answer = a; }
    else { const n = parseNum(d.answer); if (n === null) throw new Error('Točan odgovor mora biti broj.'); q.answer = n; }
  }
  prepQ(q); return q;
}
const DATA_DIR = process.env.DATA_DIR || __dirname, SAVED = path.join(DATA_DIR, 'questions-saved.json');
const plainQ = q => { const c = { ...q }; delete c.cmap; delete c.known; delete c.ctok; return c; };
function saveQuestions() { fs.writeFile(SAVED, JSON.stringify(QUESTIONS.map(plainQ), null, 1), () => {}); }
function setQuestions(list) { QUESTIONS.length = 0; list.forEach(q => { prepQ(q); QUESTIONS.push(q); }); }
// pitanja iz koda; spremljena pitanja (uređena u hubu) učitavaju se pri pokretanju i imaju prednost
const BUILTIN = JSON.parse(JSON.stringify(QUESTIONS.map(plainQ)));
const resetQuestions = () => setQuestions(JSON.parse(JSON.stringify(BUILTIN)));
let loadedSaved = false;
try {
  const arr = JSON.parse(fs.readFileSync(SAVED, 'utf8'));
  if (Array.isArray(arr) && arr.length && arr.every(q => q && typeof q.q === 'string')) { setQuestions(arr); loadedSaved = true; console.log('Učitana spremljena pitanja: ' + arr.length); }
} catch (e) { if (e.code !== 'ENOENT') { console.log('Spremljena pitanja nisu učitana (' + e.message + '), koristim ugrađena.'); resetQuestions(); } }
// kategorije prema Wikipediji (pregledi + poveznice na hr.wikipedia.org), pokreće se iz huba
const wikiCache = new Map(); let wikiJob = null, wikiPending = null;
let wikiErr = '', wikiFails = 0;
async function wikiJson(u) {
  if (typeof fetch !== 'function') { wikiErr = 'ovaj Node nema fetch (treba Node 18 ili noviji, trenutno ' + process.version + ')'; return undefined; }
  for (let k = 0; k < 4; k++) {
    try {
      const r = await fetch(u, { headers: { 'user-agent': 'DokleMatematika/1.0 (edukativni projekt za srednjoskolski matematicki kviz; Node ' + process.version + ')', 'accept': 'application/json' } });
      if (r.status === 404) return null;
      if (r.ok) { wikiFails = 0; return await r.json(); }
      wikiErr = 'Wikipedija je odgovorila HTTP ' + r.status; if (r.status === 429) await new Promise(x => setTimeout(x, 2000 * (k + 1)));
    } catch (e) { wikiErr = 'veza nije uspjela (' + ((e.cause && (e.cause.code || e.cause.message)) || e.message) + ')'; }
    await new Promise(x => setTimeout(x, 400 * (k + 1)));
  }
  wikiFails++; return undefined;
}
// pregledi zadnjih 60 dana: jedan upit dohvaća do 50 članaka odjednom (svojstvo pageviews na hr.wikipedia.org)
async function wikiBatch(terms) {
  const q = await wikiJson('https://hr.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageviews&pvipdays=60&titles=' + encodeURIComponent(terms.join('|')));
  if (q === undefined) { if (wikiFails >= 4) throw new Error('Wikipedija nije dostupna: ' + wikiErr); return; }
  const Q = (q && q.query) || {}, map = new Map(terms.map(t => [t, t]));
  (Q.normalized || []).forEach(x => { map.forEach((v, k) => { if (v === x.from) map.set(k, x.to); }); });
  (Q.redirects || []).forEach(x => { map.forEach((v, k) => { if (v === x.from) map.set(k, x.to); }); });
  const byTitle = new Map(Object.values(Q.pages || {}).map(pg => [pg.title, pg]));
  terms.forEach(t => {
    const pg = byTitle.get(map.get(t)); let out = null;
    if (pg && !('missing' in pg)) { const views = Object.values(pg.pageviews || {}).reduce((a, x) => a + (x || 0), 0); out = { views, links: 0, s: Math.log10(1 + views) }; }
    wikiCache.set(t, out);
  });
}
async function runWiki(mix, progress) {
  const list = qList(), rep = []; wikiFails = 0; wikiErr = '';
  const useful = a => /\p{L}{4,}/u.test(a), need = new Set();
  list.forEach(q => { if (q.type === 'open') q.cats.forEach(g => g.forEach(a => { if (useful(a) && !wikiCache.has(a)) need.add(a); })); });
  const arr = [...need], chunks = []; for (let i = 0; i < arr.length; i += 50) chunks.push(arr.slice(i, i + 50));
  let done = 0; progress(0, arr.length || 1);
  for (let i = 0; i < chunks.length; i += 3) { await Promise.all(chunks.slice(i, i + 3).map(async c => { await wikiBatch(c); done += c.length; progress(done, arr.length); })); }
  if (arr.length > 20 && ![...wikiCache.values()].some(v => v && v.views > 0)) throw new Error('Wikipedija nije vratila nijedan broj pregleda.');
  for (const q of list) {
    if (q.type !== 'open') continue;
    const items = []; q.cats.forEach((g, t) => g.forEach(a => items.push({ a, t })));
    const cand = items.filter(x => useful(x.a)); cand.forEach(x => { x.w = wikiCache.get(x.a); });
    const withW = cand.filter(x => x.w).sort((a, b) => b.w.s - a.w.s), cnt = Array(TIERS.length).fill(0); withW.forEach(x => cnt[x.t]++);
    let acc = 0; const lim = cnt.map(c => (acc += c));
    withW.forEach((x, k) => { const tw = lim.findIndex(l => k < l); x.n = Math.max(0, Math.min(TIERS.length - 1, Math.round((1 - mix) * x.t + mix * tw))); });
    items.forEach(x => { if (x.n == null) x.n = x.t; });
    q.cats = Array.from({ length: TIERS.length }, () => []); items.forEach(x => q.cats[x.n].push(x.a));
    items.filter(x => x.n !== x.t).forEach(x => rep.push({ q: q.q.slice(0, 40), a: x.a, from: x.t + 1, to: x.n + 1, v: x.w ? x.w.views : 0, l: 0 }));
  }
  return { list, rep };
}
// prvi indeks koji se još smije mijenjati: ne diramo pitanja soba koje su u igri
function firstEditable() {
  let f = 0;
  rooms.forEach(r => { if (r.phase !== 'lobby' && r.phase !== 'final') f = Math.max(f, r.i + 1); });
  return f;
}
function pushQs() {
  const tg = new Set(admins); rooms.forEach(r => r.hubs && r.hubs.forEach(h => tg.add(h)));
  const m = { t: 'qs', list: qList(), first: firstEditable() }; tg.forEach(w => send(w, m));
  rooms.forEach(push);
}
// izbacivanje i spajanje profila (hub)
function recheck(r) {
  if (r.phase === 'q' && r.players.size && r.answers.size >= (qType(QUESTIONS[r.i]) === 'risk' && r.riskers ? r.riskers.size : r.players.size) && (r.answers.size > 0 || (r.riskers && r.riskers.size === 0))) return reveal(r);
  if (r.phase === 'offer' && r.dec && r.players.size && r.dec.size >= r.players.size) return openRisk(r);
  push(r);
}
function dropPlayer(r, id) {
  r.players.delete(id); r.answers.delete(id);
  if (r.dec) r.dec.delete(id); if (r.riskers) r.riskers.delete(id); if (r.opts) r.opts.delete(id);
}
function kickPlayer(r, pub) {
  const e = [...r.players.entries()].find(([, p]) => p.pub === pub); if (!e) return;
  const [id, p] = e; (r.kicked = r.kicked || new Map()).set(id, p);
  send(p.ws, { t: 'kicked' }); p.ws = null; dropPlayer(r, id); recheck(r);
}
function mergePlayers(r, fromPub, intoPub) {
  if (fromPub === intoPub) return;
  const into = [...r.players.values()].find(p => p.pub === intoPub); if (!into) return;
  let fromId = null, from = null;
  for (const [id, p] of r.players) if (p.pub === fromPub) { fromId = id; from = p; }
  if (!from && r.kicked) for (const [id, p] of r.kicked) if (p.pub === fromPub) { fromId = id; from = p; }
  if (!from) return;
  into.score += from.score; into.limes += from.limes; into.na += from.na; into.rt += from.rt; into.risk += from.risk;
  const hm = new Map(); [...into.hist, ...from.hist].forEach(h => { const c = hm.get(h.qi); if (!c || h.y > c.y) hm.set(h.qi, h); });
  into.hist = [...hm.values()].sort((a, b) => a.qi - b.qi);
  from.rej.forEach(x => { if (!into.rej.some(y => y.i === x.i && y.k === x.k)) into.rej.push(x); });
  into.fixed = into.fixed.concat(from.fixed); into.appealed = into.appealed && from.appealed;
  if (r.players.has(fromId)) { const a = r.answers.get(fromId); if (a && !r.answers.has(into.id)) r.answers.set(into.id, a); send(from.ws, { t: 'kicked' }); from.ws = null; dropPlayer(r, fromId); }
  else if (r.kicked) r.kicked.delete(fromId);
  recheck(r);
}
// admin hub: popis svih aktivnih soba
const admins = new Set();
function roomsList() {
  return [...rooms.values()].map(r => ({ code: r.code, phase: r.phase, i: r.i, n: QUESTIONS.length, players: r.players.size, online: [...r.players.values()].filter(p => p.ws && p.ws.readyState === 1).length, host: !!(r.host && r.host.readyState === 1), created: r.created || 0 })).sort((a, b) => b.created - a.created);
}
function pushAdmin() { if (!admins.size) return; const list = roomsList(); const first = firstEditable(); admins.forEach(w => send(w, { t: 'rooms', list, first })); }
setInterval(() => { // makni sobe koje nitko ne koristi
  const now = Date.now(); let ch = false;
  rooms.forEach((r, c) => { const open = (r.host && r.host.readyState === 1) || [...r.players.values()].some(p => p.ws && p.ws.readyState === 1); if (!open && now - (r.lastSeen || 0) > 30 * 60000) { rooms.delete(c); ch = true; } });
  if (ch) pushAdmin();
}, 10 * 60000).unref();
function endAppeal(r) { r.phase = r.appeals && r.appeals.size ? 'review' : 'final'; push(r); }
// odgovori koje je igra odbila, koje igrač još nije prijavio i o kojima voditelj još nije odlučio
function unresolved(r, p) {
  return p.rej.filter(x => { const qd = QUESTIONS[x.i], id = x.i + '|' + x.k; return qd && !(qd.cmap && resolveAnswer(qd, x.text)) && !r.decided.has(id) && !p.reported.some(y => y.id === id); });
}
// naknadno dodjeljivanje bodova za odgovore koji su u međuvremenu priznati
function retro(r) {
  r.players.forEach(p => {
    const byQ = new Map();
    p.rej.forEach(x => { const qd = QUESTIONS[x.i], key = qd && qd.cmap ? resolveAnswer(qd, x.text) : null; if (!key) return; if (x.i >= r.i && (r.phase === 'offer' || r.phase === 'q')) return; const t = qd.cmap.get(key), cur = byQ.get(x.i); if (!cur || t > cur.t) byQ.set(x.i, { t, text: x.text }); });
    byQ.forEach((v, i) => {
      if (p.hist.some(h => h.qi === i && h.y > 0)) return; // na to je pitanje već dobio bodove
      if (p.fixed.some(f => f.qi === i)) return;
      const gain = TIERS[v.t].y;
      p.score += gain; if (v.t === TIERS.length - 1) p.limes++;
      const at = p.hist.findIndex(h => h.qi > i), e = { t: v.t, y: gain, c: TIERS[v.t].c, qi: i };
      if (at < 0) p.hist.push(e); else p.hist.splice(at, 0, e);
      p.fixed.push({ q: QUESTIONS[i].q.slice(0, 48), text: v.text, tn: TIERS[v.t].n, y: gain, qi: i });
    });
  });
}
function applyDecisions(r, decisions) {
  const review = r.phase === 'review';
  if (!review && !['offer', 'q', 'reveal', 'appeal'].includes(r.phase)) return;
  const done = new Set();
  (Array.isArray(decisions) ? decisions : []).forEach(d => {
    const id = String(d.id), a = r.appeals.get(id); if (!a) return;
    r.appeals.delete(id); r.decided.add(id); done.add(id);
    if (!d.ok) return;
    const t = Math.max(0, Math.min(TIERS.length - 1, d.tier | 0)), qd = QUESTIONS[a.i], k = norm(a.text);
    if (!qd.cmap || qd.cmap.has(k)) return;
    qd.cmap.set(k, t); qd.known.push(a.text); qd.ctok.push([k, t, toks(k)]);
    fs.appendFile(path.join(DATA_DIR, 'prihvaceni-odgovori.txt'), qd.q + '\t' + a.text + '\t' + TIERS[t].n + '\n', () => {});
  });
  if (review) { r.appeals.forEach((a, id) => r.decided.add(id)); r.appeals.clear(); } // neodlučeni se odbijaju
  retro(r);
  r.players.forEach(p => {
    p.verdicts = p.reported.map(x => {
      const qd = QUESTIONS[x.i], key = qd.cmap ? resolveAnswer(qd, x.text) : null, f = p.fixed.find(y => y.text === x.text);
      return { n: x.i + 1, q: qd.q.slice(0, 48), text: x.text, ok: !!key, tn: key ? TIERS[qd.cmap.get(key)].n : null, y: f ? f.y : 0 };
    });
    if (!review) p.reported.forEach(x => {
      if (!(done.has(x.id) || (r.decided.has(x.id) && !x.told))) return; if (x.told) return; x.told = true;
      const qd = QUESTIONS[x.i], key = qd.cmap ? resolveAnswer(qd, x.text) : null, f = p.fixed.find(y => y.text === x.text), pending = x.i >= r.i && (r.phase === 'offer' || r.phase === 'q');
      send(p.ws, { t: 'toast', text: key ? 'Odgovor «' + x.text + '» je priznat (' + TIERS[qd.cmap.get(key)].n + ')' + (f ? ': +' + f.y + ' god.' : pending ? '. Upiši ga ponovno.' : '.') : 'Odgovor «' + x.text + '» nije priznat.' });
    });
  });
  if (review) r.phase = 'verdict';
  push(r);
}

// nagrade na kraju igre
function awardsOf(r) {
  const ps = [...r.players.values()], out = [], top = board(r)[0];
  if (top && top.score > 0) out.push({ icon: '👑', n: 'Kralj dana', p: top });
  const fast = ps.filter(p => p.na >= 2).sort((a, b) => a.rt / a.na - b.rt / b.na)[0];
  if (fast) out.push({ icon: '⚡', n: 'Najbrži', p: fast });
  const orig = ps.filter(p => p.limes > 0).sort((a, b) => b.limes - a.limes)[0];
  if (orig) out.push({ icon: '💎', n: 'Najoriginalniji', p: orig });
  return out;
}

// uživo korekcija: ako više igrača u sobi da isti odgovor, taj je u toj sobi očito poznatiji pa mu se kategorija snižava
const repDrop = (c, total) => (c < 3 ? 0 : c / total >= 0.6 ? 2 : c / total >= 0.35 ? 1 : 0);
function reveal(r) {
  if (r.phase !== 'q') return;
  clearTimeout(r.timer);
  const q = QUESTIONS[r.i], qi = qInfo(q), total = r.players.size, groups = new Map(), est = [], stats = { right: 0, wrong: 0 };
  r.answers.forEach(a => {
    const g = groups.get(a.n) || { text: q.cmap && q.cmap.has(a.n) ? (q.known.find(k => norm(k) === a.n) || a.text) : a.text, count: 0 };
    g.count++; groups.set(a.n, g);
  });
  groups.forEach((g, n) => { if (q.cmap && q.cmap.has(n)) { g.base = q.cmap.get(n); g.t = Math.max(0, g.base - repDrop(g.count, total)); const T0 = TIERS[g.t]; g.tn = T0.n; g.tc = T0.c; g.down = g.base - g.t; } });
  r.players.forEach((p, id) => { p.pop = { ...NEUTRAL, sub: qi.type === 'risk' ? (r.riskers && r.riskers.has(id) ? 'Nisi odgovorio.' : 'Preskočio si rizik.') : 'Vrijeme je isteklo.' }; });
  r.answers.forEach((a, id) => {
    const p = r.players.get(id); if (!p) return;
    const sec = (a.t - r.openAt) / 1000, c = groups.get(a.n).count;
    p.mult = speedMult(sec); p.same = c; p.last = a.text; p.rt += sec; p.na++;
    let gain = 0, tier = -1, pop = NEUTRAL;
    if (qi.type === 'open') {
      if (q.cmap && q.cmap.has(a.n)) tier = groups.get(a.n).t; // kategorija prema poznatosti odgovora, snižena ako ga je u sobi dalo više igrača
      else { tier = tierOf(total <= 1 ? 1 : 1 - (c - 1) / (total - 1)); if (tier < 0) pop = { ...NEUTRAL, sub: 'Svi su dali isti odgovor.' }; }
      if (tier >= 0) { gain = Math.round(TIERS[tier].y * p.mult); pop = { k: tier === 6 ? 'limes' : 'tier', n: TIERS[tier].n, i: TIERS[tier].i, c: TIERS[tier].c }; const gd = groups.get(a.n); if (gd && gd.down) pop.sub = 'Ovaj je odgovor dalo ' + gd.count + ' igrača, pa je kategorija snižena.'; if (tier === 6) p.limes++; }
    } else if (qi.type === 'estimate') {
      let v, ans, e, f, sub;
      if (q.digits) { const d = decimalsRight(a.text, q.answer); e = 100 - d; f = digitFactor(d, a.text, q.answer); sub = 'Točnih decimala: ' + Math.max(0, d) + (d >= 0 ? '' : ' (cijeli dio nije točan)'); }
      else { v = parseNum(a.text); ans = Number(q.answer); e = Math.abs(v - ans) / Math.max(Math.abs(ans), 1e-9); f = estFactor(e); sub = 'Točno: ' + q.answer + ', ti: ' + a.text; }
      est.push({ name: p.name, av: p.av, col: p.col, val: a.text, err: e });
      p.mult = 1;
      if (f > 0) { gain = Math.round(qi.years * f); pop = { k: 'est', n: 'Procjena', i: '🎯', c: '#00acc1', sub }; } else pop = { ...NEUTRAL, sub };
    } else {
      const ok = qi.type === 'bonus' ? (q.numeric ? parseNum(a.text) === Number(q.answer) : (a.i === 0) === q.truth) : q.options[a.i] === q.correct;
      p.mult = 1; // bonus i rizik nemaju bonus za brzinu
      if (ok) { stats.right++; gain = qi.years; pop = qi.type === 'risk' ? { k: 'riskwin', n: 'Rizik se isplatio!', i: '🎲', c: '#e8731a' } : { k: 'bonus', n: 'Brzopotezni bonus!', i: '⚡', c: '#f5b301' }; }
      else { stats.wrong++; if (qi.type === 'risk') { gain = -qi.penalty; pop = { k: 'riskloss', n: 'Rizik nije uspio', i: '💥', c: '#a32626' }; } else pop = { ...NEUTRAL, sub: 'Netočno.' }; }
    }
    const before = p.score; p.score = Math.max(0, p.score + gain); p.gained = p.score - before;
    if (pop.k === 'riskloss' && p.gained === 0) pop = { ...pop, sub: 'Već si na početku puta, pa ne gubiš ništa.' };
    if (qi.type === 'risk') p.risk += p.gained;
    p.tier = tier; p.pop = pop; p.hist.push({ t: tier, y: p.gained, c: pop.c, qi: r.i });
  });
  r.reveal = {
    groups: [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 6), type: qi.type,
    correct: qi.type === 'estimate' ? (q.digits ? q.answer.slice(0, 17) + '…' : String(q.answer)) : qi.type === 'bonus' ? (q.numeric ? String(q.answer) : q.truth ? 'Točno' : 'Netočno') : (q.correct || null),
    stats: qi.type === 'bonus' || qi.type === 'risk' ? { right: stats.right, wrong: stats.wrong, none: (qi.type === 'risk' ? r.riskers.size : total) - r.answers.size, skipped: qi.type === 'risk' ? total - r.riskers.size : 0 } : null,
    est: est.sort((a, b) => a.err - b.err).slice(0, 3).map(e => ({ name: e.name, av: e.av, col: e.col, val: e.val })),
  };
  r.phase = 'reveal';
  retro(r);
  push(r);
}

const lev = (a, b) => {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
};
const isNum = s => /^[\d.\s-]+$/.test(s);
// Predlaže ispravak tipfelera: usporedba s "known" popisom, točnim odgovorom i odgovorima koje su drugi već dali.
function suggest(r, text) {
  const n = norm(text);
  if (n.length < 4 || isNum(n)) return null;
  const q = QUESTIONS[r.i];
  const cands = [...(q.known || []), ...(q.correct ? [q.correct] : []), ...[...r.answers.values()].map(a => a.text)];
  let best = null, bd = 99;
  for (const c of cands) {
    const cn = norm(c);
    if (cn === n) return null;
    if (isNum(cn)) continue;
    const d = lev(n, cn);
    if (d <= (n.length >= 8 ? 2 : 1) && d < bd) { bd = d; best = c; }
  }
  return best;
}

const MIME = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
function sendLogo(name, res, dir = 'logos') {
  for (const ext of Object.keys(MIME)) {
    const f = path.join(__dirname, dir, name + '.' + ext);
    if (fs.existsSync(f)) {
      res.setHeader('content-type', MIME[ext]); res.setHeader('cache-control', 'public,max-age=3600');
      fs.createReadStream(f).pipe(res); return true;
    }
  }
  return false;
}

const lanIp = () => {
  for (const l of Object.values(os.networkInterfaces()))
    for (const a of l) if (a.family === 'IPv4' && !a.internal) return a.address;
  return 'localhost';
};

const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&display=swap">';
const CSS = `:root{color-scheme:only light}*{box-sizing:border-box}body{margin:0;min-height:100vh;background-color:#0a1a20;background-image:linear-gradient(#ffffff0a 1px,transparent 1px),linear-gradient(90deg,#ffffff0a 1px,transparent 1px);background-size:34px 34px;color:#f2eee3;font:18px/1.4 Georgia,serif}
h1,h2{font-weight:normal;margin:0}
.fq{font-family:Fredoka,"Trebuchet MS",system-ui,sans-serif;font-weight:600}
.timer,#tl,#th{font-family:Fredoka,"Trebuchet MS",system-ui,sans-serif;font-weight:700;font-variant-numeric:tabular-nums}button{font:inherit;cursor:pointer;border:0;border-radius:10px;padding:.6em 1.2em;background:#ffd166;color:#12303a}
button:focus-visible,input:focus-visible{outline:3px solid #f2eee3;outline-offset:2px}
input{font:inherit;width:100%;padding:.6em;border-radius:10px;border:2px solid #f2eee3;background:transparent;color:inherit}
.dim{opacity:.7}.chalk{color:#ffd166}.pink{color:#ef8fa8}
.lg{display:inline-flex;flex-direction:column;align-items:flex-start;transform:rotate(-2deg);font-family:"Trebuchet MS",system-ui,sans-serif;font-weight:900;line-height:1;margin:0 0 1em}
.lg i{font-style:normal;font-size:.9em;color:#ffd166;margin:0 0 .25em .3em}
.lg b{font-size:2.4em;letter-spacing:-.04em;background:#ffd166;color:#000;padding:.08em .22em .14em;border:.05em solid #000;border-radius:.1em;box-shadow:inset 0 0 0 .05em #ffd166,inset 0 0 0 .08em #000,.12em .12em 0 #000}
.lgl{display:inline-block;text-decoration:none;color:inherit;border-radius:8px}.lgl:focus-visible{outline:3px solid #f2eee3;outline-offset:6px}
.panel{padding:1.2em 1.3em;border:3px solid #f2eee3;border-radius:6px;background:#ffffff0d;box-shadow:inset 0 0 0 5px #0a1a20,inset 0 0 0 6.5px #f2eee3}`;

const HOST = `<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="only light">${FONTS}
<title>Matematički Dokle</title><style>${CSS}
[hidden]{display:none!important}
.hdr,#app{position:relative;z-index:1;max-width:1500px;margin:0 auto}.hdr{padding:3vh 4vw 0}.hdr .lg{font-size:1.5rem;margin:0}#app{padding:2vh 4vw 4vh}
.game .hdr{padding-top:1.2vh;padding-left:1.5vw}.game .hdr .lg{font-size:.9rem}
.syms{position:fixed;inset:0;overflow:hidden;z-index:0;pointer-events:none}.sym{position:absolute;font-family:Georgia,serif;line-height:1;opacity:.22;user-select:none}
.code{font-size:clamp(3rem,10vh,6rem);line-height:1;letter-spacing:.2em;color:#ffd166;margin-top:.3em}
#qr{background:#fff;padding:14px;border-radius:12px;display:inline-block}
.lobby{display:grid;grid-template-columns:1fr auto 1fr;gap:3vw;align-items:center}
.qrcol{text-align:center}.foot{margin-top:2vh}.url{font-size:clamp(1rem,2.6vh,1.5rem);margin:1.4vh 0 0;word-break:break-all}
.players{justify-self:end;width:min(22rem,100%);max-height:68vh;display:flex;flex-direction:column}
.players h2{font-size:1.5rem;margin:0 0 .7em}.count{color:#ffd166;font-size:1.8em;margin-left:.3em}
.plist{overflow:auto;display:grid;gap:10px;padding:2px}
.pl{display:flex;align-items:center;gap:12px;font-size:1.15rem}
.av{position:relative;width:44px;height:44px;flex:none;border-radius:50%;border:3px solid #f2eee3;box-shadow:inset 0 0 0 3px #00000040;display:inline-flex;align-items:center;justify-content:center;font:900 1.2rem/1 "Trebuchet MS",system-ui,sans-serif}
.av.lead::before{content:"👑";position:absolute;top:-17px;left:50%;transform:translateX(-50%) rotate(-10deg);font-size:18px;line-height:1}
.bar2{display:flex;justify-content:space-between;align-items:center;gap:.8em;margin:.35em 0}.tchip{border-radius:99px;padding:.15em .8em;font-weight:700;font-size:.85em;color:#fff;white-space:nowrap}
.bar{display:grid;grid-template-columns:minmax(6rem,38%) 1fr;gap:.8em;align-items:center;margin:.3em 0}.bar i{display:block;height:1.1rem;background:#8ecae6;border-radius:6px;min-width:6px}.bar.ok i{background:#ffd166}
.lb div{display:flex;justify-content:space-between;align-items:center;gap:.6em;padding:.3em 0;border-bottom:1px dashed #ffffff40}
.lb .pl{flex:1;min-width:0;gap:10px;font-size:1rem}.lb .av{width:34px;height:34px;font-size:1rem}.nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.yr{white-space:nowrap;font-size:.9rem;text-align:right}
.timer{font-size:clamp(2.5rem,7vh,4rem);color:#ffd166;line-height:1}
#stage{position:relative;z-index:1;display:grid;grid-template-columns:minmax(0,1fr) 19rem;gap:1.2vh 1.2vw;padding:1vh 1.5vw 1vh;align-items:start}
.qwrap{grid-column:1;grid-row:1}.rank{grid-column:2;grid-row:1}
.qwrap{overflow:hidden;padding:2px}
.qf{display:grid;grid-template-columns:minmax(0,1fr) minmax(9rem,14rem);gap:2vw;align-items:center;max-height:30vh;overflow:hidden}.qf.one{grid-template-columns:1fr}
.qf h1{font-size:clamp(1.4rem,3.6vh,2.6rem);line-height:1.15;margin:.1em 0 0}.qf p{margin:0 0 .3em}
.qf.drop{animation:drop .8s cubic-bezier(.2,.9,.3,1.15)}
@keyframes drop{from{transform:translateY(-130%);opacity:0}to{transform:none;opacity:1}}
.qside{text-align:center}
#map{grid-column:1/-1;grid-row:2;width:100%;height:auto;max-height:62vh;display:block}
.rank{max-height:30vh;overflow:auto}.rank h2{font-size:1.2rem;margin:0 0 .4em}
.gain text{animation:gain 4s ease-out forwards}
@keyframes gain{0%{opacity:0}15%{opacity:1}100%{opacity:0}}
.rank.fin{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(52rem,94vw);max-height:90vh;z-index:2;animation:slideIn 1s cubic-bezier(.2,.9,.25,1)}
.rank.fin h2{font-size:1.9rem;text-align:center;margin-bottom:.6em}
.rank.fin .lb .pl{font-size:1.25rem}.rank.fin .lb .av{width:44px;height:44px;font-size:1.2rem}.rank.fin .yr{font-size:1.1rem}
.rank.fin .lb div:nth-child(1) .nm{color:#ffd166}.rank.fin .lb div:nth-child(2) .nm{color:#dfe6ea}.rank.fin .lb div:nth-child(3) .nm{color:#e0a070}
#stage.final::before{content:"";position:fixed;inset:0;background:#000b;animation:fade .8s}
@keyframes slideIn{from{transform:translate(calc(-50% + 70vw),-50%) scale(.85);opacity:.3}to{transform:translate(-50%,-50%) scale(1);opacity:1}}
@keyframes fade{from{opacity:0}to{opacity:1}}
.rib{display:inline-block;margin:0 0 .4em;padding:.15em .8em;border-radius:99px;font:700 .85rem "Trebuchet MS",system-ui,sans-serif;background:var(--rc,#ffffff22);color:#fff}
.qf.qt-bonus{--rc:#b88a00;border-color:#f5b301;box-shadow:inset 0 0 0 5px #0a1a20,inset 0 0 0 6.5px #f5b301;background:linear-gradient(135deg,#f5b30126,#ffffff0d)}
.qf.qt-risk{--rc:#c25a10;border-color:#e8731a;box-shadow:inset 0 0 0 5px #0a1a20,inset 0 0 0 6.5px #e8731a;background:repeating-linear-gradient(45deg,#e8731a1c 0 14px,#0000 14px 28px),#ffffff0d}
.qf.qt-estimate{--rc:#00838f;border-color:#00acc1;box-shadow:inset 0 0 0 5px #0a1a20,inset 0 0 0 6.5px #00acc1;background:repeating-linear-gradient(90deg,#00acc122 0 2px,#0000 2px 24px),#ffffff0d}
.awl{display:grid;gap:.35em;margin:0 0 1em;font-size:1.05rem;text-align:center}.chips2{display:flex;gap:1.2em;flex-wrap:wrap;margin-top:.5em;font-size:1.1rem}.estl{display:grid;gap:.5em;margin-top:.5em}
.podium{display:flex;align-items:flex-end;justify-content:center;gap:14px;margin:.4em 0 1em}
.pcol{flex:1;max-width:11rem;text-align:center}.pcol .av{width:64px;height:64px;font-size:1.8rem;margin:0 auto .4em}
.pn{font-weight:700;font-size:1.15rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.py{font-size:.95rem;opacity:.8;margin-bottom:.4em}
.pbk{border-radius:10px 10px 0 0;font:900 2.2rem/1 "Trebuchet MS",system-ui,sans-serif;padding-top:.3em;color:#0a1a20;animation:rise 1.1s .5s ease-out both}
.p1 .pbk{height:130px;background:#ffd166}.p2 .pbk{height:96px;background:#dfe6ea}.p3 .pbk{height:72px;background:#e0a070}
@keyframes rise{from{height:0;opacity:0}}
.awc{display:grid;grid-template-columns:repeat(auto-fit,minmax(12rem,1fr));gap:10px;margin:0 0 1em}
.aw2{display:flex;align-items:center;gap:10px;background:#ffffff10;border-radius:12px;padding:.5em .8em;font-size:.95rem}.ai{font-size:1.8rem}
.optl{display:grid;gap:.3em;margin-top:.5em;font-size:1.1rem}
.goh{display:inline-block;text-decoration:none;background:#ffd166;color:#12303a;padding:.6em 1.6em;border-radius:10px;font-size:1.15rem}.goh:focus-visible{outline:3px solid #f2eee3;outline-offset:3px}
#nb{position:fixed;right:2vw;bottom:2vh;z-index:5;width:auto}
@media(max-width:1000px){.lobby{grid-template-columns:1fr}.players{justify-self:center}#stage{grid-template-columns:1fr}.qwrap,.rank,#map{grid-column:1;grid-row:auto}.rank{max-height:none}}
.fr{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;margin:0 .15em;line-height:1.15}.fr i{font-style:normal;border-bottom:.08em solid currentColor;padding:0 .2em}.fr b{font-weight:inherit;padding:0 .2em}.hnt{display:block;font-size:.5em;font-weight:400;opacity:.8;margin-top:.4em;font-family:"Trebuchet MS",system-ui,sans-serif}
@media(prefers-reduced-motion:reduce){.qf.drop,.gain text,.rank.fin,#stage.final::before,.pbk{animation:none}}</style>
<div class="syms" aria-hidden="true">@@SYMS@@</div>
<div class="hdr"><a class="lgl" href="/" onclick="return confirm('Napustiti igru? Soba će se zatvoriti.')"><div class="lg"><i>Matematički</i><b>Dokle?</b></div></a></div>
<div id="stage" hidden><div class="qwrap"><div id="qf" class="qf panel"></div></div>
<svg id="map" viewBox="0 0 1500 560" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Karta razvoja matematike kroz povijest"><g id="bgm"></g>
<path id="road" d="M60 400 C250 280 400 280 550 360 S850 440 1000 340 S1300 260 1440 300" fill="none" stroke="#26525f" stroke-width="34" stroke-linecap="round"/>
<path d="M60 400 C250 280 400 280 550 360 S850 440 1000 340 S1300 260 1440 300" fill="none" stroke="#f2eee3" stroke-opacity=".5" stroke-width="3" stroke-dasharray="14 12" stroke-linecap="round"/>
<g id="ms"></g><g id="lns"></g><g id="pls"></g></svg>
<aside id="rank" class="rank panel"></aside></div>
<div id="app"><p>Povezivanje…</p></div>
<button id="nb" hidden onclick="next()"></button>
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
<script>
const $=document.getElementById('app'),stage=document.getElementById('stage'),qf=document.getElementById('qf'),rank=document.getElementById('rank'),nb=document.getElementById('nb'),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let ws,S,base,qrNode,tick,built=false,dropKey='',road,L,raf=0,t0=0,DUR=1400;
const NS='http://www.w3.org/2000/svg',PAL=${JSON.stringify(PAL)},AVS=${JSON.stringify(AVS)},PL={};
const colOf=c=>PAL[c]||PAL[0];
const ink=c=>{const n=parseInt(c.slice(1),16);return ((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>150?'#111':'#fff';};
const ini=n=>esc((Array.from(n)[0]||'?').toUpperCase());
const sym=(a,n)=>esc((Array.from(n)[0]||'?').toUpperCase());
const av=(n,c,a,lead)=>'<span class="av'+(lead?' lead':'')+'" style="background:'+colOf(c)+';color:'+ink(colOf(c))+'">'+sym(a,n)+'</span>';
const fq=(t,h)=>esc(t).replace(/[{]([^|}]+)[|]([^}]+)[}]/g,'<span class="fr"><i>$1</i><b>$2</b></span>')+(h?'<span class="hnt">'+esc(h)+'</span>':'');
const rib=()=>S.qt==='bonus'?'⚡ Brzopotezni bonus · točno +'+S.qinfo.years+' god.':S.qt==='risk'?'🎲 Rizik · točno +'+S.qinfo.years+', netočno −'+S.qinfo.penalty+' god.':S.qt==='estimate'?'🎯 Procjena · što bliže, to više godina':'';
const yf=y=>{y=Math.round(y);return y<0?(-y)+'. pr. Kr.':y+'.';};
// Karta: [godina, naziv, simbol, boja, ime datoteke slike u mapi portraits (ili null)]. Prva i zadnja godina moraju odgovarati START i END na poslužitelju.
const MS=${JSON.stringify(MS)};
const frac=y=>{if(y<=MS[0][0])return 0;for(let i=0;i<MS.length-1;i++){if(y<=MS[i+1][0])return(i+(y-MS[i][0])/(MS[i+1][0]-MS[i][0]))/(MS.length-1);}return 1;};
fetch('/api/info').then(r=>r.json()).then(i=>{
  base=/^(localhost|127\\.)/.test(location.hostname)?'http://'+i.ip+':'+location.port:location.origin;
  ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host);
  const wantRoom=new URLSearchParams(location.search).get('room');
  ws.onopen=()=>ws.send(JSON.stringify({t:'host',code:wantRoom}));
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==='closed'){stage.hidden=true;$.hidden=false;$.innerHTML='<p>Voditelj je zatvorio ovu sobu.</p>';return;}if(m.t==='host'){if(m.code&&wantRoom!==m.code){try{history.replaceState(null,'','/host?room='+m.code);}catch(x){}}m.openAt=Date.now()+m.think;m.endsAt=Date.now()+m.left;S=m;draw();}};
  ws.onclose=()=>{stage.hidden=true;$.hidden=false;$.innerHTML='<p>Veza prekinuta. Osvježi stranicu.</p>';};
});
const next=()=>ws&&ws.send(JSON.stringify({t:'next'}));
addEventListener('keydown',e=>{if(e.code==='Space'){e.preventDefault();next();}});
const lb=(n,from=0)=>'<div class="lb">'+S.board.slice(from,n).map((p,k)=>'<div><span class="pl">'+av(p.name,p.col,p.av,k+from===0&&p.score>0)+'<span class="nm">'+(k+from+1)+'. '+esc(p.name)+'</span></span><span class="yr">'+yf(p.year)+(p.gy?'<br><span class="'+(p.gy<0?'pink':'chalk')+'">'+(p.gy<0?'−':'+')+Math.abs(p.gy)+'</span>':'')+'</span></div>').join('')+'</div>';
function buildMap(){
  road=document.getElementById('road');L=road.getTotalLength();const n=MS.length,d=road.getAttribute('d'),P=MS.map((m,i)=>road.getPointAtLength(i/(n-1)*L)),
    SY=['π','∑','√','∫','∞','≈','Δ','θ'],F='font-family="Trebuchet MS,system-ui,sans-serif"';
  let bg='';
  for(let k=0;k<12;k++)bg+='<text x="'+(40+(k*127)%1420)+'" y="'+(110+(k*89)%380)+'" font-size="70" fill="#f2eee3" opacity=".05" font-family="Georgia,serif">'+SY[k%8]+'</text>';
  bg+='<path d="'+d+'" fill="none" stroke="#08181d" stroke-width="46" stroke-linecap="round" opacity=".55"/>';
  document.getElementById('bgm').innerHTML=bg;
  document.getElementById('ms').innerHTML=MS.map((m,i)=>{const p=P[i];
    return '<g transform="translate('+p.x+','+p.y+')"><clipPath id="cp'+i+'"><circle r="31"/></clipPath><circle r="35" fill="'+m[3]+'" stroke="#f2eee3" stroke-width="5"/><text text-anchor="middle" dy=".35em" font-size="'+(m[2].length>2?20:28)+'" font-weight="900" fill="#fff" font-family="Georgia,serif">'+m[2]+'</text>'
      +(m[4]?'<image href="/portrait/'+m[4]+'" x="-31" y="-31" width="62" height="62" preserveAspectRatio="xMidYMid slice" clip-path="url(#cp'+i+')" onerror="this.remove()"/>':'')
      +'<text y="64" text-anchor="middle" font-size="19" font-weight="900" fill="#f2eee3" stroke="#0a1a20" stroke-width="4" paint-order="stroke" '+F+'>'+m[1]+'</text><text y="85" text-anchor="middle" font-size="15" fill="#f2eee3" fill-opacity=".75" stroke="#0a1a20" stroke-width="3" paint-order="stroke" '+F+'>'+yf(m[0])+'</text></g>';}).join('');
  built=true;
}
function paint(s){s.g.setAttribute('transform','translate('+s.x+','+s.y+')');s.ln.setAttribute('x1',s.x);s.ln.setAttribute('y1',s.y);s.ln.setAttribute('x2',s.px);s.ln.setAttribute('y2',s.py);s.dot.setAttribute('cx',s.px);s.dot.setAttribute('cy',s.py);}
function step(ts){if(!t0)t0=ts;const k=Math.min(1,(ts-t0)/DUR),e=1-Math.pow(1-k,3);
  for(const id in PL){const s=PL[id];s.x=s.sx+(s.tx-s.sx)*e;s.y=s.sy+(s.ty-s.sy)*e;s.px=s.spx+(s.tpx-s.spx)*e;s.py=s.spy+(s.tpy-s.spy)*e;paint(s);}
  raf=k<1?requestAnimationFrame(step):0;}
function go(){for(const id in PL){const s=PL[id];s.sx=s.x;s.sy=s.y;s.spx=s.px;s.spy=s.py;}
  t0=0;cancelAnimationFrame(raf);DUR=matchMedia('(prefers-reduced-motion:reduce)').matches?1:1400;raf=requestAnimationFrame(step);}
// Igrači su kružići iznad ceste, složeni u lepezu iznad skupine; crtica vodi do njihove točke na cesti.
function updMap(){
  const lns=document.getElementById('lns'),pls=document.getElementById('pls'),a=S.board.map(p=>({p,f:frac(p.year)})).sort((x,y)=>x.f-y.f||x.p.id-y.p.id),bins={};
  a.forEach(o=>{const b=Math.floor(o.f*L/90);(bins[b]=bins[b]||[]).push(o);});
  for(const b in bins){const m=bins[b],fc=m.reduce((t,o)=>t+o.f,0)/m.length,c=road.getPointAtLength(fc*L),PER=7;
    m.forEach((o,k)=>{const row=Math.floor(k/PER),inRow=Math.min(PER,m.length-row*PER),i=k%PER,q=road.getPointAtLength(o.f*L);
      o.tx=c.x+(i-(inRow-1)/2)*34;o.ty=c.y-64-Math.min(row,5)*36;o.tpx=q.x;o.tpy=q.y;});}
  a.forEach(o=>{
    let s=PL[o.p.id];
    if(!s){const c=colOf(o.p.col),g=document.createElementNS(NS,'g'),ln=document.createElementNS(NS,'line'),dot=document.createElementNS(NS,'circle');
      g.innerHTML='<title></title><circle r="15" fill="'+c+'" stroke="#f2eee3" stroke-width="3"/><text text-anchor="middle" dy=".36em" font-size="15" font-weight="900" fill="'+ink(c)+'" font-family="Trebuchet MS,system-ui,sans-serif">'+sym(o.p.av,o.p.name)+'</text><text class="crown" y="-23" text-anchor="middle" font-size="20" opacity="0">👑</text><g class="gain"></g>';
      ln.setAttribute('stroke',c);ln.setAttribute('stroke-width','2');ln.setAttribute('stroke-opacity','.8');
      dot.setAttribute('r','5');dot.setAttribute('fill',c);dot.setAttribute('stroke','#f2eee3');dot.setAttribute('stroke-width','2');
      lns.appendChild(ln);lns.appendChild(dot);pls.appendChild(g);
      s=PL[o.p.id]={g,ln,dot,x:o.tx,y:o.ty,px:o.tpx,py:o.tpy};paint(s);}
    s.tx=o.tx;s.ty=o.ty;s.tpx=o.tpx;s.tpy=o.tpy;
    s.g.firstChild.textContent=o.p.name;
    s.g.querySelector('.gain').innerHTML=S.phase==='reveal'&&o.p.gy!==0?'<text y="-48" text-anchor="middle" font-size="17" font-weight="900" fill="'+(o.p.gy<0?'#ef8fa8':'#ffd166')+'">'+(o.p.gy<0?'−':'+')+Math.abs(o.p.gy)+'</text>':'';
    s.g.querySelector('.crown').setAttribute('opacity',o.p.score>0&&o.p.score===S.board[0].score?1:0);
  });
  go();
}
function finalHtml(){
  const b=S.board.slice(0,3),ord=[1,0,2],cl=['p2','p1','p3'];
  const pod='<div class="podium">'+ord.map((idx,k)=>{const q=b[idx];return q?'<div class="pcol '+cl[k]+'">'+av(q.name,q.col,q.av,idx===0&&q.score>0)+'<div class="pn">'+esc(q.name)+'</div><div class="py">'+yf(q.year)+'</div><div class="pbk">'+(idx+1)+'</div></div>':'<div class="pcol"></div>';}).join('')+'</div>';
  const aw=(S.awards||[]).length?'<div class="awc">'+S.awards.map(a=>'<div class="aw2"><span class="ai">'+a.icon+'</span><span><b>'+esc(a.n)+'</b><br>'+esc(a.name)+'</span></div>').join('')+'</div>':'';
  return '<h2>Konačni poredak</h2>'+pod+aw+(S.board.length>3?lb(10,3):'')+'<p style="text-align:center;margin:1.2em 0 0"><a class="goh" href="/">Na početak</a></p>';
}
function draw(){
  clearInterval(tick);const p=S.phase,game=p==='offer'||p==='q'||p==='reveal'||p==='final'||p==='appeal'||p==='review'||p==='verdict',fin=p==='final'||p==='verdict';
  document.body.classList.toggle('game',game);
  stage.hidden=!game;$.hidden=game;nb.hidden=!(p==='offer'||p==='q'||p==='reveal'||p==='appeal'||p==='review');
  if(game){
    if(!built)buildMap();
    rank.innerHTML=fin?finalHtml():'<h2>Poredak</h2>'+lb(30);stage.classList.toggle('final',fin);rank.classList.toggle('fin',fin);
    qf.classList.toggle('one',p!=='q'&&p!=='offer');['bonus','risk','estimate'].forEach(t=>qf.classList.toggle('qt-'+t,S.qt===t));
    if(p==='offer'){
      const k='o'+S.i;if(dropKey!==k){dropKey=k;qf.classList.remove('drop');void qf.offsetWidth;qf.classList.add('drop');}
      qf.innerHTML='<div><span class="rib">'+rib()+'</span><h1 class="fq">Rizično pitanje!</h1><p class="dim">Igrači na mobitelima biraju žele li riskirati. Pitanje se prikazuje tek kad se svi odluče.</p></div><div class="qside"><div class="timer">'+S.decided+' / '+S.total+'</div><p>odlučilo</p><p class="dim">Riskira: '+S.riskYes+'</p></div>';
      nb.textContent='Pokreni pitanje';
    } else if(p==='q'){
      const k='q'+S.i;if(dropKey!==k){dropKey=k;qf.classList.remove('drop');void qf.offsetWidth;qf.classList.add('drop');}
      nb.textContent='Prikaži odgovore';
      if(S.qt==='risk'){
        qf.innerHTML='<div><span class="rib">'+rib()+'</span><p class="dim">Pitanje '+(S.i+1)+' od '+S.n+'</p><h1 class="fq">'+fq(S.q,S.hint)+'</h1><div class="optl">'+(S.opts||[]).map((o,i)=>'<span><b>'+'ABC'[i]+'</b> '+esc(o)+'</span>').join('')+'</div></div><div class="qside"><div class="timer" style="font-size:1.5rem">Bez vremena</div><p>Odgovorilo: '+S.answered+' od '+S.rtotal+'</p></div>';
      } else {
        qf.innerHTML='<div>'+(rib()?'<span class="rib">'+rib()+'</span>':'')+'<p class="dim">Pitanje '+(S.i+1)+' od '+S.n+'</p><h1 class="fq">'+fq(S.q,S.hint)+'</h1></div><div class="qside"><p class="dim" id="tl"></p><div class="timer" id="t"></div><p>Odgovorilo: '+S.answered+' od '+S.total+'</p></div>';
        const t=document.getElementById('t'),tl=document.getElementById('tl'),f=()=>{const now=Date.now(),th=now<S.openAt;tl.textContent=th?'Razmisli':'Piši';t.textContent=th?Math.ceil((S.openAt-now)/1000):Math.max(0,Math.ceil((S.endsAt-now)/1000))+' s';};f();tick=setInterval(f,250);
      }
    } else if(p==='reveal'){
      const R=S.reveal,mx=R.groups[0]?R.groups[0].count:1,hd=(rib()?'<span class="rib">'+rib()+'</span>':'')+'<p class="dim">'+fq(S.q)+'</p>'+(R.correct?'<h2>Točan odgovor: <span class="chalk">'+esc(R.correct)+'</span></h2>':'');
      let body;
      if(R.type==='estimate')body='<div class="estl">'+R.est.map((e,k)=>'<div class="pl">'+av(e.name,e.col,e.av)+'<span class="nm">'+esc(e.name)+' — '+esc(e.val)+'</span>'+(k===0?' <span class="chalk">najbliže</span>':'')+'</div>').join('')+'</div>';
      else if(R.stats)body='<div class="chips2"><span class="chalk">Točno: '+R.stats.right+'</span><span class="pink">Netočno: '+R.stats.wrong+'</span><span class="dim">Bez odgovora: '+R.stats.none+'</span>'+(R.stats.skipped?'<span class="dim">Preskočilo: '+R.stats.skipped+'</span>':'')+'</div>';
      else body=R.groups.slice(0,5).map(g=>g.tc?'<div class="bar2"><span>'+esc(g.text)+' <span class="dim">×'+g.count+'</span></span><span class="tchip" style="background:'+g.tc+'">'+esc(g.tn)+'</span></div>':'<div class="bar'+(R.correct&&g.text.replace(/,/g,'.').trim()===R.correct?' ok':'')+'"><span>'+esc(g.text)+' <span class="dim">×'+g.count+'</span></span><i style="width:'+Math.round(g.count/mx*100)+'%"></i></div>').join('');
      qf.innerHTML='<div>'+hd+body+'</div>';
      nb.textContent=S.i+1>=S.n?'Konačni rezultati':'Sljedeće pitanje';
    } else if(p==='appeal'||p==='review'){
      qf.classList.remove('drop');
      nb.textContent=p==='appeal'?'Zatvori prijave':'Prikaži konačne rezultate';
      qf.innerHTML='<div><h1 class="fq">'+(p==='appeal'?'Prijava odgovora':'Pregled prijava')+'</h1><p class="dim">'+(p==='appeal'?'Igrači na mobitelima biraju odgovore koji im nisu prihvaćeni, a misle da su točni. Prijave su anonimne.':'Voditelj pregledava prijavljene odgovore na računalu. Poredak se može promijeniti.')+'</p></div><div class="qside"><div class="timer" style="font-size:1.8rem">'+(p==='appeal'?S.appealDone+' / '+S.appealNeed:S.appealItems)+'</div><p>'+(p==='appeal'?'poslalo prijave':'prijavljenih odgovora')+'</p></div>';
    } else {
      qf.classList.remove('drop');
      qf.innerHTML='<div><h1>Gotovo! Tko je stigao najdalje kroz povijest matematike?</h1></div>';
    }
    updMap();return;
  }
  $.innerHTML='<div class="lobby"><div></div><div class="qrcol"><div id="qr"></div><p class="url">'+esc(base.replace(/^https?:\\/\\//,''))+'</p><div class="code">'+S.code+'</div>'
    +'<p class="foot"><button onclick="next()">Počni igru</button></p></div>'
    +'<aside class="players panel"><h2>Igrača <b class="count">'+S.board.length+'</b></h2><div class="plist">'+(S.board.map(x=>'<div class="pl">'+av(x.name,x.col,x.av)+'<span>'+esc(x.name)+'</span></div>').join('')||'<p class="dim">Čekamo prve igrače…</p>')+'</div></aside></div>';
  const el=document.getElementById('qr');if(!qrNode){const z=Math.max(200,Math.min(Math.round(innerHeight*.42),Math.round(innerWidth*.38),440));qrNode=document.createElement('div');new QRCode(qrNode,{text:base+'/play?room='+S.code,width:z,height:z});}el.appendChild(qrNode);
}
</script></html>`;

const PLAY = `<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="only light">${FONTS}
<title>Matematički Dokle</title><style>${CSS}
[hidden]{display:none!important}
body.game{overflow:hidden}#form{max-width:480px;margin:0 auto;padding:14px}
.stack>*{margin:0 0 1em}.stack>*:last-child{margin-bottom:0}button{width:100%}.alt{background:transparent;color:#f2eee3;border:2px solid #f2eee3}
.cols{border:0;padding:0;margin:0 0 1.2em;min-width:0}.cols legend{padding:0;margin:0 0 .5em}.sws{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}
.sw{width:100%;height:auto;aspect-ratio:1;padding:0;border-radius:50%;border:3px solid transparent}.sw.on{border-color:#f2eee3;box-shadow:inset 0 0 0 3px #0a1a20}
#mapv{position:fixed;inset:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;z-index:0}
#jm{display:block;width:100%;max-width:520px;margin:0 auto;height:auto}
.hud{position:fixed;top:0;left:0;right:0;z-index:10;display:flex;justify-content:space-between;align-items:center;padding:10px 12px;pointer-events:none}.hud>*{pointer-events:auto}
.hud .lg{font-size:.5rem;margin:0}.me{display:flex;gap:6px;align-items:center}
.rk{background:#0a1a20cc;border:2px solid #f2eee3;border-radius:99px;padding:.1em .6em;font:700 .8rem "Trebuchet MS",system-ui,sans-serif}
.chip{background:#ffd166;color:#000;border-radius:99px;padding:.1em .7em;font:700 .85rem "Trebuchet MS",system-ui,sans-serif;white-space:nowrap}
.avs{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:none;border-radius:50%;border:3px solid #f2eee3;font:900 .9rem/1 "Trebuchet MS",system-ui,sans-serif}
#rc{position:fixed;right:12px;top:60px;z-index:11;width:44px;height:44px;border-radius:50%;padding:0;font-size:1.3rem;line-height:1}
#app{position:fixed;left:0;right:0;bottom:0;z-index:12;max-width:480px;margin:0 auto;padding:56px 18px max(20px,env(safe-area-inset-bottom));background:linear-gradient(to top,#0a1a20 68%,#0a1a2000)}
.snd{display:flex;gap:10px;align-items:center}.snd input{flex:1;min-width:0}.sb{width:54px;height:54px;flex:none;padding:0;display:flex;align-items:center;justify-content:center;border-radius:12px}.sb svg{width:26px;height:26px}.sb:disabled{opacity:.45}
.qn{font-size:.95rem;opacity:.7;margin:0 0 .3em}
.pb{height:10px;border-radius:99px;background:#ffffff22;overflow:hidden;margin:.7em 0}.pb i{display:block;height:100%;background:#ffd166;transform-origin:left;animation:shrink linear forwards}.pb.th i{background:#8ecae6}
@keyframes shrink{from{transform:scaleX(1)}to{transform:scaleX(0)}}
.hublink{position:fixed;right:10px;bottom:8px;font-size:.72rem;opacity:.45;color:inherit;text-decoration:none;border:1px solid currentColor;border-radius:99px;padding:.1em .7em}.hublink:hover{opacity:.9}
.rjl{display:grid;gap:8px;margin:0 0 .7em;max-height:46vh;overflow-y:auto}.rj{display:flex;gap:.7em;align-items:flex-start;background:#ffffff14;border:2px solid #ffffff44;border-radius:12px;padding:.55em .7em;text-align:left}.rj input{margin-top:.25em;width:1.2em;height:1.2em;flex:none}.rj small{display:block;opacity:.7;font-size:.78rem}
.opt{display:block;width:100%;text-align:left;padding:.75em 1em;font-size:1.05rem;border-radius:12px;background:#ffffff14;color:#f2eee3;border:2px solid #f2eee3}.opt b{color:#ffd166;margin-right:.4em}.opt.on{background:#ffd166;color:#000;border-color:#ffd166}.opt.on b{color:#000}.opt:disabled{opacity:.55}.opt.on:disabled{opacity:1}
.tf{display:grid;grid-template-columns:1fr 1fr;gap:10px}.tf .opt{text-align:center;font-weight:700;font-size:1.15rem}
.nsub{font-size:1rem;opacity:.9;margin-top:.3em}
.fin{text-align:center}.fin .md{font-size:3.2rem;line-height:1}.tiles{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:.8em 0}.tiles>div{background:#ffffff14;border:2px solid #ffffff44;border-radius:12px;padding:.5em .3em;min-width:0}.tiles b{display:block;font:700 1.15rem/1.15 "Trebuchet MS",system-ui,sans-serif;color:#ffd166;overflow-wrap:anywhere}.tiles span{font-size:.75rem;opacity:.75}
#app.finl{max-height:80vh;overflow-y:auto}
.tn{font-size:1.7rem;margin:0}.yrs{font:700 2.4rem/1.1 "Trebuchet MS",system-ui,sans-serif;color:#ffd166;margin:.1em 0 .3em}
.tic{width:120px;height:120px;margin:.2em auto .6em;border-radius:50%;border:6px solid #f2eee3;box-shadow:inset 0 0 0 4px #00000040;display:flex;align-items:center;justify-content:center;color:#fff;font:900 2.6rem/1 Georgia,serif;animation:pop .8s cubic-bezier(.2,1.4,.4,1) both,halo 1.6s ease-out .5s 2}
@keyframes pop{0%{transform:scale(.2) rotate(-25deg);opacity:0}100%{transform:none;opacity:1}}
@keyframes halo{0%{box-shadow:inset 0 0 0 4px #00000040,0 0 0 0 var(--c)}100%{box-shadow:inset 0 0 0 4px #00000040,0 0 0 30px transparent}}
.tic svg{width:62%;height:62%}.tic sup{font-size:.55em;line-height:0;position:relative;top:-.3em}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chipt{border-radius:99px;padding:.2em .75em;font:700 .85rem "Trebuchet MS",system-ui,sans-serif;color:#fff}
#pop{position:fixed;left:0;right:0;bottom:0;height:36vh;z-index:15;display:flex;align-items:center;justify-content:center;text-align:center;background:linear-gradient(to top,#0a1a20 80%,#0a1a2000);animation:up .45s cubic-bezier(.2,.9,.3,1)}
@keyframes up{from{transform:translateY(100%)}to{transform:none}}
#pop .tic{width:92px;height:92px;font-size:2rem;border-width:5px;margin:.1em auto .4em}#pop .tn{font-size:1.35rem}#pop .yrs{font-size:1.8rem;margin:.05em 0}.spd{font-size:.72rem;opacity:.6}
#toasts{position:fixed;right:10px;bottom:calc(36vh + 8px);z-index:25;display:flex;flex-direction:column;gap:8px;align-items:flex-end;max-width:76%;pointer-events:none}
.ts{background:#0f2a33ee;border:2px solid var(--c);border-radius:12px;padding:.45em .7em;font-size:.8rem;line-height:1.3;animation:tin .4s ease-out,tout .5s ease-in 4.1s forwards}.ts b{color:var(--c);filter:brightness(1.5)}
@keyframes tin{from{transform:translateX(30px);opacity:0}to{transform:none;opacity:1}}@keyframes tout{to{opacity:0;transform:translateY(-8px)}}
.ms{cursor:pointer;transition:opacity .4s}.ms circle.base{transform-box:fill-box;transform-origin:center}.hit circle.base{animation:hit .8s}
@keyframes hit{0%{transform:scale(1)}40%{transform:scale(1.4)}100%{transform:scale(1)}}
.spk{animation:spk .9s ease-out forwards;transform-box:fill-box;transform-origin:center}
@keyframes spk{from{opacity:1;transform:translateY(0) scale(1)}to{opacity:0;transform:translateY(-18px) scale(.3)}}
#sheet{position:fixed;left:0;right:0;bottom:0;z-index:30;max-width:480px;margin:0 auto;background:#0f2a33;border:3px solid #f2eee3;border-bottom:0;border-radius:16px 16px 0 0;padding:16px 18px 22px;transform:translateY(110%);transition:transform .35s cubic-bezier(.2,.9,.3,1)}#sheet.open{transform:none}
.sws.s6{grid-template-columns:repeat(6,1fr)}
.sy{width:100%;height:auto;aspect-ratio:1;padding:0;border-radius:12px;border:2px solid #ffffff55;background:transparent;color:#f2eee3;font:700 1.5rem/1 Georgia,serif}.sy.on{border-color:#ffd166;background:#ffd16622;color:#ffd166}
.qb{border-left:4px solid transparent;padding-left:12px;margin-bottom:.4em}.qb.qt-bonus{border-color:#f5b301}.qb.qt-risk{border-color:#e8731a}.qb.qt-estimate{border-color:#00acc1}
.rib{display:inline-block;margin:0 0 .3em;padding:.1em .7em;border-radius:99px;font:700 .78rem "Trebuchet MS",system-ui,sans-serif;background:#ffffff22;color:#fff}
.qt-bonus .rib{background:#b88a00}.qt-risk .rib{background:#c25a10}.qt-estimate .rib{background:#00838f}
.pb.qt-bonus i{background:#f5b301}.pb.qt-risk i{background:#e8731a}.pb.qt-estimate i{background:#00acc1}
.tic.neu{animation:pop .8s cubic-bezier(.2,1.4,.4,1) both,shake .5s ease-in-out .85s 2}
@keyframes shake{0%,100%{transform:none}20%{transform:translateX(-6px) rotate(-5deg)}40%{transform:translateX(6px) rotate(5deg)}60%{transform:translateX(-4px) rotate(-3deg)}80%{transform:translateX(4px) rotate(3deg)}}
.pw{position:relative}.rays{position:absolute;left:50%;top:40%;width:300px;height:300px;margin:-150px 0 0 -150px;background:repeating-conic-gradient(#ffd16655 0 8deg,#0000 8deg 24deg);border-radius:50%;-webkit-mask:radial-gradient(circle,#000 25%,#0000 70%);mask:radial-gradient(circle,#000 25%,#0000 70%);animation:spin 8s linear infinite;pointer-events:none}
@keyframes spin{to{transform:rotate(360deg)}}
.cf{position:fixed;top:-20px;z-index:40;border-radius:2px;pointer-events:none;animation:fall linear forwards}
@keyframes fall{from{transform:translateY(0) rotate(0)}to{transform:translateY(108vh) rotate(720deg)}}
.neg{color:#ef8fa8!important}.aw{margin:.5em 0}
.fr{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;margin:0 .15em;line-height:1.15}.fr i{font-style:normal;border-bottom:.08em solid currentColor;padding:0 .2em}.fr b{font-weight:inherit;padding:0 .2em}.hnt{display:block;font-size:.5em;font-weight:400;opacity:.8;margin-top:.4em;font-family:"Trebuchet MS",system-ui,sans-serif}
@media(prefers-reduced-motion:reduce){.tic,#pop,.ts,.hit circle.base,.spk,.rays,.cf{animation:none}#sheet{transition:none}}</style>
<div id="form"><a class="lgl" href="/"><div class="lg"><i>Matematički</i><b>Dokle?</b></div></a><div id="fb" class="stack"></div></div>
<div id="mapv" hidden><svg id="jm" viewBox="0 0 360 1800" role="img" aria-label="Tvoj put kroz povijest matematike"></svg></div>
<div id="hud" class="hud" hidden></div><button id="rc" hidden aria-label="Vrati me na mene">◎</button>
<div id="app" hidden></div><div id="toasts" aria-live="polite"></div>
<div id="pop" hidden onclick="closePop()" role="dialog" aria-live="assertive"></div><div id="sheet" role="dialog" aria-live="polite"></div>
<script>
const fm=document.getElementById('form'),$=document.getElementById('app'),mapv=document.getElementById('mapv'),hudE=document.getElementById('hud'),rc=document.getElementById('rc'),pop=document.getElementById('pop'),sheet=document.getElementById('sheet'),tw=document.getElementById('toasts'),esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const TTL=120000,forget=()=>{localStorage.removeItem('tok');localStorage.removeItem('name');localStorage.removeItem('col');},touch=()=>{localStorage.seen=Date.now();};
if(Date.now()-(+localStorage.seen||0)>TTL)forget();
touch();setInterval(()=>{if(!document.hidden)touch();},10000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)return touch();if(Date.now()-(+localStorage.seen||0)>TTL){forget();location.reload();}else touch();});
addEventListener('pagehide',touch);
let tok=localStorage.tok||(localStorage.tok=Math.random().toString(36).slice(2)+Date.now());
const yf=y=>{y=Math.round(y);return y<0?(-y)+'. pr. Kr.':y+'.';};
const PAL=${JSON.stringify(PAL)},MS=${JSON.stringify(MS)},TIERS=${JSON.stringify(TIERS)},NEU={n:'Neutralni element',c:'#4a5a63',i:'0'},NS='http://www.w3.org/2000/svg';
const START=MS[0][0],END=MS[MS.length-1][0],THINK_MS=${THINK * 1000},TIME_MS=${TIME * 1000};
const sym=(a,n)=>esc((Array.from(n)[0]||'?').toUpperCase());
let selCol=+localStorage.col;if(!(selCol>=0&&selCol<PAL.length))selCol=Math.floor(Math.random()*PAL.length);
const ink=c=>{const n=parseInt(c.slice(1),16);return ((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000>150?'#111':'#fff';};
const ini=n=>esc((Array.from(n)[0]||'?').toUpperCase());
const frac=y=>{if(y<=MS[0][0])return 0;for(let i=0;i<MS.length-1;i++){if(y<=MS[i+1][0])return(i+(y-MS[i][0])/(MS[i+1][0]-MS[i][0]))/(MS.length-1);}return 1;};
function pick(i){selCol=i;localStorage.col=i;document.querySelectorAll('.sw').forEach((b,k)=>{b.classList.toggle('on',k===i);b.setAttribute('aria-pressed',k===i);});}
const SW=()=>PAL.map((c,i)=>'<button type="button" class="sw'+(i===selCol?' on':'')+'" style="background:'+c+'" aria-label="Boja '+(i+1)+'" aria-pressed="'+(i===selCol)+'" onclick="pick('+i+')"></button>').join('');
let ac;const cfL=document.createElement('div');document.body.appendChild(cfL);
function unlock(){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume();}catch(e){}}
addEventListener('pointerdown',unlock);
function tone(f,t,d,v,ty){const o=ac.createOscillator(),g=ac.createGain();o.type=ty||'sine';o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+d+.05);}
function kling(k,tier){if(!ac)return;const t=ac.currentTime+.03;
  if(k==='limes'){[523.25,659.25,783.99,1046.5,1318.5,1568].forEach((f,i)=>{tone(f,t+i*.1,1,.16);tone(f*2,t+i*.1,.6,.05);});tone(2093,t+.7,1.4,.07);}
  else if(k==='riskloss'){tone(190,t,.4,.18,'triangle');tone(130,t+.14,.5,.18,'triangle');}
  else{const b=740+tier*70;tone(b,t,.8,.18);tone(b*2.01,t,.5,.07);tone(b*3,t,.3,.03);if(k==='bonus'||k==='riskwin'||k==='est')tone(b*1.5,t+.13,.7,.12);}}
function confetti(n){if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;for(let i=0;i<n;i++){const e=document.createElement('i');e.className='cf';e.style.cssText='left:'+(Math.random()*100)+'vw;background:'+PAL[Math.floor(Math.random()*PAL.length)]+';width:'+(5+Math.random()*4)+'px;height:'+(8+Math.random()*6)+'px;animation-duration:'+(2+Math.random()*1.8)+'s;animation-delay:'+(Math.random()*.7)+'s';cfL.appendChild(e);setTimeout(()=>e.remove(),4800);}}
const q=new URLSearchParams(location.search);
let appSel=new Set(),ws,M,pend=null,thI,built=false,road,L,rd='',fcur=0,jraf=0,jto=0,popT=0,lastKey='',moving=false,checking=false,rej=false,lastTry='',rejMsg='',picked=-1,avY=0,lastSp=0;
function mode(g){document.body.classList.toggle('game',g);mapv.hidden=!g;hudE.hidden=!g;$.hidden=!g;fm.hidden=g;if(!g){rc.hidden=true;pop.hidden=true;}}
function form(msg){mode(false);document.getElementById('fb').innerHTML=(msg?'<p class="pink">'+esc(msg)+'</p>':'')+'<form onsubmit="join(event)" class="stack"><label>Šifra sobe<input id="c" maxlength="4" autocapitalize="characters" value="'+esc(q.get('room')||'')+'"></label><label>Tvoje ime<input id="n" maxlength="16" value="'+esc(localStorage.name||'')+'"></label><fieldset class="cols"><legend>Boja profila</legend><div class="sws">'+SW()+'</div></fieldset><button>Uđi u sobu</button></form><a class="hublink" href="/hub">Voditelj</a>';}
function join(e){e&&e.preventDefault();
  const code=document.getElementById('c').value.trim().toUpperCase(),name=document.getElementById('n').value.trim();
  if(!code||!name)return;localStorage.name=name;localStorage.col=selCol;unlock();
  ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host);
  ws.onopen=()=>ws.send(JSON.stringify({t:'join',code,name,tok,col:selCol}));
  ws.onmessage=e=>{const m=JSON.parse(e.data);
    if(m.t==='err'){ws.close();form(m.msg);}
    if(m.t==='kicked'){M=null;ws.close();tok=Math.random().toString(36).slice(2)+Date.now();localStorage.tok=tok;form('Voditelj te je izbacio iz igre. Ako je to bila greška, uđi ponovno (voditelj može spojiti tvoj stari profil).');}
    if(m.t==='confirm'){checking=false;pend=m;draw();}
    if(m.t==='toast'){toast(m.text);return;}
    if(m.t==='reject'){checking=false;pend=null;rej=true;rejMsg=m.msg||'';lastTry=m.text;draw();}
    if(m.t==='me'){m.openAt=Date.now()+m.think;m.endsAt=Date.now()+m.left;const ni=!M||M.i!==m.i,same=M&&M.phase===m.phase&&!ni&&M.answered===m.answered&&m.phase==='q'&&!m.answered&&m.qt!=='risk'&&!(m.qt==='bonus'&&!(m.qinfo&&m.qinfo.numeric));if(ni)picked=-1;M=m;
      if(m.phase!=='q'||m.answered){pend=null;checking=false;rej=false;lastTry='';}else if(ni){pend=null;checking=false;rej=false;lastTry='';}
      if(!same)draw();}};
  ws.onclose=()=>{if(M){$.hidden=false;$.innerHTML='<p>Veza prekinuta. Osvježi stranicu da se vratiš u igru.</p>';}};
}
function appTog(k,on){if(on)appSel.add(k);else appSel.delete(k);const b=document.querySelector('#app .stack button');if(b)b.textContent=appSel.size?'Pošalji prijave ('+appSel.size+')':'Nemam što prijaviti';}
let toastT;function toast(t){let d=document.getElementById('toast');if(!d){d=document.createElement('div');d.id='toast';d.style.cssText='position:fixed;left:12px;right:12px;top:12px;z-index:99;background:#ffd166;color:#12303a;padding:.7em 1em;border-radius:12px;font-weight:700;text-align:center;box-shadow:0 6px 20px #0008';document.body.appendChild(d);}d.textContent=t;d.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>{d.hidden=true;},7000);}
const repd=new Set();
function repLive(){if(!M||!lastTry||!ws)return;ws.send(JSON.stringify({t:'appeal',items:[{i:M.i,text:lastTry}]}));repd.add(M.i+'|'+lastTry);draw();}
function appSend(){if(!M||!ws||M.appealed)return;const L2=M.rej||[];ws.send(JSON.stringify({t:'appeal',items:[...appSel].map(k=>L2[k]).filter(Boolean).map(x=>({i:x.i,text:x.text}))}));M.appealed=true;draw();}
function riskAns(y){if(!M||!ws)return;ws.send(JSON.stringify({t:'risk',yes:!!y}));M.risk={...(M.risk||{}),decided:!!y};draw();}
function choose(i){if(!M||M.answered||Date.now()<M.openAt)return;picked=i;ws.send(JSON.stringify({t:'pick',i}));M.answered=true;draw();}
function answer(e,text,force){if(e)e.preventDefault();const a=document.getElementById('a'),v=text||(a?a.value.trim():'');if(!v)return;pend=null;rej=false;lastTry=v;checking=true;ws.send(JSON.stringify({t:'ans',text:v,force:!!force}));draw();}
// ---- karta preko cijelog ekrana ----
function buildJ(){
  const N=MS.length,G=125,Y0=250,H=Y0+(N-1)*G+380,pts=MS.map((m,i)=>[i%2?270:90,Y0+i*G]),SYS=['π','∑','√','∫','∞','≈','Δ','θ'],EM=['🌴','🏺','🏛️','🦉','⛵','🕌','📜','🧭','🔭','⚙️'],
    ER=[['Drevni Istok',0,1,'#8d6e4b'],['Antička Grčka',2,4,'#2f6fd6'],['Srednji vijek',5,6,'#1e7a4a'],['Novi vijek',7,9,'#e2007a'],['Moderno doba',10,10,'#6c3fb5']];
  let d='M'+pts[0][0]+' '+pts[0][1];
  for(let i=1;i<N;i++){const a=pts[i-1],b=pts[i];d+=' C'+a[0]+' '+(a[1]+60)+' '+b[0]+' '+(b[1]-60)+' '+b[0]+' '+b[1];}
  const svg=document.getElementById('jm'),fnt='font-family="Trebuchet MS,system-ui,sans-serif" stroke="#0a1a20" stroke-width="4" paint-order="stroke"';
  svg.setAttribute('viewBox','0 0 360 '+H);let bg='';
  ER.forEach(e=>{const y1=e[1]===0?0:pts[e[1]][1]-G/2,y2=e[2]===N-1?H:pts[e[2]][1]+G/2;bg+='<rect x="0" y="'+y1+'" width="360" height="'+(y2-y1)+'" fill="'+e[3]+'" opacity=".14"/><text transform="translate(15,'+((y1+y2)/2)+') rotate(-90)" text-anchor="middle" font-size="14" font-weight="900" fill="#f2eee3" opacity=".3" font-family="Trebuchet MS,system-ui,sans-serif">'+e[0]+'</text>';});
  for(let k=0;k<14;k++)bg+='<text x="'+(30+(k*137)%300)+'" y="'+((k*173)%H)+'" font-size="46" fill="#f2eee3" opacity=".06" font-family="Georgia,serif">'+SYS[k%8]+'</text>';
  for(let i=0;i<N-1;i++)bg+='<text x="'+(i%2?36:324)+'" y="'+((pts[i][1]+pts[i+1][1])/2)+'" font-size="28" text-anchor="middle" opacity=".75">'+EM[i]+'</text>';
  bg+='<text x="180" y="'+(Y0-90)+'" font-size="44" text-anchor="middle">🚩</text><text x="180" y="'+(pts[N-1][1]+110)+'" font-size="44" text-anchor="middle">🏁</text>';
  const c=PAL[M.col]||PAL[0];
  svg.innerHTML=bg+'<path id="jroad" d="'+d+'" fill="none" stroke="#1d414d" stroke-width="26" stroke-linecap="round"/><path d="'+d+'" fill="none" stroke="#f2eee3" stroke-opacity=".5" stroke-width="3" stroke-dasharray="12 10" stroke-linecap="round"/><g id="jtr"></g><g id="jms"></g><g id="jsp"></g><g id="jav"></g>';
  road=document.getElementById('jroad');L=road.getTotalLength();rd=d;
  document.getElementById('jms').innerHTML=MS.map((m,i)=>{const x=pts[i][0],y=pts[i][1],lf=x<180,tx=lf?40:-40,an=lf?'start':'end';
    return '<g class="ms" id="m'+i+'" transform="translate('+x+','+y+')" onclick="openMs('+i+')" role="button" tabindex="0" aria-label="'+esc(m[1])+'"><clipPath id="jc'+i+'"><circle r="25"/></clipPath><circle class="base" r="28" fill="'+m[3]+'" stroke="#f2eee3" stroke-width="4"/><text text-anchor="middle" dy=".35em" font-size="'+(m[2].length>2?16:22)+'" font-weight="900" fill="#fff" font-family="Georgia,serif">'+m[2]+'</text>'
      +(m[4]?'<image href="/portrait/'+m[4]+'" x="-25" y="-25" width="50" height="50" preserveAspectRatio="xMidYMid slice" clip-path="url(#jc'+i+')" onerror="this.remove()"/>':'')
      +'<text x="'+tx+'" y="-3" text-anchor="'+an+'" font-size="17" font-weight="900" fill="#f2eee3" '+fnt+'>'+esc(m[1])+'</text><text x="'+tx+'" y="16" text-anchor="'+an+'" font-size="13" fill="#f2eee3" '+fnt+'>'+yf(m[0])+'</text></g>';}).join('');
  document.getElementById('jav').innerHTML='<circle r="22" fill="none" stroke="'+c+'" stroke-width="3" opacity=".7"><animate attributeName="r" values="18;30;18" dur="2s" repeatCount="indefinite"/><animate attributeName="opacity" values=".8;0;.8" dur="2s" repeatCount="indefinite"/></circle><circle r="16" fill="'+c+'" stroke="#f2eee3" stroke-width="3"/><text text-anchor="middle" dy=".36em" font-size="15" font-weight="900" fill="'+ink(c)+'" font-family="Trebuchet MS,system-ui,sans-serif">'+sym(M.av,M.name)+'</text>';
  built=true;
}
const kx=()=>document.getElementById('jm').clientWidth/360;
function setAv(f){const p=road.getPointAtLength(Math.max(0,Math.min(1,f))*L);avY=p.y;document.getElementById('jav').setAttribute('transform','translate('+p.x+','+p.y+')');mapv.scrollTop=p.y*kx()-innerHeight*.33;}
mapv.addEventListener('scroll',()=>{if(built)rc.hidden=Math.abs(mapv.scrollTop-(avY*kx()-innerHeight*.33))<150;});
rc.onclick=()=>mapv.scrollTo({top:avY*kx()-innerHeight*.33,behavior:'smooth'});
function jdone(){moving=false;MS.forEach((m,i)=>{const g=document.getElementById('m'+i);if(g)g.style.opacity=M.yr>=m[0]?1:.55;});}
function addSeg(f0,f1,c){const e=document.createElementNS(NS,'path');e.setAttribute('d',rd);e.setAttribute('fill','none');e.setAttribute('stroke',c);e.setAttribute('stroke-width','18');e.setAttribute('stroke-linecap','round');e.setAttribute('stroke-dashoffset',-f0*L);e.setAttribute('stroke-dasharray',Math.max(.01,(f1-f0)*L)+' '+(2*L));document.getElementById('jtr').appendChild(e);return e;}
function rebuildTrail(skipLast){const g=document.getElementById('jtr');g.innerHTML='';let y=START;const h=M.hist||[];h.forEach((x,k)=>{const y0=y;y=Math.max(START,Math.min(END,y+x.y));if(x.y>0&&!(skipLast&&k===h.length-1))addSeg(frac(y0),frac(y),x.c||(x.t>=0?TIERS[x.t].c:'#ffd166'));});}
function spark(c){const p=road.getPointAtLength(fcur*L),e=document.createElementNS(NS,'circle');e.setAttribute('class','spk');e.setAttribute('cx',p.x+Math.random()*24-12);e.setAttribute('cy',p.y+Math.random()*24-12);e.setAttribute('r',3+Math.random()*3);e.setAttribute('fill',c);document.getElementById('jsp').appendChild(e);setTimeout(()=>e.remove(),950);}
// mali prozorčić s fun factom ili citatom kad igrač stigne do postaje
function hit(i){const g=document.getElementById('m'+i),m=MS[i];if(g){g.classList.add('hit');setTimeout(()=>g.classList.remove('hit'),900);}
  const e=document.createElement('div');e.className='ts';e.style.setProperty('--c',m[3]);e.innerHTML='<b>'+esc(m[1])+'</b><br>'+(m[7]==='q'?'💬 ':'💡 ')+esc(m[6]);tw.appendChild(e);while(tw.children.length>2)tw.firstChild.remove();setTimeout(()=>e.remove(),4700);}
function moveJ(t){cancelAnimationFrame(jraf);moving=true;const f0=fcur,t0=performance.now(),N=MS.length,dur=matchMedia('(prefers-reduced-motion:reduce)').matches?1:2200,c=M.gy>0&&M.pop?M.pop.c:null,sg=M.phase==='reveal'&&c&&t>f0?addSeg(f0,f0,c):null,ps=[];
  for(let i=0;i<N;i++){const fi=i/(N-1);if(fi>f0+1e-9&&fi<=t+1e-9)ps.push(i);}
  const st=ts=>{const k=Math.min(1,(ts-t0)/dur),e=1-Math.pow(1-k,3);fcur=f0+(t-f0)*e;if(sg)sg.setAttribute('stroke-dasharray',Math.max(.01,(fcur-f0)*L)+' '+(2*L));setAv(fcur);
    if(c&&ts-lastSp>50){lastSp=ts;spark(c);}
    while(ps.length&&fcur>=ps[0]/(N-1)-1e-9)hit(ps.shift());
    if(k<1)jraf=requestAnimationFrame(st);else{fcur=t;jdone();}};
  jraf=requestAnimationFrame(st);}
function syncJ(){const t=frac(M.yr);
  if(!built){buildJ();fcur=t;rebuildTrail(false);setAv(t);jdone();return;}
  if(moving)return;clearTimeout(jto);
  if(Math.abs(t-fcur)>1e-4){if(M.phase==='reveal'){rebuildTrail(true);moving=true;jto=setTimeout(()=>moveJ(t),600);}else{fcur=t;rebuildTrail(false);setAv(t);jdone();}}
  else{rebuildTrail(false);setAv(fcur);jdone();}}
function openMs(i){const m=MS[i],ok=M&&M.yr>=m[0];sheet.innerHTML='<h3 style="margin:0 0 .3em;font-weight:normal;font-size:1.3rem">'+esc(m[1])+' <span class="dim">· '+yf(m[0])+'</span></h3><p style="margin:0 0 .6em">'+esc(m[5])+'</p><p class="chalk" style="margin:0 0 .9em">'+(ok?'Ovdje si već bio!':'Do ove postaje ti treba još '+Math.round(m[0]-M.yr)+' god.')+'</p><button onclick="closeSheet()">Zatvori</button>';sheet.classList.add('open');}
function closeSheet(){sheet.classList.remove('open');}
addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet();});
function showPop(){const t=M.pop||NEU,k=t.k||'neutral',neg=M.gy<0,sp=['tier','limes'].includes(k);
  pop.innerHTML='<div class="pw">'+(k==='limes'?'<div class="rays"></div>':'')+'<div class="tic'+(k==='neutral'?' neu':'')+'" style="background:'+t.c+';--c:'+t.c+'">'+t.i+'</div><h2 class="tn">'+esc(t.n)+'</h2><div class="yrs'+(neg?' neg':'')+'">'+(neg?'−':'+')+Math.abs(M.gy)+' god.</div>'
    +(t.sub?'<div class="'+(k==='neutral'?'nsub':'spd')+'">'+esc(t.sub)+'</div>':'')+(sp?'<div class="spd">Bonus za brzinu: '+(M.mult>1?'Brzo (×1.2)':M.mult<1?'Sporo (×0.8)':'Normalno (×1)')+'</div>':'')+'</div>';
  pop.hidden=false;clearTimeout(popT);popT=setTimeout(closePop,k==='limes'?5200:4200);
  if(k!=='neutral')kling(k,Math.max(0,M.tier));if(k==='limes')confetti(46);}
async function shareCard(){
  try{
    const W=1080,H=1350,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d'),F='"Trebuchet MS",system-ui,sans-serif',pc=PAL[M.col]||PAL[0],n=MS.length;
    const rr=(a,b,w,h,r)=>{x.beginPath();x.moveTo(a+r,b);x.arcTo(a+w,b,a+w,b+h,r);x.arcTo(a+w,b+h,a,b+h,r);x.arcTo(a,b+h,a,b,r);x.arcTo(a,b,a+w,b,r);x.closePath();};
    x.fillStyle='#0a1a20';x.fillRect(0,0,W,H);x.strokeStyle='rgba(255,255,255,.05)';x.lineWidth=1;
    for(let i=0;i<=W;i+=54){x.beginPath();x.moveTo(i,0);x.lineTo(i,H);x.stroke();}for(let j=0;j<=H;j+=54){x.beginPath();x.moveTo(0,j);x.lineTo(W,j);x.stroke();}
    x.textAlign='center';x.fillStyle='#ffd166';x.font='900 44px '+F;x.fillText('Matematički',W/2-150,140);
    rr(W/2-230,160,460,150,14);x.fillStyle='#ffd166';x.fill();x.lineWidth=8;x.strokeStyle='#000';x.stroke();x.fillStyle='#000';x.font='900 112px '+F;x.fillText('Dokle?',W/2,277);
    x.beginPath();x.arc(W/2,460,90,0,7);x.fillStyle=pc;x.fill();x.lineWidth=8;x.strokeStyle='#f2eee3';x.stroke();x.fillStyle=ink(pc);x.font='900 90px "Trebuchet MS",system-ui,sans-serif';x.fillText((Array.from(M.name)[0]||'?').toUpperCase(),W/2,492);
    x.fillStyle='#f2eee3';x.font='900 64px '+F;x.fillText(M.name,W/2,625);
    const r=MS.filter(m=>m[0]<=M.yr).pop();
    x.font='500 38px '+F;x.fillStyle='rgba(242,238,227,.75)';x.fillText('Stigao sam do postaje',W/2,700);
    x.fillStyle='#ffd166';x.font='900 84px '+F;x.fillText(r[1],W/2,790);x.fillStyle='#f2eee3';x.font='700 46px '+F;x.fillText(yf(M.yr)+'  ·  '+M.rank+'. mjesto od '+M.total,W/2,858);
    const X0=110,X1=W-110,Y=960,px=f=>X0+(X1-X0)*f;x.lineCap='round';x.strokeStyle='#26525f';x.lineWidth=26;x.beginPath();x.moveTo(X0,Y);x.lineTo(X1,Y);x.stroke();
    let yy=START;(M.hist||[]).forEach(h=>{const y0=yy;yy=Math.max(START,Math.min(END,yy+h.y));if(h.y>0){x.strokeStyle=h.c||'#ffd166';x.lineWidth=16;x.beginPath();x.moveTo(px(frac(y0)),Y);x.lineTo(px(frac(yy)),Y);x.stroke();}});
    MS.forEach((m,i)=>{x.beginPath();x.arc(px(i/(n-1)),Y,11,0,7);x.fillStyle=m[0]<=M.yr?m[3]:'#2a3d44';x.fill();x.lineWidth=3;x.strokeStyle='#f2eee3';x.stroke();});
    const ax=px(frac(M.yr));x.beginPath();x.arc(ax,Y,30,0,7);x.fillStyle=pc;x.fill();x.lineWidth=6;x.strokeStyle='#f2eee3';x.stroke();x.fillStyle=ink(pc);x.font='900 30px "Trebuchet MS",system-ui,sans-serif';x.fillText((Array.from(M.name)[0]||'?').toUpperCase(),ax,Y+11);
    const cnt=Array(TIERS.length).fill(0);(M.hist||[]).forEach(h=>{if(h.t>=0)cnt[h.t]++;});
    const items=TIERS.map((t,i)=>cnt[i]?{t:t.n+' ×'+cnt[i],c:t.c}:null).filter(Boolean);x.font='700 32px '+F;
    let lines=[[]],wd=0;items.forEach(it=>{const w=x.measureText(it.t).width+44;if(wd+w>W-160&&lines[lines.length-1].length){lines.push([]);wd=0;}lines[lines.length-1].push({...it,w});wd+=w+14;});
    lines.slice(0,3).forEach((ln,k)=>{const tw=ln.reduce((a,b)=>a+b.w+14,-14);let cx=(W-tw)/2;ln.forEach(it=>{rr(cx,1040+k*66,it.w,50,25);x.fillStyle=it.c;x.fill();x.fillStyle='#fff';x.fillText(it.t,cx+it.w/2,1076+k*66);cx+=it.w+14;});});
    if(M.awards&&M.awards.length){x.fillStyle='#ffd166';x.font='700 40px '+F;x.fillText(M.awards.map(a=>a.icon+' '+a.n).join('   '),W/2,1290);}
    const blob=await new Promise(res=>cv.toBlob(res,'image/png')),f=new File([blob],'moj-put.png',{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[f]}))await navigator.share({files:[f],title:'Moj put kroz povijest matematike'});
    else{const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='moj-put.png';a.click();setTimeout(()=>URL.revokeObjectURL(u),8000);}
  }catch(e){}
}
function closePop(){clearTimeout(popT);pop.hidden=true;}
const fq=(t,h)=>esc(t).replace(/[{]([^|}]+)[|]([^}]+)[}]/g,'<span class="fr"><i>$1</i><b>$2</b></span>')+(h?'<span class="hnt">'+esc(h)+'</span>':'');
const RIB=()=>M.qt==='bonus'?'⚡ Brzopotezni bonus · točno +'+M.qinfo.years+' god.':M.qt==='risk'?'🎲 Rizik · točno +'+M.qinfo.years+', netočno −'+M.qinfo.penalty:M.qt==='estimate'?'🎯 Procjena · što bliže, to više':'';
const nextTxt=()=>{const nx=MS.find(m=>m[0]>M.yr);return nx?'Sljedeća postaja: <b>'+esc(nx[1])+'</b> ('+yf(nx[0])+'), još '+Math.round(nx[0]-M.yr)+' god.':'Stigao si na cilj!';};
function draw(){
  const p=M.phase,th=Date.now()<M.openAt,key=p+M.i,pc=PAL[M.col]||PAL[0];
  mode(true);
  hudE.innerHTML='<span class="rk" style="'+(p==='lobby'?'visibility:hidden':'')+'">'+M.rank+'. / '+M.total+'</span><a class="lgl" href="/" onclick="return confirm(&quot;Napustiti igru?&quot;)"><div class="lg"><i>Matematički</i><b>Dokle?</b></div></a><span class="me"><span class="avs" style="background:'+pc+';color:'+ink(pc)+'">'+sym(M.av,M.name)+'</span><span class="chip">'+yf(M.yr)+'</span></span>';
  let h='';
  if(p==='lobby')h='<h2 class="tn">Uspjelo je!</h2><p>Čekamo da domaćin pokrene igru.<br><span class="dim">Povuci kartu i dotakni postaju da vidiš što te čeka.</span></p>';
  else if(p==='offer'){
    const rk=M.risk||{},d=rk.decided;
    h='<div class="qb qt-risk"><span class="rib">'+RIB()+'</span><h2 class="fq">Rizično pitanje!</h2></div><p style="margin:.2em 0">Točan odgovor: <b class="chalk">+'+M.qinfo.years+' god.</b><br>Netočan odgovor: <b class="neg">−'+M.qinfo.penalty+' god.</b><br><span class="dim">Pitanje vidiš tek kad odlučiš riskirati. Nema vremenskog ograničenja.</span></p>'
      +(d===null||d===undefined?'<div class="stack"><button onclick="riskAns(true)">Riskiram! 🎲</button><button class="alt" onclick="riskAns(false)">Ne, preskačem</button></div>':d?'<p class="chalk">Riskiraš! Čekamo da se svi odluče…</p>':'<p class="dim">Preskačeš ovo pitanje. Čekamo ostale…</p>');
  }
  else if(p==='q'&&M.qt==='risk'){
    if(!(M.risk&&M.risk.risked))h='<div class="qb qt-risk"><span class="rib">'+RIB()+'</span><h2 class="tn">Preskočio si rizik</h2></div><p class="dim">Čekamo da ostali odgovore.</p>';
    else h='<div class="qb qt-risk"><span class="rib">'+RIB()+'</span><p class="qn">Pitanje '+(M.i+1)+' od '+M.n+'</p><h2 class="fq">'+fq(M.q,M.hint)+'</h2></div>'+(M.answered?'<p class="chalk">Odgovor je zaključen. Čekamo ostale.</p>':'<p class="dim" style="margin:0 0 .6em">Odaberi jedan odgovor. Nema vremena, ali izbor je konačan.</p>')
      +'<div class="stack">'+(M.opts||[]).map((o,i)=>'<button class="opt'+(picked===i?' on':'')+'" '+(M.answered?'disabled':'')+' onclick="choose('+i+')"><b>'+'ABC'[i]+'</b>'+esc(o)+'</button>').join('')+'</div>';
  }
  else if(p==='q'&&M.qt==='bonus'&&!M.qinfo.numeric){
    const tot=th?(M.thinkTot||3000):(M.timeTot||10000),dur=Math.max(0,(th?M.openAt:M.endsAt)-Date.now());
    h='<div class="qb qt-bonus"><span class="rib">'+RIB()+'</span><p class="qn">Pitanje '+(M.i+1)+' od '+M.n+'</p><h2 class="fq">'+fq(M.q,M.hint)+'</h2></div><div class="pb qt-bonus'+(th?' th':'')+'" aria-hidden="true"><i style="animation-duration:'+tot+'ms;animation-delay:-'+(tot-dur)+'ms"></i></div>'
      +(M.answered?'<p class="chalk">Odgovor je zaključen. Čekamo ostale.</p>':th?'<p class="chalk" id="th">Razmisli…</p>':'<p class="chalk">Odaberi!</p>')
      +'<div class="tf">'+['Točno','Netočno'].map((o,i)=>'<button class="opt'+(picked===i?' on':'')+'" '+(M.answered||th?'disabled':'')+' onclick="choose('+i+')">'+o+'</button>').join('')+'</div>';
  }
  else if(p==='q'){
    const tot=th?(M.thinkTot||THINK_MS):(M.timeTot||TIME_MS),dur=Math.max(0,(th?M.openAt:M.endsAt)-Date.now());
    h='<div class="qb qt-'+M.qt+'">'+(RIB()?'<span class="rib">'+RIB()+'</span>':'')+'<p class="qn">Pitanje '+(M.i+1)+' od '+M.n+'</p><h2 class="fq">'+fq(M.q,M.hint)+'</h2></div><div class="pb qt-'+M.qt+(th?' th':'')+'" aria-hidden="true"><i style="animation-duration:'+tot+'ms;animation-delay:-'+(tot-dur)+'ms"></i></div>'
      +(M.answered?'<p class="chalk">Odgovor je prihvaćen. Čekamo ostale.</p>':pend?'<p>Misliš li na <b class="chalk">'+esc(pend.suggestion)+'</b>? Upisao si «'+esc(pend.text)+'».</p><div class="stack"><button onclick="answer(null,pend.suggestion,true)">Da, to je to</button><button class="alt" onclick="answer(null,pend.text,true)">Ne, ostavi moj odgovor</button></div>'
      :(rej?'<p class="pink">'+esc(rejMsg||'Taj odgovor nemamo na popisu. Pokušaj ponovno.')+'</p>'+(rejMsg?'':repd.has(M.i+'|'+lastTry)?'<p class="dim">Prijavljeno ✓ Voditelj će odlučiti.</p>':'<p><button type="button" onclick="repLive()">Smatram da je točan: prijavi</button></p>'):th?'<p class="chalk" id="th">Razmisli prije pisanja…</p>':checking?'<p class="dim">Provjeravam…</p>':'<p class="chalk">Piši!</p>')+'<form onsubmit="answer(event)" class="snd"><input id="a" autocomplete="off" '+((M.qt==='estimate'||M.qinfo.numeric)?'inputmode="decimal"':'')+' placeholder="'+((M.qt==='estimate'||M.qinfo.numeric)?'Upiši broj…':'Upiši odgovor…')+'" value="'+esc(lastTry)+'" '+(th||checking?'disabled':'autofocus')+'><button class="sb" aria-label="Pošalji" '+(th||checking?'disabled':'')+'><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 21l21-9L2 3v7l15 2-15 2z" fill="currentColor"/></svg></button></form>');
  } else if(p==='reveal'){
    h='<p class="dim" style="margin:0">'+(M.last?'Tvoj odgovor: '+esc(M.last):'Odgovor nije stigao')+'</p><p style="margin:.3em 0 0">'+nextTxt()+'</p>';
  } else if(p==='appeal'){
    const L2=M.rej||[];
    if(M.appealed||!L2.length)h='<h2 class="tn">'+(L2.length?'Prijave poslane':'Gotovo')+'</h2><p>'+(L2.length?'Hvala! Prijave su anonimne. Voditelj će pregledati odgovore i nakon toga slijede rezultati.':'Nemaš neprihvaćenih odgovora koje bi trebalo prijaviti. Čekamo ostale.')+'</p>';
    else h='<h2 class="tn">Prijava odgovora</h2><p class="dim" style="margin:0 0 .5em">Ovo su odgovori koje igra nije prihvatila. Označi one koji su po tvom mišljenju točni i postoje. Prijave su anonimne.</p><div class="rjl">'+L2.map((x,k)=>'<label class="rj"><input type="checkbox" '+(appSel.has(k)?'checked':'')+' onchange="appTog('+k+',this.checked)"><span><b>'+esc(x.text)+'</b><small>Pitanje '+x.n+': '+esc(x.q)+'</small></span></label>').join('')+'</div><div class="stack"><button onclick="appSend()">'+(appSel.size?'Pošalji prijave ('+appSel.size+')':'Nemam što prijaviti')+'</button></div>';
  } else if(p==='verdict'){
    const V=M.verdicts||[];
    h='<h2 class="tn">Odluke o prijavama</h2>'+(V.length?'<div class="rjl">'+V.map(v=>'<div class="rj"><span style="font-size:1.4rem">'+(v.ok?'✅':'❌')+'</span><span><b>'+esc(v.text)+'</b><small>'+(v.ok?'Priznato · '+esc(v.tn)+(v.y?' · +'+v.y+' god.':' · bodove za to pitanje već imaš'):'Nije priznato')+' · pitanje '+v.n+'</small></span></div>').join('')+'</div>':'<p>Nisi prijavio nijedan odgovor.</p>')+'<p class="dim">Konačni rezultati stižu za trenutak…</p>';
  } else if(p==='review'){
    h='<h2 class="tn">Pregled prijava</h2><p>Voditelj pregledava prijavljene odgovore. Rezultati uskoro!</p>';
  } else {
    const cnt=Array(TIERS.length).fill(0);(M.hist||[]).forEach(x=>{if(x.t>=0)cnt[x.t]++;});const r=MS.filter(m=>m[0]<=M.yr).pop();
    h='<div class="fin"><div class="md">'+(M.rank<=3?['🥇','🥈','🥉'][M.rank-1]:'🏁')+'</div><h2 class="tn">Kraj igre!</h2><div class="tiles"><div><b>'+M.rank+'.</b><span>mjesto od '+M.total+'</span></div><div><b>'+yf(M.yr)+'</b><span>godina</span></div><div><b>'+esc(r[1])+'</b><span>postaja</span></div></div>'
      +(TIERS.some((t,i)=>cnt[i])?'<p class="dim" style="margin:0 0 .4em">Tvoje kategorije</p><div class="chips" style="justify-content:center">'+TIERS.map((t,i)=>cnt[i]?'<span class="chipt" style="background:'+t.c+'">'+esc(t.n)+' ×'+cnt[i]+'</span>':'').join('')+'</div>':'')
      +(M.fixed&&M.fixed.length?'<p class="dim" style="margin:.4em 0">Priznato nakon pregleda: '+M.fixed.map(f=>esc(f.text)+' (+'+f.y+' god.)').join(', ')+'</p>':'')
      +(M.awards&&M.awards.length?'<p class="aw" style="font-size:1.05rem">'+M.awards.map(a=>a.icon+' '+esc(a.n)).join(' · ')+'</p>':'')+'<div class="stack" style="margin-top:1em"><button onclick="shareCard()">Podijeli svoj put</button></div></div>';
  }
  $.className='stack'+(p==='final'?' finl':'');$.innerHTML=h;clearInterval(thI);
  if(p==='q'&&!M.answered&&!pend&&th){const f=()=>{const l=Math.ceil((M.openAt-Date.now())/1000);if(l<=0){clearInterval(thI);if(M.phase==='q'&&!M.answered)draw();return;}const e=document.getElementById('th');if(e)e.textContent=(M.qt==='bonus'?'Razmisli… ':'Razmisli prije pisanja… ')+l;};f();thI=setInterval(f,250);}
  if(p!=='reveal'){clearTimeout(popT);pop.hidden=true;}
  if(p==='reveal'&&lastKey!==key){lastKey=key;showPop();if(navigator.vibrate){const k=M.pop&&M.pop.k;navigator.vibrate(k==='limes'?[80,50,80,50,160]:k==='riskloss'?[120]:k&&k!=='neutral'?40:0);}}
  syncJ();
  const a=document.getElementById('a');if(a&&!a.disabled){a.focus();a.setSelectionRange(a.value.length,a.value.length);}
}
form();if(q.get('room')&&localStorage.name)join();
</script></html>`;

const SYMS = [
  ['π', 6, 10, 5, -12, '#ffd166'], ['∑', 88, 8, 6, 10, '#8ecae6'], ['√', 4, 70, 6, 8, '#ef8fa8'], ['∫', 92, 62, 7, -8, '#ffd166'],
  ['∞', 12, 38, 4.5, 14, '#8ecae6'], ['≈', 84, 36, 4.5, -10, '#ef8fa8'], ['x²', 8, 88, 4, -6, '#f2eee3'], ['÷', 50, 4, 3.5, 12, '#ffd166'],
  ['θ', 80, 78, 5, 12, '#8ecae6'], ['Δ', 18, 78, 4.5, -14, '#ef8fa8'], ['%', 62, 4, 3.5, -8, '#f2eee3'], ['×', 20, 16, 4, 16, '#ffd166'],
  ['=', 93, 88, 4.5, -6, '#f2eee3'], ['e', 3, 50, 4.5, 6, '#ffd166'], ['φ', 95, 42, 4, -12, '#ef8fa8'],
].map(([c, x, y, sz, r, col]) => '<span class="sym" style="left:' + x + '%;top:' + y + '%;font-size:' + sz + 'rem;transform:rotate(' + r + 'deg);color:' + col + '">' + c + '</span>').join('');

const CATS = TIERS.map(t => '<div class="cat"><div class="ic" style="background:' + t.c + '">' + t.i + '</div><span>' + t.n + '</span><small>+' + t.y + ' god.</small></div>').join('');

const LANDING = `<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="only light">${FONTS}
<title>Matematički Dokle</title><style>${CSS}
body{height:100vh;height:100dvh;overflow:hidden;background-color:#0a1a20;background-image:linear-gradient(#ffffff0a 1px,transparent 1px),linear-gradient(90deg,#ffffff0a 1px,transparent 1px);background-size:34px 34px}
.syms{position:fixed;inset:0;overflow:hidden;z-index:0;pointer-events:none}
.sym{position:absolute;font-family:Georgia,serif;line-height:1;opacity:.22;user-select:none}
main{position:relative;z-index:1;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:2.5vh 24px 5vh}
h1{display:inline-flex;flex-direction:column;align-items:flex-start;margin:0 0 .35em;transform:rotate(-2deg);font-family:"Trebuchet MS",system-ui,sans-serif;font-weight:900}
.pre{font-size:clamp(1.2rem,min(5vw,6vh),2.6rem);line-height:1;letter-spacing:-.01em;color:#ffd166;margin:0 0 .25em .3em}
.box{font-size:clamp(3.2rem,min(15vw,18vh),9rem);line-height:1;letter-spacing:-.04em;background:#ffd166;color:#000;padding:.08em .22em .14em;border:.05em solid #000;border-radius:.1em;box-shadow:inset 0 0 0 .05em #ffd166,inset 0 0 0 .08em #000,6px 6px 0 #000}
.sub{font-size:clamp(1rem,2.4vh,1.25rem);max-width:30em;margin:0 0 2.5vh}
.cats{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:2vh}
.cat{width:clamp(5.6rem,7vw,7.4rem);display:flex;flex-direction:column;align-items:center}
.ic{width:clamp(52px,9vh,68px);aspect-ratio:1;border-radius:50%;border:4px solid #f2eee3;box-shadow:inset 0 0 0 3px #00000040,0 3px 0 #000;display:flex;align-items:center;justify-content:center;color:#fff;font:900 clamp(1.1rem,3.2vh,1.6rem)/1 Georgia,serif}
.ic svg{width:62%;height:62%}.ic sup{font-size:.6em;line-height:0;position:relative;top:-.3em}
.cat span{display:block;margin-top:.55em;font:900 clamp(.62rem,.8vw,.85rem)/1.15 "Trebuchet MS",system-ui,sans-serif;overflow-wrap:anywhere}
.cat small{display:block;margin-top:.25em;font:600 clamp(.6rem,.75vw,.8rem) ui-monospace,Menlo,monospace;opacity:.75}
.go{display:flex;align-items:center;justify-content:center;width:clamp(11rem,28vh,19rem);height:clamp(7.5rem,17vh,12rem);margin-top:3.5vh;text-decoration:none;background:#ffd166;color:#000;font:900 clamp(1.7rem,4.6vh,2.8rem)/1 "Trebuchet MS",system-ui,sans-serif;letter-spacing:-.02em;border:5px solid #000;border-radius:10px;box-shadow:inset 0 0 0 4px #ffd166,inset 0 0 0 7px #000,6px 6px 0 #000;transition:transform .15s,box-shadow .15s}
.go:hover{transform:translate(-3px,-3px);box-shadow:inset 0 0 0 4px #ffd166,inset 0 0 0 7px #000,9px 9px 0 #000}.go:active{transform:translate(3px,3px);box-shadow:inset 0 0 0 4px #ffd166,inset 0 0 0 7px #000,3px 3px 0 #000}
.go:focus-visible{outline:3px solid #f2eee3;outline-offset:5px}
@media not all and (min-width:900px) and (min-height:680px){body{height:auto;min-height:100dvh;overflow:auto}main{height:auto;min-height:100dvh;padding:5vh 24px}}
@media(prefers-reduced-motion:reduce){.go{transition:none}}</style>
<div class="syms" aria-hidden="true">${SYMS}</div>
<main><h1><span class="pre">Matematički</span><span class="box">Dokle?</span></h1>
<p class="sub">Odgovori na pitanja i skupljaj godine za odgovore kojih se drugi ne sjete. Što je tvoj odgovor rjeđi u sobi, to dalje stižeš kroz povijest matematike.</p>
<div class="cats">${CATS}</div>
<a class="go" href="/start">Kreni!</a></main></html>`;

// Druga stranica (nakon "Kreni!"): ulazak u sobu ili nova soba za voditelja
const START_PAGE = `<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="only light">${FONTS}
<title>Matematički Dokle</title><style>${CSS}
.syms{position:fixed;inset:0;overflow:hidden;z-index:0;pointer-events:none}
.sym{position:absolute;font-family:Georgia,serif;line-height:1;opacity:.22;user-select:none}
main{position:relative;z-index:1;max-width:900px;min-height:100dvh;margin:0 auto;padding:3vh 24px 6vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.lgl{align-self:flex-start;margin-bottom:3vh}.lgl .lg{font-size:.9rem;margin:0}
h2.q{font-size:clamp(1.8rem,5vh,2.6rem);margin:0 0 .9em}
.opts{display:grid;grid-template-columns:1fr 1fr;gap:20px;width:100%;align-items:stretch}
.opts h3{margin:0 0 .6em;font-weight:normal;font-size:1.4rem}.opts p{margin:0 0 1em}
.opts form{display:flex;flex-direction:column;gap:12px}
.opts input{text-transform:uppercase;letter-spacing:.3em;font-size:1.6rem;text-align:center}
.btn{display:inline-block;text-decoration:none;background:#ffd166;color:#12303a;padding:.6em 1.2em;border-radius:10px}.btn:focus-visible{outline:3px solid #f2eee3;outline-offset:3px}
@media(max-width:700px){.opts{grid-template-columns:1fr}}</style>
<div class="syms" aria-hidden="true">${SYMS}</div>
<main><a class="lgl" href="/"><div class="lg"><i>Matematički</i><b>Dokle?</b></div></a>
<h2 class="q">Kako želiš igrati?</h2>
<div class="opts"><div class="panel"><h3>Imaš šifru sobe?</h3>
<form onsubmit="go(event)"><input id="c" maxlength="4" autocomplete="off" autocapitalize="characters" aria-label="Šifra sobe" placeholder="ABCD"><button>Uđi u sobu</button></form></div>
<a href="/hub" style="position:fixed;right:10px;bottom:8px;font-size:.72rem;opacity:.45;color:inherit;text-decoration:none;border:1px solid currentColor;border-radius:99px;padding:.1em .7em">Hub za voditelja</a>
<div class="panel"><h3>Voditelj večeri?</h3><p class="dim">Otvori ovo na projektoru. Prikazat će se QR kod za ulazak igrača.</p><a class="btn" href="/host">Napravi novu sobu</a></div></div></main>
<script>function go(e){e.preventDefault();var c=document.getElementById('c').value.trim().toUpperCase();if(c)location.href='/play?room='+encodeURIComponent(c);}</script></html>`;


const HUB = `<!doctype html><html lang="hr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hub za voditelja</title>
<style>:root{color-scheme:dark;--bg:#0e2730;--pn:#16394a;--ln:#ffffff2e;--ac:#ffd166;--tx:#f2eee3}*{box-sizing:border-box}body{margin:0;background:var(--bg) url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27260%27 height=%27260%27%3E%3Cg fill=%27%23ffd166%27 fill-opacity=%27.055%27 font-family=%27Georgia,serif%27 font-size=%2742%27%3E%3Ctext x=%2718%27 y=%2754%27%3Eπ%3C/text%3E%3Ctext x=%27140%27 y=%2740%27 transform=%27rotate(12 140 40)%27%3E∑%3C/text%3E%3Ctext x=%27200%27 y=%27130%27%3E√%3C/text%3E%3Ctext x=%2760%27 y=%27140%27 transform=%27rotate(-10 60 140)%27%3E∫%3C/text%3E%3Ctext x=%27150%27 y=%27220%27%3E∞%3C/text%3E%3Ctext x=%2720%27 y=%27230%27%3E≠%3C/text%3E%3Ctext x=%27105%27 y=%27100%27 font-size=%2730%27%3Ex²%3C/text%3E%3C/g%3E%3C/svg%3E");color:var(--tx);font:15px/1.45 "Trebuchet MS",system-ui,sans-serif}
header{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:10px 16px;background:#0a1d25;border-bottom:2px solid var(--ln)}
.lg{display:flex;align-items:baseline;gap:.4em;font-weight:900}.lg i{font-style:normal;opacity:.85}.lg b{background:var(--ac);color:#000;border:2px solid #000;border-radius:6px;padding:0 .35em;transform:rotate(-2deg)}
.chip{border:2px solid var(--ln);border-radius:99px;padding:.15em .8em;font-size:.85rem}.chip b{color:var(--ac)}.sp{flex:1}
.wrap{display:grid;grid-template-columns:200px 1fr;min-height:calc(100vh - 56px)}nav{background:#0a1d25;border-right:2px solid var(--ln);padding:12px 8px;display:flex;flex-direction:column;gap:6px}
nav button{text-align:left;background:transparent;border:0;color:var(--tx);padding:.7em .9em;border-radius:10px;font:inherit;cursor:pointer;opacity:.8}nav button.on{background:var(--pn);opacity:1;box-shadow:inset 4px 0 0 var(--ac)}nav .bd{float:right;background:#d6322b;color:#fff;border-radius:99px;padding:0 .5em;font-size:.75rem}
main{padding:16px 18px 60px;max-width:1000px}h2{margin:.1em 0 .5em;font-size:1.3rem}.card{background:var(--pn);border:2px solid var(--ln);border-radius:14px;padding:12px 14px;margin:0 0 12px}.card h3{margin:0 0 .4em;font-size:.95rem;opacity:.8;font-weight:normal}
button.b,select,input,textarea{font:inherit;color:var(--tx)}button.b{border-radius:10px;border:2px solid var(--tx);background:transparent;padding:.45em 1em;cursor:pointer}button.b.pri{background:var(--ac);color:#000;border-color:var(--ac);font-weight:700}button.b.dn{border-color:#d6322b;color:#ff8c84}button.b.on{background:var(--ac);color:#000;border-color:var(--ac)}button.b.no.on{background:#d6322b;color:#fff;border-color:#d6322b}button:disabled{opacity:.4;cursor:default}
.big{padding:.8em 1.6em;font-size:1.15rem}select,input,textarea{background:#0e2730;border:2px solid var(--ln);border-radius:8px;padding:.35em .6em;width:100%}textarea{min-height:3.2em;resize:vertical}label{display:block;font-size:.85rem;opacity:.85;margin:.6em 0 .15em}
.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:.5em 0;border-top:1px solid var(--ln)}.row:first-child{border-top:0}.row b{flex:1 1 200px}.dim{opacity:.7}.cnt{opacity:.75;font-size:.85rem}
.pl{display:grid;grid-template-columns:2em 1fr 7em 5em;gap:8px;align-items:center;padding:.3em 0;border-top:1px solid var(--ln)}.pl:first-child{border-top:0}.bar{height:.7rem;background:#ffffff22;border-radius:6px;overflow:hidden}.bar i{display:block;height:100%;background:var(--ac)}
.tg{display:inline-block;border-radius:6px;padding:0 .5em;font-size:.75rem;background:#ffffff26;margin-right:.5em}.g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.tc{display:inline-block;border-radius:99px;padding:.1em .7em;color:#fff;font-size:.8rem;font-weight:700}
.login{max-width:360px;margin:12vh auto;padding:0 16px}.err{color:#ff8c84}.fix{position:sticky;bottom:0}
header{background:linear-gradient(90deg,#0a1d25,#17475c 55%,#0a1d25);border-bottom:0}
.lg{font-size:1.35rem}.lg.big2{font-size:2rem;justify-content:center;margin-bottom:.6em}.lg b{box-shadow:3px 3px 0 #0006}
.rib{display:flex;height:5px}.rib i{flex:1}
nav button{display:flex;align-items:center;gap:.6em;width:100%;transition:.15s}nav button:hover{opacity:1;background:#ffffff12}nav .ic{width:1.4em;text-align:center}nav .bd{margin-left:auto;float:none}
.card{background:linear-gradient(160deg,#1b4457,#143646);box-shadow:0 6px 18px #0005;transition:.15s}.card:hover{border-color:#ffd16688}
.card.hero{display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:space-between;background:linear-gradient(120deg,#ffd16633,#1b4457 60%);border-color:#ffd16677}
.code{font-weight:900;font-size:1.7rem;letter-spacing:.14em;color:var(--ac);border:2px dashed #ffd166aa;border-radius:10px;padding:.05em .5em;background:#0a1d2588}
a.b{text-decoration:none;color:var(--tx);display:inline-block}a.b.pri{color:#000}label.b.fl{display:inline-block;cursor:pointer}
.ok{color:#8be08b}.warn{color:#ffb86b}button.b:disabled{opacity:.4;cursor:default}
@media(max-width:760px){.wrap{grid-template-columns:1fr}nav{flex-direction:row;overflow-x:auto;border-right:0;border-bottom:2px solid var(--ln)}.g2{grid-template-columns:1fr}.pl{grid-template-columns:2em 1fr 5em}.pl span.sc{display:none}}</style>
<div id="root"></div>
<script>
var P=new URLSearchParams(location.search),ws=null,D=null,R=[],QS=[],FIRST=0,TIERS=${JSON.stringify(TIERS.map(t=>({n:t.n,c:t.c})))},tab='ctl',htab='rooms',ed=null,edMsg='',dec={},logged=false,inRoom=false,roomCode=null,pass=null,root=document.getElementById('root');
var END=2026,START=-3000,WK=null,WMIX='0.5';
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');}
function yf(y){y=Math.round(y);return y<0?(-y)+'. pr. Kr.':y+'.';}
var PH={lobby:'Predvorje',offer:'Rizik: odluka igrača',q:'Pitanje u tijeku',reveal:'Prikaz odgovora',appeal:'Prijava odgovora',review:'Pregled prijava',verdict:'Prikaz odluka igračima','final':'Kraj igre'};
function ribbon(){return '<div class="rib">'+TIERS.map(function(t){return '<i style="background:'+t.c+'"></i>';}).join('')+'</div>';}
function login(msg){root.innerHTML='<div class="login"><div class="lg big2"><i>Matematički</i><b>Dokle?</b></div><div class="card"><h2>Admin hub</h2><p class="dim" style="margin-top:0">Upravljanje sobama i pitanjima, bez obzira je li neka igra u tijeku.</p>'+(msg?'<p class="err">'+esc(msg)+'</p>':'')+'<form onsubmit="return doLogin(event)"><label>Lozinka</label><input id="lp" type="password" autocomplete="off" autofocus><p><button class="b pri big">Uđi</button></p></form></div></div>';}
function doLogin(e){e.preventDefault();var p=document.getElementById('lp').value;try{sessionStorage.setItem('hubp',p);}catch(x){}connect(p);return false;}
function connect(p){
  pass=p;if(ws){try{ws.onclose=null;ws.close();}catch(x){}}
  ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host);
  ws.onopen=function(){ws.send(JSON.stringify({t:'admin',pass:p}));if(inRoom&&roomCode)ws.send(JSON.stringify({t:'hub',code:roomCode}));};
  ws.onmessage=function(e){var m=JSON.parse(e.data);
    if(m.first!=null)FIRST=m.first;
    if(m.t==='err'){if(!logged||m.msg==='Pogrešna lozinka.'){logged=false;try{sessionStorage.removeItem('hubp');}catch(x){}login(m.msg);}else{inRoom=false;roomCode=null;D=null;draw();}return;}
    if(m.t==='rooms'){logged=true;R=m.list;if(!inRoom)draw();else if(tab==='qs')draw();}
    if(m.t==='hub'){logged=true;inRoom=true;roomCode=m.code;D=m;draw();}
    if(m.t==='created'){send({t:'hub',code:m.code});tab='ctl';}
    if(m.t==='closed'){if(inRoom&&(!m.code||m.code===roomCode)){inRoom=false;roomCode=null;D=null;}draw();}
    if(m.t==='qs'){QS=m.list;if(htab==='qs'||(inRoom&&tab==='qs'))draw();}
    if(m.t==='wikip'){WK={st:'run',d:m.done,t:m.total};if(htab==='qs'&&!inRoom&&!ed)draw();}
    if(m.t==='wikid'){WK={st:'done',n:m.n,rep:m.rep};draw();}
    if(m.t==='wikierr'){WK={st:'err',msg:m.msg};draw();}
    if(m.t==='wikiok'){WK=null;edMsg='Kategorije su ažurirane prema Wikipediji.';draw();}
    if(m.t==='qerr'){edMsg=m.msg;draw();}
    if(m.t==='qok'){edMsg=m.op==='reset'?'Vraćena su pitanja iz koda.':m.op==='import'?'Pitanja su uvezena.':m.op==='del'||m.op==='move'?'':'Spremljeno.';if(m.close)ed=null;draw();}};
  ws.onclose=function(){if(logged)setTimeout(function(){connect(p);},1500);};}
function enter(k){tab='ctl';ed=null;edMsg='';dec={};send({t:'hub',code:R[k].code});}
function leave(){inRoom=false;roomCode=null;D=null;ed=null;edMsg='';send({t:'leave'});draw();}
function newRoom(){send({t:'create'});}
function closeRoom(code){if(confirm('Zatvoriti sobu '+code+'? Igrači će biti odspojeni, a bodovi te sobe nestaju.'))send({t:'close',code:code});}
function closeRoomK(k){closeRoom(R[k].code);}
function send(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o));}
function links(code){var o=location.origin;return '<div class="card"><h3>Poveznice sobe</h3><div class="row"><span class="code">'+esc(code)+'</span><a class="b pri" target="_blank" href="/host?room='+esc(code)+'">Otvori projektor ↗</a><a class="b" target="_blank" href="/play?room='+esc(code)+'">Igrač (mobitel) ↗</a></div><p class="dim" style="margin:.3em 0 0">Na projektoru otvori prvu poveznicu. Igrači upišu šifru <b>'+esc(code)+'</b> na početnoj stranici ili otvore '+esc(o)+'/play?room='+esc(code)+'</p></div>';}
function vRooms(){
  var h='<h2>Sobe</h2><div class="card hero"><div><h3>Nova igra</h3><p style="margin:.1em 0">Stvori praznu sobu, otvori projektor i podijeli šifru igračima. Ne treba ništa prethodno pokretati.</p></div><button class="b pri big" onclick="newRoom()">＋ Nova soba</button></div>';
  if(!R.length)h+='<div class="card"><p style="margin:.2em 0">Trenutno nema aktivnih soba.</p></div>';
  R.forEach(function(r,k){h+='<div class="card room"><div class="row"><span class="code">'+esc(r.code)+'</span><span class="chip">'+esc(PH[r.phase]||r.phase)+'</span><span class="chip">Pitanje <b>'+Math.max(0,r.i+1)+'</b> / '+r.n+'</span><span class="chip">Igrača <b>'+r.players+'</b> <span class="dim">('+r.online+' spojeno)</span></span><span class="chip">'+(r.host?'● projektor spojen':'○ projektor odspojen')+'</span><span class="sp"></span><a class="b" target="_blank" href="/host?room='+esc(r.code)+'">Projektor ↗</a><button class="b dn" onclick="closeRoomK('+k+')">Zatvori</button><button class="b pri" onclick="enter('+k+')">Otvori hub</button></div></div>';});
  return h;}
var NAVR=[['ctl','⚙','Upravljanje'],['live','📊','Rezultati uživo'],['fix','✎','Ispravljanje odgovora'],['qs','❓','Pitanja']],NAVH=[['rooms','🏠','Sobe'],['qs','❓','Pitanja']];
function nbLabel(){var p=D.phase;return p==='lobby'?'Počni igru':p==='offer'?'Pokreni pitanje':p==='q'?'Prikaži odgovore':p==='reveal'?(D.i+1>=D.n?'Konačni rezultati':'Sljedeće pitanje'):p==='appeal'?'Zatvori prijave':(p==='review'||p==='verdict')?'Prikaži konačne rezultate':'';}
function setTab(k){var t=(inRoom&&D?NAVR:NAVH)[k][0];if(inRoom&&D)tab=t;else htab=t;ed=null;edMsg='';draw();}
function draw(){
  if(!logged)return;
  var inR=inRoom&&D,items=inR?NAVR:NAVH,cur=inR?tab:htab;
  var badge=inR&&D.rv&&D.rv.items.length&&D.phase!=='final'&&D.phase!=='verdict'&&D.phase!=='lobby'?'<span class="bd">'+D.rv.items.length+'</span>':'';
  var h='<header>'+(inR?'<button class="b" onclick="leave()">← Sve sobe</button>':'')+'<div class="lg"><i>Matematički</i><b>Dokle?</b></div><span class="chip">'+(inR?'Hub voditelja':'Admin hub')+'</span>';
  if(inR)h+='<span class="chip">Soba <b>'+esc(D.code)+'</b></span><span class="chip">'+esc(PH[D.phase]||D.phase)+'</span><span class="chip">Pitanje <b>'+Math.max(0,D.i+1)+'</b> / '+D.n+'</span><span class="sp"></span><span class="chip">Igrača <b>'+D.board.length+'</b></span>';
  else h+='<span class="sp"></span><span class="chip">Aktivnih soba <b>'+R.length+'</b></span><span class="chip">Pitanja <b>'+QS.length+'</b></span>';
  h+='</header>'+ribbon()+'<div class="wrap"><nav>'+items.map(function(t,k){return '<button class="'+(cur===t[0]?'on':'')+'" onclick="setTab('+k+')"><span class="ic">'+t[1]+'</span>'+t[2]+(t[0]==='fix'?badge:'')+'</button>';}).join('')+'</nav><main>';
  if(inR)h+=cur==='ctl'?links(D.code)+vCtl()+'<div class="card"><button class="b dn" onclick="closeRoom(D.code)">Zatvori ovu sobu</button></div>':cur==='live'?vLive():cur==='fix'?vFix():vQs();
  else h+=cur==='rooms'?vRooms():vQs();
  root.innerHTML=h+'</main></div>';
}
function vCtl(){
  var h='<h2>Upravljanje igrom</h2><div class="card"><h3>Trenutno stanje</h3><p style="margin:.2em 0;font-size:1.2rem"><b>'+esc(PH[D.phase]||D.phase)+'</b></p>';
  if(D.q)h+='<p style="margin:.2em 0">'+(D.i+1)+'. '+esc(D.q)+'</p>';
  else if(D.phase==='offer')h+='<p style="margin:.2em 0">Rizično pitanje (tekst se ne prikazuje dok se svi ne odluče). Odlučilo: '+D.decided+' / '+D.total+'</p>';
  if(D.phase==='q')h+='<p class="dim" style="margin:.2em 0">Odgovorilo: '+D.answered+' od '+D.total+'</p>';
  h+='<p><button class="b pri big" onclick="send({t:\\'next\\'})" '+(D.phase==='final'?'disabled':'')+'>'+(nbLabel()||'Kraj igre')+'</button> <span class="dim">(isto kao razmaknica na projektoru)</span></p></div>';
  h+='<div class="card"><h3>Igrači</h3>'+(D.board.length?D.board.map(function(b,k){return '<div class="pl"><b>'+(k+1)+'.</b><span>'+esc(b.name)+'</span><span class="sc dim">'+b.score+' bod.</span><span>'+yf(b.year)+' <button class="b dn" style="padding:.1em .6em;font-size:.8rem" onclick="kick('+k+')">Izbaci</button></span></div>';}).join(''):'<p class="dim">Još nema igrača.</p>')+'</div>';
  var all=D.board.map(function(b){return {id:b.id,name:b.name,score:b.score};}).concat((D.kicked||[]).map(function(b){return {id:b.id,name:b.name+' (izbačen)',score:b.score};}));
  h+='<div class="card"><h3>Spajanje profila</h3><p class="dim" style="margin:.1em 0 .5em">Ako je igrač izbačen pa ušao ponovno pod drugim imenom, spoji njegov stari profil s novim. Bodovi i put starog profila dodaju se novom, a stari nestaje.</p><div class="g2"><div><label>Stari profil (izvor)</label><select id="mf">'+all.map(function(a){return '<option value="'+a.id+'">'+esc(a.name)+' · '+a.score+' bod.</option>';}).join('')+'</select></div><div><label>Novi profil (ostaje)</label><select id="mi">'+D.board.map(function(a){return '<option value="'+a.id+'">'+esc(a.name)+' · '+a.score+' bod.</option>';}).join('')+'</select></div></div><p><button class="b pri" onclick="doMerge()">Spoji profile</button></p></div>';
  return h;}
function kick(k){var b=D.board[k];if(b&&confirm('Izbaciti igrača '+b.name+'? Njegov profil ostaje sačuvan pa ga poslije možeš spojiti s novim.'))send({t:'kick',id:b.id});}
function doMerge(){var f=+document.getElementById('mf').value,i=+document.getElementById('mi').value;if(f===i){alert('Odaberi dva različita profila.');return;}if(confirm('Spojiti odabrane profile? Ovo se ne može poništiti.'))send({t:'merge',from:f,into:i});}
function vLive(){
  var h='<h2>Rezultati uživo</h2><p class="dim">Ovako stoje igrači upravo sada (sažeti prikaz onoga što ide na projektor).</p>';
  if(D.q)h+='<div class="card"><h3>Pitanje '+(D.i+1)+' / '+D.n+'</h3><p style="margin:.1em 0;font-size:1.2rem">'+esc(D.q)+'</p>'+(D.phase==='q'?'<p class="dim">Odgovorilo: '+D.answered+' od '+D.total+'</p>':'')+'</div>';
  if(D.phase==='q'){h+='<div class="card"><h3>Odgovori uživo (na projektoru se čeka da svi odgovore)</h3>'+((D.live||[]).length?D.live.map(function(a){return '<div class="row"><b>'+esc(a.name)+': '+esc(a.text)+' <span class="cnt">'+a.sec+' s</span></b>'+(a.ok===true?'<span class="tc" style="background:#1e7a4a">točno</span>':a.ok===false?'<span class="tc" style="background:#a32626">netočno</span>':'')+(a.tc?'<span class="tc" style="background:'+a.tc+'">'+esc(a.tn)+'</span>':'')+'</div>';}).join(''):'<p class="dim">Još nitko nije odgovorio.</p>')+((D.waiting||[]).length?'<p class="dim">Čekamo: '+D.waiting.map(esc).join(', ')+'</p>':'')+'</div>';}
  if(D.phase==='reveal'&&D.reveal){var R=D.reveal;h+='<div class="card"><h3>Odgovori igrača</h3>'+(R.correct?'<p style="margin:.1em 0">Točan odgovor: <b>'+esc(R.correct)+'</b></p>':'')+(R.groups||[]).map(function(g){return '<div class="row"><b>'+esc(g.text)+' <span class="cnt">×'+g.count+'</span></b>'+(g.tc?'<span class="tc" style="background:'+g.tc+'">'+esc(g.tn)+'</span>':'')+'</div>';}).join('')+(R.stats?'<p>Točno: '+R.stats.right+' · Netočno: '+R.stats.wrong+' · Bez odgovora: '+R.stats.none+'</p>':'')+'</div>';}
  h+='<div class="card"><h3>Poredak</h3>'+D.board.map(function(b,k){var f=Math.max(0,Math.min(1,(b.year-START)/(END-START)));return '<div class="pl"><b>'+(k+1)+'.</b><span>'+(k===0&&b.score>0?'👑 ':'')+esc(b.name)+'<div class="bar"><i style="width:'+Math.round(f*100)+'%"></i></div></span><span class="sc dim">'+(b.gained?'+'+b.gained:'')+'</span><span>'+yf(b.year)+'</span></div>';}).join('')+'</div>';
  return h;}
function setOk(k,ok){var id=D.rv.items[k].id,d=dec[id]||(dec[id]={ok:false,tier:3});d.ok=ok;draw();}
function setTier(k,t){var id=D.rv.items[k].id,d=dec[id]||(dec[id]={ok:false,tier:3});d.tier=+t;}
function applyFix(){var out=D.rv.items.map(function(it){var d=dec[it.id];return {id:it.id,ok:!!(d&&d.ok),tier:d?d.tier:3};});send({t:'apply',decisions:out});}
function vFix(){
  var R=D.rv,h='<h2>Ispravljanje odgovora</h2>';
  if(D.phase==='appeal')h+='<div class="card"><p style="margin:.1em 0">Igrači još šalju prijave: <b>'+R.done+' / '+R.need+'</b>. Prijave su anonimne i pojavljuju se ispod.</p><p><button class="b pri" onclick="send({t:\\'next\\'})">Zatvori prijave i počni pregled</button></p></div>';
  else if(D.phase==='review')h+='<p class="dim">Za svaki odgovor odaberi Priznaj i kategoriju ili Odbij. Neodlučeni se odbijaju. Poredak na projektoru ostaje vidljiv.</p>';
  else if(D.phase==='verdict')return h+'<p>Odluke su poslane igračima. Pritisni gumb za konačne rezultate u tabu Upravljanje.</p>';
  else if(D.phase==='final')return h+'<p>Rezultati su prikazani.</p>';
  else if(D.phase==='lobby')return h+'<p class="dim">Prijave se pojavljuju tijekom igre.</p>';
  else h+='<p class="dim">Igrači mogu prijaviti odbijeni odgovor odmah tijekom igre. Odluke primjenjuj usput: igrač dobiva obavijest, a bodovi se ispravljaju, pa na kraju ostaje manje posla.</p>';
  var items=R.items.slice().sort(function(a,b){return a.i-b.i||b.count-a.count;}),cur=-1;
  R.items=items;
  items.forEach(function(it,k){
    if(it.i!==cur){if(cur>=0)h+='</div>';cur=it.i;h+='<div class="card"><h3>Pitanje '+it.n+': '+esc(it.q)+'</h3>';}
    var d=dec[it.id]||{ok:false,tier:3};
    h+='<div class="row"><b>'+esc(it.text)+' <span class="cnt">×'+it.count+' prijava</span></b>';
    if(D.phase!=='appeal')h+='<button class="b '+(dec[it.id]&&d.ok?'on':'')+'" onclick="setOk('+k+',true)">Priznaj</button><button class="b no '+(dec[it.id]&&!d.ok?'on':'')+'" onclick="setOk('+k+',false)">Odbij</button><select style="width:auto" onchange="setTier('+k+',this.value)" '+(d.ok?'':'disabled')+'>'+R.tiers.map(function(t,j){return '<option value="'+j+'"'+(j===d.tier?' selected':'')+'>'+esc(t.n)+'</option>';}).join('')+'</select>';
    h+='</div>';});
  if(cur>=0)h+='</div>';
  if(!items.length)h+='<p class="dim">Još nema prijavljenih odgovora.</p>';
  if(D.phase==='review')h+='<p class="fix"><button class="b pri big" onclick="applyFix()">Primijeni i prikaži rezultate</button></p>';
  else if(D.phase!=='appeal'&&items.length)h+='<p class="fix"><button class="b pri big" onclick="applyFix()">Primijeni odluke</button></p>';
  return h;}
var TYPES={open:'Obično',bonus:'Brzopotezni bonus',risk:'Rizik',estimate:'Procjena'};
function locked(i){return i<FIRST;}
function expQ(){var b=new Blob([JSON.stringify(QS,null,1)],{type:'application/json'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='pitanja.json';document.body.appendChild(a);a.click();a.remove();}
function impQ(inp){var f=inp.files[0];if(!f)return;var r=new FileReader();r.onload=function(){try{send({t:'qedit',op:'import',list:JSON.parse(r.result)});}catch(x){edMsg='Datoteka nije ispravan JSON.';draw();}};r.readAsText(f);}
function resetQ(){if(confirm('Zamijeniti sva pitanja onima iz koda servera? Tvoje izmjene nestaju.'))send({t:'qedit',op:'reset'});}
function wkRun(){WK={st:'run',d:0,t:1};send({t:'wiki',mix:WMIX});draw();}
function wkMix(v){WMIX=v;}
function wkApply(){if(confirm('Primijeniti nove kategorije odgovora? Možeš ih poslije vratiti gumbom Vrati pitanja iz koda (to briše i druge tvoje izmjene).'))send({t:'wikiapply'});}
function wkCancel(){WK=null;draw();}
function vWiki(){
  var h='<div class="card"><h3>Kategorije prema Wikipediji</h3>';
  if(!WK||WK.st==='err'){h+='<p style="margin:.2em 0">Server dohvati preglede članaka (zadnjih 60 dana) na hr.wikipedia.org za svaki odgovor i predloži nove kategorije. Traje nekoliko minuta, a prije primjene vidiš što se mijenja.</p>'+(WK?'<p class="err">'+esc(WK.msg)+'</p>':'')+'<label>Udio Wikipedije (ostatak su trenutne kategorije prema srednjoškolskom gradivu)</label><select onchange="wkMix(this.value)"><option value="0.3"'+(WMIX==='0.3'?' selected':'')+'>30 %</option><option value="0.5"'+(WMIX==='0.5'?' selected':'')+'>50 % (preporučeno)</option><option value="0.8"'+(WMIX==='0.8'?' selected':'')+'>80 %</option><option value="1"'+(WMIX==='1'?' selected':'')+'>100 %</option></select><p><button class="b pri" onclick="wkRun()" '+(FIRST>0?'disabled':'')+'>Izračunaj prijedlog</button></p>';}
  else if(WK.st==='run'){h+='<p style="margin:.2em 0">Dohvaćam podatke s Wikipedije… '+WK.d+' / '+WK.t+'</p><div class="bar"><i style="width:'+Math.round(100*WK.d/Math.max(1,WK.t))+'%;background:var(--ac)"></i></div>';}
  else{h+='<p style="margin:.2em 0">Predloženo je promjena kategorije: <b>'+WK.n+'</b>'+(WK.rep.length<WK.n?' (prikazano prvih '+WK.rep.length+')':'')+'</p><div style="max-height:260px;overflow:auto;font-size:.85rem;border:1px solid var(--ln);border-radius:8px;padding:.3em .6em">'+WK.rep.map(function(r){return '<div>'+esc(r.a)+' <span class="dim">('+esc(r.q)+')</span> · '+r.from+' → <b>'+r.to+'</b> <span class="dim">'+r.v+' pregleda u 60 dana</span></div>';}).join('')+'</div><p><button class="b pri" onclick="wkApply()">Primijeni</button> <button class="b" onclick="wkCancel()">Odbaci</button></p>';}
  return h+'</div>';}
function vQs(){
  var h='<h2>Pitanja</h2>';
  if(ed){return h+vEd();}
  h+='<div class="card"><p style="margin:.2em 0">✔ Sve se izmjene spremaju automatski u <i>questions-saved.json</i> i učitavaju pri sljedećem pokretanju servera. Ovdje možeš uređivati i kad nijedna soba nije aktivna.</p>'+(FIRST>0?'<p class="warn" style="margin:.4em 0">Prvih '+FIRST+' pitanja zaključano je jer je neka soba usred igre.</p>':'')+(edMsg?'<p class="'+(edMsg==='Spremljeno.'||edMsg.indexOf('Vraćena')===0||edMsg.indexOf('uvezena')>0?'ok':'err')+'" style="margin:.4em 0">'+esc(edMsg)+'</p>':'')+'<p style="margin:.4em 0"><button class="b" onclick="expQ()">⬇ Izvezi pitanja</button> <label class="b fl">⬆ Uvezi pitanja<input type="file" accept=".json,application/json" onchange="impQ(this)" hidden></label> <button class="b" onclick="resetQ()" '+(FIRST>0?'disabled':'')+'>↺ Vrati pitanja iz koda</button></p></div>'+vWiki()+'<div class="card">';
  QS.forEach(function(q,i){var lk=locked(i);
    h+='<div class="row"><span class="tg">'+(i+1)+'</span><b>'+esc(q.q)+' <span class="cnt">'+TYPES[q.type]+'</span></b>'+(lk?'<span class="dim">zaključano</span>':'<button class="b" onclick="editQ('+i+')">Uredi</button><button class="b" onclick="mvQ('+i+',-1)">↑</button><button class="b" onclick="mvQ('+i+',1)">↓</button><button class="b dn" onclick="delQ('+i+')">Briši</button>')+'</div>';});
  h+='</div><div class="card"><h3>Dodaj pitanje</h3>'+Object.keys(TYPES).map(function(t,k){return '<button class="b" onclick="newQ('+k+')">+ '+TYPES[t]+'</button> ';}).join('')+'</div>';
  return h;}
function editQ(i){ed=JSON.parse(JSON.stringify(QS[i]));ed.idx=i;edMsg='';draw();}
function newQ(k){var t=Object.keys(TYPES)[k];var q={type:t,q:'',hint:'',years:t==='open'?0:t==='bonus'?150:t==='risk'?200:300,time:t==='bonus'?7:0,truth:true,numeric:false,answer:'',digits:false,options:['','',''],correct:0,penalty:100,cats:[[],[],[],[],[],[],[]]};ed=q;ed.idx=-1;edMsg='';draw();}
function mvQ(i,d){send({t:'qedit',op:'move',i:i,dir:d});}
function delQ(i){if(confirm('Obrisati ovo pitanje?'))send({t:'qedit',op:'del',i:i});}
function fld(k,v){ed[k]=v;}
function edCat(t,v){ed.cats[t]=v.split(',').map(function(x){return x.trim();}).filter(Boolean);}
function edOpt(k,v){ed.options[k]=v;}
function saveQ(){send({t:'qedit',op:ed.idx<0?'add':'set',i:ed.idx,q:ed});}
function cancelQ(){ed=null;edMsg='';draw();}
function vEd(){
  var t=ed.type,h='<div class="card"><h3>'+(ed.idx<0?'Novo pitanje':'Uređivanje pitanja '+(ed.idx+1))+' · '+TYPES[t]+'</h3>';
  h+='<label>Tekst pitanja</label><input value="'+esc(ed.q)+'" oninput="fld(\\'q\\',this.value)"><label>Podnaslov (neobavezno)</label><input value="'+esc(ed.hint||'')+'" oninput="fld(\\'hint\\',this.value)">';
  if(t==='open'){h+='<label>Odgovori po kategorijama (odvoji ih zarezom). Što je kategorija viša, to je odgovor rjeđi.</label>'+ed.cats.map(function(c,j){var T=TIERS[j];return '<label><span class="tc" style="background:'+T.c+'">'+(j+1)+'. '+esc(T.n)+'</span></label><textarea oninput="edCat('+j+',this.value)">'+esc(c.join(', '))+'</textarea>';}).join('');}
  if(t==='bonus'){h+='<div class="g2"><div><label>Vrsta</label><select onchange="fld(\\'numeric\\',this.value===\\'1\\');draw()"><option value="0"'+(ed.numeric?'':' selected')+'>Točno / netočno</option><option value="1"'+(ed.numeric?' selected':'')+'>Upisuje se broj</option></select></div><div>'+(ed.numeric?'<label>Točan broj</label><input value="'+esc(ed.answer)+'" oninput="fld(\\'answer\\',this.value)">':'<label>Tvrdnja je</label><select onchange="fld(\\'truth\\',this.value===\\'1\\')"><option value="1"'+(ed.truth?' selected':'')+'>Točna</option><option value="0"'+(ed.truth?'':' selected')+'>Netočna</option></select>')+'</div></div><label>Vrijeme za odgovor (s)</label><input type="number" value="'+(ed.time||7)+'" oninput="fld(\\'time\\',+this.value)"><label>Godine za točan odgovor</label><input type="number" value="'+ed.years+'" oninput="fld(\\'years\\',+this.value)">';}
  if(t==='risk'){h+='<label>Tri ponuđena odgovora (jedan je točan)</label>'+[0,1,2].map(function(k){return '<input style="margin:.2em 0" value="'+esc(ed.options[k]||'')+'" oninput="edOpt('+k+',this.value)">';}).join('')+'<div class="g2"><div><label>Točan je odgovor br.</label><select onchange="fld(\\'correct\\',+this.value)">'+[0,1,2].map(function(k){return '<option value="'+k+'"'+(ed.correct===k?' selected':'')+'>'+(k+1)+'</option>';}).join('')+'</select></div><div><label>Godine za točan / oduzimanje za netočan</label><div class="g2"><input type="number" value="'+ed.years+'" oninput="fld(\\'years\\',+this.value)"><input type="number" value="'+ed.penalty+'" oninput="fld(\\'penalty\\',+this.value)"></div></div></div>';}
  if(t==='estimate'){h+='<div class="g2"><div><label>Točan broj</label><input value="'+esc(ed.answer)+'" oninput="fld(\\'answer\\',this.value)"></div><div><label>Bodovanje</label><select onchange="fld(\\'digits\\',this.value===\\'1\\')"><option value="0"'+(ed.digits?'':' selected')+'>Po bliskosti broju</option><option value="1"'+(ed.digits?' selected':'')+'>Po broju točnih decimala</option></select></div></div><label>Godine za potpuno točno</label><input type="number" value="'+ed.years+'" oninput="fld(\\'years\\',+this.value)">';}
  h+=(edMsg?'<p class="'+(edMsg==='Spremljeno.'?'':'err')+'">'+esc(edMsg)+'</p>':'')+'<p><button class="b pri" onclick="saveQ()">Spremi</button> <button class="b" onclick="cancelQ()">Natrag</button></p></div>';
  return h;}
(function(){var sp=null;try{sp=sessionStorage.getItem('hubp');}catch(x){}if(sp)connect(sp);else login();})();
</script></html>`;


function makeRoom(hostWs) {
  const r = { created: Date.now(), lastSeen: Date.now(), code: newCode(), host: hostWs, players: new Map(), answers: new Map(), phase: 'lobby', i: -1, openAt: 0, endsAt: 0, reveal: null, timer: null, seq: 0, appeals: new Map(), decided: new Set() };
  r.key = Math.random().toString(36).slice(2, 10); rooms.set(r.code, r); return r;
}
const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u === '/api/info') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ ip: lanIp() })); }
  const lg = u.match(/^\/(logo|portrait)\/([a-z0-9-]+)$/i);
  if (lg) { if (!sendLogo(lg[2], res, lg[1].toLowerCase() === 'logo' ? 'logos' : 'portraits')) { res.statusCode = 404; res.end(); } return; }
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(u === '/play' ? PLAY : u === '/host' ? HOST.replace('@@SYMS@@', SYMS) : u === '/start' ? START_PAGE : u === '/hub' || u === '/review' ? HUB : LANDING);
});

const wss = new WebSocketServer({ server });
wss.on('connection', ws => {
  let room = null, pid = null, isHostConn = false, isHub = false, isAdmin = false;
  ws.on('close', () => { admins.delete(ws); pushAdmin(); });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (pid && room && !isHub && !isHostConn && !room.players.has(pid) && m.t !== 'join') return; // izbačeni igrač
    if (m.t === 'host') {
      const ex = m.code ? rooms.get(String(m.code).toUpperCase()) : null;
      if (ex && (!ex.host || ex.host.readyState !== 1)) { room = ex; room.host = ws; } else room = makeRoom(ws);
      isHostConn = true; push(room);
    } else if (m.t === 'join') {
      const r = rooms.get(String(m.code || '').toUpperCase());
      if (!r) return send(ws, { t: 'err', msg: 'Soba s tom šifrom ne postoji.' });
      const id = String(m.tok || '').slice(0, 40);
      if (r.kicked && r.kicked.has(id)) return send(ws, { t: 'err', msg: 'Voditelj te je izbacio iz sobe.' });
      let p = r.players.get(id);
      if (p) p.ws = ws;
      else r.players.set(id, p = { id, pub: ++r.seq, name: String(m.name || 'Igrač').slice(0, 16), col: Math.max(0, Math.min(PAL.length - 1, m.col | 0)), ws, score: 0, gained: 0, av: Math.max(0, Math.min(AVS.length - 1, m.av | 0)), tier: -1, same: 0, mult: 1, last: '', hist: [], pop: null, rt: 0, na: 0, limes: 0, risk: 0, rej: [], appealed: false, fixed: [], reported: [], verdicts: [] });
      room = r; pid = id; push(r);
    } else if (m.t === 'admin') {
      if (String(m.pass) !== HUB_PASS) return send(ws, { t: 'err', msg: 'Pogrešna lozinka.' });
      isAdmin = true; admins.add(ws); send(ws, { t: 'qs', list: qList(), first: firstEditable() }); send(ws, { t: 'rooms', list: roomsList(), first: firstEditable() });
    } else if (m.t === 'leave' && isHub) {
      if (room && room.hubs) room.hubs.delete(ws); room = null; isHub = false; send(ws, { t: 'rooms', list: roomsList(), first: firstEditable() });
    } else if (m.t === 'create' && isAdmin) {
      const r = makeRoom(null); pushAdmin(); send(ws, { t: 'created', code: r.code });
    } else if (m.t === 'wiki' && isAdmin) {
      if (wikiJob) return send(ws, { t: 'wikierr', msg: 'Izračun je već u tijeku.' });
      if (firstEditable() > 0) return send(ws, { t: 'wikierr', msg: 'Dok je neka soba usred igre, kategorije se ne mogu mijenjati.' });
      const mix = Math.max(0, Math.min(1, Number(m.mix))); wikiPending = null; wikiJob = true; send(ws, { t: 'wikip', done: 0, total: 1 });
      const bc = o => admins.forEach(w => send(w, o)); let lastP = 0;
      runWiki(isNaN(mix) ? 0.5 : mix, (d, t) => { if (Date.now() - lastP > 700) { lastP = Date.now(); bc({ t: 'wikip', done: d, total: t }); } })
        .then(r => { wikiPending = r.list; bc({ t: 'wikid', n: r.rep.length, rep: r.rep.slice(0, 400) }); })
        .catch(e => bc({ t: 'wikierr', msg: e.message })).finally(() => { wikiJob = null; });
    } else if (m.t === 'wikiapply' && isAdmin) {
      if (!wikiPending) return send(ws, { t: 'wikierr', msg: 'Nema izračuna za primjenu.' });
      if (firstEditable() > 0) return send(ws, { t: 'wikierr', msg: 'Dok je neka soba usred igre, kategorije se ne mogu mijenjati.' });
      try { const nl = wikiPending.map(d => cleanQ(d)); QUESTIONS.length = 0; nl.forEach(q => QUESTIONS.push(q)); wikiPending = null; saveQuestions(); pushQs(); admins.forEach(w => send(w, { t: 'wikiok' })); }
      catch (e) { send(ws, { t: 'wikierr', msg: e.message }); }
    } else if (m.t === 'close' && isAdmin) {
      const r = rooms.get(String(m.code || '').toUpperCase()); if (!r) return;
      clearTimeout(r.timer); rooms.delete(r.code);
      r.players.forEach(p => send(p.ws, { t: 'kicked' })); send(r.host, { t: 'closed' }); if (r.hubs) r.hubs.forEach(h => send(h, { t: 'closed', code: r.code }));
      pushAdmin();
    } else if (m.t === 'hub' || m.t === 'review') {
      const r = rooms.get(String(m.code || '').toUpperCase());
      if (!r) return send(ws, { t: 'err', msg: 'Soba s tom šifrom ne postoji.' });
      if (!(isAdmin || (m.key && r.key === String(m.key)) || (m.pass != null && String(m.pass) === HUB_PASS))) return send(ws, { t: 'err', msg: 'Pogrešna lozinka.' });
      room = r; isHub = true; (r.hubs = r.hubs || new Set()).add(ws); ws.on('close', () => r.hubs.delete(ws));
      send(ws, { t: 'qs', list: qList(), first: firstEditable() }); push(r);
    } else if (m.t === 'apply' && room && isHub) {
      applyDecisions(room, m.decisions);
    } else if (m.t === 'kick' && room && isHub) {
      kickPlayer(room, m.id | 0);
    } else if (m.t === 'merge' && room && isHub) {
      mergePlayers(room, m.from | 0, m.into | 0);
    } else if (m.t === 'qedit' && (isAdmin || (room && isHub))) {
      try {
        const i = m.i | 0, first = firstEditable();
        if (m.op === 'add') { QUESTIONS.push(cleanQ(m.q || {})); }
        else if (m.op === 'reset' || m.op === 'import') {
          if (first > 0) throw new Error('Dok je neka soba usred igre, cijeli popis se ne može zamijeniti.');
          if (m.op === 'reset') resetQuestions();
          else {
            if (!Array.isArray(m.list) || !m.list.length) throw new Error('Datoteka nema nijedno pitanje.');
            const nl = m.list.map((d, k) => { try { return cleanQ(d || {}); } catch (e) { throw new Error((k + 1) + '. pitanje: ' + e.message); } });
            QUESTIONS.length = 0; nl.forEach(q => QUESTIONS.push(q));
          }
        } else {
          if (i < first || i >= QUESTIONS.length) throw new Error('To se pitanje više ne može mijenjati (soba ga je već odigrala ili je u tijeku).');
          if (m.op === 'set') QUESTIONS[i] = cleanQ(m.q || {});
          else if (m.op === 'del') { if (QUESTIONS.length <= 1) throw new Error('Mora ostati barem jedno pitanje.'); QUESTIONS.splice(i, 1); }
          else if (m.op === 'move') { const j = i + (m.dir < 0 ? -1 : 1); if (j < first || j >= QUESTIONS.length) throw new Error('Pitanje se tu ne može pomaknuti.'); [QUESTIONS[i], QUESTIONS[j]] = [QUESTIONS[j], QUESTIONS[i]]; }
          else throw new Error('Nepoznata radnja.');
        }
        saveQuestions(); pushQs(); send(ws, { t: 'qok', close: m.op === 'set' || m.op === 'add', op: m.op });
      } catch (e) { send(ws, { t: 'qerr', msg: e.message }); }
    } else if (m.t === 'appeal' && room && pid && ['offer', 'q', 'reveal', 'appeal'].includes(room.phase)) {
      const p = room.players.get(pid), live = room.phase !== 'appeal'; if (!p || (!live && p.appealed)) return;
      (Array.isArray(m.items) ? m.items : []).forEach(it => {
        const k = norm(String(it.text || '')), x = p.rej.find(y => y.i === (it.i | 0) && y.k === k); if (!x) return;
        const id = x.i + '|' + k; if (room.decided.has(id) || p.reported.some(y => y.id === id)) return;
        const a = room.appeals.get(id) || { i: x.i, text: x.text, count: 0 }; a.count++; room.appeals.set(id, a); p.reported.push({ id, i: x.i, text: x.text });
      });
      if (!live) p.appealed = true; push(room);
    } else if (m.t === 'next' && room && (isHostConn || isHub)) {
      if (room.phase === 'offer') openRisk(room); else if (room.phase === 'q') reveal(room); else if (room.phase === 'appeal') endAppeal(room);
      else if (room.phase === 'review' || room.phase === 'verdict') { room.phase = 'final'; push(room); } else if (room.phase !== 'final') startQ(room);
    } else if (m.t === 'ans' && room && pid && room.phase === 'q' && Date.now() >= room.openAt && !room.answers.has(pid)) {
      const text = String(m.text || '').trim().slice(0, 40);
      if (!text) return;
      const qd = QUESTIONS[room.i]; let key = null;
      if (!['open', 'estimate'].includes(qType(qd)) && !qd.numeric) return;
      if (qType(qd) === 'estimate' || qd.numeric) { if (parseNum(text) === null) return send(ws, { t: 'reject', text, msg: 'Upiši broj, npr. 1000 ili 1,5.' }); }
      else {
        key = qd.cmap ? resolveAnswer(qd, text) : null;
        if (!key) {
          if (!m.force) { const s = suggest(room, text); if (s) return send(ws, { t: 'confirm', text, suggestion: s }); }
          if (qd.known && !qd.known.some(k => norm(k) === norm(text))) {
            const pp = room.players.get(pid), kk = norm(text);
            if (pp && !pp.rej.some(y => y.i === room.i && y.k === kk)) pp.rej.push({ i: room.i, text, k: kk });
            console.log('ODBIJENO\t' + qd.q + '\t' + text);
            fs.appendFile(path.join(__dirname, 'odbijeni-odgovori.txt'), qd.q + '\t' + text + '\n', () => {});
            return send(ws, { t: 'reject', text });
          }
        }
      }
      room.answers.set(pid, { text, n: key || norm(text), t: Date.now() });
      if (room.answers.size >= room.players.size) reveal(room); else push(room);
    } else if (m.t === 'risk' && room && pid && room.phase === 'offer' && room.dec && !room.dec.has(pid)) {
      room.dec.set(pid, !!m.yes);
      if (room.dec.size >= room.players.size) openRisk(room); else push(room);
    } else if (m.t === 'pick' && room && pid && room.phase === 'q' && Date.now() >= room.openAt && !room.answers.has(pid)) {
      const qd = QUESTIONS[room.i], ty = qType(qd);
      if (ty === 'bonus') { const i = m.i === 0 ? 0 : 1; room.answers.set(pid, { text: i === 0 ? 'Točno' : 'Netočno', n: String(i), i, t: Date.now() }); }
      else if (ty === 'risk' && room.riskers && room.riskers.has(pid)) { const o = room.opts.get(pid), i = m.i | 0; if (i < 0 || i >= o.length) return; room.answers.set(pid, { text: qd.options[o[i]], n: String(o[i]), i: o[i], t: Date.now() }); }
      else return;
      if (room.answers.size >= (ty === 'risk' ? room.riskers.size : room.players.size)) reveal(room); else push(room);
    }
  });
});

server.listen(PORT, () => console.log('Početna: http://localhost:' + PORT + '   |   projektor: http://localhost:' + PORT + '/host   |   mobiteli (ista Wi-Fi mreža): http://' + lanIp() + ':' + PORT));
