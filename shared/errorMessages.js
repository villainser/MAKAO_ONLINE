// Silnik rzuca krótkie, stałe komunikaty po angielsku. Gracz widzi ich polskie odpowiedniki.
const PLAYER_MESSAGES = new Map(Object.entries({
  "Active effect is waiting for another player": "Teraz odpowiada inny gracz.",
  "Active pause must be accepted or answered with a 4": "Przyjmij postój albo zagraj czwórkę.",
  "All battle cards must match the active penalty rules": "Te karty nie przebijają kary.",
  "Cannot skip a player while an active effect is waiting. Resolve the effect first": "Najpierw trzeba rozliczyć kartę, która czeka na odpowiedź.",
  "Draw penalty cards one at a time": "Karty kary dobiera się po jednej.",
  "Game already in progress": "Partia już trwa. Poczekaj na jej koniec.",
  "Game is already over": "Ta partia jest już zakończona.",
  "Invalid cards selected": "Tych kart nie masz już na ręce. Wybierz ponownie.",
  "Invalid rank request": "Tej wartości nie można zażądać.",
  "Invalid suit request": "Tego koloru nie można zażądać.",
  "It's not your turn": "Teraz gra ktoś inny.",
  "Joker must be declared as a concrete card": "Wybierz, jaką kartą jest joker.",
  "Makao can be armed only on your turn": "Makao możesz zapowiedzieć tylko w swojej turze.",
  "Makao cannot be declared after finishing": "Nie masz już kart, więc nie zgłaszasz Makao.",
  "Makao catch window has expired": "Za późno, żeby złapać Makao.",
  "Makao catch window is not open yet": "Za wcześnie. Gracz może jeszcze zgłosić Makao.",
  "Makao declaration window has expired": "Za późno na zgłoszenie Makao.",
  "Missing client id": "Nie udało się rozpoznać gracza. Uruchom grę ponownie.",
  "Missing or invalid resume token": "Tej sesji nie można wznowić. Dołącz do stołu ponownie.",
  "Missing target player": "Nie wybrano gracza.",
  "No active draw penalty": "Nie ma kary do przyjęcia.",
  "No active effect is waiting for this player": "Żadna karta nie czeka na odpowiedź tego gracza.",
  "No active skip effect": "Nie ma postoju do przyjęcia.",
  "Not all players are ready and online": "Nie wszyscy gracze są gotowi i połączeni.",
  "Penalty is being accepted. Draw the remaining penalty cards": "Przyjmujesz karę. Dobierz pozostałe karty.",
  "Player already declared Makao": "Ten gracz zdążył zgłosić Makao.",
  "Player does not have one card": "Ten gracz nie ma już jednej karty.",
  "Player is not in a room": "Nie siedzisz przy żadnym stole.",
  "Player is not in the active game": "Ten gracz nie bierze udziału w partii.",
  "Player not found": "Nie ma takiego gracza.",
  "Player not in game": "Ten gracz nie bierze udziału w partii.",
  "Player session not found in this room": "Nie ma Cię już przy tym stole.",
  "Request failed": "Nie udało się wykonać tej akcji. Spróbuj ponownie.",
  "Room not found": "Nie ma stołu o tym kodzie.",
  "Selected cards cannot be played on the current top card": "Ta karta tu nie pasuje.",
  "This player is not the current player": "Teraz gra ktoś inny.",
  "This room requires a request for aces and jacks": "Przy tym stole as i walet wymagają żądania.",
  "Unable to initialize game: the deck has too few cards for all hands and a start card": "Za mało kart dla tylu graczy. Dodaj talię w ustawieniach stołu.",
  "Unsupported effect type": "Nie udało się wykonać tej akcji. Spróbuj ponownie.",
  "You can only play multiple cards of the same rank": "Razem można zagrać tylko karty tej samej wartości.",
  "You can only play the card you just drawn, plus matching cards of the same rank": "Możesz zagrać tylko dobraną kartę i karty tej samej wartości.",
  "You cannot catch yourself": "Nie możesz złapać samego siebie.",
  "You have already drawn a card this turn": "W tej turze karta jest już dobrana.",
  "You must draw a card before passing your turn": "Zanim spasujesz, dobierz kartę."
}));

// Zainstalowane aplikacje rozpoznają te teksty i na ich podstawie czyszczą zakończoną sesję.
const SESSION_MESSAGES = new Set(["Room not found", "Player session not found in this room"]);

function normalize(message) {
  return String(message ?? "").trim().replace(/\.$/, "");
}

export function hasPlayerMessage(message) {
  return PLAYER_MESSAGES.has(normalize(message));
}

export function toPlayerMessage(message) {
  return PLAYER_MESSAGES.get(normalize(message)) || String(message ?? "");
}

// Wersja do wysłania przez serwer: zostawia bez zmian teksty, od których zależą starsze aplikacje.
export function toWireMessage(message) {
  return SESSION_MESSAGES.has(normalize(message)) ? String(message) : toPlayerMessage(message);
}
