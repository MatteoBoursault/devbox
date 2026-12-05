// Dictée vocale pour pi — glue vers le binaire `pawrrot` (whisper.cpp).
// Toute la logique STT vit dans le crate Rust ; cette extension ne fait que
// lancer/arrêter l'enregistrement et réinjecter la transcription.

import { spawn, type ChildProcess } from "node:child_process";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Key } from "@earendil-works/pi-tui";

const SHORTCUT = Key.ctrlShift("space");

export default function (pi: ExtensionAPI) {
  let recording: ChildProcess | null = null;

  async function stopAndTranscribe(): Promise<string> {
    const child = recording;
    recording = null;
    if (!child) return "";
    return new Promise((resolve) => {
      let out = "";
      child.stdout?.on("data", (d) => (out += d.toString()));
      child.stderr?.on("data", () => {}); // évite le blocage du pipe stderr
      child.on("close", () => resolve(out.trim()));
      child.on("error", () => resolve(out.trim()));
      child.kill("SIGINT");
    });
  }

  async function toggle(ctx: ExtensionContext) {
    if (recording) {
      const text = await stopAndTranscribe();
      if (!text) {
        ctx.ui.notify("Aucune parole détectée", "warning");
        return;
      }
      if (ctx.isIdle()) {
        pi.sendUserMessage(text);
      } else {
        pi.sendUserMessage(text, { deliverAs: "followUp" });
      }
    } else {
      const child = spawn("pawrrot", ["record"]);
      recording = child;
      child.stderr?.on("data", () => {});
      child.on("error", (e) => {
        recording = null;
        ctx.ui.notify(`pawrrot introuvable : ${e.message}`, "error");
      });
      child.on("close", () => {
        if (recording === child) recording = null;
      });
      ctx.ui.notify("Enregistrement… (ré-appuyer pour transcrire)", "info");
    }
  }

  pi.registerCommand("voice", {
    description: "Dictée vocale : 1er appel enregistre, 2e transcrit et envoie",
    handler: async (_args, ctx) => {
      await toggle(ctx);
    },
  });

  pi.registerShortcut(SHORTCUT, {
    description: "Dictée vocale (toggle enregistrer/transcrire)",
    handler: async (ctx) => {
      if (ctx.mode !== "tui") return;
      await toggle(ctx);
    },
  });
}
