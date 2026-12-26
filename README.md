# Kop Online

Gra w kopa (Wielkopolska Liga Kopa Sportowego, wariant **as-trzy dychy**) dla czterech osób przez internet.
Jeden proces (NestJS) uruchamia wszystko: serwer gry w czasie rzeczywistym (socket.io) i statyczną stronę Next.js.

## Struktura

```
packages/engine   Silnik zasad (czysty TypeScript, bez zależności runtime) + testy
apps/api          NestJS: pokoje, WebSocket, widoki dla graczy, żetony, punkty ligi
apps/web          Next.js (eksport statyczny): stół, licytacja, wyniki, zasady
scripts/          Test end-to-end: cztery klienty grają pełną ligę (5 x 32 rozdania)
```

## Uruchomienie

Wymagania: Node.js 20 lub nowszy.

```bash
npm install
npm test            # testy silnika zasad (24 testy)
npm start           # buduje stronę i uruchamia serwer na http://localhost:4000
```

1. Otwórz `http://localhost:4000`, kliknij **Załóż stół**.
2. Skopiuj link ze stołu i wyślij go trzem przyjaciołom.
3. Gdy cztery osoby dołączą, ktoś klika **Rozpocznij grę**.

### Grę z przyjaciółmi przez internet

Serwer działa na Twoim komputerze, więc znajomi muszą mieć do niego dostęp:

- **Ta sama sieć (Wi‑Fi)**: wpisują `http://<adres-IP-komputera>:4000`.
- **Przez internet na czas partii**: uruchom tunel, np. `cloudflared tunnel --url http://localhost:4000` albo `ngrok http 4000`. Adres tunelu podajesz znajomym.
- **Stały, darmowy hosting (Render)**: instrukcja krok po kroku w pliku `DEPLOY.md`. Konfiguracja jest w `render.yaml`. Vercel nie nadaje się, bo nie utrzymuje WebSocket.
- Pokoje są w pamięci, więc restart serwera (albo uśpienie w planie Free) kasuje stoły. Zapis do bazy to kolejny krok.

## Zasady zaimplementowane

- Talia 16 kart, punkty kart (A=11, 10=10, D=3, W=2), razem 104.
- Atuty as-trzy dychy: 14 atutów, poza nimi tylko asy trefl i pik.
- Zapowiedzi: wesele (partner = właściciel najwyższego waleta, którego nie masz), zolo, zolo du, cicha (automatycznie, gdy ktoś ma obie czarne damy i nic nie zgłosił).
- Podwojenia: kontra, rej, bok, z limitami wg regulaminu. Nie można podwoić własnej zapowiedzi zolo. Dwa podwojenia z tej samej strony z rzędu liczą się jako jedno.
- Licytacja ciągła: cztery pasy bez zapowiedzi, trzy pasy po podbiciu.
- Rozgrywka: obowiązek dołożenia do koloru, przebicia i dobicia atutem. Atuty liczą się jako jeden kolor.
- Wynik: 53 punkty wygrywają, 52:52 to boki (przegrywa ostatni podwajający), mnożniki z tabeli ligi, wyjście / bez wyjścia / bez bitki.
- Liga: 5 rund po 32 rozdania, punkty duże 4-3-2-1 w rundzie, Król Ligi.
- Kary: -15 pkt dla winnego, +5 dla każdego z pozostałych.
- Żetony: każdy zaczyna z 1000, rozliczenie wg stawki ustawionej przy stole.
- Dla każdego gracza serwer wysyła tylko jego widok. Cudze karty nie opuszczają serwera.

## Założenia do potwierdzenia (oznaczone w kodzie jako ASSUMPTION)

Regulamin nie podaje tych punktów albo podaje je niejednoznacznie:

1. **Cicha, zakazane układy**: w regulaminie są przykłady ("np."). Zaimplementowano tylko as kier + 10 trefl (`RULES.cichaForbiddenSets`). Reszta wymaga potwierdzenia.
2. **Jednostka rozliczeń**: liczby z tabeli ligi traktuję jako punkty za parę (przegrany–wygrany). Źródło pagat.com podaje inne jednostki dla gier samotnych.
3. **Kontra w zwykłej grze** nie jest obsługiwana (tabela ligi ją zawiera, reguła nie jest opisana).
4. **Pierwsza licytacja** zaczyna się od gracza po lewej stronie rozdającego.
5. **Partnerzy w zwykłej grze** to właściciele czarnych dam; ujawniają się po zagraniu jednej z nich.
6. **Remis w punktach dużych**: sumy punktów małych, potem liczba wygranych rozdań (regulamin mówi o "wygranych kolejnych rundach", więc to przybliżenie).
7. **Król Ligi** = największa suma punktów dużych.
8. **Kara** może zgłosić każdy gracz przy stole.
9. **Kop** (gra honorowa z czterech dziesiątek) **nie jest zaimplementowany**: regulamin nie opisuje jego przebiegu.
10. **Baśka** nie jest zaimplementowana (inny zestaw atutów i gier).

## Protokół WebSocket

