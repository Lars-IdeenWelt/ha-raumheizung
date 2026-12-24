"""Konstanten der Integration Raumheizung."""

DOMAIN = "raumheizung"
VERSION = "0.3.1"
STORAGE_KEY = DOMAIN
STORAGE_VERSION = 1
PANEL_URL = "raumheizung"
STATIC_URL = "/raumheizung_static"
SIGNAL_UPDATE = f"{DOMAIN}_update"

LEVELS = ("night", "eco", "comfort", "warm")
LEVEL_NAMES = {"night": "Nacht", "eco": "Eco", "comfort": "Komfort", "warm": "Warm"}
MODES = ("schedule", "eco", "away", "off")
# Aktionen, die ein offenes Fenster oder eine offene Tür auslösen kann
ACTIONS = ("none", "eco", "frost", "off", "temp", "lower")
