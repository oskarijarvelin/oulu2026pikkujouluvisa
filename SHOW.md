# Pikkujouluvisa 2026

| Sivu | Mitä |
|---|---|
| `/` | Pelaajan aloitussivu: liittyminen nimellä, omat pisteet ja linkit peleihin |
| `/show`, `/pelaa`, `/juonto` | Show-peli (alla) |
| `/soolo` | Soolovisa: 10 kysymystä, yksi yritys, enintään 10 000 p |
| `/haaste` | Kaksintaistelu 2–4 pelaajalle huonekoodilla: 7 kysymystä, voittajalle +500 p, tulostauluun lasketaan 3 parasta |
| `/tori` | Tori: tökkäykset, pistekauppa ja vedot (alla) |
| `/tulokset` | Reaaliaikainen tulostaulu. Isolla näytöllä mukana QR-koodi ja tapahtumavirta |

Soolovisan ja kaksintaistelujen kysymykset ovat tiedostossa `content/games.json`. Ne päätyvät vain palvelimelle: rajapinta `/api/game` tarkistaa vastaukset ja kirjoittaa pisteet, joten selaimesta ei voi huijata.
Pisteet lukitaan ajan `NEXT_PUBLIC_SCORES_LOCK_AT` jälkeen (oletus ma 14.12. klo 00.00).

## Palvelimen avain (kerran)

1. Firebase Console → Project settings → Service accounts → **Generate new private key**.
2. Lisää JSON ympäristömuuttujaksi `FIREBASE_SERVICE_ACCOUNT` Verceliin (Settings → Environment Variables) ja paikallisesti tiedostoon `.env.local`. Arvo voi olla yhdellä rivillä tai base64-koodattuna.
3. Tee Vercelissä uusi julkaisu, jotta muuttuja tulee käyttöön.

## Tori: tökkäykset, kauppa ja vedot

- **Tökkäys:** jokaisella on alussa 3 tökkäystä. Tökkäys lähettää valitun pelaajan 15 minuutin jäähylle. Jäähyllä ei voi vastata show-peliin (sääntö ja juontokone hylkäävät vastaukset), luoda huonetta tai liittyä huoneeseen, vastata kesken olevassa pelissä eikä käydä kauppaa. Jäähyn jälkeen pelaaja on 15 min suojassa uudelta tökkäykseltä. Itseään ei voi tökätä.
- **Kauppa:** tarjous on muotoa ”annan X p + Y tökkäystä, pyydän Z p + W tökkäystä”, ja se osoitetaan yhdelle pelaajalle tai kaikille. Molemmilla puolilla on oltava jotain, joten lahjoituksia ei voi tehdä. Yhdellä puolella voi olla enintään 2000 p ja 3 tökkäystä. Tökkäyksiä voi siis myydä pisteillä, vaihtaa ja ostaa.
- **Vedot:** kolikko tai kivi-sakset-paperi, panos 50–500 p. Voittaja vie häviäjän panoksen, ja kivi-sakset-paperin tasapelistä kumpikaan ei maksa. Haastajan valinta pysyy salassa, kunnes haaste otetaan vastaan.
- Avoimia tarjouksia ja vetoja voi olla kerrallaan enintään 3. Pisteiden siirrot näkyvät tulostaulussa omana Tori-sarakkeenaan. Kauppaa tai vetoa ei voi tehdä, jos saldo ei riitä.
- Tökkäykset näkyvät tapahtumavirrassa ja show-näytön kulmassa.
- Juontaja voi tauottaa tökkäykset painikkeella `/juonto`-sivulla, esimerkiksi show-pelin ajaksi.
- Kaupat ja vedot lukittuvat samaan aikaan kuin pisteet.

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