| Kierunek | Zdarzenie | Dane |
|---|---|---|
| klient → serwer | `room:join` | `{ roomId, name, token? }` |
| klient → serwer | `room:stake` | `{ stake }` |
| klient → serwer | `room:start` | – |
| klient → serwer | `game:bid` | `{ action }` (`pass` / `declare` / `double`) |
| klient → serwer | `game:play` | `{ cardId }` |
| klient → serwer | `game:next` | – |
| klient → serwer | `game:penalty` | `{ offender }` |
| serwer → klient | `room:joined` | `{ roomId, seat, token }` |
| serwer → klient | `room:state` | widok dla tego gracza |
| serwer → klient | `room:error` | `{ message }` |

## Testy

- `npm test`: testy silnika (licytacja, zapowiedzi, podwojenia, dokładanie i przebijanie, punktacja, boki, liga, 300 losowych rozdań zgodnych z regułami).
- `node scripts/smoke-match.mjs http://localhost:4000` (przy działającym serwerze): cztery klienty grają pełną ligę przez socket.io.

## Ograniczenia

- Brak trwałego zapisu: po restarcie serwera stoły znikają.
- Brak uwierzytelniania poza tokenem w przeglądarce. Każdy znający link może dołączyć, jeśli jest wolne miejsce.
- Interfejs zweryfikowany buildem i typami, nie testem w przeglądarce.

## Boty (gracze komputerowi)

Przy stole można posadzić botów zamiast ludzi. Gra wymaga czterech graczy, a przynajmniej jeden musi być człowiekiem. Oznacza to, że możesz grać w 1, 2, 3 albo 4 osoby, uzupełniając resztę botami.

Poziomy:
- **Łatwy**: wybiera losowo spośród legalnych ruchów. Nie ma taktyki.
- **Średni**: zgrywa sojusznika (dokłada mu punkty), bierze lewę tylko wtedy, gdy warto, zapowiada solo przy mocnej ręce, otwiera asem bez atutu.
- **Trudny**: jak średni, ale w prowadzeniu zagrywa karty pewne (najwyższe jeszcze niezagrane) i ma wyższy próg dublowania przy własnej ręce. Zapowiedzi solo ma takie same jak średni.

Zasady dla botów:
- Bot wybiera tylko ruchy dozwolone przez zasady. Nie może zagrać nielegalnie.
- Bot widzi własną rękę i publicznie znane informacje: zagrane karty, bieżącą lewę i drużyny, o ile są już odsłonięte. Nie zagląda w cudze karty.
- Testy (`npm test`) sprawdzają legalność, odporność na podgląd i to, że trudniejszy poziom wygrywa z łatwiejszym (na kilkuset rozdaniach, z uśrednieniem miejsc przy stole).

Dla pewności: pauzy botów są konfigurowalne zmiennymi `KOP_BOT_DELAY_MS` (domyślnie 900 ms) i `KOP_AUTO_NEXT_MS` (domyślnie 6000 ms, czas do następnego rozdania).

## Stół: podgląd lew, historia i podsumowanie

- **Ostatnia karta lewy** zostaje na stole przez chwilę, potem zabiera ją zwycięzca. Dopiero po tym pojawiają się kolejne karty.
- **Lewy gracza:** kliknij „lewy: N” przy graczu, żeby zobaczyć karty z lew, które wziął. „Historia rozdania” pokazuje wszystkie lewy.
- **Podsumowanie rozdania** otwiera się po każdym rozdaniu: kto wygrał, punkty obu stron, lewy i uzasadnienie punktacji (np. czy wynik to boki, czy przegrani mieli co najmniej 26 pkt, jaki mnożnik). Można je też otworzyć z przycisku „Podsumowanie poprzedniego rozdania”.
- **„Pokazuj, z kim gramy”** (opcja przy zakładaniu stołu, domyślnie wyłączona): gdy karty ujawnią wspólników (np. dwie damy czarne w zwykłej grze, walet przy weselu), nad stołem pojawia się drużyna. Po zakończeniu rozdania podsumowanie zawsze pokazuje drużyny.
- **Dymki licytacji** przy graczach: „pas”, „zolo”, „kontra” itd.; znikają, gdy pierwsza karta trafi na stół.

Zmienna `KOP_AUTO_NEXT_MS` ustawia, po ilu milisekundach następne rozdanie startuje samo (domyślnie 25000), żeby było czasu na przeczytanie podsumowania.

## Klimat stołu i reakcje

- Karty na stole leżą po stronie gracza, który je zagrał. Po lewie zwycięzca zgarnia je do swojej strony i dostaje „+punkty”.
- Pod każdym graczem widać karty, które już zdobył w tym rozdaniu (odkryte). Po zakończeniu rozdania pokazują się karty z poprzedniego rozdania, aż do następnego.
- Pasek reakcji nad stołem (👏 😂 😱 🔥 👀 🙈) wysyła emotkę do wszystkich przy stole. Jest limit: jedna reakcja co 1,2 s.
- Dźwięki są syntezowane w przeglądarce (bez plików). Wyciszenie przycisku 🔊 zapisuje się w przeglądarce.
- Na koniec ligi: fanfara i konfetti.
