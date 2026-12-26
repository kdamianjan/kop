import Link from 'next/link';

export const metadata = {
  title: 'Zasady gry w kopa · Kop Online',
};

export default function ZasadyPage() {
  return (
    <article className="rules panel">
      <h1>Jak grać w kopa</h1>
      <p className="lead">
        Kop to czteroosobowa gra z rodziny Schafkopf, grana zwykle w parach. Talia ma 16 kart. Wygrywa
        drużyna, która zdobędzie 53 punkty w rozdaniu.
      </p>

      <nav className="toc" aria-label="Spis treści">
        <a href="#talia">Talia</a>
        <a href="#atuty">Atuty</a>
        <a href="#licytacja">Licytacja</a>
        <a href="#gra">Rozgrywka</a>
        <a href="#punkty">Punkty i wynik</a>
        <a href="#liga">Liga</a>
      </nav>

      <section id="talia">
        <h2>1. Talia i rozdanie</h2>
        <ul>
          <li>Talia: asy, dziesiątki, damy i walety wszystkich kolorów, czyli 16 kart.</li>
          <li>Wartości punktowe: as 11, dziesiątka 10, dama 3, walet 2. Razem 104 punkty.</li>
          <li>Każdy dostaje 4 karty. Rozdanie idzie zgodnie z ruchem wskazówek zegara.</li>
          <li>Jeśli przy rozdaniu odwróci się kartę, rozdanie powtarza się.</li>
        </ul>
      </section>

      <section id="atuty">
        <h2>2. Atuty (wariant „as-trzy dychy”)</h2>
        <p>
          Atuty to 14 kart, od najmocniejszej: as kier, dziesiątka trefl, dziesiątka pik, dziesiątka kier,
          dama trefl, dama pik, dama kier, dama karo, walety (trefl, pik, kier, karo), as karo, dziesiątka karo.
        </p>
        <p>
          Wszystkie atuty to jeden kolor, niezależnie od symbolu na karcie. Pozostałe karty to tylko as trefl
          i as pik.
        </p>
      </section>

      <section id="licytacja">
        <h2>3. Licytacja</h2>
        <ul>
          <li>
            <strong>Pas</strong>: nie zgłaszasz gry. Licytacja kończy się po czterech pasach (zwykła gra),
            albo po trzech pasach od ostatniego podbicia.
          </li>
          <li>
            <strong>Wesele</strong>: masz obie czarne damy. Wybierasz partnera (właściciela najwyższego
            waleta, którego nie masz). Zgłaszasz je na początku licytacji.
          </li>
          <li>
            <strong>Zolo</strong>: grasz sam przeciw trzem pozostałym. <strong>Zolo Du</strong>: grasz sam i
            musisz wziąć wszystkie cztery lewy. Zolo Du jest mocniejsze.
          </li>
          <li>
            <strong>Cicha</strong>: masz obie czarne damy, a nic nie zgłosiłeś. Grasz sam w ciszy, a
            przeciwnicy widzą to dopiero po pierwszej zagranej karcie.
          </li>
          <li>
            <strong>Kontra, rej, bok</strong>: podwojenia. Nie możesz podwoić własnej zapowiedzi zolo.
            Dwa podwojenia z rzędu z tej samej strony liczą się jako jedno.
          </li>
        </ul>
      </section>

      <section id="gra">
        <h2>4. Rozgrywka</h2>
        <ul>
          <li>Pierwszą lewę wychodzi gracz po lewej stronie rozdającego. Zwycięzca lewy wychodzi w następnej.</li>
          <li>Musisz dołożyć do koloru wyjścia, jeśli możesz. Jeśli możesz, musisz też przebić.</li>
          <li>Jeśli nie masz koloru wyjścia, musisz zagrać atut (i przebić, jeśli umiesz).</li>
          <li>Atuty liczą się jako jeden kolor, więc trefl lub pik w atutach nie „pasuje” do koloru wyjścia.</li>
        </ul>
      </section>

      <section id="punkty">
        <h2>5. Punkty i wynik</h2>
        <ul>
          <li>Strona zdobywa punkty z kart w swoich lewach. Wygrywa przy co najmniej 53 punktach.</li>
          <li>Przy remisie 52:52 mamy „boki”. Przegrywa strona, która ostatnia podwoiła. Bez podwojeń przegrywa strona zapowiadająca.</li>
          <li>
            Przegrany z co najmniej 26 punktami jest „z wyjściem”. Z mniej niż 26 — „bez wyjścia” (stawka
            podwojona). Bez żadnej lewy — „bez bitki” (stawka potrojona).
          </li>
          <li>W grze w tej aplikacji każda wygrana zmienia liczbę żetonów zgodnie z mnożnikiem.</li>
        </ul>
      </section>

      <section id="liga">
        <h2>6. Liga</h2>
        <ul>
          <li>5 rund po 32 rozdania. W każdej rundzie najlepszy dostaje 4 punkty duże, potem 3, 2, 1.</li>
          <li>Przy remisie punktów dużych rozstrzyga suma punktów małych, potem wygrane rozdania.</li>
          <li>Król Ligi to gracz z największą liczbą punktów dużych.</li>
          <li>Za naruszenie zasad: -15 punktów małych dla winnego, po +5 dla pozostałych.</li>
        </ul>
      </section>

      <p>
        <Link href="/room/" className="btn btn-gold">
          Wróć do gry
        </Link>
      </p>
    </article>
  );
}
