import express from 'express';
import swaggerUi from "swagger-ui-express";
import swaggerJsdoc from "swagger-jsdoc";
import {WebSocketServer} from "ws";
import Http from "http";
import db from './database/database.js';
import jwt from 'jsonwebtoken'
import dotenv from 'dotenv'
dotenv.config()
const app = express();
const port = 3000;
const server = Http.createServer(app);
const wss = new WebSocketServer({noServer: true});

app.use(express.static("public"));
app.use(express.json());
app.post("/login", async (req, res) => {
    const {email,password} = req.body;
    const user = db.prepare("SELECT * FROM Uzytkownicy WHERE email=?").get(email);

    // hashowanie tu dodac potem
    // argonem2 chyba?
    if(!user || user.password != password){
        return res.status(401).send("Zle dane logowania")
    }

    const accessToken = jwt.sign(
        {
            id: user.id,
            email: user.email,
            role: "zalogowany"
        },
        process.env.JWT_SECRET,
        {
            algorithm: "HS256",
            subject: String(user.id),
            expiresIn: "15m"
        }
    );
    res.json({accessToken})
    // res.send('<h1>dziala elegancko</h1>');

//     Na hoppscotch do testowania uzyc tego konta
//     test@test.pl
//     haslo1234

})

app.post("/register", async (req, res) => {
    const {email, password} = req.body;

    if(!email || !password) {
        return res.status(401).send("Podaj dane do rejestracji")
    }

    const goodEmail = email.trim().toLowerCase()

    const isExisting = db.prepare("SELECT id FROM Uzytkownicy WHERE email=?").get(goodEmail)

    if(isExisting){
        res.status(401).send("Juz istnieje taki uzytkownik")
    }

    const addUser = db.prepare("INSERT INTO Uzytkownicy (email, password) VALUES(?,?)").run(goodEmail, password);
    res.status(201).send("Utworzono uzytkownika")
})

const swaggerSpec = swaggerJsdoc({
    definition: {
        openapi: "3.2.1",
        info: {
            title: "Karty przeciwko ludzkości API",
            version: "1.0.0",
            description: "API do gry Karty przeciwko ludzkości",
        },
        servers: [
            {url: "http://localhost:3000"}
        ]
    },
    apis: ["./server.js"],
});
app.use(
    "/swaggerdoc",
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec)
);

const AU = {};
/**
 * @openapi
 * /:
 *   get:
 *     summary: Strona główna
 *     responses:
 *       200:
 *         description: OK
 */
// app.get('/', (req, res) => {
//     res.send('<h1>Witaj na naszej stronie</h1>');
// });
/**
 * @openapi
 * /gra/new:
 *   get:
 *     summary: Nowa gra
 *     responses:
 *       200:
 *         description: OK
 */
app.get('/gra/new', (req, res) => {
    //pozniej zmienic na id z sesji
    const wlascicielId = 1;
    const insert = db.prepare("INSERT INTO Pokoje (wlasciciel_id) VALUES (?)");
    const result = insert.run(wlascicielId);
    const nrPokoju = result.lastInsertRowid;

    res.send(`Tworzenie nowej gry, pokój ${nrPokoju}`);
});

