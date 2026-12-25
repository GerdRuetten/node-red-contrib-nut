# node-red-contrib-nut

Node-RED Nodes zur Anbindung von **Network UPS Tools (NUT)** in deine Flows.

`npm install node-red-contrib-nut`

---

## ✨ Funktionen

- Verbindet sich mit einem NUT-Server (TCP, Standard-Port `3493`)
- Unterstützung für Benutzername/Passwort und optional TLS
- Eigener **Konfigurations-Node** für den NUT-Server
- **UPS-Node** mit zwei Modi:
    - **Abfrage (Polling)**: UPS-Status in festem Intervall abfragen
    - **Events (Monitor)**: NUT-Events und Variablenänderungen abonnieren
- Optionale **Abfrage direkt nach Deploy**
- Optionaler **Auto-Refresh** in Sekunden
- Option „**Nur bei Änderungen senden**“ zur Reduzierung von Nachrichten
- Normalisierte Status-Flags: `onBattery`, `lowBattery`, `online`
- Vollständige NUT-Variablen als Key/Value-Map (z. B. `battery.charge`, `ups.load`, …)
- Vollständig i18n-fähig (Deutsch / Englisch inkl. Hilfe-Texten und Statusmeldungen)

---

##  Installation

Aus dem Node-RED User-Verzeichnis (meist `~/.node-red`):

```bash
npm install node-red-contrib-nut
```

Oder über den Node-RED Palette Manager:

1. Node-RED-Editor öffnen
2. Menü → **Palette verwalten**
3. Tab **Installieren**
4. Nach `node-red-contrib-nut` suchen
5. **Installieren** klicken

---

##  Nodes

### `nut-server` (Konfigurations-Node)

Repräsentiert eine NUT-Server-Instanz.  
Mehrere `nut-ups` Nodes können denselben `nut-server` gemeinsam nutzen.

### `nut-ups`

Liest den Status einer bestimmten UPS vom NUT-Server aus oder überwacht Events und gibt strukturierte Nachrichten aus.

---

## Verbindungsstabilität

Jede Abfrage nutzt eine neue TCP-Verbindung (optional STARTTLS), mit einem
Gesamttimeout von 10 Sekunden. Gleichzeitige Abfragen derselben USV teilen
eine laufende Anfrage; nach einem Fehler bleibt keine Warteschlange zurück.
Der Monitor prüft mindestens alle 60 Sekunden und meldet Kommunikationsverlust
nach einer zuvor gültigen Abfrage sowie COMMOK bei Wiederherstellung.
Polling mit Intervall 0 bleibt eingangsgesteuert. Manuelle Eingaben liefern
immer eine aktuelle gültige Abfrage oder einen Fehler, auch bei unveränderten
Werten. Die TLS-Zertifikatsprüfung bleibt wie bisher deaktiviert; TLS nur in
einem vertrauenswürdigen Netz einsetzen, bis Zertifikatsprüfung konfiguriert ist.

##  Konfiguration

### Allgemeine Optionen

#### Name

Optionaler Anzeigename für den Node.  
Wenn leer, wird ein Standard-Label verwendet.

---

### `nut-server` Optionen

#### Host

Hostname oder IP-Adresse des NUT-Servers (z. B. `10.24.0.100`).

#### Port

TCP-Port des NUT-Servers.  
Standard: `3493`.

#### Benutzername / Passwort

NUT-Benutzer, z. B. ein dedizierter User `nodered` mit mindestens Leserechten für die gewünschte UPS.

> **Hinweis:** Credentials werden über den Node-RED Credential-Mechanismus gespeichert und nicht mit Flows exportiert.

#### TLS verwenden

Wenn aktiviert, verbindet sich der Node per TLS statt Plain TCP.  
Der NUT-Server muss entsprechend konfiguriert sein.

---

### `nut-ups` Optionen

#### NUT-Server

Referenz auf einen `nut-server` Konfigurations-Node.

#### UPS-Name

Name der UPS auf dem NUT-Server, z. B. `apc-1`.

Verfügbare UPS-Geräte können auf dem Server z. B. so gelistet werden:

```bash
upsc -l <host>
```

#### Modus

