# Pikkujouluvisa 2026

| Sivu | Mitä |
|---|---|
| `/` | Päävalikko: omat pisteet, taso, saavutukset, viestit ja linkit peleihin. Aukeaa vasta show-pelin jälkeen |
| `/show`, `/pelaa`, `/juonto` | Show-peli (alla) |
| `/soolo` | Soolovisa: 10 kysymystä arvottuna 30:n pankista, yksi yritys, enintään 10 000 p |
| `/haaste` | Kaksintaistelu 2–4 pelaajalle huonekoodilla: 7 kysymystä, voittajalle +500 p (vain jos jokainen sai pisteitä), tulostauluun lasketaan 3 parasta 5 ensimmäisestä (sen jälkeen harjoituspelejä) |
| `/tori` | Tori: tökkäykset, pistekauppa, vedot, palkkiot ja tulosvedot (alla) |
| `/pulmat` | Joulupulmat: 13 pulman sarja omaan tahtiin (arvoitukset, salakirjoitukset, päättely, Oulu) |
| `/tehtava` | Salainen tehtävä: etsi kohteesi ja pyydä häneltä koodi |
| `/tonttu/{koodi}` | QR-tontun löytäminen (tontut luodaan ja tulostetaan sivulla `/juonto/tontut`) |
| `/tonttu` | Tontun koodin syöttö käsin, jos kamera ei toimi |
| `/sanat` | Sanapaja: sanasekoitus ja sanahaku omaan tahtiin |
| `/chat` | Yhteinen chat, jossa on kolme pääsiäismunaa |
| `/noppa` | Tutustumisnoppa: kenen kanssa, mistä jutellaan ja lopuksi. Ei pisteitä, toimii myös isolla näytöllä |
| `/peukut` | Tonttupeukut: nimetön kiitos toiselle osallistujalle |
| `/tulokset` | Reaaliaikainen tulostaulu. Isolla näytöllä mukana QR-koodi ja tapahtumavirta |

Soolovisan ja kaksintaistelujen kysymykset ovat tiedostossa `content/games.json`. Soolovisaan arvotaan jokaiselle omat 10 kysymystä, ja kaksintaisteluun valitaan ensisijaisesti kysymyksiä, joita kukaan huoneen pelaajista ei ole vielä nähnyt. Vastausvaihtoehtojen järjestys sekoitetaan joka pelissä. Lisää kysymyksiä pankin loppuun: nähdyt kysymykset tunnistetaan tekstistä. Kysymykset päätyvät vain palvelimelle: rajapinta `/api/game` tarkistaa vastaukset ja kirjoittaa pisteet, joten selaimesta ei voi huijata.
Pisteet lukitaan ajan `NEXT_PUBLIC_SCORES_LOCK_AT` jälkeen (oletus pe 11.12. klo 23.59). Peliaikaa on siis perjantai-illan loppuun.

**Show-peli ensin:** ilta alkaa show-pelillä, ja pelaajat rekisteröityvät (salainen nimimerkki, oikea nimi, vihje) liittyessään siihen sivulla `/pelaa`. Siihen asti kaikki muut sivut ohjaavat show-peliin, ja palvelin hylkää muiden pelien toiminnot. Kun show-peli päättyy finaaliin, `gate/menuOpen` asettuu todeksi ja päävalikko aukeaa kaikille. Juontaja voi avata tai sulkea päävalikon käsin `/juonto`-sivulla, ja show-pelin nollaus sulkee sen (harjoituskierroksen jälkeen). Myöhässä tulevat rekisteröityvät suoraan päävalikossa.

## Palvelimen avain (kerran)

1. Firebase Console → Project settings → Service accounts → **Generate new private key**.
2. Lisää JSON ympäristömuuttujaksi `FIREBASE_SERVICE_ACCOUNT` Verceliin (Settings → Environment Variables) ja paikallisesti tiedostoon `.env.local`. Arvo voi olla yhdellä rivillä tai base64-koodattuna.
3. Tee Vercelissä uusi julkaisu, jotta muuttuja tulee käyttöön.

## Salaiset nimimerkit

Liittyessään pelaaja antaa salaisen nimimerkin, oikean nimensä ja halutessaan vihjeen itsestään. Oikean nimen näkee vain juontaja (`/juonto` → palkintolista).