wss.on('connection', (client) => {
    client.send("Udało się połączyć z grą");
    console.log('Nowe połączenie gracza');
    client.on('message', (u) => {
        const o = String(u).split(",");
        console.log(`wiadomosc od klienta: ${o}`);
        const type = o[0];
        if (type == "dołączono") {
            const idp = o[1];
            const naszpokoj = db.prepare("SELECT * FROM pokoje WHERE id = ?").get(idp);
            if (!naszpokoj) {
                client.send('Gra nie istnieje');
                return;
            }
            const iloscGraczy = db.prepare("SELECT COUNT(*) AS count FROM Gracze WHERE pokoj_id = ?").get(naszpokoj.id).count;
            if (iloscGraczy >= naszpokoj.max_graczy) {
                client.send('Brak miejsca');
                return;
            }
            if (naszpokoj.status != "oczekujaca") {
                client.send('Nie można dołączyć do gry');
                return;
            }

            if (iloscGraczy == 0) {
                const nazwaW = o[2] || `Gracz${iloscGraczy + 1} (Właściciel)`;
                const insertW = db.prepare(`INSERT INTO Gracze (pokoj_id, nazwa, wlasciciel) VALUES (?, ?, 1) `);
                insertW.run(naszpokoj.id, nazwaW);
            }
            else{
                const nazwaG = o[2] || `Gracz${iloscGraczy + 1}`;
            const insertGracz = db.prepare(`INSERT INTO Gracze (pokoj_id, nazwa) VALUES (?, ?) `);
            const result = insertGracz.run(naszpokoj.id, nazwaG);
            }
            const idGracza = result.lastInsertRowid;
            AU[idGracza] = client;
            const gracze = db.prepare("SELECT * FROM Gracze WHERE pokoj_id = ?").all(naszpokoj.id);
            client.send(`dołączono,pokoj=${naszpokoj.id},status=${naszpokoj.status},liczbagraczy=${gracze.length},nazwa=${nazwaG}`);
            for (const g of gracze) {
                if (AU[g.id]) {
                    AU[g.id].send(`Dołączył,nowygracz=${nazwaG}`);
                }
            }
        }

        if (type == "start") {
            const idp = o[1];
            const naszpokoj = db.prepare("SELECT * FROM pokoje WHERE id = ?").get(idp);
            if (!naszpokoj) {
                client.send('Gra nie istnieje');
                return;
            }
            const iloscGraczy = db.prepare("SELECT COUNT(*) AS count FROM Gracze WHERE pokoj_id = ?").get(naszpokoj.id).count;
            if (iloscGraczy < naszpokoj.min_graczy) {
                client.send('Za mało graczy');
                return;
            }
            if (naszpokoj.status != "oczekujaca") {
                client.send('Nie można rozpocząć gry');
                return;
            }
            const wlasciciel = db.prepare("SELECT * FROM Gracze WHERE pokoj_id = ? AND wlasciciel = 1").get(naszpokoj.id);
            if (client !== AU[wlasciciel.id]) {
                client.send('Nie można rozpocząć gry, nie jesteś właścicielem');
                return;
            }
            const akutalizacjastatusu = db.prepare("UPDATE Pokoje SET status = 'rozpoczęta' WHERE id = ?");
            const result = akutalizacjastatusu.run(naszpokoj.id);
            const gracze = db.prepare("SELECT * FROM Gracze WHERE pokoj_id = ?").all(naszpokoj.id);
            for (const g of gracze) {
                if (AU[g.id]) {
                    AU[g.id].send(`Start,gracze=${gracze.map(n => n.nazwa).join(", ")}`);
                }
            }

        }
        if (type == "runda") {
            const idp = o[1];
            const naszpokoj = db.prepare("SELECT * FROM pokoje WHERE id = ?").get(idp);
            if (!naszpokoj) {
                client.send('Gra nie istnieje');
                return;
            }
            if (naszpokoj.status != "rozpoczęta") {
                client.send('Nie możesz uczestniczyć w tej rozgrywce');
                return;
            }
            const nowaRunda = naszpokoj.runda + 1;
            const gracze = db.prepare("SELECT * FROM Gracze WHERE pokoj_id = ?").all(naszpokoj.id);

            if (nowaRunda > naszpokoj.max_rund) {
                const aktualizacjastatusu = db.prepare("UPDATE Pokoje SET status = 'zakończona', runda = ? WHERE id = ?");
                const result = aktualizacjastatusu.run(nowaRunda, naszpokoj.id);
                for (const g of gracze) {
                    if (AU[g.id]) {
                        AU[g.id].send(`Koniec,aktualnarunda=${nowaRunda}`);
                    }
                }
                return;
            }

            const aktualizacjastatusu = db.prepare("UPDATE Pokoje SET runda = ? WHERE id = ?");
            const result = aktualizacjastatusu.run(nowaRunda, naszpokoj.id);
            for (const g of gracze) {
                if (AU[g.id]) {
                    AU[g.id].send(`Runda,aktualnarunda=${nowaRunda}`);
                }
            }
        }

    });
    client.on('close', () => {
        for (const idGracza of Object.keys(AU)) {
            if (AU[idGracza] === client) {
                delete AU[idGracza];
                console.log("Rozlaczono gracza " + idGracza);
                break;
            }
        }
    });
});


// trzeba dodac parametry do dokumentacji swaggera - id w path i ?nazwa gracza w query
    // /**
    //  * @openapi
    //  * /gra/:id:
    //  *   get:
    //  *     summary: Gra w serwisie
    //  *     responses:
    //  *       200:
    //  *         description: OK
    //  */
//     app.get('/gra/:id', (req, res) => {
//         const naszpokoj = db.prepare("SELECT * FROM pokoje WHERE id = ?").get(req.params.id);
//         if (!naszpokoj) {
//             res.send('Gra nie istnieje');
//             return;
//         }
//         const iloscGraczy = db.prepare("SELECT COUNT(*) AS count FROM Gracze WHERE pokoj_id = ?").get(naszpokoj.id).count;
//         if (iloscGraczy >= naszpokoj.max_graczy) {
//             res.send('Brak miejsca');
//             return;
//         }
//         if (naszpokoj.status != "oczekujaca") {
//             res.send('Nie można dołączyć do gry');
//             return;
//         }

//         const nazwaNowegoG = req.query.nazwa || `Gracz${iloscGraczy + 1}`;
//         const insertGracz = db.prepare(`INSERT INTO Gracze (uzytkownik_id, pokoj_id, nazwa) VALUES (?, ?, ?) `);
//         const result = insertGracz.run(naszpokoj.id, nazwaNowegoG);
//         res.send(`Gra: ${naszpokoj.id}, nowy gracz: ${nazwaNowegoG}`);
//     });
// // dodac parametry
//     /**
//      * @openapi
//      * /gra/:id/start:
//      *   get:
//      *     summary: Rozpoczęcie gry
//      *     responses:
//      *       200:
//      *         description: OK
//      */
//     app.get('/gra/:id/start', (req, res) => {
//         const naszpokoj = db.prepare("SELECT * FROM pokoje WHERE id = ?").get(req.params.id);
//         if (!naszpokoj) {
//             res.send('Gra nie istnieje');
//             return;
//         }
//         const iloscGraczy = db.prepare("SELECT COUNT(*) AS count FROM Gracze WHERE pokoj_id = ?").get(naszpokoj.id).count;
//         if (iloscGraczy < naszpokoj.min_graczy) {
//             res.send('Za mało graczy');
//             return;
//         }
//         //res.send(`Gra: ${req.params.id} rozpoczęta`);
//         naszpokoj.status = "rozpoczęta";
//         res.send(`gracze: ${naszpokoj.gracze.map(g => g.nazwa).join(", ")}`);
//     });
    /**
     * @openapi
     * /instrukcja:
     *   get:
     *     summary: Instrukcja gry
     *     responses:
     *       200:
     *         description: OK
     */


    app.get('/instrukcja', (req, res) => {
        res.send('<h1>Instrukcja gry</h1>');
    });
    server.listen(port, () => {
        console.log("dziala")
    });