- **Abfrage (Polling)** – UPS-Status in festem Intervall abfragen.
- **Events (Monitor)** – NUT-Events / Variablenänderungen überwachen.

#### Auto-Refresh (Sek.)

Zusätzlicher Auto-Refresh in Sekunden.

- `0` → deaktiviert
- `> 0` → im Polling-Modus das Intervall zwischen zwei Abfragen  
  (im Event-Modus als Sicherheits-Refresh nutzbar)

#### Beim Deploy abrufen

Wenn aktiviert, führt der Node kurz nach dem Deploy einen ersten Abruf durch.

#### Nur bei Änderungen senden

Wenn aktiviert, sendet der Node nur dann eine neue Nachricht, wenn sich der Payload gegenüber der letzten Nachricht geändert hat.

---

##  Eingänge

Jede eingehende Nachricht auf den `nut-ups` Node dient als **Trigger**:

- Im **Polling-Modus** wird die UPS unmittelbar neu abgefragt.
- Im **Events-Modus** löst die Nachricht einen Refresh aus, zusätzlich sendet der Node bei NUT-Events.

Der Inhalt der Eingangs-Nachricht wird in dieser Version nicht weiter ausgewertet.

---

##  Ausgänge

Der Node gibt eine Nachricht mit strukturiertem Payload aus.  
Ein typisches Beispiel:

```json
{
  "topic": "nut/apc-1/status",
  "payload": {
    "ups": "apc-1",
    "status": "OL",
    "onBattery": false,
    "lowBattery": false,
    "online": true,
    "variables": {
      "battery.charge": "100",
      "battery.runtime": "1068",
      "input.voltage": "234.0",
      "ups.load": "25",
      "ups.status": "OL"
    },
    "event": null,
    "timestamp": "2025-12-01T17:34:30.887Z"
  }
}
```

- `topic` – Standard: `nut/<ups-name>/status`
- `payload.ups` – UPS-Name
- `payload.status` – NUT-Status-String, z. B. `OL`, `OB`, `LB`
- `payload.onBattery` – `true`, wenn die UPS auf Batterie läuft
- `payload.lowBattery` – `true`, wenn die Batterie als „low“ markiert ist
- `payload.online` – `true`, wenn die UPS als „online“ gilt
- `payload.variables` – alle verfügbaren NUT-Variablen als Key/Value-Map
- `payload.event` – Event-Name im Monitor-Modus (falls vorhanden), sonst `null`
- `payload.timestamp` – Zeitpunkt der Datenabfrage (ISO-8601)

---

##  Beispiel-Flow

Ein einfacher Beispiel-Flow ist unter

```text
examples/nut-basic.json
```

enthalten.

Er zeigt:

- einen `nut-server` mit Verbindung zu deinem NUT-Server
- einen `nut-ups` Node im Polling-Modus
- manuelles Triggern per Inject-Node
- Auswertung von „Auf Batterie?“ und „Low Battery?“ via Switch- und Debug-Nodes

Import in Node-RED:

1. Menü → **Importieren**
2. **Zwischenablage** auswählen
3. Inhalt von `examples/nut-basic.json` einfügen
4. **Importieren** klicken

---

##  Internationalisierung (i18n)

Alle Editor-Beschriftungen, Tooltips, Hilfetexte und Laufzeit-Statusmeldungen sind über das Node-RED-i18n-System lokalisiert.

Translator-Dateien:

- Englisch:
    - `nodes/locales/en-US/nut-server.json`
    - `nodes/locales/en-US/nut-server.html`
    - `nodes/locales/en-US/nut-ups.json`
    - `nodes/locales/en-US/nut-ups.html`
- Deutsch:
    - `nodes/locales/de/nut-server.json`
    - `nodes/locales/de/nut-server.html`
    - `nodes/locales/de/nut-ups.json`
    - `nodes/locales/de/nut-ups.html`

Welche Sprache angezeigt wird, hängt von der Spracheinstellung des Node-RED-Editors (bzw. Browsers) ab.

---

## ⚖️ Lizenz

MIT © 2025 Gerd Rütten

---

##  Changelog

Eine vollständige Liste der Änderungen findest du in `CHANGELOG.md`.
