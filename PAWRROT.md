# PAWRROT — Rapport de conception (transcription vocale locale)

Résumé de la conception validée pour ajouter la reconnaissance vocale (STT) locale à la devbox.

## 1. Objectif

Permettre, **en local** dans la devbox :
1. **Transcrire des fichiers audio** en texte (script/binaire CLI).
2. **Dicter à pi** directement (extension pi, déclenchée par raccourci clavier + commande slash).
3. Un **skill pi** pour que l'agent sache transcrire.

Périmètre : **reconnaissance vocale uniquement** (audio → texte). Pas de synthèse vocale (TTS).

## 2. Décisions validées par l'utilisateur

| Sujet | Décision |
|---|---|
| Direction | Transcription seule (pas de TTS) |
| Déclenchement | Raccourci clavier + commande slash |
| Précision | Équilibrée, **configurable via un fichier de config** centralisé |
| Langues | Français + Anglais |
| Mode dictée | **Toggle start/stop** (1er appui = enregistre, 2e appui = stop → transcrit) |
| Raccourci | `ctrl+shift+space`, configurable dans l'extension |
| Commande slash | **`/voice`** (nom parlant, indépendant du nom du projet) |
| Hardware | **Agnostique** : tout ce qui dépend du matériel passe par la config |
| Langage | **Rust** (moteur) |
| Moteur STT | **whisper-rs / whisper.cpp** (remplace faster-whisper, pour du tout-Rust) |
| Nom du projet | **pawrrot** |
| Isolation | Projet Rust **à part**, comme `spydog` (repo git séparé, installé via `cargo install --git`) |
| Installation | Dans le **Containerfile** uniquement, **pas de recette justfile** dédiée |
| Obligatoire | Non → `|| true` comme spydog |

## 3. Faits vérifiés (matériel & environnement)

| Fait | Résultat |
|---|---|
| GPU | **Aucun NVIDIA** → CPU seul (i5-6300U 2C/4T AVX2, 16 Go RAM) |
| Micro | **Fonctionne via ALSA direct** (`arecord -D hw:0,0`, signal réel capturé) |
| Audio partagé | Pulse/PipeWire partagé **ne transfère pas les données** (memfd) → capture via ALSA (`cpal`) |
| `distrobox-host-exec` | **Cassé** (host-spawn → service Flatpak HostCommand absent) → inutilisable |
| Toolchain | Rust 1.98.1, cargo, gcc/g++ 16.2, clang 23.1, make (base-devel) présents ; **cmake ABSENT** |
| ALSA | `alsa-lib` + headers (`asoundlib.h`) présents |
| Skills devbox | `~/.config/pi/skills/` |
| Extensions devbox | `~/.config/pi/extensions/` |
| `~/.local/bin` | présent, dans le PATH |
| Modèle d'isolation | `spydog` : crate binaire isolé dans son propre repo, installé via `cargo install --git` |
| Build whisper-rs | whisper.cpp **vendored** dans le crate ; compilé par `build.rs` via **cmake + make** ; bindings via **bindgen (clang)** ; **pas de ninja, pas de clone manuel** |

## 4. Choix techniques

- **Moteur** : `whisper-rs` (bindings Rust de whisper.cpp). Tout en un binaire, CPU AVX2, modèles ggml quantifiés. `cargo build` compile whisper.cpp automatiquement.
- **Prérequis système** (uniques ajouts) : `cmake` (+ `make`, `clang`, `gcc/g++` déjà présents). **Ninja inutile**.
- **Optimisation CPU** : `-march=native` via `pawrrot/.cargo/config.toml` (`[env] CXXFLAGS`) — dans le projet, pas dans le Containerfile.
- **Capture audio** : `cpal` (ALSA), device **lu depuis la config**, jamais codé en dur.
- **Config** : TOML via `serde` + `toml` ; auto-générée au premier lancement si absente.
- **CLI** : `clap` ; sous-commandes `transcribe`, `record`, `doctor`.
- **Erreurs** : `anyhow`. **Écriture WAV** : `hound`.

## 5. Architecture des fichiers

### Crate Rust `pawrrot` (repo git à part, à la spydog)

```
pawrrot/
├── Cargo.toml            # deps : whisper-rs, cpal, serde+toml, clap, anyhow, hound
├── .cargo/
│   └── config.toml       # [env] CXXFLAGS + CMAKE_BUILD_PARALLEL_LEVEL + WHISPER_DONT_GENERATE_BINDINGS
├── src/
│   ├── lib.rs            # expose les modules (logique réutilisable/testable)
│   ├── main.rs           # CLI clap : pawrrot transcribe | record | doctor
│   ├── config.rs         # Config TOML + load() + validate() + défauts (seul endroit hardware)
│   ├── transcribe.rs     # whisper-rs : WAV → texte (segments concaténés)
│   ├── record.rs         # cpal : capture micro → WAV ; stop sur SIGINT (toggle) ou durée max
│   └── doctor.rs         # vérifie deps/config/device/modèle ; rapport + code de sortie
├── LICENSE
└── README.md
```

