# System Design & Software-Architektur

## 1. APIs & Kommunikation

- Worin unterscheiden sich REST, GraphQL und WebSockets? >> **REST** nutzt feste Ressourcen-URLs und HTTP-Verben (`GET/POST/PUT/DELETE`), ideal für CRUD & Caching. **GraphQL** erlaubt dem Client genau die benötigten Felder abzufragen (kein Over-/Under-Fetching). **WebSockets** halten eine bidirektionale Dauerverbindung offen (ideal für Chats, Multiplayer-Spiele wie Colonist.io, Live-Updates).
- Was bedeutet **Idempotenz** bei HTTP-APIs und welche Methoden sind idempotent? >> Mehrfaches Ausführen desselben Requests führt zum selben Systemzustand wie einmaliges Ausführen. `GET`, `PUT` und `DELETE` sind idempotent; `POST` ist es standardmäßig nicht (z. B. doppelte Bestellung – lösbar über Idempotency-Keys).
- Welche HTTP-Statuscodes sollte jeder Entwickler aus dem Kopf kennen? >> `200 OK`, `201 Created`, `204 No Content`, `400 Bad Request` (Client-Fehler), `401 Unauthorized` (nicht eingeloggt), `403 Forbidden` (eingeloggt, aber keine Rechte), `404 Not Found`, `409 Conflict`, `429 Too Many Requests` (Rate Limit), `500 Internal Server Error`, `503 Service Unavailable`.

## 2. Skalierung, Caching & Zuverlässigkeit

- Was ist der Unterschied zwischen vertikaler und horizontaler Skalierung? >> **Vertikal (Scale-Up):** Stärkere Maschine (mehr CPU/RAM) – einfach, aber Hardware-Limit & Single Point of Failure. **Horizontal (Scale-Out):** Mehrere Instanzen hinter einem Load Balancer – erfordert zustandslose (stateless) Services.
- Wie funktioniert **Caching** (Cache-Aside-Pattern) und was ist die größte Schwierigkeit dabei? >> App prüft erst Cache (z. B. Redis): bei **Cache Hit** sofort zurückgeben; bei **Cache Miss** aus DB laden, mit TTL in Cache schreiben und zurückgeben. Größte Schwierigkeit: **Cache Invalidation** (veraltete Daten vermeiden, wenn sich die DB ändert).
- Wofür nutzt man ein **CDN** (Content Delivery Network)? >> Verteilt statische Assets (JS, CSS, Bilder, Videos) weltweit auf Edge-Server nah am Nutzer → drastisch geringere Latenz und weniger Last auf dem Origin-Server.
- Warum nutzt man **Message Queues** (z. B. RabbitMQ, Kafka, SQS) in größeren Systemen? >> Entkopplung von Producer und Consumer, Abfedern von Lastspitzen (Buffering), asynchrone Hintergrundverarbeitung (E-Mails, PDF-Export, KI-Jobs) und automatische Retries bei Ausfällen.
- Was ist **Rate Limiting** und warum ist es kritisch für APIs (besonders mit KI)? >> Begrenzt die Anzahl Requests pro Nutzer/IP in einem Zeitfenster (z. B. Token Bucket oder Sliding Window), um Missbrauch, DDoS und explodierende API-Kosten (z. B. Gemini/OpenAI) zu verhindern – bei Überschreitung antwortet die API mit `429 Too Many Requests`.

## 3. Authentifizierung, Security & Architektur

- Worin unterscheiden sich **Session-Cookies** und **JWT (JSON Web Tokens)**? >> **Sessions** speichern den Zustand serverseitig (DB/Redis) und geben dem Client nur eine Session-ID (sofort widerrufbar). **JWTs** sind signierte, zustandslose Tokens (Header.Payload.Signature), die Claims direkt enthalten (skalieren leicht, aber schwer vor Ablauf zu widerrufen → kurze Access-Tokens + Refresh-Tokens).
- Was ist **CORS** (Cross-Origin Resource Sharing) und warum nervt es im Browser, aber nicht in `curl`? >> Ein Sicherheitsmechanismus des Browsers (Same-Origin Policy), der verhindert, dass fremde Webseiten unbefugt API-Requests mit deinen Cookies/Credentials absetzen. Der Server muss explizit per `Access-Control-Allow-Origin` erlauben, welche Domains zugreifen dürfen.
- Wann ist ein **Modularer Monolith** besser als **Microservices**? >> Fast immer am Anfang und bei kleinen/mittleren Teams! Ein modularer Monolith hat klare interne Modulgrenzen, aber nur 1 Deployment, einfache Transaktionen, kein Netzwerk-Overhead und leichtes Debugging. Microservices lohnen sich erst bei vielen unabhängigen Teams oder extrem unterschiedlichen Skalierungsanforderungen.
- Was besagt das **CAP-Theorem** für verteilte Datenbanken? >> Bei einer Netzwerkpartition (**P**, unvermeidbar in verteilten Systemen) muss ein System zwischen **Consistency** (alle Knoten sehen sofort dieselben Daten) und **Availability** (jeder Knoten antwortet, evtl. mit leicht veralteten Daten) wählen.
