# Wdrożenie na Render (darmowo, ok. 5 minut)

Vercel nie nadaje się do tej gry: jego funkcje serverless nie utrzymują długich połączeń WebSocket,
a gra ich wymaga. Render w planie Free działa jako zwykły serwer Node.js i obsługuje WebSocket.

## Krok po kroku

1. **Konto GitHub** (github.com), jeśli nie masz. Utwórz nowe repozytorium, np. `kop-online`
   (przycisk New, zaznacz „Private” jeśli chcesz).
2. **Wrzuć pliki.** Rozpakuj `kop-online.zip`, wejdź do folderu `kop-online` i przeciągnij wszystkie pliki
   do repozytorium przez „Add file → Upload files” (w GitHubie). Nie wrzucaj folderu `node_modules`
   (zip go nie zawiera).
3. **Render.** Wejdź na render.com, zaloguj się kontem GitHub.
4. **New → Blueprint**, wybierz repozytorium `kop-online`, kliknij **Apply**. Render przeczyta `render.yaml`
   i sam utworzy usługę `kop-online`.
5. Poczekaj 3–5 minut na build. Po zakończeniu Render pokaże adres w stylu
   `https://kop-online.onrender.com`.
6. Wejdź na adres, kliknij **Załóż stół**, skopiuj link i wyślij znajomym.

## Ważne ograniczenia planu Free

- **Usypianie:** po ok. 15 minutach bez ruchu serwer zasypia. Pierwsze wejście po przerwie trwa 30–60 s.
- **Pamięć:** stoły są w pamięci serwera. Gdy serwer zaśnie albo się zrestartuje, rozgrywka się kasuje.
  Dlatego zagrajcie całą partię za jednym podejściem, a stół załóżcie tuż przed grą.
- **Aktualizacje:** każdy push do repozytorium uruchamia nowy build.

## Uruchomienie lokalne (alternatywa)

`npm install && npm start` i wejście na `http://localhost:4000`.