### Fichiers hors repo (user-local)

```
~/.config/pi/extensions/voice.ts      # extension pi (glue TypeScript, seul fichier non-Rust)
~/.config/pi/skills/voice/SKILL.md    # skill pi (documente l'usage de pawrrot)
~/.config/pawrrot/config.toml         # config hardware-agnostique (auto-générée)
```

## 6. Configuration `~/.config/pawrrot/config.toml`

```toml
[model]
name = "small"            # tiny / base / small / medium / large-v3 (ggml quantifié)
auto_download = true

[audio]
input_device = "hw:CARD=0,DEV=0"   # id ALSA du device (voir `pawrrot doctor`)
capture_gain = 60         # % appliqué à « Capture » (amixer) — anti-saturation (sature à 100 %)
mic_boost = 50            # % appliqué à « Internal Mic Boost » (amixer)

[transcription]
# language = "fr"         # décommenter pour forcer la langue (sinon auto FR/EN)
translate = false
threads = 2
```

## 7. Installation (Containerfile uniquement)

Deux changements dans `~/Containerfile` :

1. Ajouter `cmake` à la liste `pacman` (dans la section `base-devel git curl …`).
2. Ajouter, à côté de la ligne spydog :

```dockerfile
RUN cargo install --git https://github.com/MatteoBoursault/pawrrot.git || true
```

(`|| true` car pawrrot n'est pas bloquant pour le build de l'image, comme spydog.)

Le binaire `pawrrot` est installé dans `/usr/local/cargo/bin` (déjà dans le PATH). La config est créée au premier lancement par le binaire lui-même — **aucune recette justfile**.

## 8. Comportements

- `pawrrot transcribe fichier…` → texte sur stdout.
- `pawrrot record` → capture micro jusqu'à SIGINT (toggle) ou durée max → transcrit → texte sur stdout.
- `pawrrot doctor` → vérifie : config valide, modèle présent/téléchargeable, device d'entrée présent, accès `/dev/snd`.
- **Extension pi** : commande `/voice` + raccourci `ctrl+shift+space` (constante en tête de fichier). Toggle : 1er appui = spawn `pawrrot record`, 2e appui = SIGINT → lit stdout → envoie via `sendUserMessage(texte)` (ou `followUp` si l'agent stream). Aucune logique STT dans l'extension.
- **Skill** : documente au modèle pi comment appeler `pawrrot` pour transcrire/dicter.

## 9. État d'avancement

- [x] Crate Rust `pawrrot` créé dans `/home/matteo/depot/pawrrot` (code complet, compile, testé).
- [x] `Containerfile` mis à jour (cmake + `cargo install --git …pawrrot.git || true`).
- [x] Extension `~/.config/pi/extensions/voice.ts` (commande `/voice` + raccourci `ctrl+shift+space`).
- [x] Skill `~/.config/pi/skills/voice/SKILL.md`.
- [x] Binaire installé dans `~/.local/bin/pawrrot` ; `doctor`, `transcribe`, `record` testés avec succès.
- [ ] **À faire par l'utilisateur** : initialiser le repo git `pawrrot`, le pousser sur GitHub, reconstruire l'image pour que `cargo install --git` fonctionne.

## 10. Notes d'implémentation (apprentissages)

- **bindgen 0.71 + glibc récente** : génère un `_IO_FILE` opaque (taille 1) → les « layout tests » (`["Size of _IO_FILE"][size_of - 216]`) overflowent. Résolu via `WHISPER_DONT_GENERATE_BINDINGS=1` (utilise le `bindings.rs` pré-généré fourni par whisper-rs-sys).
- **cpal 0.18** : API refondue — traits `HostTrait`/`DeviceTrait`/`StreamTrait` à importer ; `SampleRate = u32` ; `FromSample::from_sample_` (avec underscore) ; sélection de device par `device.id()` (ex. `alsa:hw:CARD=0,DEV=0`), pas par nom.
- **TOML sans `null`** : les champs `Option` ne se désérialisent pas depuis `null` (TOML n'a pas de null). Les gains sont donc des `u8` simples ; `language` reste `Option` (ligne omise ou commentée).
- **Device ALSA de cette devbox** : `hw:CARD=0,DEV=0` (capture directe 48 kHz stéréo, format natif `I32`) ; le device ALSA « default » pointe vers Pulse/PipeWire (inutilisable ici).