- Nimimerkki näkyy muille vain, jos pelaaja on kokonaispisteissä **top-10:ssä**, nousee show-pelin **palkintopallille** tai tekee **julkisen tarjouksen tai vedon** torilla (torikauppias). Muut näkyvät tulostaululla anonyymillä tunnisteella, esim. ”🦊 #417”.
- Nimimerkin voi myös **oppia**: kaupan, vedon, tökkäyksen, kaksintaistelun tai salaisen tehtävän osapuolet oppivat toistensa nimimerkit. Tonttujahdin tontut antavat vihjeitä nimimerkeistä.
- Tökkäys, osoitettu tarjous ja osoitettu veto tehdään **nimimerkillä**. Väärä arvaus maksaa 25 p, ja seuraavaa voi yrittää vasta 15 sekunnin päästä.
- Show-pelin äänestyskysymyksissä vaihtoehtoina ovat oikeat nimet, koska ne eivät paljasta nimimerkkejä.

## Tori: tökkäykset, kauppa ja vedot

- **Tökkäys:** jokaisella on alussa 3 tökkäystä. Tökkäys lähettää valitun pelaajan 15 minuutin saldovapaalle. Saldovapaalla ei voi vastata show-peliin (sääntö ja juontokone hylkäävät vastaukset), luoda huonetta tai liittyä huoneeseen, vastata kesken olevassa pelissä eikä käydä kauppaa. Saldovapaan jälkeen pelaaja on 15 min suojassa uudelta tökkäykseltä. Itseään ei voi tökätä.
- **Kauppa:** tarjous on muotoa ”annan X p + Y tökkäystä, pyydän Z p + W tökkäystä”, ja se osoitetaan yhdelle pelaajalle tai kaikille. Molemmilla puolilla on oltava jotain, joten lahjoituksia ei voi tehdä. Yhdellä puolella voi olla enintään 2000 p ja 3 tökkäystä. Tökkäyksiä voi siis myydä pisteillä, vaihtaa ja ostaa.
- **Vedot:** kolikko tai kivi-sakset-paperi, panos 50–500 p. Voittaja vie häviäjän panoksen, ja kivi-sakset-paperin tasapelistä kumpikaan ei maksa. Haastajan valinta pysyy salassa, kunnes haaste otetaan vastaan.
- Avoimia tarjouksia ja vetoja voi olla kerrallaan enintään 3. Pisteiden siirrot näkyvät tulostaulussa omana Tori-sarakkeenaan. Kauppaa tai vetoa ei voi tehdä, jos saldo ei riitä.
- **Torisaldon raja ±2 000 p:** kenenkään torilta saama tai sinne menettämä nettosumma ei voi ylittää 2 000 p:tä. Näin pisteitä ei voi kasata yhdelle pelaajalle lahjoittamalla. Jos palkkio tai tulosvedon voitto ylittäisi rajan, palkkion ylimenevä osa palautetaan asettajalle ja tulosvedon ylimenevä osa jää jakamatta.
- **Palkkiot:** kuka tahansa voi asettaa 50–500 p palkkion toisen pelaajan päähän. Kohteen voi valita tulostaululta ilman nimimerkkiä. Seuraava, joka tökkää kohteen, kuittaa kaikki hänen palkkionsa. Pisteet otetaan heti asettajan saldosta, ja palkkion voi perua, kunnes joku kuittaa sen. Kuittaamattomat palkkiot jäävät kuluiksi.
- **Tulosvedot:** juontaja avaa vedon (esim. ”Kuka johtaa klo 23?”), pelaajat veikkaavat pelaajaa 50–300 p panoksella. Juontaja sulkee veikkauksen ja ratkaisee vedon. Potti jaetaan oikein veikanneiden kesken panosten suhteessa, ja jos kukaan ei osu, panokset palautetaan.
- Tökkäykset näkyvät tapahtumavirrassa ja show-näytön kulmassa. Tökkääjä pysyy julkisesti salassa, mutta tökätty saa tietää hänen nimimerkkinsä.
- Kaupat ja vedot lukittuvat samaan aikaan kuin pisteet.

## Juontajan tapahtumat (`/juonto`)

- **⚡ Tuplapisteet 10 min:** tapahtuman aikana löydetyt tontut, suoritetut salaiset tehtävät ja ratkaistut pulmat tuplaavat pisteensä. Show-peli, soolovisa ja kaksintaistelut eivät tuplaannu (reiluuden vuoksi: niissä ajoitus ratkaisisi liikaa).
- **🕊️ Joulurauha 10 min:** ei tökkäyksiä eikä uusia vetoja.
- **🎁 Lahjasade:** jokainen saa yhden tökkäyksen lisää.
- **Tökkäysten tauko:** pysyvä kytkin, esimerkiksi show-pelin ajaksi.
- **Tulosvedot** ja **palkintolista** oikeilla nimillä (top-10 ja lämpimin tonttu).

