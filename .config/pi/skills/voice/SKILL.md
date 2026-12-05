---
name: voice
description: Transcrit de l'audio en texte avec le binaire local pawrrot (whisper.cpp). À utiliser quand l'utilisateur demande de transcrire un fichier audio, d'enregistrer de la voix, ou de dicter un texte.
---

# Voice (pawrrot)

Transcription vocale locale (whisper.cpp) via le binaire `pawrrot`.

## Commandes

```sh
pawrrot transcribe fichier.wav [fichier2.wav …]      # audio → texte (stdout)
pawrrot record [--output brut.wav] [--max-seconds N]  # micro → texte (Ctrl+C arrête)
pawrrot doctor                                       # vérifie config/modèle/device/dépendances
```

## Config

- `~/.config/pawrrot/config.toml` — device audio, gain, langue, threads (auto-générée au premier lancement).
- Modèle par défaut `ggml-small.bin`, téléchargé au premier usage dans `~/.local/share/pawrrot/models/`.

## Notes

- Entrée audio attendue : WAV 16-bit PCM ou float 32 (stéréo/mono, taux quelconque → resamplé 16 kHz mono en interne).
- La sortie est le texte transcrit seul (sans timestamps).
