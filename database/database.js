import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('./database/bankbros.db');
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA journal_mode = WAL');

// dodac karty do bazy nastepnie podpiac je do gracza
//ustawic min_graczy na 4 po testach
// max_rund pozniej ustawia wlasciciel
db.exec(`
    CREATE TABLE IF NOT EXISTS Uzytkownicy (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL
)STRICT;

CREATE TABLE IF NOT EXISTS Pokoje (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    wlasciciel_id INTEGER NOT NULL,
    status TEXT DEFAULT 'oczekujaca',
    min_graczy INTEGER DEFAULT 1,
    max_graczy INTEGER DEFAULT 8,
    max_rund INTEGER NOT NULL DEFAULT 5,
    runda INTEGER DEFAULT 1,
    FOREIGN KEY (wlasciciel_id) REFERENCES Uzytkownicy(id) ON DELETE CASCADE
)STRICT;

    CREATE TABLE IF NOT EXISTS Gracze (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uzytkownik_id INTEGER,
    pokoj_id INTEGER NOT NULL,
    nazwa TEXT NOT NULL,
    punkty INTEGER DEFAULT 0,
    rola TEXT DEFAULT 'gracz',
    wlasciciel INTEGER DEFAULT 0,
    FOREIGN KEY (uzytkownik_id) REFERENCES Uzytkownicy(id) ON DELETE SET NULL,
    FOREIGN KEY (pokoj_id) REFERENCES pokoje(id) ON DELETE CASCADE
    )STRICT;


`);

db.exec(`
  INSERT OR IGNORE INTO Uzytkownicy (id, email, password)
  VALUES (1, 'test@test.pl', 'haslo1234');
`);


export default db;