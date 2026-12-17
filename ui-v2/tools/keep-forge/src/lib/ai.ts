import type { ForgeSettings } from "./settings";
import type { ConvertedSprite } from "../core/types";

type ChatResponse = {
  choices?: { message?: { content?: string } }[];
  error?: { message?: string } | string;
};

async function complete(settings: ForgeSettings, system: string, user: string): Promise<string> {
  if (!settings.aiEnabled) throw new Error("AI assist is off. Turn it on in Settings if you want suggestions.");
  if (!settings.baseUrl.trim() || !settings.model.trim()) {
    throw new Error("Set a base URL and a model in Settings before asking for a suggestion.");
  }
  const res = await fetch("/api/ai", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      baseUrl: settings.baseUrl.trim(),
      model: settings.model.trim(),
      apiKey: settings.apiKey,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  const text = await res.text();
  let parsed: ChatResponse;
  try {
    parsed = JSON.parse(text) as ChatResponse;
  } catch {
    throw new Error(res.ok ? "the model returned text that was not JSON" : `the model endpoint returned ${res.status}`);
  }
  if (!res.ok) {
    const message = typeof parsed.error === "string" ? parsed.error : parsed.error?.message;
    throw new Error(message || `the model endpoint returned ${res.status}`);
  }
  const content = parsed.choices?.[0]?.message?.content?.trim();
  if (!content) throw new Error("the model returned an empty reply");
  return content;
}

const SYSTEM =
  "You help name sprites for a fantasy keep. Reply with only what was asked. Do not invent gameplay stats. Do not claim you saw the pixels.";

export async function suggestCycleNames(settings: ForgeSettings, sprite: ConvertedSprite): Promise<string[]> {
  const reply = await complete(
    settings,
    SYSTEM,
    `Sprite file: ${sprite.sourceName}. Type guess: ${sprite.type}. It has ${sprite.cycles.length} animation cycles with these frame counts: ${sprite.cycles.map((cycle) => cycle.frames.length).join(", ")}. Reply with exactly ${sprite.cycles.length} short cycle names, one per line, no numbering.`,
  );
  const names = reply
    .split("\n")
    .map((line) => line.replace(/^\d+[.)]\s*/, "").trim())
    .filter(Boolean);
  if (names.length < sprite.cycles.length) throw new Error("the model did not return one name per cycle");
  return names.slice(0, sprite.cycles.length);
}

export async function suggestType(settings: ForgeSettings, sprite: ConvertedSprite): Promise<ConvertedSprite["type"]> {
  const reply = await complete(
    settings,
    SYSTEM,
    `Classify this sprite as exactly one of: creature, spell, item, prop. File name: ${sprite.sourceName}. Cycles: ${sprite.cycles.map((cycle) => cycle.name).join(", ")}. Reply with the single word.`,
  );
  const word = reply.toLowerCase().match(/creature|spell|item|prop/)?.[0];
  if (word !== "creature" && word !== "spell" && word !== "item" && word !== "prop") {
    throw new Error("the model did not return a sprite type");
  }
  return word;
}

export async function suggestLore(settings: ForgeSettings, sprite: ConvertedSprite): Promise<string> {
  const reply = await complete(
    settings,
    SYSTEM,
    `Write one sentence of flavor text for a sprite called "${sprite.label}" (${sprite.type}). It is fiction for a label, not a fact about the file. No more than 180 characters.`,
  );
  return reply.replace(/^["']|["']$/g, "").slice(0, 180);
}