## Joulupulmat (`/pulmat`)

Itsenäinen pulmasarja tiedostossa `content/pulmat.json`: arvoituksia, salakirjoituksia, päättelyä ja Oulu-tietoutta, 100–300 p kappale (koko sarja 2 600 p). Pulmat avautuvat yksi kerrallaan.

- Vastaukset tarkistetaan palvelimella. Isoilla kirjaimilla, välimerkeillä ja tarkkeilla ei ole väliä (”Nappaimisto” = ”näppäimistö”). Hyväksyttäviä vastauksia voi antaa useita (`answers`).
- Väärän vastauksen jälkeen on 3 sekunnin tauko.
- **Vihje** puolittaa pulman pisteet. **Luovuttamalla** näkee vastauksen, ei saa pisteitä ja pääsee seuraavaan pulmaan.
- Tapahtumavirtaan tulevat kunkin pulman ensimmäinen ratkaisija ja koko sarjan ratkaisijat. Tuplapisteet koskevat myös pulmia.
- Pulmia voi muokata ja lisätä suoraan JSON-tiedostoon. Pulmat näytetään tiedoston järjestyksessä.

## Chat ja pääsiäismunat (`/chat`)

Kaikille yhteinen chat, joka on alanavigaatiossa. Viestit näkyvät nimellä, jonka katsoja tuntee (nimimerkki tai 🦌#123), joten salainen nimimerkki ei paljastu chatissa. Viesti on enintään 200 merkkiä, ja seuraavan voi lähettää aikaisintaan 3 sekunnin päästä. Juontaja näkee sivulla `/juonto` viimeisimmät viestit oikeine niminein ja voi poistaa viestin tai hiljentää lähettäjän 30 minuutiksi.

Pääsiäismunat on määritelty tiedostossa `content/salat.json`. Ne tunnistetaan palvelimella, joten salaisuudet eivät näy sivun koodissa. Pisteet kirjataan sarakkeeseen ”Salaisuudet”, ja jokainen löytö näkyy tapahtumavirrassa kertomatta, mikä muna löytyi.

1. **Tonttujen kirjaimet:** jokaisessa QR-tonttutarrassa on yksi salasanan (REVONTULI) kirjain ja sen paikka, esim. ”3/9 V”. Kirjain näkyy myös tontun löytäessä, ja kerätyt kirjaimet näkyvät etusivun tonttujahtikortissa. Kun koko sanan kirjoittaa chattiin, ruudulle syttyvät revontulet. Kolme ensimmäistä saa 300, 200 ja 100 p, loput 50 p. Sana ei näy muille chatissa.
2. **Toripolliisi:** kun viestissä mainitsee Toripolliisin, patsas kuiskaa arvoituksen vain kirjoittajalle. Oikea vastaus chattiin antaa 150 p, eikä vastaus näy muille. Vihje: chatin otsikossa kerrotaan, että Toripolliisi valvoo.
3. **/glögi:** komento sataa glögimukeja ja antaa kerran 100 p. Vihje tulee Joulupulmien ja Sanapajan loppuruudussa.

Tonttujen määrä kannattaa mitoittaa niin, että jokainen kirjain on vähintään yhdessä tontussa (REVONTULI = 9 tonttua tai enemmän).

## Sanapaja (`/sanat`)

Kaksi sanapeliä tiedostossa `content/sanat.json`. Pisteet kirjataan omaan sarakkeeseen ”Sanapaja”. Tuplapisteet eivät koske sanapajaa.

- **Sanasekoitus:** 12 sanaa, jotka pitenevät loppua kohti (40–150 p, yhteensä 870 p). Pelaaja napauttaa sekoitetut kirjaimet oikeaan järjestykseen, ja vastaus lähtee automaattisesti, kun kaikki kirjaimet on käytetty. Kirjaimet sekoitetaan pelaajakohtaisesti, joten vierustoverin järjestys ei auta. Vihje puolittaa pisteet, ja sen jälkeen voi luovuttaa. Väärän vastauksen jälkeen on 2 sekunnin tauko.
- **Sanahaku:** 12 sanaa kirjainruudukossa (vaaka, pysty tai vino, myös takaperin valittuna). Sanan saa vetämällä sormella tai napauttamalla ensimmäistä ja viimeistä kirjainta. 40 p / sana ja 300 p bonus, kun kaikki on löydetty (yhteensä 780 p). Ruudukko lasketaan sanoista ja on kaikille sama. Palvelin tarkistaa jokaisen löydön.
- Jos sanoja muuttaa, päivitä myös määrät `SANAT_SEKOITUS_TOTAL` ja `SANAT_HAKU_TOTAL` tiedostossa `lib/games/progress.ts`.

## Tonttujahti, salainen tehtävä ja piilokiitokset

- **Tonttujahti:** juontaja luo sivulla `/juonto/tontut` haluamansa määrän QR-tonttuja, tulostaa ne ja piilottaa juhlapaikalle. Tontut ovat pieniä mustavalkoisia tarroja, 12 (70 × 74 mm) tai 24 (52 × 50 mm) A4-arkille. Tulosta 100 %:n koossa ilman reunuksia ja leikkaa pisteviivoja pitkin. Jokaisessa kortissa on QR-koodin lisäksi sama 6-merkkinen koodi kirjoitettuna (esim. `K7M P2Q`), jonka voi syöttää sivulla `/tonttu`. Koodeissa ei ole sekoittuvia merkkejä (i, l, o, 0, 1), eikä isoilla ja pienillä kirjaimilla ole väliä. Nopein skannaaja saa eniten pisteitä: kunkin tontun ensimmäinen löytäjä saa 500 p, seuraavat 400, 300 ja 200, ja loput 100 p. Jokainen löytö antaa vihjeen jonkun tuntemattoman pelaajan nimimerkistä (alkukirjain ja pituus).
- **Salainen tehtävä:** jokainen saa kohteen ja hänen vihjeensä (esim. ”punainen villapaita”). Kun löydät kohteen, pyydä häneltä hänen 4-numeroinen koodinsa. Etsijä saa 500 p viidestä ensimmäisestä löydöstä ja sen jälkeen 100 p, löydetty saa 150 p, ja molemmat oppivat toistensa nimimerkit. Sen jälkeen etsijä saa uuden kohteen.
- **Piilokiitokset:** jokainen voi lähettää nimettömiä piilokiitoksia niin monelle kuin haluaa, yhden kullekin. Saaja valitaan oikealla nimellä. Piilokiitokset eivät anna pisteitä. Eniten saanut palkitaan lämpimimpänä tonttuna.

# Show-peli: yhteinen peli isolla näytöllä

| Sivu | Kuka | Mitä |
|---|---|---|
| `/show` | Iso näyttö + kaiuttimet | Pyörittää peliä: kysymykset, ajastin, äänet, tulokset |
| `/pelaa` | Pelaajien puhelimet (QR-koodi aulassa) | Liittyminen nimellä ja vastaaminen |
| `/juonto` | Juontajan puhelin | Kaukosäädin. Näyttää myös oikean vastauksen etukäteen |

## Käyttöönotto Firebasessa (kerran)

1. **Säännöt:** kopioi `database.rules.json` kohtaan Realtime Database → Rules ja paina Publish.
2. **Juontaja-avain:** lisää Realtime Database → Data -näkymässä juureen avain `config/hostKey`, jonka arvoksi tulee keksimäsi salasana (merkkijono). Sääntöjen takia avainta ei voi lukea selaimesta.
3. **Kysymykset:** avaa `/show`, kirjaudu avaimella ja paina Käynnistä show. Valitse alapalkista **Lataa kysymykset** ja sitten `content/show.json`. Kysymykset tallentuvat polkuun `private/show`, jota vain juontaja voi lukea. Oikeat vastaukset eivät siis ole pelaajien saatavilla.

## Illan kulku

1. Avaa `/show` isolle näytölle, kirjaudu ja paina **Käynnistä show**. Napin painallus sallii äänet selaimessa. **F** vaihtaa koko näytön tilaan.
2. Pelaajat skannaavat QR-koodin ja rekisteröityvät: salainen nimimerkki, oikea nimi ja vihje.
3. Ohjaa peliä välilyönnillä tai `/juonto`-kaukosäätimellä:
   aula → kierroksen esittely → kysymys → paljastus → … → tilanne kierroksen lopussa → … → finaali ja palkintokoroke.
4. Kysymys paljastetaan automaattisesti, kun aika loppuu tai kaikki ovat vastanneet.
5. Finaalin jälkeen päävalikko aukeaa: pelaajien puhelimiin tulee **Päävalikkoon**-nappi, ja muita pelejä voi pelata pe klo 23.59 asti.

Pikanäppäimet isolla näytöllä: **välilyönti/→** seuraava, **Enter** paljasta heti, **R** toista ääni, **M** musiikki päälle/pois, **T** puhe päälle/pois, **F** koko näyttö.
Ohjauspalkki näkyy, kun hiiren vie näytön alareunaan.

Vain yksi `/show`-näyttö ohjaa peliä kerrallaan. Jos avaat toisen, se toimii pelkkänä näyttönä, kunnes painat **Ota ohjaus**.

## Sisällönhallinta (`/sisalto`, vain paikallisesti)

Käynnistä `npm run dev` ja avaa http://localhost:3000/sisalto. Sivulla voi muokata show-pelin, soolovisan, kaksintaistelun, joulupulmien, Sanapajan ja salaisuuksien kysymyksiä ja vastauksia. Tallennus tarkistaa sisällön ja kirjoittaa tiedostot `content/*.json` (pulmien ja sanojen määrät päivittyvät `content/counts.json`-tiedostoon). Tuotannossa sivu ei toimi, joten vastaukset eivät ole kenenkään haettavissa.

- Tuotantoon muutokset menevät commitilla ja julkaisulla.
- Show-pelin kysymykset pitää lisäksi ladata uudelleen juontajapalkin **Lataa kysymykset** -napilla.
- Show-kysymyksille voi valita äänen (ei ääntä, äänitiedosto tai melodia) ja kuvan. Tiedostot ladataan sivulla, ja ne tallentuvat kansioihin `public/audio` ja `public/kuvat`. Melodiaa voi kuunnella editorissa. Tiedostot ovat julkisia, joten vastaus ei saa näkyä tiedostonimessä.
- Jos vaihdat revontulisanan, tulosta QR-tontut uudelleen.

## Kysymystyypit (`content/show.json`)

| type | Kentät | Pisteytys |
|---|---|---|
| `choice` | `options`, `answer` (indeksi) | Oikea vastaus 500–1000 p nopeuden mukaan |
| `closest` | `correct`, `unit` | Lähin 1000, 2. 700, 3. 500, parempi puolikas 250 |
| `order` | `items` oikeassa järjestyksessä, `orderHint` | 1000 × oikeilla paikoilla olevien osuus |
| `vote` | `options` tai `"optionsFrom": "players"` | Enemmistön kanssa samaa mieltä 500 p |

Yhteiset kentät: `durationSec`, `double` (tuplapisteet), `fact` (näytetään paljastuksessa) ja `image`.

**Äänet:**
- `"audio": "/audio/tiedosto.mp3"` soittaa tiedoston kansiosta `public/audio/`, esimerkiksi "Kenen ääni?" -kierroksen äänitteet.
- `"melody": { "notes": "E5:1 G5:0.5 -:1", "bpm": 120, "reverse": true, "wave": "square" }` soittaa syntetisoidun melodian. Laulut ovat tekijänoikeusvapaita kansanlauluja, ja `reverse` soittaa ne takaperin.
- Taustamusiikki: jos kansiossa on `public/audio/aula.mp3` tai `public/audio/miettiminen.mp3`, ne soivat. Muuten soi syntetisoitu kulkuskelloluuppi.
- Kysymykset luetaan ääneen selaimen suomenkielisellä puheäänellä. Äänikysymyksiä ei lueta.

## Harjoittelu ilman Firebasea

Lisää osoitteisiin `?local=1` (vain kehitysympäristössä, `npm run dev`), esimerkiksi `/show?local=1` ja `/pelaa?local=1`. Peli toimii silloin saman selaimen välilehtien välillä, ja jokainen välilehti on oma pelaajansa. Juontaja-avaimeksi kelpaa mikä tahansa. `?local=0` palauttaa Firebase-tilan.

## Pisteet leaderboardiin

Jokaisen paljastuksen jälkeen show-pelin kokonaispisteet kirjoitetaan polkuun `scores/{uid}/show`, josta illan yhteinen leaderboard voi koota ne.

## Pistetasapaino

| Peli | Maksimi | Huom. |
|---|---|---|
| Show-peli | ~20 500 | 20 kysymystä, finaali ×2, ei tuplapisteitä |
| Soolovisa | 10 000 | yksi yritys, ei tuplapisteitä |
| Kaksintaistelut | 12 000 | 3 parasta 5 ensimmäisestä pelistä, voittobonus vain jos kaikki saivat pisteitä, ei tuplapisteitä |
| Joulupulmat | 2 600 | tuplapisteet mahdollisia |
| Sanapaja | 1 650 | sekoitus 870 + haku 780, ei tuplapisteitä |
| Salaisuudet | 550 | revontulet 50–300, Toripolliisi 150, glögi 100 |
| Tonttujahti | 500 / tonttu | tuplapisteet mahdollisia |
| Salainen tehtävä | 5 × 500, sitten 100 / löytö, löydetty 150 | tuplapisteet mahdollisia |
| Tori | ±2 000 | nettosaldon raja |
