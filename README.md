# Raumheizung für Home Assistant

Regelt beliebig viele Heizungen pro Raum mit Zeitplan, Fenster- und Türkontakten. Läuft komplett lokal.

![Karten im Dashboard](bilder/karte.png)

## Installieren

### Mit HACS (empfohlen)

[![In HACS öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Lars-IdeenWelt&repository=ha-raumheizung&category=integration)

1. In Home Assistant HACS öffnen, oben rechts auf die drei Punkte, „Benutzerdefinierte Repositories“.
2. `https://github.com/Lars-IdeenWelt/ha-raumheizung` eintragen, Typ „Integration“, hinzufügen.
3. „Raumheizung“ suchen, herunterladen und Home Assistant neu starten.

### Ohne HACS

Den Ordner `custom_components/raumheizung` in den Ordner `custom_components` deiner Home-Assistant-Konfiguration kopieren
(dort, wo `configuration.yaml` liegt; `custom_components` bei Bedarf anlegen) und Home Assistant neu starten.

### Einrichten

1. Einstellungen, Geräte & Dienste, Integration hinzufügen, „Raumheizung“ auswählen.
2. Links im Menü erscheint „Raumheizung“. Zuerst über das Zahnrad Außenfühler und Personen wählen, dann mit „Raum“ deine Bereiche aus Home Assistant übernehmen.

Gefunden wird, was in Home Assistant einem Bereich zugeordnet ist. Schaltaktoren werden nicht automatisch übernommen,
weil nicht erkennbar ist, ob daran eine Heizung hängt. Sie lassen sich beim Raum von Hand hinzufügen.

## Karten fürs Dashboard

Im Dashboard auf „Bearbeiten“, „Karte hinzufügen“, oben „Nach Karte“ wählen und nach „Raumheizung“ suchen:

- **Raumheizung** (`custom:raumheizung-card`): alle Räume und die Betriebsart. Neue Räume erscheinen von selbst, einzelne lassen sich ausblenden.
- **Raumheizung Einzelraum** (`custom:raumheizung-room-card`): ein einzelner Raum.

Zusätzliche Dateien oder Ressourcen müssen nicht eingetragen werden.

## Aktualisieren

Mit HACS wird ein Update in Home Assistant angezeigt. Ohne HACS den Ordner `raumheizung` ersetzen.
Danach Home Assistant neu starten und den Browser neu laden. Räume und Zeitpläne bleiben erhalten.

Entwickelt und getestet mit Home Assistant 2026.10. Rechnet in °C.

## Vor dem ersten Test

- Eigene Zeitpläne in den Thermostaten und andere Heizungs-Automationen ausschalten, sonst stellen zwei Seiten gegeneinander.
- Mit einem Raum anfangen.

## Was gilt zuerst?

Frostschutz, Fenster/Tür, Handbedienung, Urlaub/Betriebsart, Ausnahme, Zeitplan.

## Entitäten

| Entität | Bedeutung |
|---|---|
| `climate.heizung_<raum>` | Raum als Thermostat: `auto` = Zeitplan, `heat` = von Hand, `off` = aus |
| `sensor.heizung_<raum>_status` | Klartext, warum geheizt wird oder nicht |
| `binary_sensor.heizung_<raum>_schimmelgefahr` | geschätzt aus Temperatur, Feuchte und Außentemperatur |
| `binary_sensor.raumheizung_warmebedarf` | an, sobald ein Raum heizt |
| `select.raumheizung_betriebsart` | Zeitplan, Eco, Abwesend, Aus |

## Kommt bald

Kessel oder Wärmepumpe direkt schalten.

## Tests

`pip install pytest-homeassistant-custom-component` und dann `pytest`.
