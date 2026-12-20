# 🎲 JellyRoulette

![CI](https://github.com/Amahr/JellyRoulette/actions/workflows/build.yml/badge.svg)
![Jellyfin](https://img.shields.io/badge/Jellyfin-12.x%20%7C%2010.11.x-informational)
![.NET](https://img.shields.io/badge/.NET-10%20%7C%209-512BD4)
![Docs](https://img.shields.io/badge/docs-English%20%7C%20Espa%C3%B1ol%20%7C%20German-blue)

**Deutsch** · [English](README.md) · [Español](README.es.md)

![i18n](https://img.shields.io/badge/i18n-EN%20%7C%20ES-orange)

> Ein **Jellyfin**-Plugin, das einen Würfel in die Web-Kopfzeile einfügt. Draufklicken, Genre und Medientyp wählen – und ein 3D-Poster-Roulette dreht sich, bis es auf einem zufällig ausgewählten Titel stehen bleibt, der zu deinen Filtern passt.
>
> Für Momente, in denen die Frage nicht „Was soll ich schauen?“ lautet, sondern „Ich weiß nicht, was ich schauen soll.“

<p align="center"><img src="docs/ruleta.gif" width="72%" alt="Drehendes Roulette"></p>

## Inhaltsverzeichnis

- [Überblick](#überblick)
- [Funktionen](#funktionen)
- [Sprachunterstützung](#sprachunterstützung)
- [Voraussetzungen](#voraussetzungen)
- [Installation](#installation)
  - [Katalog-Installation (empfohlen)](#katalog-installation-empfohlen)
  - [Manuelle Installation](#manuelle-installation)
- [Aktualisierung](#aktualisierung)
- [Verwendung](#verwendung)
  - [Tastatur und Mobilgeräte](#tastatur-und-mobilgeräte)
  - [Filter](#filter)
  - [Plugin-Einstellungen](#plugin-einstellungen)
- [Fehlerbehebung](#fehlerbehebung)
- [Deinstallation](#deinstallation)
- [Entwicklung](#entwicklung)
  - [Aus dem Quellcode bauen](#aus-dem-quellcode-bauen)
  - [Tests](#tests)
- [API](#api)
- [Support](#support)
- [Danksagung](#danksagung)

## Überblick

JellyRoulette hilft dir dabei, etwas Passendes zum Anschauen aus deiner eigenen Jellyfin-Bibliothek zu entdecken. Statt endlos zu scrollen, legst du ein paar Filter fest und lässt das Plugin einen zufälligen Titel aus den passenden Einträgen auswählen.

## Funktionen

- Zufällige Titelauswahl basierend auf deinen Bibliotheksfiltern.
- 3D-Poster-Roulette-Animation.
- Automatische Spracherkennung: Die Oberfläche passt sich anhand der Browsereinstellungen an Englisch oder Spanisch an.
- Filter für Genre, Medientyp, Gesehen-Status und Bibliothek.
- Würfel-Schaltfläche in der Kopfzeile sowie Tastenkombination: `Ctrl` / `⌘` + `Shift` + `J`.
- Schwebende Schaltfläche als Fallback auf Mobilgeräten.
- Konfigurierbare Drehzeit, Poster-Anzahl, Standardfilter und Genre-Limit.
- REST-API für die Roulette-Logik und Bibliotheks-Metadaten.
- Separate Builds für Jellyfin 12.x und 10.11.x.

## Sprachunterstützung

Die Plugin-Oberfläche **erkennt automatisch** die Browsersprache des Nutzers und zeigt die UI auf **Englisch** oder **Spanisch** an.

Die Dokumentation ist über die Sprachauswahl oben in dieser Datei auch auf Englisch, Deutsch und Spanisch verfügbar.

## Voraussetzungen

| Voraussetzung | Details |
| --- | --- |
| **Jellyfin** | **12.x** (empfohlen) oder **10.11.x** |
| **Browser** | Jeder moderne Browser auf Desktop oder Mobilgeräten |
| **Bibliothek** | Mindestens eine gescannte Bibliothek mit Filmen und/oder Serien |

Prüfe deine Jellyfin-Version unter **Dashboard → Allgemein** oder führe folgenden Befehl aus:

```bash
curl -s http://localhost:8096/System/Info/Public | grep Version
```

Ersetze `localhost:8096` bei Bedarf durch deine Jellyfin-Adresse.

## Installation

### Katalog-Installation (empfohlen)

Mit dieser Methode lässt sich das Plugin direkt über das Jellyfin-Adminpanel aktualisieren.

1. Melde dich als **Administrator** bei Jellyfin an.
2. Gehe zu **Dashboard → Plugins → Repositories** und klicke auf **`+`**.
3. Trage Folgendes ein:
   - **Name:** `JellyRoulette`
   - **URL:** Verwende unten die zu deiner Jellyfin-Version passende URL.

**Jellyfin 12.x**

```text
https://raw.githubusercontent.com/Amahr/JellyRoulette/main/manifest.json
```

**Jellyfin 10.11.x**

```text
https://raw.githubusercontent.com/Amahr/JellyRoulette/main/manifest-10.11.json
```

4. Speichere, öffne den Tab **Katalog**, suche in der Kategorie **Allgemein** nach **JellyRoulette** und klicke auf **Installieren**.
5. **Starte den Server neu.**
6. Lade die Weboberfläche mit `Ctrl + Shift + R` komplett neu.

> [!NOTE]
> Warum zwei URLs? Jeder Jellyfin-Zweig benötigt einen eigenen Build: .NET 10 für Jellyfin 12.x und .NET 9 für Jellyfin 10.11.x. Die Binärdateien sind nicht untereinander austauschbar.

### Manuelle Installation

1. Lade die `.zip`-Datei für deinen Zweig unter **Releases** herunter:
   - Jellyfin **12.x** → `jellyroulette_12.zip`
   - Jellyfin **10.11.x** → `jellyroulette_10.11.zip`
2. Entpacke diese beiden Dateien in einen **Unterordner namens `JellyRoulette`** innerhalb des Jellyfin-Plugin-Ordners:
   - `Jellyfin.Plugin.JellyRoulette.dll`
   - `meta.json`

| Installationsart | Plugin-Pfad |
| --- | --- |
| Windows (Installer oder Dienst) | `C:\ProgramData\Jellyfin\Server\plugins\JellyRoulette\` |
| Linux (Paket) | `/var/lib/jellyfin/plugins/JellyRoulette/` |
| Docker | `/config/plugins/JellyRoulette/` |
| macOS | `~/.local/share/jellyfin/plugins/JellyRoulette/` |

3. Starte den Server neu und lade die Weboberfläche mit `Ctrl + Shift + R` komplett neu.

> [!WARNING]
> Die DLL muss sich in ihrem eigenen Unterordner `JellyRoulette` befinden, nicht direkt unter `plugins/`.

> [!WARNING]
> Prüfe unter Linux und Docker die Dateiberechtigungen. Wenn der Jellyfin-Prozess die DLL nicht lesen kann, wird das Plugin möglicherweise stillschweigend ignoriert.

## Aktualisierung

- **Katalog-Installation:** Aktualisiere über **Dashboard → Plugins → Katalog**, starte den Server neu und lade die Weboberfläche komplett neu.
- **Manuelle Installation:** Lade die passende `.zip`-Datei für deinen Jellyfin-Zweig herunter, ersetze `Jellyfin.Plugin.JellyRoulette.dll` und `meta.json` in `plugins/JellyRoulette/`, starte den Server neu und lade die Weboberfläche komplett neu.

## Verwendung

### Tastatur und Mobilgeräte

1. Klicke auf den **Würfel 🎲** in der Kopfzeile oder drücke `Ctrl` / `⌘` + `Shift` + `J`.
2. Passe die Filter an.
3. Klicke auf **Spin** / **Girar** (die Beschriftung passt sich deiner Browsersprache an).
4. Das Roulette dreht sich und hält beim ausgewählten Titel an.
5. Auf der Ergebniskarte kannst du **Play** / **Reproducir**, **View details** / **Ver ficha** oder **Spin again** wählen.
6. Drücke `Esc` zum Schließen.

Auf Mobilgeräten erscheint zusätzlich eine **schwebende Schaltfläche** unten rechts.

### Filter

| Filter | Optionen |
| --- | --- |
| **Genre** | Mehrfachauswahl-Chips mit der Anzahl der Titel pro Genre. Mehrere Genres werden mit **ODER** verknüpft. |
| **Typ** | Filme · Serien · Beide |
| **Status** | Nur ungesehene · Alle |
| **Bibliothek** | Alle Bibliotheken oder eine bestimmte Bibliothek |

### Plugin-Einstellungen

Gehe zu **Dashboard → Plugins → JellyRoulette → Einstellungen**.

| Einstellung | Zweck |
| --- | --- |
| Show JellyRoulette in the web interface | Deaktiviert die eingefügte Schaltfläche in der Kopfzeile. Die API funktioniert weiterhin. |
| Floating button | `Automatic` (Mobilgeräte oder falls die Kopfzeilen-Schaltfläche fehlt) · `Always` · `Never` |
| Default media type | Standardfilter beim Öffnen des Roulettes |
| Filter “only unwatched” by default | Wie oben, für den Gesehen-Status |
| Spin duration (ms) | `1600`–`9000`. Höhere Werte wirken dramatischer |
| Posters in the roulette | Anzahl der pro Drehung geladenen Kandidaten-Poster (`8`–`60`) |
| Maximum genres | Zeigt zuerst die Genres mit den meisten Titeln an |

Änderungen an den Einstellungen werden nach dem Neuladen der Weboberfläche wirksam. Ein Server-Neustart ist nicht erforderlich.

## Fehlerbehebung

| Symptom | Lösung |
| --- | --- |
| Das Plugin erscheint nicht unter **Dashboard → Plugins** | Die DLL muss in `plugins/JellyRoulette/` liegen, nicht direkt in `plugins/`. Prüfe die Leseberechtigungen. |
| Das Plugin erscheint, aber in der Kopfzeile fehlt der Würfel | Lade die Seite mit `Ctrl + Shift + R` komplett neu. Falls er weiterhin fehlt, setze in den Plugin-Einstellungen **Floating button → Always**. |
| Der Plugin-Status ist **Malfunctioned** | Du verwendest die DLL für den anderen Jellyfin-Zweig. Lade die richtige `.zip`-Datei herunter. |
| Das Roulette ist leer (z. B. „Nada por aquí…“) | Kein Titel passt zu diesen Filtern. Entferne einige Genres oder deaktiviere **Only unwatched**. |
| Das Roulette ist leer und es werden keine Genres angezeigt | Die Bibliothek wurde nicht gescannt oder hat keine Metadaten. Gehe zu **Dashboard → Bibliotheken → Alle Bibliotheken scannen**. |
| Poster erscheinen als graue Kästen | Der Titel hat kein **Primary**-Bild. Füge in Jellyfin ein Poster hinzu. |
| Die Katalog-Installation schlägt fehl | Prüfe das Server-Log und suche nach `JellyRoulette`, `checksum` oder `Only zip`. |
| Nach dem Aktualisieren wird noch die alte Version geladen | Lade mit `Ctrl + Shift + R` komplett neu. Der Browser könnte `index.html` im Cache halten. |

**Wo liegt das Log?**

| System | Log-Speicherort |
| --- | --- |
| Windows | `C:\ProgramData\Jellyfin\Server\log\log_YYYYMMDD.log` |
| Linux | `/var/log/jellyfin/log_YYYYMMDD.log` |
| Docker | `docker logs jellyfin --tail 100` |

## Deinstallation

Nutze **Dashboard → Plugins → JellyRoulette → Deinstallieren** und starte anschließend den Server neu.

Manuelles Entfernen:

1. Lösche den Ordner `plugins/JellyRoulette/`.
2. Starte Jellyfin neu.
3. Optional: Lösche die Einstellungsdatei unter `configurations/JellyRoulette_<guid>.xml`, falls du komplett neu beginnen möchtest. Der GUID-Teil kann variieren.

## Entwicklung

### Aus dem Quellcode bauen

| Jellyfin-Version | .NET SDK | Befehl |
| --- | --- | --- |
| 12.x | 10.0.x | `dotnet publish Jellyfin.Plugin.JellyRoulette -c Release -o publish` |
| 10.11.x | 9.0.x | `dotnet publish Jellyfin.Plugin.JellyRoulette -c Release -o publish-jf10 -p:JellyfinTarget=jf10` |

Kopiere `Jellyfin.Plugin.JellyRoulette.dll` und `meta.json` in den Plugin-Ordner und starte Jellyfin neu. Die Dateien `.pdb`, `.xml` und `.deps.json` werden nicht benötigt.

### Tests

```bash
dotnet test tests/JellyRoulette.Tests        # Backend-Tests
cd tests/frontend && npm install && npm test # Frontend-Tests (jsdom)
```

Das Backend umfasst aktuell 41 Tests, die genaue Anzahl kann sich jedoch im Laufe der Zeit ändern.

## API

Alle Daten-Endpunkte erfordern eine authentifizierte Jellyfin-Sitzung. Sende den Header:

```http
Authorization: MediaBrowser Token="YOUR_TOKEN"
```

| Methode | Route | Beschreibung |
| --- | --- | --- |
| `GET` | `/JellyRoulette/Spin` | Wählt einen zufälligen Titel und liefert Poster für die Animation |
| `GET` | `/JellyRoulette/Genres` | Liefert Bibliotheks-Genres mit Titelanzahl |
| `GET` | `/JellyRoulette/Libraries` | Liefert Server-Bibliotheken |
| `GET` | `/JellyRoulette/Info` | Liefert Plugin-Version und aktive Einstellungen |

### `/Spin`-Abfrageparameter

| Parameter | Typ | Hinweise |
| --- | --- | --- |
| `mediaType` | `movie`, `series` oder `both` | Medientyp-Filter |
| `unwatchedOnly` | boolean | `true` verwenden, um auf ungesehene Titel einzuschränken |
| `libraryId` | GUID | Optionale Bibliotheks-ID |
| `genres` | kommagetrennte Zeichenketten | Interne Genre-Namen verwenden, z. B. `Horror,Comedy` |
| `candidates` | integer | Anzahl der Kandidaten-Poster, normalerweise `1`–`60`; die UI-Einstellung nutzt `8`–`60` |

Beispiel:

```http
GET /JellyRoulette/Spin?mediaType=movie&unwatchedOnly=true&genres=Horror,Comedy&candidates=24
```

## Support

Wenn etwas nicht funktioniert, erstelle ein Issue mit:

- Jellyfin-Version.
- JellyRoulette-Version.
- Installationsmethode: Katalog oder manuell.
- Betriebssystem und Bereitstellungsart: Windows, Linux, Docker, macOS.
- Browser und ob Desktop oder Mobilgerät verwendet wird.
- Relevante Zeilen aus dem Server-Log.
- Schritte zum Reproduzieren des Problems.
- Erwartetes Verhalten und tatsächliches Verhalten.

Pull Requests sind willkommen.

## Danksagung

Entwickelt für [Jellyfin](https://jellyfin.org/). Vielen Dank an das Jellyfin-Projekt und die Community.
