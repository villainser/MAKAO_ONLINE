# Zmiany w Makao

## Wersja 1.0.4 — build 5

### Rozgrywka

- „Makao” i „Złap Makao” działają także wtedy, gdy ktoś zagra w tej samej chwili.
- Limit czasu tury działa: gra pokazuje odliczanie, a po terminie serwer dobiera
  kartę, przyjmuje pauzę albo pasuje za gracza. Karę dobiera po jednej karcie.
- Ekran końca partii z kolejnością graczy. Host zaczyna rewanż jednym przyciskiem.
- Wyraźny okrzyk po zgłoszeniu Makao i po złapaniu gracza.

### Interfejs

- Polskie litery na klawiaturze ekranowej, która mieści się też na wąskim telefonie.
- Polskie komunikaty błędów i opisy pauzy zamiast symbolu.
- Podpowiedź liczby talii w lobby przy większej liczbie graczy.
- Poprawiony układ natywnego lobby na Androidzie.
- Strona główna nie pokazuje już zaproszenia odczytanego z nazwy domeny
  (poprawka strony www, po zbudowaniu APK 1.0.4).

### Serwer i bezpieczeństwo

- Mniejszy plik stanu pokoi.
- Połączenia bez szyfrowania tylko w sieci lokalnej; adresy publiczne używają HTTPS.
- Polityka CSP w konfiguracji nginx i zaktualizowane narzędzia budowania.

## Wersja 1.0.3 — build 4

### Zasady

- Żądanie asa i waleta obiega cały stół i przechodzi dalej także po zagraniu
  waleta bez żądania. Wcześniej taki ruch mógł zawiesić partię.
- Kara kończy się, gdy nie ma już kart do dobrania.

### Serwer i bezpieczeństwo

- Tylko dobierający gracz dostaje informację, jaką kartę dobrał.
- Limity połączeń, żądań, pokojów i długości nicku; jedno połączenie zajmuje
  miejsce przy jednym stole, a porzucone pokoje wygasają.
- Host nie może rozdać kart ponownie w trakcie partii. Usunięty gracz dostaje
  komunikat i przez 10 minut nie wróci do stołu z tą samą sesją.
- Zaktualizowane zależności.

### Interfejs

- Zaproszenie na inny serwer wymaga potwierdzenia.
- Liczba kart rywala i przycisk „Złap Makao” są widoczne także poziomo.
- Czytelna lista graczy w pionowym lobby, przewijane ustawienia stołu
  i wyśrodkowane komunikaty.
- Lobby działa także pod adresem lokalnym.

## Wersja 1.0.2 — build 3

### Rozgrywka i sesje

- Obsługa wielokartowych ruchów kończących partię i deklaracji Makao przed
  zagraniem ostatnich kart.
- Poprawki interakcji kar dobierania, pauz, waletów, asów, króli i jokerów.
- Ponawianie akcji z identyfikatorem `actionId`, kontrola wersji stanu
  i zabezpieczenie przed ponownym wykonaniem tego samego ruchu.
- Trwały zapis pokojów, odzyskiwanie sesji po restarcie backendu i dostarczanie
  rezygnacji gracza po odzyskaniu połączenia.
- Prywatne tokeny wznowienia sesji oraz obsługa nieprawidłowych żądań Socket.IO.

### Interfejs i Android

- Animacje zagrywania i dobierania kart powiązane z potwierdzeniem ruchu przez
  serwer; ustawienia ograniczania ruchu i haptyki.
- Rozwijane menu startowe i odświeżony wygląd stołu przeglądarkowego.
- Natywny stół LibGDX połączony z menu i nakładkami React/Capacitor.
- Udostępnianie zaproszeń, wklejanie kodów i linków oraz odbieranie zaproszeń
  przez aplikację Android.
- Konfigurowalny adres backendu i migracja ustawień ze wskazanych wycofanych
  serwerów.
- Wersjonowane pliki APK pod nazwą Makao.

### Narzędzia projektu

- Testy zasad, sesji, obsługi żądań i interfejsu oraz testy JVM Androida.
- Scenariusze sprawdzające rozłączenia, restart backendu i grę dwóch klientów.
- Instrukcje uruchomienia, budowania Androida i wdrożenia za Nginx z HTTPS.
