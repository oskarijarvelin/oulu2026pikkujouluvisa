# Pikkujouluvisa 2026

| Sivu | Mitä |
|---|---|
| `/` | Pelaajan aloitussivu: liittyminen salaisella nimimerkillä, omat pisteet, viestit ja linkit peleihin |
| `/show`, `/pelaa`, `/juonto` | Show-peli (alla) |
| `/soolo` | Soolovisa: 10 kysymystä, yksi yritys, enintään 10 000 p |
| `/haaste` | Kaksintaistelu 2–4 pelaajalle huonekoodilla: 7 kysymystä, voittajalle +500 p, tulostauluun lasketaan 3 parasta |
| `/tori` | Tori: tökkäykset, pistekauppa, vedot, palkkiot ja tulosvedot (alla) |
| `/pulmat` | Joulupulmat: 13 pulman sarja omaan tahtiin (arvoitukset, salakirjoitukset, päättely, Oulu) |
| `/tehtava` | Salainen tehtävä: etsi kohteesi ja pyydä häneltä koodi |
| `/tonttu/{koodi}` | QR-tontun löytäminen (tontut luodaan ja tulostetaan sivulla `/juonto/tontut`) |
| `/peukut` | Tonttupeukut: nimetön kiitos toiselle osallistujalle |
| `/tulokset` | Reaaliaikainen tulostaulu. Isolla näytöllä mukana QR-koodi ja tapahtumavirta |

Soolovisan ja kaksintaistelujen kysymykset ovat tiedostossa `content/games.json`. Ne päätyvät vain palvelimelle: rajapinta `/api/game` tarkistaa vastaukset ja kirjoittaa pisteet, joten selaimesta ei voi huijata.
Pisteet lukitaan ajan `NEXT_PUBLIC_SCORES_LOCK_AT` jälkeen (oletus ma 14.12. klo 00.00).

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

- **Tökkäys:** jokaisella on alussa 3 tökkäystä. Tökkäys lähettää valitun pelaajan 15 minuutin jäähylle. Jäähyllä ei voi vastata show-peliin (sääntö ja juontokone hylkäävät vastaukset), luoda huonetta tai liittyä huoneeseen, vastata kesken olevassa pelissä eikä käydä kauppaa. Jäähyn jälkeen pelaaja on 15 min suojassa uudelta tökkäykseltä. Itseään ei voi tökätä.
- **Kauppa:** tarjous on muotoa ”annan X p + Y tökkäystä, pyydän Z p + W tökkäystä”, ja se osoitetaan yhdelle pelaajalle tai kaikille. Molemmilla puolilla on oltava jotain, joten lahjoituksia ei voi tehdä. Yhdellä puolella voi olla enintään 2000 p ja 3 tökkäystä. Tökkäyksiä voi siis myydä pisteillä, vaihtaa ja ostaa.
- **Vedot:** kolikko tai kivi-sakset-paperi, panos 50–500 p. Voittaja vie häviäjän panoksen, ja kivi-sakset-paperin tasapelistä kumpikaan ei maksa. Haastajan valinta pysyy salassa, kunnes haaste otetaan vastaan.
- Avoimia tarjouksia ja vetoja voi olla kerrallaan enintään 3. Pisteiden siirrot näkyvät tulostaulussa omana Tori-sarakkeenaan. Kauppaa tai vetoa ei voi tehdä, jos saldo ei riitä.
- **Palkkiot:** kuka tahansa voi asettaa 50–500 p palkkion toisen pelaajan päähän. Kohteen voi valita tulostaululta ilman nimimerkkiä. Seuraava, joka tökkää kohteen, kuittaa kaikki hänen palkkionsa. Pisteet otetaan heti asettajan saldosta, ja palkkion voi perua, kunnes joku kuittaa sen. Kuittaamattomat palkkiot jäävät kuluiksi.
- **Tulosvedot:** juontaja avaa vedon (esim. ”Kuka johtaa klo 23?”), pelaajat veikkaavat pelaajaa 50–300 p panoksella. Juontaja sulkee veikkauksen ja ratkaisee vedon. Potti jaetaan oikein veikanneiden kesken panosten suhteessa, ja jos kukaan ei osu, panokset palautetaan.
- Tökkäykset näkyvät tapahtumavirrassa ja show-näytön kulmassa. Tökkääjä pysyy julkisesti salassa, mutta tökätty saa tietää hänen nimimerkkinsä.
- Kaupat ja vedot lukittuvat samaan aikaan kuin pisteet.

## Juontajan tapahtumat (`/juonto`)

- **⚡ Tuplapisteet 10 min:** tapahtuman aikana päättyvät soolovisat ja kaksintaistelut sekä löydetyt tontut, suoritetut tehtävät ja ratkaistut pulmat tuplaavat pisteensä. Show-peli ei tuplaannu.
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

## Tonttujahti, salainen tehtävä ja tonttupeukut

- **Tonttujahti:** juontaja luo sivulla `/juonto/tontut` haluamansa määrän QR-tonttuja, tulostaa ne ja piilottaa juhlapaikalle. Ensimmäinen löytäjä saa 300 p, seuraavat 225, 150 ja 100, ja loput 50 p. Jokainen löytö antaa vihjeen jonkun tuntemattoman pelaajan nimimerkistä (alkukirjain ja pituus).
- **Salainen tehtävä:** jokainen saa kohteen ja hänen vihjeensä (esim. ”punainen villapaita”). Kun löydät kohteen, pyydä häneltä hänen 4-numeroinen koodinsa. Etsijä saa 300 p, löydetty 100 p, ja molemmat oppivat toistensa nimimerkit. Sen jälkeen etsijä saa uuden kohteen.
- **Tonttupeukut:** jokainen voi antaa viisi nimetöntä peukkua oikealla nimellä valituille henkilöille, yhden kullekin. Peukut eivät anna pisteitä. Eniten saanut palkitaan lämpimimpänä tonttuna.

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
2. Pelaajat skannaavat QR-koodin ja liittyvät nimellä.
3. Ohjaa peliä välilyönnillä tai `/juonto`-kaukosäätimellä:
   aula → kierroksen esittely → kysymys → paljastus → … → tilanne kierroksen lopussa → … → finaali ja palkintokoroke.
4. Kysymys paljastetaan automaattisesti, kun aika loppuu tai kaikki ovat vastanneet.

Pikanäppäimet isolla näytöllä: **välilyönti/→** seuraava, **Enter** paljasta heti, **R** toista ääni, **M** musiikki päälle/pois, **T** puhe päälle/pois, **F** koko näyttö.
Ohjauspalkki näkyy, kun hiiren vie näytön alareunaan.

Vain yksi `/show`-näyttö ohjaa peliä kerrallaan. Jos avaat toisen, se toimii pelkkänä näyttönä, kunnes painat **Ota ohjaus**.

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
